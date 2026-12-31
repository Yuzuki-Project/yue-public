// yz-sync · 由月六仓状态生成器
// 只做一件事：从 GitHub API 读取六个仓库的「元数据」，生成可公开的 JSON。
// 严禁读取或输出：源代码内容、文件路径、commit message、作者邮箱、任何密钥。
// 用法：
//   node tools/sync-status.mjs --out build          正常生成（写到 build/，不动仓库根）
//   node tools/sync-status.mjs --failure-note       生成失败时调用：保留上次有效数据，只把状态标成失败
import fs from 'node:fs';
import path from 'node:path';

const ORG = 'Yuzuki-Project';
const PUBLISH_TARGET = 'yue-public';
const GENERATOR = 'yz-sync/1.0.0';
const SCHEMA = 1;

// 公开仓名会暴露「该仓存在」，这是刻意选择：状态接口的价值就在于可发现。
// 若要连仓名也不暴露，把 name 换成编号、purpose 保留即可。
const REPOS = [
  { name: 'yuzuki-core', role: '核心', purpose: 'Hub 核心运行时：账号与权限、任务台账、房间与接力、中继、预算与审计、统一网关' },
  { name: 'yuzuki-web', role: '前端', purpose: '网页控制台（桌面版与手机版），纯静态资源' },
  { name: 'yuzuki-docs', role: '文档', purpose: '架构文档与《由月项目总纲与产品需求基线》' },
  { name: 'yuzuki-plugins', role: '插件', purpose: '官方插件与插件样例' },
  { name: 'yuzuki-connectors', role: '接入', purpose: 'AI 接入与连接器（当前为路线说明，代码仍在 core 内）' },
  { name: 'yuzuki-desktop', role: '桌面端', purpose: '桌面端（当前为路线说明占位）' }
];

const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const OUT = outIdx >= 0 ? args[outIdx + 1] : '.';
const failureOnly = args.includes('--failure-note');

const TOKEN = process.env.SYNC_TOKEN || process.env.GITHUB_TOKEN || '';
const runMeta = {
  repo: process.env.GITHUB_REPOSITORY || 'local',
  sha: process.env.GITHUB_SHA || 'unknown',
  runId: process.env.GITHUB_RUN_ID || 'local',
  runUrl: process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY && process.env.GITHUB_RUN_ID
    ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
    : 'local-run',
  trigger: process.env.GITHUB_EVENT_NAME || 'manual'
};

const iso = v => (v ? new Date(v).toISOString() : null);
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function api(p, opts = {}) {
  const res = await fetch('https://api.github.com' + p, {
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'yz-sync',
      ...(TOKEN ? { Authorization: 'Bearer ' + TOKEN } : {})
    },
    signal: AbortSignal.timeout(opts.timeout || 25000)
  });
  if (res.status === 403 || res.status === 429) {
    // 限流或次级限流：等一次再试，避免把成功运行误判成失败
    const wait = Number(res.headers.get('retry-after') || 6);
    if (!opts.retried) { await sleep(Math.min(wait, 20) * 1000); return api(p, { ...opts, retried: true }); }
  }
  if (!res.ok) { const e = new Error('HTTP ' + res.status); e.code = res.status; throw e; }
  return res.json();
}

// 只统计数量，不留路径。tree 过大时 GitHub 会截断，必须如实标记，不能报假数字。
async function fileCount(repo, sha) {
  const t = await api(`/repos/${ORG}/${repo}/git/trees/${encodeURIComponent(sha)}?recursive=1`);
  const n = (t.tree || []).filter(x => x.type === 'blob').length;
  return { count: n, exact: t.truncated !== true };
}

async function probe(spec) {
  const row = {
    name: spec.name, role: spec.role, purpose: spec.purpose,
    syncStatus: 'failed', failureReason: null
  };
  try {
    const repo = await api(`/repos/${ORG}/${spec.name}`);
    const branch = repo.default_branch || 'main';
    const commit = await api(`/repos/${ORG}/${spec.name}/commits?per_page=1&sha=${encodeURIComponent(branch)}`);
    const c = Array.isArray(commit) ? commit[0] : null;
    if (!c) throw new Error('HTTP no-commit');
    row.visibility = repo.private ? 'private' : 'public';
    row.defaultBranch = branch;
    row.latestSha = c.sha;
    row.shortSha = c.sha.slice(0, 7);
    row.committedAt = iso(c.commit && c.commit.committer && c.commit.committer.date);
    row.pushedAt = iso(repo.pushed_at);
    const fc = await fileCount(spec.name, c.sha);
    row.fileCount = fc.count;
    row.fileCountExact = fc.exact;
    row.syncStatus = 'ok';
  } catch (e) {
    // 只记录 HTTP 状态码，不回显任何响应体，避免把内部信息带进公开 JSON
    row.failureReason = /^HTTP /.test(e.message) ? e.message : 'unreachable';
  }
  return row;
}

const readJson = p => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')) : null);
const writeJson = (p, o) => {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(o, null, 2) + '\n');
};

if (!TOKEN) {
  console.error('SYNC_TOKEN 未提供：没有凭据就读不到私有仓，宁可标记失败，不能编数据。');
  process.exit(2);
}

// —— 失败留痕模式：保留上一次有效版本，只把状态改脏 ——
if (failureOnly) {
  const prev = readJson(path.join(PUBLISH_TARGET === '.' ? '.' : '.', 'status.json')) || {};
  const bad = {
    schema: SCHEMA,
    generator: GENERATOR,
    generatedAt: new Date().toISOString(),
    source: runMeta,
    syncOk: false,
    failureStage: 'sync',
    lastSuccessfulAt: prev.generatedAt || null,
    repos: (prev.repos || []).map(r => ({ ...r, syncStatus: 'stale' })),
    notice: '本次同步失败，以下数据为上一次成功时的快照，请勿当作最新状态。'
  };
  writeJson(path.join('.', 'status.json'), bad);
  console.log('已写入失败标记：syncOk=false，保留 ' + bad.repos.length + ' 条上一次数据');
  process.exit(0);
}

// —— 正常生成 ——
const rows = [];
for (const spec of REPOS) { rows.push(await probe(spec)); console.log(`  ${spec.name}: ${rows.at(-1).syncStatus}`); }

const failed = rows.filter(r => r.syncStatus !== 'ok');
const status = {
  schema: SCHEMA,
  generator: GENERATOR,
  generatedAt: new Date().toISOString(),
  source: runMeta,
  syncOk: failed.length === 0,
  failedRepos: failed.map(r => ({ name: r.name, reason: r.failureReason })),
  notice: failed.length ? '部分仓库本轮未取到数据，对应条目为上一次值并已标记 stale。' : '全部仓库本轮取数成功。',
  repos: rows
};

// 私有仓失败时不能凭空补：沿用上次的值但标 stale
const prev = readJson(path.join('.', 'status.json'));
if (prev && Array.isArray(prev.repos)) {
  status.repos = status.repos.map(r => {
    if (r.syncStatus === 'ok') return r;
    const old = prev.repos.find(x => x.name === r.name);
    return old ? { ...old, syncStatus: 'stale', failureReason: r.failureReason } : r;
  });
}

const outDir = path.resolve(OUT);
writeJson(path.join(outDir, 'status.json'), status);

// —— project.json：只覆盖机器生成的段落，人工写的叙述不动 ——
const pjPath = path.join(outDir, 'project.json');
const pj = readJson(pjPath) || readJson('project.json');
if (pj) {
  pj.project = pj.project || {};
  pj.project.updatedAt = status.generatedAt.slice(0, 10);
  pj.project.lastSync = {
    at: status.generatedAt, ok: status.syncOk, generator: GENERATOR,
    runUrl: runMeta.runUrl, failedRepos: status.failedRepos.map(f => f.name)
  };
  pj.project.codeRepositories = {
    organization: 'https://github.com/' + ORG,
    access: '私有：匿名访问这些仓库返回 404，本接口只发布元数据，不发布源代码与文件名',
    reviewPath: '审查代码需单独授予该仓只读权限（GitHub App / 只读令牌），不需要把仓库转为公开',
    repos: status.repos.map(r => ({
      name: r.name, role: r.role, purpose: r.purpose, visibility: r.visibility,
      latestSha: r.latestSha, shortSha: r.shortSha, fileCount: r.fileCount,
      fileCountExact: r.fileCountExact, committedAt: r.committedAt, pushedAt: r.pushedAt,
      syncStatus: r.syncStatus
    }))
  };
  writeJson(pjPath, pj);
}

// —— updates.json：SHA 真的变了才追加，避免每次跑都灌水 ——
const upPath = path.join(outDir, 'updates.json');
const up = readJson(upPath) || readJson('updates.json') || [];
const oldMap = new Map(((prev && prev.repos) || []).map(r => [r.name, r.latestSha]));
const changed = status.repos.filter(r => r.syncStatus === 'ok' && oldMap.get(r.name) && oldMap.get(r.name) !== r.latestSha);
if (changed.length) {
  up.unshift({
    date: status.generatedAt.slice(0, 10),
    type: 'sync',
    title: '仓库状态更新：' + changed.map(c => `${c.name}→${c.shortSha}`).join('、'),
    detail: '由 GitHub Actions 从仓库元数据自动生成，未经人工编辑。本条不含提交说明与文件路径。',
    evidence: `生成器 ${GENERATOR}，运行记录 ${runMeta.runUrl}，同步时间 ${status.generatedAt}`
  });
  writeJson(upPath, up.slice(0, 60));
  console.log('追加同步记录 ' + changed.length + ' 条');
} else if (!prev) {
  up.unshift({
    date: status.generatedAt.slice(0, 10),
    type: 'sync',
    title: '接入自动同步：六仓状态改为机器生成',
    detail: '首次由 Actions 生成公开状态快照，此后不再依赖人工编辑 project.json / updates.json。',
    evidence: `生成器 ${GENERATOR}，运行记录 ${runMeta.runUrl}`
  });
  writeJson(upPath, up);
  console.log('首条同步记录已建立');
} else {
  writeJson(upPath, up); // 无变化也要产出，保证 build/ 是完整可发布的文件集
  console.log('无新提交，updates.json 原样输出');
}

console.log(`完成：syncOk=${status.syncOk} 失败=${failed.length} 输出=${outDir}`);
if (failed.length) process.exit(3);
