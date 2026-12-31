// 全历史敏感项审计（v3 · 硬闸门版）
// 覆盖：每条提交的 author/committer/message + 全历史每个去重 blob 内容
// 闸门：仓外规则文件缺失 / 为空 / 条目非法 / 树截断 / blob 读取失败 -> 退出码 2（禁止标记验收通过）
//      有命中 -> 退出码 1；全部通过 -> 0
import fs from 'node:fs';
const T = fs.readFileSync('D:/yue-pw/.yz-token', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T, Accept: 'application/vnd.github+json', 'User-Agent': 'yz-audit-history' };
const API = 'https://api.github.com/repos/Yuzuki-Project/yue-public';
const RULES = process.env.YZ_PII_RULES || 'rules.local.json';

// 内置形式规则：不含任何项目专属字面量，可随脚本公开
const GENERIC = {
  'GitHub令牌': /gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/,
  '私钥块': /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  '云访问密钥': /\bAKIA[0-9A-Z]{16}\b|\bAIza[0-9A-Za-z_\-]{30,}\b/,
  '权限范围字样': /\badmin:[a-z_]+/,
  '本机用户目录或内网地址': /[A-Za-z]:[\\/]{1,2}Users[\\/]|192\.168\.\d+\.\d+|127\.0\.0\.1:\d{4,5}/,
  '非匿名邮箱': /[A-Za-z0-9._%+\-]+@(?!(?:[\w\-]+\.)*noreply\.github\.com|localhost)[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/
};

// 项目专属规则：必须存在于仓外文件，缺失即硬失败（不得退化成"少扫几项也算过"）
if (!fs.existsSync(RULES)) { console.error('硬失败：仓外规则文件缺失（由 YZ_PII_RULES 指定，默认 rules.local.json）。规则缺失禁止标记验收通过。'); process.exit(2); }
let arr;
try { arr = JSON.parse(fs.readFileSync(RULES, 'utf8')); }
catch (e) { console.error('硬失败：规则文件无法解析 —— ' + e.message); process.exit(2); }
if (!Array.isArray(arr) || !arr.length) { console.error('硬失败：规则表为空或非数组，扫描范围不完整，禁止标记通过。'); process.exit(2); }
const EXTRA = {};
for (const r of arr) {
  if (!r || typeof r.find !== 'string' || !r.find) { console.error('硬失败：规则条目非法（find 需为非空字符串），禁止标记通过。'); process.exit(2); }
  EXTRA['项目规则(' + (r.kind || '未标注类型') + ')'] = new RegExp(r.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
}
const PATTERNS = { ...GENERIC, ...EXTRA };
console.log(`参与审计的规则 ${Object.keys(PATTERNS).length} 条（内置 ${Object.keys(GENERIC).length} + 仓外项目 ${Object.keys(EXTRA).length}）`);
console.log('清单：' + Object.keys(PATTERNS).join(' | '));

const r2 = { ...H, Accept: 'application/vnd.github.raw+json' };
async function gf(u, o = {}) {
  for (let a = 1; a <= 4; a++) {
    try {
      const r = await fetch(u, { ...o, headers: H, signal: AbortSignal.timeout(30000) });
      if (r.status === 404) return { notFound: true };
      if (!r.ok) throw new Error(u + ' ' + r.status);
      return await r.json();
    } catch (e) { if (a === 4) throw e; await new Promise(z => setTimeout(z, a * 1200)); }
  }
}

const found = [];
function scan(where, text) {
  if (typeof text !== 'string') return;
  for (const [n, rx] of Object.entries(PATTERNS)) if (new RegExp(rx.source, rx.flags.replace('g', '')).test(text)) found.push({ where, rule: n });
}

const list = []; let page = 1;
while (true) {
  const pg = await gf(API + '/commits?sha=main&per_page=100&page=' + page);
  if (!Array.isArray(pg) || !pg.length) break;
  list.push(...pg);
  if (pg.length < 100 || list.length > 3000) break;
  page++;
}
if (!list.length) { console.error('硬失败：取不到提交列表，扫描不完整'); process.exit(2); }
for (const c of list) {
  const s = '提交 ' + c.sha.slice(0, 7);
  scan(s + ' author', `${c.commit.author?.name || ''} ${c.commit.author?.email || ''}`);
  scan(s + ' committer', `${c.commit.committer?.name || ''} ${c.commit.committer?.email || ''}`);
  scan(s + ' message', c.commit.message || '');
}
console.log('提交数 =', list.length);

const blobShas = new Set();
for (const c of list) {
  const t = await gf(`${API}/git/trees/${c.sha}?recursive=1`);
  if (!t || !Array.isArray(t.tree)) { console.error('硬失败：树读取失败于 ' + c.sha.slice(0, 7)); process.exit(2); }
  if (t.truncated) { console.error('硬失败：提交 ' + c.sha.slice(0, 7) + ' 树被截断，覆盖不完整'); process.exit(2); }
  for (const x of t.tree) if (x.type === 'blob') blobShas.add(x.sha);
}
console.log('去重 blob =', blobShas.size);

let n = 0;
for (const sha of blobShas) {
  const b = await gf(`${API}/git/blobs/${sha}`);
  if (!b || typeof b.content !== 'string') { console.error('硬失败：blob 读取失败 ' + sha.slice(0, 10)); process.exit(2); }
  scan('blob ' + sha.slice(0, 10), Buffer.from(b.content, 'base64').toString('utf8'));
  if (++n % 25 === 0) console.log('  blob 进度 ' + n + '/' + blobShas.size);
}

fs.writeFileSync('D:/yue-pw/history-audit.json', JSON.stringify({
  at: new Date().toISOString(), head: list[0].sha, commits: list.length, blobs: blobShas.size,
  rulesTotal: Object.keys(PATTERNS).length, ruleNames: Object.keys(PATTERNS),
  rulesSource: '内置形式规则 + 仓外规则文件（由 YZ_PII_RULES 指定，' + Object.keys(EXTRA).length + ' 条，类型公开、值不公开）',
  hits: found
}, null, 2) + '\n');

console.log('\n=== 全历史审计结论 ===');
if (found.length) {
  const agg = {};
  for (const h of found) agg[h.rule] = (agg[h.rule] || 0) + 1;
  for (const [k, v] of Object.entries(agg)) console.log('  ' + k + ' x' + v);
  for (const h of found.slice(0, 30)) console.log('  ' + h.where);
  console.log('结论：存在命中，禁止推送');
  process.exit(1);
}
console.log('提交元数据 + 全部历史文件版本：0 处敏感项');
process.exit(0);
