# 由月 Yue · 公网状态接口

本仓是「由月」项目对外的**机器可读状态接口**，不含源代码。六个代码仓保持私有，这里只发布元数据、决策记录、以及维护这套状态的全部脚本与运行留痕，供任何 AI / 审查方独立核对。

人类阅读版：<https://yuzuki-project.github.io/yue-public/>

## 先读哪个

| 文件 | 用途 |
| --- | --- |
| `AGENTS.md` | **AI 入口**：读取顺序、字段语义、误判防护 |
| `project.json` | 项目定位、原则、模块状态、仓库清单、`readThisFirst` 机器口径 |
| `status.json` | 六仓实时元数据（SHA、文件数、提交时间、同步状态、心跳） |
| `updates.json` | 按时间倒序的决策与验证记录，每条带 `evidence` 说明来源类型 |
| `index.html` | 上述数据的可视化呈现，无第三方运行依赖 |

## 数据从哪来

- 执行体：`tools/local-sync.mjs`（项目所有者本机**手动运行**，凭据不入库；本机当前没有计划任务或其它调度器会自动调用它——此前注册的计划任务已撤销）。GitHub Actions 版本见 `dev/workflows/`，待令牌补 `workflow` 作用域后可接管。
- 链路：**先拉线上 → 生成快照 → `tools/validate.mjs` 验收 → 通过才提交**。验收不过时一个字节都不改，线上保留上一次有效版本。
- 失败行为：**只有验收不通过**才写失败标记（`D:/yue-pw/sync-fail.flag`，退出码 1）；拉取线上失败只记 `sync.log` 并用本地文件继续生成；生成失败只记日志并退出 1，不写失败标记；无令牌退出 2；提交失败只记日志、不写失败标记。
- 内容边界：只有仓库名、SHA、文件数、时间、同步状态和已批准的叙述。**不含**密钥、令牌、内网/公网 IP、本机绝对路径、文件名清单、提交说明、私人会话。
- 变化才提交；无变化时**不按固定周期提交**——只有线上 `status.json` 的 `generatedAt` 距今超过 20 小时才补一次心跳提交（不是每 20 小时整点必交）。因此 `generatedAt` 只表示上一次成功发布时间，可用于判断发布链路距今多久没有成功发布，不能推断同步器是否在运行。

## 读取地址（按可信顺序）

1. `https://raw.githubusercontent.com/Yuzuki-Project/yue-public/main/<文件>` —— 权威，始终等于当前 main。
2. `https://yuzuki-project.github.io/yue-public/<文件>` —— Pages，推送后约 1 分钟生效。
3. `https://cdn.jsdelivr.net/gh/Yuzuki-Project/yue-public@main/<文件>` —— **可能缓存旧版约 24 小时**；需精确内容改用 `@<commitSHA>`。

实测记录见 `project.json` 的 `readThisFirst.independentVerification`：raw 与 Pages 返回当前 main 内容，jsDelivr `@main` 曾返回旧版本。

## 目录

- `tools/`：生成器、验收器、本机同步器、App JWT、历史一次性脚本。
- `dev/`：本次搭建过程的探针与修复脚本，按文件名即可看出各自验证过什么。
- `dev/workflows/`：两个 Actions 工作流原文（尚未放入 `.github/workflows/`，原因见 `updates.json`）。
- `notes/handoff-log.md`：交接台账，记录后台/中转站实际发出过什么、我方处置与遗留风险。
- `logs/sync.log`：同步器运行留痕。

## 审查纪律

1. `modules[].statusType` 未标 `verified` 的能力一律按未验证处理，不得描述为已完成。
2. 外部测试记录 ≠ 审查方独立复验：请自行取正文并比对 `generatedAt` 与 commit SHA。
3. 六个代码仓匿名 404 是**预期行为**。要看代码请申请单仓只读权限，不要要求把仓库转公开。
4. 不得索取或记录任何令牌、密钥、内部路径、私人会话内容。
5. 本接口可发现 ≠ 已审核：这里给的是「改了什么」的指针，代码质量仍需按权限单独审查。
