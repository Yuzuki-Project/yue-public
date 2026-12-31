const T = process.env.SYNC_TOKEN;
const H = { Authorization: 'Bearer ' + T, Accept: 'application/vnd.github+json', 'User-Agent': 'p', 'Content-Type': 'application/json' };
const g = async (p, o = {}) => {
  const r = await fetch('https://api.github.com' + p, { ...o, headers: H, body: o.body ? JSON.stringify(o.body) : undefined });
  const t = await r.text();
  return { s: r.status, t: t.slice(0, 200) };
};
const c = await g('/repos/Yuzuki-Project/yue-public/git/commits/main');
console.log('commit:', c.s, JSON.parse(c.t).tree?.sha?.slice(0, 10));
const treeSha = JSON.parse(c.t).tree.sha;
const b = await g('/repos/Yuzuki-Project/yue-public/git/blobs', { method: 'POST', body: { content: Buffer.from('probe').toString('base64'), encoding: 'base64' } });
console.log('blob:', b.s, JSON.parse(b.t).sha?.slice(0, 10));
const blobSha = JSON.parse(b.t).sha;
console.log('tree 带 base_tree:', JSON.stringify(await g('/repos/Yuzuki-Project/yue-public/git/trees', { method: 'POST', body: { base_tree: treeSha, tree: [{ path: 'probe.txt', mode: '100644', type: 'blob', sha: blobSha }] } })));
console.log('tree 不带 base_tree:', JSON.stringify(await g('/repos/Yuzuki-Project/yue-public/git/trees', { method: 'POST', body: { tree: [{ path: 'probe.txt', mode: '100644', type: 'blob', sha: blobSha }] } })));