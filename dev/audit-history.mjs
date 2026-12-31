// 全历史审计：不只查当前工作目录，逐提交查提交元数据与每个版本的文件内容
import fs from 'node:fs';
const T = fs.readFileSync('D:/yue-pw/.yz-token', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T, Accept: 'application/vnd.github+json', 'User-Agent': 'yz-audit-history' };
const API = 'https://api.github.com/repos/Yuzuki-Project/yue-public';
const PATTERNS = {
  '个人邮箱': /[个人账号名已清除]|[A-Za-z0-9._%+\-]+@(?!(?:[\w\-]+\.)*noreply\.github\.com)[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/,
  'GitHub令牌': /gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/,
  '私钥块': /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  '权限范围字样': /\badmin:[a-z_]+/,
  '内网或本机路径': /[A-Za-z]:[\\/]{1,2}Users[\\/]|192\.168\.\d+\.\d+|\/home\/[a-z]{3,}\//
};
const r2 = { ...H, Accept: 'application/vnd.github.raw+json' };

let commits = [], page = 1;
while (page <= 10) {
  const b = await (await fetch(`${API}/commits?per_page=100&page=${page}`, { headers: H })).json();
  if (!Array.isArray(b) || !b.length) break;
  commits.push(...b);
  if (b.length < 100) break;
  page++;
}
console.log('提交总数 =', commits.length);
const found = [];
const blobs = new Set();
for (const c of commits) {
  const j = await (await fetch(`${API}/git/commits/${c.sha}`, { headers: H })).json();
  for (const [label, re] of Object.entries(PATTERNS)) {
    if (re.test(JSON.stringify(j.author) + JSON.stringify(j.committer))) found.push({ where: `提交 ${c.sha.slice(0, 7)} 元数据`, label });
    if (re.test(j.message || '')) found.push({ where: `提交 ${c.sha.slice(0, 7)} 说明`, label });
  }
  const tr = await (await fetch(`${API}/git/trees/${j.tree.sha}?recursive=1`, { headers: H })).json();
  (tr.tree || []).filter(t => t.type === 'blob').forEach(t => blobs.add(t.sha));
}
console.log('历史去重 blob =', blobs.size, '，逐个扫描内容...');
for (const sha of blobs) {
  const r = await fetch(`${API}/git/blobs/${sha}`, { headers: r2 });
  if (!r.ok) { found.push({ where: `blob ${sha.slice(0, 7)}`, label: '取不到(' + r.status + ')' }); continue; }
  const txt = Buffer.from(await r.arrayBuffer()).toString('utf8');
  for (const [label, re] of Object.entries(PATTERNS)) if (re.test(txt)) found.push({ where: `blob ${sha.slice(0, 7)}`, label });
}
console.log('\n=== 全历史审计结论 ===');
console.log(found.length ? '命中 ' + found.length + ' 处：\n' + found.map(f => '  ⚠ ' + f.where + ' -> ' + f.label).join('\n')
  : '提交元数据 + 全部历史文件版本：0 处敏感项');
fs.writeFileSync('D:/yue-pw/history-audit.json', JSON.stringify({
  at: new Date().toISOString(), commits: commits.length, blobs: blobs.size, patterns: Object.keys(PATTERNS), hits: found
}, null, 2) + '\n');
