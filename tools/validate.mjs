// yz-validate · 公开数据验收器
// 在提交前跑：格式、字段完整性、仓库数量、新鲜度，以及最重要的「敏感内容扫描」。
// 任一项不过 → 退出码 1，工作流就不会把脏数据推上线。
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve(process.argv[2] || '.');
const problems = [];
const warnings = [];
const SHA_RE = /^[0-9a-f]{40}$/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

function load(name) {
  const p = path.join(dir, name);
  if (!fs.existsSync(p)) { problems.push(`缺少文件 ${name}`); return null; }
  let raw;
  try { raw = fs.readFileSync(p, 'utf8'); } catch (e) { problems.push(`${name} 读取失败`); return null; }
  if (raw.charCodeAt(0) === 0xFEFF) problems.push(`${name} 含 BOM`);
  try { return { obj: JSON.parse(raw), raw }; }
  catch (e) { problems.push(`${name} 不是合法 JSON: ${e.message}`); return null; }
}

// 白名单之外的键一律视为可疑：防止有人把 API 原始响应整段塞进公开文件
const ALLOWED_REPO_KEYS = new Set(['name', 'role', 'purpose', 'visibility', 'defaultBranch', 'latestSha',
  'shortSha', 'fileCount', 'fileCountExact', 'committedAt', 'pushedAt', 'syncStatus', 'failureReason']);

const LEAK_PATTERNS = [
  ['令牌权限范围', /\badmin:[a-z_]+/],
  ['GitHub 令牌', /gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/],
  ['私钥块', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['云访问密钥', /\bAKIA[0-9A-Z]{16}\b|\bAIza[0-9A-Za-z_\-]{30,}\b|\bxox[baprs]-[0-9A-Za-z-]{10,}\b/],
  ['Bearer 明文', /Bearer\s+[A-Za-z0-9_\-\.]{20,}/],
  ['本机绝对路径', /[A-Za-z]:[\\/](Users|Program Files|111|D盘|计应)[\\/]/],
  ['用户主目录', /\/home\/[a-z0-9_]+|[A-Za-z]:\\Users\\/i],
  // GitHub noreply 地址是刻意使用的非个人署名地址，不算泄露；其余邮箱一律拦下
  ['邮箱地址', /[A-Za-z0-9._%+\-]+@(?!(?:[\w\-]+\.)*noreply\.github\.com)[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/],
  ['中国大陆手机号', /\b1[3-9]\d{9}\b/],
  ['内网 IPv4', /\b(?:192\.168|10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/],
  ['公网 IPv4 字面量', /\b(?:\d{1,3}\.){3}\d{1,3}\b/],
  ['疑似文件名泄漏', /[\w\-\.]+\.(py|js|ts|tsx|json|md|html|css|exe|dll|zip|tar|gz|yaml|yml)(?![\w(])/],
  ['分享码/中转参数', /sharecode\s*[=:：]\s*[A-Za-z0-9]{4,}|share_code\s*[=:：]\s*[A-Za-z0-9]{4,}|access[_-]?token=|[?&]code=[A-Za-z0-9]{6,}/],
  ['节点订阅信息', /订阅地址|免费节点|vless:\/\/|vmess:\/\/|trojan:\/\/|ss:\/\/|hysteria/]
];

// 允许出现的例外：本项目自己的数据文件名不算泄漏
const BENIGN_FILES = new Set(['rules.local.json', 'history-growth.json', 'rules-selfcheck.json','status.json', 'project.json', 'updates.json', 'vercel.json', 'index.html',
  'README.md', 'robots.txt', 'AGENTS.md', 'manifest.webmanifest', 'sync-status.yml', 'notify-upstream.yml',
  // 本仓自己发布的公开产物，允许在 README/记录里按名字引用
  'handoff-log.md', 'sync.log', 'sync-status.mjs', 'validate.mjs', 'local-sync.mjs', 'selfdescribe.mjs',
  'app-jwt.mjs', 'push_api.mjs', 'publish-all.mjs', 'audit-remote.mjs', 'patch.mjs', 'notify-upstream.yml',
  'fix-endpoints.mjs', 'semantics-fix.mjs', 'reverify-downgrade.mjs', 'probe-token-scope.mjs',
  'probe-tree.mjs', 'probe-nested-path.mjs', 'probe-depth.mjs', 'push-single-file.mjs', 'ops-log-entry.mjs',
  'audit-remote.mjs', 'manifest.json', 'history-rewrite-map.json', 'audit-history.mjs', 'history-audit.json']);

function findAll(raw, re) {
  const out = [];
  for (const m of raw.matchAll(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'))) out.push(m[0]);
  return out;
}

// 扫描公开文件：只报命中类别与极短片段，不把整段内容打到日志里
function leakScan(name, raw) {
  // 验收器自身的规则表里含有各模式的字面量，扫自己时跳过这些模式，否则必然误报
  const selfExempt = new Set(['节点订阅信息', '分享码/中转参数', 'GitHub 令牌', '疑似文件名泄漏', '令牌权限范围']);
  const isSelf = /(^|\/)validate\.mjs$/.test(name);
  for (const [label, re] of LEAK_PATTERNS) {
    if (isSelf && selfExempt.has(label)) continue;
    const hits = findAll(raw, re);
    if (!hits.length) continue;
    if (label === '疑似文件名泄漏') {
      const bad = hits.filter(h => !BENIGN_FILES.has(h) && !/^(node|npm|yz)-/.test(h));
      if (bad.length === 0) continue;
      problems.push(`${name} 出现私有仓文件名/内部路径: ${[...new Set(bad)].slice(0, 4).join(', ')}`);
      continue;
    }
    problems.push(`${name} 命中敏感模式[${label}]: ${String(hits[0]).slice(0, 32)}`);
  }
}

const st = load('status.json');
if (st) {
  leakScan('status.json', st.raw);
  const o = st.obj;
  if (o.schema !== 1) problems.push('status.schema 应为 1');
  if (!o.generator) problems.push('status.generator 缺失（无法追溯生成器版本）');
  if (!ISO_RE.test(o.generatedAt || '')) problems.push('status.generatedAt 不是 ISO8601');
  if (!o.source || !o.source.runUrl) problems.push('status.source.runUrl 缺失（无法追溯是哪次运行生成）');
  if (typeof o.syncOk !== 'boolean') problems.push('status.syncOk 必须是布尔');
  if (!Array.isArray(o.repos)) problems.push('status.repos 必须是数组');
  else {
    if (o.repos.length !== 6) problems.push(`status.repos 应为 6 个，实际 ${o.repos.length}`);
    const names = o.repos.map(r => r.name);
    if (new Set(names).size !== names.length) problems.push('status.repos 存在重名');
    o.repos.forEach(r => {
      const extra = Object.keys(r).filter(k => !ALLOWED_REPO_KEYS.has(k));
      if (extra.length) problems.push(`${r.name} 含白名单外字段: ${extra.join(',')}`);
      if (r.syncStatus === 'ok') {
        if (!SHA_RE.test(r.latestSha || '')) problems.push(`${r.name}.latestSha 不是 40 位十六进制`);
        if (r.shortSha !== (r.latestSha || '').slice(0, 7)) problems.push(`${r.name}.shortSha 与 latestSha 不一致`);
        if (!Number.isInteger(r.fileCount) || r.fileCount < 0) problems.push(`${r.name}.fileCount 不是非负整数`);
        if (!ISO_RE.test(r.committedAt || '')) problems.push(`${r.name}.committedAt 不是 ISO8601`);
        if (!['private', 'public'].includes(r.visibility)) problems.push(`${r.name}.visibility 取值非法`);
      } else if (r.syncStatus !== 'stale' && r.syncStatus !== 'failed') {
        problems.push(`${r.name}.syncStatus 非法: ${r.syncStatus}`);
      }
    });
    const staleCount = o.repos.filter(r => r.syncStatus !== 'ok').length;
    if (o.syncOk === true && staleCount > 0) problems.push('syncOk=true 但存在非 ok 条目，属于伪装成功');
    if (o.syncOk === false && !o.notice) warnings.push('syncOk=false 建议附 notice 说明');
  }
  const ageH = (Date.now() - Date.parse(st.obj.generatedAt || 0)) / 3600000;
  if (ageH > 36) problems.push(`status 已过期：距生成 ${ageH.toFixed(1)} 小时（>36h），不能当最新用`);
}

const pj = load('project.json');
if (pj) {
  leakScan('project.json', pj.raw);
  const cr = pj.obj.project && pj.obj.project.codeRepositories;
  if (!cr) problems.push('project.codeRepositories 缺失');
  else {
    if (!Array.isArray(cr.repos) || cr.repos.length !== 6) problems.push('project.codeRepositories.repos 应为 6 个');
    if (!cr.organization || !/^https:\/\/github\.com\//.test(cr.organization)) problems.push('codeRepositories.organization 缺失或格式错');
    const pjShas = (cr.repos || []).map(r => `${r.name}:${r.latestSha}`);
    const stShas = st ? (st.obj.repos || []).map(r => `${r.name}:${r.latestSha}`) : [];
    const diff = pjShas.filter(s => !stShas.includes(s));
    if (st && diff.length) problems.push(`project.json 与 status.json 的 SHA 不一致: ${diff.join(', ')}`);
  }
}

const up = load('updates.json');
if (up) {
  leakScan('updates.json', up.raw);
  if (!Array.isArray(up.obj)) problems.push('updates.json 必须是数组');
  else {
    if (up.obj.length === 0) problems.push('updates.json 为空');
    if (up.obj.length > 60) warnings.push('updates.json 超过 60 条，建议截断');
    up.obj.forEach((e, i) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date || '')) problems.push(`updates[${i}].date 格式错`);
      if (!e.title || !e.detail || !e.evidence) problems.push(`updates[${i}] 缺 title/detail/evidence`);
    });
  }
}

// 全仓公开文件都走同一套敏感扫描（只扫内容，不校验结构）：
// 台账、脚本、工作流原文一样可能带出凭据或攻击面描述，不能只盯三个 JSON。
const TEXT_EXT = /\.(md|json|html?|yml|yaml|mjs|cjs|js|css|txt|log)$/i;
function walk(d, base = '') {
  const out = [];
  for (const e of fs.readdirSync(path.join(dir, d), { withFileTypes: true })) {
    if (e.name === '.git' || e.name === 'build' || e.name === 'node_modules') continue;
    const rel = base ? base + '/' + e.name : e.name;
    if (e.isDirectory()) out.push(...walk(rel, rel));
    else if (TEXT_EXT.test(e.name)) out.push(rel);
  }
  return out;
}
for (const rel of walk('.')) leakScan(rel, fs.readFileSync(path.join(dir, rel), 'utf8'));

// 源码不该出现在公开仓
const stray = fs.readdirSync(dir).filter(f => /\.(py|c|cpp|java|go|rs)$/i.test(f));
if (stray.length) problems.push('公开仓根目录出现源码文件: ' + stray.join(','));

console.log(`验收 ${dir}`);
console.log(`  错误 ${problems.length} 项，提示 ${warnings.length} 项`);
problems.forEach(p => console.log('  ✗ ' + p));
warnings.forEach(w => console.log('  · ' + w));
process.exit(problems.length ? 1 : 0);
