// 通过 GitHub REST 提交整棵树，绕开本机不稳定的 git 传输层。
// 只提交公开仓；文件清单是显式白名单，不会把 build/ 或临时文件带上去。
import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'D:/yue-pw/yue-public-workspace';
const ORG = 'Yuzuki-Project', REPO = 'yue-public';
const TOKEN = process.env.SYNC_TOKEN;
if (!TOKEN) { console.error('需要 SYNC_TOKEN'); process.exit(1); }

const FILES = [
  '.gitignore', 'README.md', 'AGENTS.md', 'index.html', 'robots.txt', 'vercel.json',
  'project.json', 'updates.json', 'status.json',
  'tools/sync-status.mjs', 'tools/validate.mjs', 'tools/app-jwt.mjs',
  'tools/selfdescribe.mjs', 'tools/push_api.mjs'
];
// 这两个只能走 Contents API
const WORKFLOWS = ['.github/workflows/sync-status.yml', '.github/workflows/notify-upstream.yml'];

const H = {
  Authorization: 'Bearer ' + TOKEN,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'yz-sync',
  'Content-Type': 'application/json'
};
async function gh(p, init = {}) {
  const r = await fetch('https://api.github.com' + p, {
    ...init, headers: H, body: init.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(40000)
  });
  const txt = await r.text();
  if (!r.ok) throw new Error(`${init.method || 'GET'} ${p} -> ${r.status} ${txt.slice(0, 180)}`);
  return txt ? JSON.parse(txt) : null;
}

const ref = await gh(`/repos/${ORG}/${REPO}/git/ref/heads/main`);
const oldCommit = ref.object.sha;
// base_tree 必须是 tree 的 SHA，不是 commit 的 SHA
const commitObj = await gh(`/repos/${ORG}/${REPO}/git/commits/${oldCommit}`);
const baseTree = commitObj.tree.sha;
console.log('当前远端 main =', oldCommit.slice(0, 7), ' tree =', baseTree.slice(0, 7));

const tree = [];
for (const f of FILES) {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) { console.log('  跳过（本地没有）', f); continue; }
  const blob = await gh(`/repos/${ORG}/${REPO}/git/blobs`, {
    method: 'POST', body: { content: fs.readFileSync(p).toString('base64'), encoding: 'base64' }
  });
  tree.push({ path: f, mode: '100644', type: 'blob', sha: blob.sha });
  console.log('  blob', f, blob.sha.slice(0, 7));
}

const nt = await gh(`/repos/${ORG}/${REPO}/git/trees`, {
  method: 'POST', body: { base_tree: baseTree, tree }
});
const nc = await gh(`/repos/${ORG}/${REPO}/git/commits`, {
  method: 'POST',
  body: {
    message: 'feat: 六仓状态自动同步（生成器 + 验收器 + 自述规则；修复内部路径泄漏与过期文案）',
    parents: [oldCommit], tree: nt.sha,
    // 公开仓不写个人邮箱：默认用 GitHub noreply，需要署名时由环境变量注入
    author: {
      name: process.env.COMMIT_NAME || 'yue-sync',
      email: process.env.COMMIT_EMAIL || 'yue-sync@users.noreply.github.com',
      date: new Date().toISOString()
    }
  }
});
let head = (await gh(`/repos/${ORG}/${REPO}/git/refs/heads/main`, {
  method: 'PATCH', body: { sha: nc.sha, force: false }
})).object.sha;
console.log('已提交数据与工具', nc.sha.slice(0, 7));

// 工作流文件不能用 Trees API（GitHub 会拒绝 .github/workflows 路径），必须走 Contents API
for (const f of WORKFLOWS) {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) { console.log('  跳过工作流', f); continue; }
  const r = await gh(`/repos/${ORG}/${REPO}/contents/${f}`, {
    method: 'PUT',
    body: {
      message: `ci: ${path.basename(f)}`,
      content: fs.readFileSync(p).toString('base64'),
      branch: 'main'
    }
  });
  head = r.commit.sha;
  console.log('  工作流已提交', f, r.commit.sha.slice(0, 7));
}
console.log('最终 HEAD', head.slice(0, 7));
