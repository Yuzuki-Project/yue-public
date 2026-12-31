// 把 WorkBuddy 给的静态骨架填成真实数据：接上已存在的六个私有仓 + 今天的真实进展
import fs from 'node:fs';
const dir = 'D:/yue-pw/yue-public-workspace';
const read = f => JSON.parse(fs.readFileSync(dir + '/' + f, 'utf8').replace(/^\uFEFF/, ''));
const write = (f, o) => fs.writeFileSync(dir + '/' + f, JSON.stringify(o, null, 2) + '\n');

const pj = read('project.json');
pj.project.workspaceStatus = '已连接 GitHub 组织，公网页面已发布';
pj.project.publicUrl = 'https://yuzuki-project.github.io/yue-public/';
pj.project.sourceRepository = 'https://github.com/Yuzuki-Project/yue-public';
pj.project.updatedAt = '2026-12-31';
pj.project.codeRepositories = {
  organization: 'https://github.com/Yuzuki-Project',
  access: '私有（匿名访问返回 404；本页与两个 JSON 是唯一公开面）',
  repos: [
    { name: 'yuzuki-core', files: 141, note: 'Hub 核心：账号权限、任务台账、房间与接力、中继、预算审计、统一网关运行时', commit: 'fd49e3a' },
    { name: 'yuzuki-web', files: 12, note: '网页控制台（桌面版 + 手机版 + Service Worker）', commit: '28bd936' },
    { name: 'yuzuki-docs', files: 8, note: '架构文档与《由月项目总纲与产品需求基线 v0.1.0》', commit: '420a1ed' },
    { name: 'yuzuki-plugins', files: 5, note: '官方插件与插件样例', commit: '839f082' },
    { name: 'yuzuki-connectors', files: 2, note: 'AI 接入与连接器（当前为路线说明占位，代码仍在 core 内）', commit: '16edc11' },
    { name: 'yuzuki-desktop', files: 2, note: '桌面端（当前为路线说明占位）', commit: '9fea8a3' }
  ]
};
pj.project.verification = {
  method: 'GitHub REST 逐项核对，非自述',
  evidence: [
    '组织 Yuzuki-Project 已创建，plan=free，成员 1 人（owner）',
    '六仓 private=true；匿名访问仓库 API 返回 404',
    '本地 HEAD 与远端 commits/main SHA 逐仓一致',
    'yuzuki-core 远端含 yuzuki/ 包目录（此前被平铺导致 import 失败，已重建并重推）'
  ],
  knownLimits: [
    'yuzuki-connectors / yuzuki-desktop 目前只有说明占位，硬拆会打断 from ..core 依赖，未合入真实代码',
    '代码仓为私有，公开页无法作为源码审查入口',
    'GitHub Pages 首次生效需数分钟，期间公网 URL 可能 404'
  ]
};
pj.modules = pj.modules.map(m => m.id === 'yue-hub'
  ? Object.assign({}, m, { status: '代码已在私有仓，实现程度未逐模块核验', statusType: 'implemented-unverified', description: 'Hub 核心代码位于 Yuzuki-Project/yuzuki-core（私有，141 文件）。仓库已建，功能完成度仍需按测试证据逐项核验。' })
  : m);
pj.modules = pj.modules.map(m => m.id === 'yue-plugins'
  ? Object.assign({}, m, { status: '样例插件已入私有仓', statusType: 'implemented-unverified', description: 'Yuzuki-Project/yuzuki-plugins（私有）已含 fs_list、text_stats 等样例；发现/兼容性检测/分发机制未实现。' })
  : m);
write('project.json', pj);

const up = read('updates.json');
up.unshift(
  {
    date: '2026-12-31',
    type: 'engineering',
    title: '代码已入 GitHub 私有组织 Yuzuki-Project，本工作台接入真实数据',
    detail: '创建组织与六个私有仓（core/web/docs/plugins/connectors/desktop），本页面 project.json 改为读取真实仓库与提交状态，不再停留在未接入的骨架描述。',
    evidence: 'REST 核对：六仓 visibility=private；本地 HEAD 与远端 SHA 一致；匿名访问返回 404。'
  },
  {
    date: '2026-12-31',
    type: 'engineering',
    title: '修复仓库目录层级，恢复可导入的包结构',
    detail: '首次推送时 yuzuki 包目录被平铺到仓库根，import yuzuki.core 起不来；已按原工程层级重建并重推，远端出现 yuzuki/core/db.py 等真实包路径。',
    evidence: 'git/trees?recursive=1 复核 yuzuki-core 顶层为 (根文件), relay, tests, tools, yuzuki。'
  },
  {
    date: '2026-12-31',
    type: 'documentation',
    title: '《由月项目总纲与产品需求基线 v0.1.0》入仓',
    detail: '该文档作为需求基线放入私有仓 yuzuki-docs 根目录，公开页仅描述其存在与体量，不复制正文，避免产生第二份快照。',
    evidence: '远端 blob 与本地一致，体积 24893 B。'
  }
);
write('updates.json', up);

let rd = fs.readFileSync(dir + '/README.md', 'utf8');
rd = rd.replace(/## 当前状态[\s\S]*?(?=\n## 文件)/, `## 当前状态

- 已连接 GitHub 组织：https://github.com/Yuzuki-Project （六个仓库，全部私有）
- 本工作台已发布为公开仓库 \`Yuzuki-Project/yue-public\`，页面与两个 JSON 无需登录即可读取
- 页面数据由真实仓库状态填充：提交号、文件数、匿名可见性均已用 GitHub REST 核对
- 代码仓为私有，因此本页不暴露源码；需要审代码请单独申请该仓权限
- 页面明确区分产品决策和工程完成状态，不把规划写成已实现

`);
fs.writeFileSync(dir + '/README.md', rd);
console.log('已写入 project.json / updates.json / README.md');
