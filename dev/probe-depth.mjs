const T = process.env.SYNC_TOKEN;
const H = { Authorization: 'Bearer ' + T, Accept: 'application/vnd.github+json', 'User-Agent': 'p', 'Content-Type': 'application/json' };
const g = async (p, o = {}) => { const r = await fetch('https://api.github.com' + p, { ...o, headers: H, body: o.body ? JSON.stringify(o.body) : undefined }); const t = await r.text(); return { s: r.status, t }; };
const P = '/repos/Yuzuki-Project/yue-public';
const ref = JSON.parse((await g(P + '/git/ref/heads/main')).t).object.sha;
const base = JSON.parse((await g(P + '/git/commits/' + ref)).t).tree.sha;
const bs = JSON.parse((await g(P + '/git/blobs', { method: 'POST', body: { content: Buffer.from('nested-test').toString('base64'), encoding: 'base64' } })).t).sha;
for (const path of ['probe3.txt', 'tools/probe.txt', '.github/workflows/probe.txt', 'tools/a/b/probe.txt']) {
  const x = await g(P + '/git/trees', { method: 'POST', body: { base_tree: base, tree: [{ path, mode: '100644', type: 'blob', sha: bs }] } });
  console.log(path.padEnd(30), x.s, x.s === 201 ? 'OK' : x.t.slice(0, 120));
}