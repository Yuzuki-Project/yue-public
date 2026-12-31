// 远端回读全仓，逐个 blob 扫凭据；同时输出目录清单，供 README 引用。
import fs from 'node:fs';
const T = fs.readFileSync('D:/yue-pw/.yz-token', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T, Accept: 'application/vnd.github+json', 'User-Agent': 'yz-audit' };
const API = 'https://api.github.com/repos/Yuzuki-Project/yue-public';

const tree = (await (await fetch(API + '/git/trees/main?recursive=1', { headers: H })).json()).tree
  .filter(t => t.type === 'blob');
const head = (await (await fetch(API + '/commits/main', { headers: H })).json()).sha;
console.log('HEAD =', head.slice(0, 7), ' 文件数 =', tree.length, '\n');

const PAT = /ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|Bearer\s+[A-Za-z0-9_\-]{30,}/;
const IP = /\b(?:\d{1,3}\.){3}\d{1,3}\b/;
const bad = [];
const rows = [];
for (const t of tree) {
  const c = await (await fetch(`${API}/git/blobs/${t.sha}`, { headers: { ...H, Accept: 'application/vnd.github.raw+json' } })).text();
  const flags = [];
  if (PAT.test(c)) flags.push('凭据');
  if (IP.test(c)) flags.push('IP');
  if (/[sharecode已脱敏]/.test(c)) flags.push('sharecode');
  if (/[A-Za-z]:[\\/]{1,2}Users/i.test(c)) flags.push('用户目录');
  rows.push(`${t.path.padEnd(38)} ${String(t.size).padStart(7)} B  ${flags.length ? '⚠ ' + flags.join(',') : '✓'}`);
  if (flags.length) bad.push({ path: t.path, flags, sample: c.match(PAT)?.[0]?.slice(0, 24) || c.match(IP)?.[0] || '[sharecode已脱敏]' });
}
console.log(rows.join('\n'));
console.log('\n=== 结论 ===');
if (!bad.length) console.log('远端全仓 0 处凭据/IP/sharecode/用户目录泄露');
else bad.forEach(b => console.log('泄露：', b.path, b.flags, b.sample));
