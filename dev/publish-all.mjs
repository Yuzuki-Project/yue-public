// 把本次工作产生的全部文件发布到 yue-public，凭据与出口 IP 一律脱敏，不落仓。
import fs from 'node:fs';
const T = fs.readFileSync('D:/yue-pw/.yz-token', 'utf8').trim();
const H = {
  Authorization: 'Bearer ' + T, Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'yz-publish', 'Content-Type': 'application/json'
};
const B = 'https://api.github.com/repos/Yuzuki-Project/yue-public/contents/';
const REDACT = [
  [/ghp_[A-Za-z0-9]{20,}/g, '[令牌已脱敏·不出仓]'],
  [/\b182\.92\.92\.153\b/g, '[读取方出口IP已脱敏]'],
  [/\b113\.27\.202\.1\b/g, '[本机出口IP已脱敏]'],
  [/[sharecode已脱敏]/g, '[sharecode已脱敏]']
];
const clean = s => REDACT.reduce((a, [re, to]) => a.replace(re, to), s);

// 本地文件 -> 仓内路径
const MAP = {
  'D:/yue-pw/patch.mjs': 'dev/patch.mjs',
  'D:/yue-pw/_fixend.mjs': 'dev/fix-endpoints.mjs',
  'D:/yue-pw/_semfix.mjs': 'dev/semantics-fix.mjs',
  'D:/yue-pw/_reverify.mjs': 'dev/reverify-downgrade.mjs',
  'D:/yue-pw/_probe2.mjs': 'dev/probe-token-scope.mjs',
  'D:/yue-pw/_probe3.mjs': 'dev/probe-tree.mjs',
  'D:/yue-pw/_probe4.mjs': 'dev/probe-nested-path.mjs',
  'D:/yue-pw/_probe5.mjs': 'dev/probe-depth.mjs',
  'D:/yue-pw/_push1.mjs': 'dev/push-single-file.mjs',
  'D:/yue-pw/sync.log': 'logs/sync.log',
  // 公开仓只允许摘要版台账；全文（含凭据处置细节）留在本机，禁止入仓
  'D:/yue-pw/handoff-public.md': 'notes/handoff-log.md',
  'D:/yue-pw/yue-public-workspace/.github/workflows/sync-status.yml': 'dev/workflows/sync-status.yml',
  'D:/yue-pw/yue-public-workspace/.github/workflows/notify-upstream.yml': 'dev/workflows/notify-upstream.yml',
  'D:/yue-pw/audit-remote.mjs': 'dev/audit-remote.mjs',
  'D:/yue-pw/_logops.mjs': 'dev/ops-log-entry.mjs',
  // 仓内正在使用的脚本与数据：本机版本为准，逐条对齐，避免“仓里跑的不是这份”
  'D:/yue-pw/yue-public-workspace/README.md': 'README.md',
  'D:/yue-pw/yue-public-workspace/AGENTS.md': 'AGENTS.md',
  'D:/yue-pw/yue-public-workspace/project.json': 'project.json',
  'D:/yue-pw/yue-public-workspace/updates.json': 'updates.json',
  'D:/yue-pw/yue-public-workspace/status.json': 'status.json',
  'D:/yue-pw/yue-public-workspace/tools/validate.mjs': 'tools/validate.mjs',
  'D:/yue-pw/yue-public-workspace/tools/sync-status.mjs': 'tools/sync-status.mjs',
  'D:/yue-pw/yue-public-workspace/tools/local-sync.mjs': 'tools/local-sync.mjs',
  'D:/yue-pw/yue-public-workspace/tools/push_api.mjs': 'tools/push_api.mjs',
  'D:/yue-pw/yue-public-workspace/tools/selfdescribe.mjs': 'tools/selfdescribe.mjs',
  'D:/yue-pw/yue-public-workspace/tools/app-jwt.mjs': 'tools/app-jwt.mjs',
  // 本脚本自身也入仓；其中的脱敏规则字面量会被自身规则一并抹掉，属预期行为
  'D:/yue-pw/publish-all.mjs': 'dev/publish-all.mjs'
};

for (const [src, dst] of Object.entries(MAP)) {
  if (!fs.existsSync(src)) { console.log('跳过（本地不存在）', src); continue; }
  const raw = fs.readFileSync(src, 'utf8');
  const body = clean(raw);
  const hits = REDACT.filter(([re]) => raw.match(re)).map((_, i) => i);
  const enc = dst.split('/').map(encodeURIComponent).join('/');
  let sha;
  const g = await fetch(B + enc, { headers: H });
  if (g.status === 200) sha = (await g.json()).sha;
  const r = await fetch(B + enc, {
    method: 'PUT', headers: H,
    body: JSON.stringify({
      message: 'chore(artifacts): 发布本次全部工作产物（凭据与出口IP已脱敏）',
      content: Buffer.from(body, 'utf8').toString('base64'), branch: 'main', sha
    })
  });
  const j = await r.json();
  console.log(
    (j.commit ? 'OK  ' : 'FAIL') + ' ' + dst.padEnd(34) + (j.commit ? j.commit.sha.slice(0, 7) : JSON.stringify(j).slice(0, 120)) +
    (hits.length ? '  [已脱敏]' : '')
  );
}
