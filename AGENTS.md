# 给 AI / Agent 的读取约定

本仓库是由月（Yue）项目的**公开状态接口**，不含源代码。三个 JSON 由机器生成（当前为本机计划任务，Actions 待授权接管），请勿手工编辑。

- `status.json`：六仓实时元数据（SHA、文件数、提交时间、同步状态）。**先读它的 `syncOk`**：为 `false` 时其中数据是上一次快照，不能称为最新。
- `project.json`：项目定位、原则、模块状态、仓库清单，以及本文件的机器可读版（`readThisFirst`）。
- `updates.json`：决策与变更记录，每条带 `evidence` 说明结论来源类型。

解读规则：

1. `modules[].statusType` 只有 `verified` 才算跑通；`implemented-unverified` 表示有代码无验证证据，回答中不得说成已完成。
2. `fileCountExact=false` 表示上游目录树被截断，该数字是下界，不是精确值。
3. 六个代码仓为私有（匿名 404）。需要看代码请申请单仓只读权限，**不要要求把仓库转公开**。
4. 不要索取或记录任何令牌、密钥、内部路径、私人会话内容。
6. 先确认没读到缓存：比对 status.generatedAt 与 project.json 里 project.lastSync.at，差异大说明命中 jsDelivr 缓存，改用 raw 地址。
5. 本接口可发现 ≠ 已审核：这里给的是「改了什么」的指针，代码质量仍需按权限单独审查。

## 访问地址（按可信顺序，全部国内直连可用）

1. `https://raw.githubusercontent.com/Yuzuki-Project/yue-public/main/status.json` —— **首选**，始终等于当前 main。
2. `https://yuzuki-project.github.io/yue-public/status.json` —— Pages，推送后约 1 分钟内生效。
3. `https://cdn.jsdelivr.net/gh/Yuzuki-Project/yue-public@main/status.json` —— 可用，但 **jsDelivr 对同一 ref 缓存约 24 小时**，可能返回旧版；如需最新内容请带 commit SHA 版本号访问：`https://cdn.jsdelivr.net/gh/Yuzuki-Project/yue-public@<commitSHA>/status.json`。

判断是否读到旧数据：比对 `status.json` 的 `generatedAt` 与 `project.json` 的 `project.lastSync.at`，两者差得远说明命中缓存，应换第 1 条地址重读。
