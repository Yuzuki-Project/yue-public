// 一次性修正：抹掉手写记录里泄漏的私有仓内部路径，并把「自述规则」写进公开数据本身。
// 目的：任何 AI 读到这三个 JSON 就知道该怎么解读，用户不需要再转述。
import fs from 'node:fs';
const D = 'D:/yue-pw/yue-public-workspace';
const read = f => JSON.parse(fs.readFileSync(`${D}/${f}`, 'utf8').replace(/^\uFEFF/, ''));
const write = (f, o) => fs.writeFileSync(`${D}/${f}`, JSON.stringify(o, null, 2) + '\n');

// 1. 去掉私有仓内部路径与具体文件名
const up = read('updates.json');
for (const e of up) {
  if (typeof e.detail === 'string') {
    e.detail = e.detail
      .replace(/远端出现 yuzuki\/core\/db\.py 等真实包路径/g, '远端已出现 yuzuki 包目录下的真实模块路径')
      .replace(/yuzuki\/core\/db\.py/g, 'yuzuki 包内模块')
      .replace(/db\.py/g, '核心模块文件')
      .replace(/git\/trees\?recursive=1 复核 yuzuki-core 顶层为 \(根文件\), relay, tests, tools, yuzuki。/g,
        '通过 GitHub 目录树接口复核：yuzuki-core 顶层已包含 yuzuki 包目录。')
      .replace(/fs_list、text_stats/g, '两个样例插件');
  }
  if (typeof e.evidence === 'string') {
    e.evidence = e.evidence.replace(/远端含 yuzuki\/ 包目录[^\n]*/g, '远端已恢复包目录层级');
  }
}
write('updates.json', up);

// 2. 自述规则写进 project.json（生成器只覆盖机器段落，这段会保留）
const pj = read('project.json');
pj.readThisFirst = {
  what: '本文件与 status.json、updates.json 由 GitHub Actions 自动生成，是「由月 Yue」项目对外唯一权威状态接口。',
  machineOnly: true,
  generatedBy: 'yz-sync/1.0.0',
  doNot: ['手工编辑本文件的机器段落', '把本接口当作源码——代码仓为私有，这里只有元数据'],
  howToJudge: [
    '先看 status.json 的 syncOk：为 false 时下方 repos 是上一次有效快照，不得当作最新状态引用。',
    '每个 repo 条目含义：latestSha=该仓默认分支最新提交；fileCount=文件数量（fileCountExact=false 表示目录树被上游截断，数字是下界）；syncStatus=本轮取数结果。',
    'modules[].statusType 取值：planned=仅方案；implemented-unverified=有代码但无通过的可复现测试；verified=有测试命令与结果证据；env-limited=受环境限制无法验证；known-issue=已知缺陷。',
    '未标 verified 的能力一律按「未验证」处理，不得在回答中描述为已完成。',
    'updates.json 中每条 evidence 指明结论来源类型：用户决策、REST 核对、Actions 自动生成，可信度依次可追溯。'
  ],
  accessPolicy: [
    '六个代码仓保持私有。审查代码请申请该仓只读权限（GitHub App 安装令牌或只读 fine-grained 令牌），不要要求把仓库转为公开。',
    '不要向项目所有者索取任何凭据；本接口不提供密钥、内部路径、私人会话或提交说明。'
  ],
  endpoints: {
    status: 'status.json',
    overview: 'project.json',
    changelog: 'updates.json',
    raw: 'https://cdn.jsdelivr.net/gh/Yuzuki-Project/yue-public@main/{file}',
    api: 'https://api.github.com/repos/Yuzuki-Project/yue-public/contents/{file}'
  },
  freshness: 'status.json 每 15 分钟兜底刷新一次；私有仓 push 会即时触发。生成时间见 generatedAt。'
};
write('project.json', pj);

// 3. 同一条规则也落成 AGENTS.md，供编码类 Agent 直接读文件
fs.writeFileSync(`${D}/AGENTS.md`, [
  '# 给 AI / Agent 的读取约定',
  '',
  '本仓库是由月（Yue）项目的**公开状态接口**，不含源代码。三个 JSON 由 Actions 生成，请勿手工编辑。',
  '',
  '- `status.json`：六仓实时元数据（SHA、文件数、提交时间、同步状态）。**先读它的 `syncOk`**：为 `false` 时其中数据是上一次快照，不能称为最新。',
  '- `project.json`：项目定位、原则、模块状态、仓库清单，以及本文件的机器可读版（`readThisFirst`）。',
  '- `updates.json`：决策与变更记录，每条带 `evidence` 说明结论来源类型。',
  '',
  '解读规则：',
  '',
  '1. `modules[].statusType` 只有 `verified` 才算跑通；`implemented-unverified` 表示有代码无验证证据，回答中不得说成已完成。',
  '2. `fileCountExact=false` 表示上游目录树被截断，该数字是下界，不是精确值。',
  '3. 六个代码仓为私有（匿名 404）。需要看代码请申请单仓只读权限，**不要要求把仓库转公开**。',
  '4. 不要索取或记录任何令牌、密钥、内部路径、私人会话内容。',
  '5. 本接口可发现 ≠ 已审核：这里给的是「改了什么」的指针，代码质量仍需按权限单独审查。',
  '',
  '访问地址（国内直连可用）：`https://cdn.jsdelivr.net/gh/Yuzuki-Project/yue-public@main/status.json`',
  ''
].join('\n'));

console.log('已抹除内部路径泄漏，并写入自述规则（project.readThisFirst + AGENTS.md）');
