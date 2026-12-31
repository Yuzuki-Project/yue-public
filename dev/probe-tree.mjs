const T = process.env.SYNC_TOKEN;
const H = { Authorization: 'Bearer ' + T, Accept: 'application/vnd.github+json', 'User-Agent': 'p', 'Content-Type': 'application/json' };
const g = async (p, o = {}) => {
  const r = await fetch('https://api.github.com' + p, { ...o, headers: H, body: o.body ? JSON.stringify(o.body) : undefined });
  const t = await r.text();
  return { s: r.status, t };
};
const ref = await g('/repos/Yuzuki-Project/yue-public/git/ref/heads/main');
const sha = JSON.parse(ref.t).object.sha;
console.log('ref', ref.s, sha);
const c = await g('/repos/Yuzuki-Project/yue-public/git/commits/' + sha);
console.log('commit', c.s);
const treeSha = JSON.parse(c.t).tree.sha;
console.log('tree', treeSha);
const b = await g('/repos/Yuzuki-Project/yue-public/git/blobs', { method: 'POST', body: { content: Buffer.from('probe2').toString('base64'), encoding: 'base64' } });
const bs = JSON.parse(b.t).sha;
console.log('blob', b.s, bs);
const t1 = await g('/repos/Yuzuki-Project/yue-public/git/trees', { method: 'POST', body: { base_tree: treeSha, tree: [{ path: 'probe.txt', mode: '100644', type: 'blob', sha: bs }] } });
console.log('tree create ->', t1.s, t1.t.slice(0, 300));