import fs from 'node:fs';
const R = 'D:/yue-pw/yue-public-workspace/';
const P = JSON.parse(fs.readFileSync(R + 'project.json', 'utf8'));
P.readThisFirst.what = '本文件与 status.json、updates.json 由机器生成（当前执行体：项目所有者本机的计划任务；GitHub Actions 待授权后接管），是「由月 Yue」项目对外唯一权威状态接口。';
P.readThisFirst.howToJudge.push('读到多份不同内容时以 raw.githubusercontent.com 为准：jsDelivr 对同一 ref 缓存约 24 小时，可能返回旧版本，不能据此判定项目状态过期。');
P.readThisFirst.endpoints = {
  status: 'status.json', overview: 'project.json', changelog: 'updates.json', agents: 'AGENTS.md',
  primary: 'https://raw.githubusercontent.com/Yuzuki-Project/yue-public/main/{file}',
  pages: 'https://yuzuki-project.github.io/yue-public/{file}',
  mirrorCached: 'https://cdn.jsdelivr.net/gh/Yuzuki-Project/yue-public@main/{file}',
  mirrorExact: 'https://cdn.jsdelivr.net/gh/Yuzuki-Project/yue-public@{commitSHA}/{file}',
  api: 'https://api.github.com/repos/Yuzuki-Project/yue-public/contents/{file}'
};
P.readThisFirst.freshness = '六仓状态有变化时立即提交；无变化时最长 20 小时提交一次心跳。因此 status.generatedAt 停滞超过 20 小时即说明同步器未在运行（而不是项目没变化），应视为同步故障，不要当作“近期无更新”。';
fs.writeFileSync(R + 'project.json', JSON.stringify(P, null, 2) + '\n');
console.log('project.json 已更新', fs.statSync(R + 'project.json').size, 'B');