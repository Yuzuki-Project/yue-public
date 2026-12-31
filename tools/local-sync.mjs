// 本机自动同步器：不依赖 git 传输、不依赖 GitHub Actions。
// 流程：读线上三份 JSON → 重新生成 → 验收 → 只在有变化且验收通过时用 Contents API 提交。
// 失败处理：只有验收不过才写 D:/yue-pw/sync-fail.flag 且一个字节都不提交，线上保留上一次有效版本；
// 拉取失败只记日志并继续用本地文件跑；生成失败只记日志并退出 1（不写标记）；缺令牌退出 2；提交失败只记日志。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

// 若由计划任务等外部方式拉起，会继承用户环境变量里的代理（10809 那个死端口），这里显式清掉，
// 本同步器只访问 api.github.com，国内直连可用，不需要代理。
for (const k of ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'all_proxy']) delete process.env[k];

const ROOT = 'D:/yue-pw/yue-public-workspace';
const ORG = 'Yuzuki-Project', REPO = 'yue-public';
const TOKEN_FILE = 'D:/yue-pw/.yz-token';
const LOG = 'D:/yue-pw/sync.log';
const FILES = ['status.json', 'project.json', 'updates.json'];
const H = f => ({
  Authorization: 'Bearer ' + f, Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'yz-sync-local', 'Content-Type': 'application/json'
});

const stamp = () => new Date().toISOString();
function log(s) {
  const line = `[${stamp()}] ${s}`;
  console.log(line);
  try { fs.appendFileSync(LOG, line + '\n'); } catch (e) { }
}

let TOKEN = process.env.SYNC_TOKEN || '';
if (!TOKEN && fs.existsSync(TOKEN_FILE)) TOKEN = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
if (!TOKEN) { log('没有令牌（' + TOKEN_FILE + ' 或 SYNC_TOKEN），本次跳过，不改线上数据'); process.exit(2); }

async function gh(p, init = {}) {
  const r = await fetch('https://api.github.com' + p, {
    ...init, headers: H(TOKEN), body: init.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(40000)
  });
  const t = await r.text();
  if (!r.ok) { const e = new Error(`${r.status} ${p}`); e.status = r.status; e.body = t.slice(0, 200); throw e; }
  return JSON.parse(t || '{}');
}

// 1. 先与线上对齐，避免本机文件落后导致互相覆盖
try {
  for (const f of FILES) {
    const c = await gh(`/repos/${ORG}/${REPO}/contents/${f}`);
    if (c.content) fs.writeFileSync(path.join(ROOT, f), Buffer.from(c.content, 'base64'));
  }
  log('已拉取线上三份 JSON');
} catch (e) { log('拉取失败：' + e.message + ' ' + (e.body || '')); }

// 2. 生成到 build/
try {
  if (fs.existsSync(path.join(ROOT, 'build'))) fs.rmSync(path.join(ROOT, 'build'), { recursive: true, force: true });
  execFileSync(process.execPath, ['tools/sync-status.mjs', '--out', 'build'], {
    cwd: ROOT, stdio: 'pipe', env: { ...process.env, SYNC_TOKEN: TOKEN }
  });
} catch (e) {
  log('生成失败：' + String(e.stderr || e.message).slice(0, 200));
  process.exit(1);
}

// 3. 验收
let val;
try {
  val = execFileSync(process.execPath, ['tools/validate.mjs', 'build'], { cwd: ROOT, stdio: 'pipe' }).toString();
} catch (e) {
  val = String(e.stdout || '') + String(e.stderr || '');
  log('验收未通过，本次不提交，线上保持上一次有效版本\n' + val.split('\n').filter(l => l.includes('✗')).join('\n'));
  fs.writeFileSync('D:/yue-pw/sync-fail.flag', val);
  process.exit(1);
}
fs.rmSync('D:/yue-pw/sync-fail.flag', { force: true });
log('验收通过');

// 4. 提交策略：六仓指纹变了就提交；没变时只有线上 generatedAt 距今超过 20 小时才补一次心跳提交
//    （不是每 20 小时整点必交；心跳是为了让外部读者能区分"没有新变化"和"很久没有成功发布"）
const fp = o => {
  try {
    const s = JSON.parse(o);
    return (s.repos || []).map(r => `${r.name}:${r.latestSha}:${r.fileCount}:${r.syncStatus}`).join('|') +
      '#syncOk=' + s.syncOk + '#failureNote=' + (s.failureNote || '');
  } catch (e) { return null; }
};
const ageHours = o => {
  try { return (Date.now() - Date.parse(JSON.parse(o).generatedAt)) / 3600000; } catch (e) { return 999; }
};
const curStatus = fs.readFileSync(path.join(ROOT, 'status.json'), 'utf8');
const newStatus = fs.readFileSync(path.join(ROOT, 'build', 'status.json'), 'utf8');
const fingerprintChanged = fp(curStatus) !== fp(newStatus);
const heartbeatDue = ageHours(curStatus) > 20;

let changed = 0;
if (fingerprintChanged || heartbeatDue) {
  for (const f of FILES) {
    const built = fs.readFileSync(path.join(ROOT, 'build', f));
    const local = fs.readFileSync(path.join(ROOT, f));
    if (local.equals(built)) continue;
    fs.writeFileSync(path.join(ROOT, f), built);
    try {
      const cur = await gh(`/repos/${ORG}/${REPO}/contents/${f}`);
      await gh(`/repos/${ORG}/${REPO}/contents/${f}`, {
        method: 'PUT',
        body: {
          message: `${fingerprintChanged ? 'chore(status)' : 'chore(heartbeat)'}: 同步于 ${stamp()}`,
          content: built.toString('base64'),
          sha: cur.sha, branch: 'main',
          committer: { name: 'yue-sync-local', email: 'sync@localhost' }
        }
      });
      changed++;
      log('已提交 ' + f);
    } catch (e) {
      log('提交 ' + f + ' 失败：' + e.message + ' ' + (e.body || ''));
    }
  }
  log(changed ? `完成（${fingerprintChanged ? '状态变化' : '心跳'}），更新 ${changed} 个文件` : '完成，无差异');
} else {
  log('六仓状态无变化且未到心跳时间，不提交（线上 generatedAt 仍是最新有效值）');
}
