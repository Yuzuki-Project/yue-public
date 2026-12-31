// 全历史审计（v2）：检测规则不再内嵌任何真实标识字面量，避免审计器自身成为泄露源。
// 需要按项目专属标识检查时，从仓外文件读取（.pii.json，不入库）。
import fs from 'node:fs';
const T = fs.readFileSync('D:/yue-pw/.yz-token', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T, Accept: 'application/vnd.github+json', 'User-Agent': 'yz-audit-history' };
const API = 'https://api.github.com/repos/Yuzuki-Project/yue-public';

const GENERIC = {
  'GitHub令牌': /gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/,
  '私钥块': /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  '云访问密钥': /\bAKIA[0-9A-Z]{16}\b|\bAIza[0-9A-Za-z_\-]{30,}\b/,
  '权限范围字样': /\badmin:[a-z_]+/,
  '本机用户目录或内网地址': /[A-Za-z]:[\\/]{1,2}Users[\\/]|192\.168\.\d+\.\d+|127\.0\.0\.1:\d{4,5}/,
  '非匿名邮箱': /[A-Za-z0-9._%+\-]+@(?!(?:[\w\-]+\.)*noreply\.github\.com|localhost)[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/
};
// 项目专属标识放仓外；文件不存在就只跑通用规则
const LOCAL = 'D:/yue-pw/.pii.json';
let EXTRA = {};
if (fs.existsSync(LOCAL)) {
  // 仓外规则文件是数组 [{find,to}]，这里只取 find 作为检测规则；不能按对象键名构造正则
  const arr = JSON.parse(fs.readFileSync(LOCAL, 'utf8'));
  for (const r of (Array.isArray(arr) ? arr : [])) {
    if (!r || !r.find) continue;
    EXTRA['项目专属标识:' + Object.keys(EXTRA).length] = new RegExp(r.find, 'g');
  }
}
const PATTERNS = { ...GENERIC, ...EXTRA };

const r2 = { ...H, Accept: 'application/vnd.github.raw+json' };
// 逐提交逐 blob 要发上百个请求，GitHub 偶发断连，必须带退避重试，否则整轮审计白跑
const wait = ms => new Promise(r => setTimeout(r, ms));
const fj = async (u, o) => {
  let last;
  for (let i = 0; i < 5; i++) {
    try {
      const r = await fetch(u, { ...o, signal: AbortSignal.timeout(30000) });
      if (r.status === 403 || r.status === 429) { await wait(2000 * (i + 1)); continue; }
      return r;
    } catch (e) { last = e; await wait(800 * (i + 1)); }
  }
  throw new Error('重试 5 次仍失败 ' + u + ' : ' + (last && last.message));
};
let commits = [], page = 1;
while (page <= 10) {
  const b = await (await fj(`${API}/commits?per_page=100&page=${page}`, { headers: H })).json();
  if (!Array.isArray(b) || !b.length) break;
  commits.push(...b);
  if (b.length < 100) break;
  page++;
}
console.log('提交总数 =', commits.length, '| 规则 =', Object.keys(PATTERNS).join(', '));
const found = [];
const blobs = new Map();
for (const c of commits) {
  const j = await (await fj(`${API}/git/commits/${c.sha}`, { headers: H })).json();
  for (const [label, re] of Object.entries(PATTERNS)) {
    if (new RegExp(re.source).test(JSON.stringify(j.author) + JSON.stringify(j.committer))) found.push({ where: `提交 ${c.sha.slice(0, 7)} 元数据`, label });
    if (new RegExp(re.source).test(j.message || '')) found.push({ where: `提交 ${c.sha.slice(0, 7)} 说明`, label });
  }
  const tr = await (await fj(`${API}/git/trees/${j.tree.sha}?recursive=1`, { headers: H })).json();
  for (const t of (tr.tree || [])) if (t.type === 'blob') { if (!blobs.has(t.sha)) blobs.set(t.sha, new Set()); blobs.get(t.sha).add(t.path); }
}
console.log('历史去重 blob =', blobs.size);
for (const [sha, paths] of blobs) {
  const r = await fj(`${API}/git/blobs/${sha}`, { headers: r2 });
  if (!r.ok) { found.push({ where: `blob ${sha.slice(0, 7)}`, label: '取不到(' + r.status + ')' }); continue; }
  const txt = Buffer.from(await r.arrayBuffer()).toString('utf8');
  for (const [label, re] of Object.entries(PATTERNS)) if (new RegExp(re.source).test(txt)) found.push({ where: `blob ${sha.slice(0, 7)} (${[...paths][0]})`, label });
}
console.log('\n=== 全历史审计结论 ===');
console.log(found.length ? '命中 ' + found.length + ' 处：\n' + [...new Set(found.map(f => f.where + ' -> ' + f.label))].map(x => '  ⚠ ' + x).join('\n')
  : '提交元数据 + 全部历史文件版本：0 处敏感项');
fs.writeFileSync('D:/yue-pw/history-audit.json', JSON.stringify({
  at: new Date().toISOString(), commits: commits.length, blobs: blobs.size,
  rules: Object.keys(PATTERNS), hits: found
}, null, 2) + '\n');
