# 给 AI / Agent 的读取约定

本仓库是由月（Yue）项目的**公开状态接口**，不含源代码。三个 JSON 由机器生成（`tools/local-sync.mjs`，由项目所有者在本机手动运行；本机当前没有定时任务，Actions 待授权接管），请勿手工编辑。

- `status.json`：六仓实时元数据（SHA、文件数、提交时间、同步状态）。**先读它的 `syncOk`**：为 `false` 时其中数据是上一次快照，不能称为最新。
- `project.json`：项目定位、原则、模块状态、仓库清单，以及本文件的机器可读版（`readThisFirst`）。
- `updates.json`：决策与变更记录，每条带 `evidence` 说明结论来源类型。

解读规则：

1. `modules[].statusType` 只有 `verified` 才算跑通；`implemented-unverified` 表示有代码无验证证据，回答中不得说成已完成。
2. `fileCountExact=false` 表示上游目录树被截断，该数字是下界，不是精确值。
3. 六个代码仓为私有（匿名 404）。需要看代码请申请单仓只读权限，**不要要求把仓库转公开**。
4. 不要索取或记录任何令牌、密钥、内部路径、私人会话内容。
6. 先确认没读到缓存：raw 与 Pages 始终等于当前 main；jsDelivr 的 `@main` 缓存约 24 小时，同一文件可能返回旧版（实测差 4.9KB），需要精确内容就改用 `@{commitSHA}`。
7. `generatedAt` 停滞超过 20 小时只表示「这段时间没有成功发布新快照」，即状态未知；不能据此断言同步器未运行、运行失败或项目停滞——失败明细不在公开接口内。
5. 本接口可发现 ≠ 已审核：这里给的是「改了什么」的指针，代码质量仍需按权限单独审查。

## 访问地址（按可信顺序，全部国内直连可用）

1. `https://raw.githubusercontent.com/Yuzuki-Project/yue-public/main/status.json` —— **首选**，始终等于当前 main。
2. `https://yuzuki-project.github.io/yue-public/status.json` —— Pages，推送后约 1 分钟内生效。
3. `https://cdn.jsdelivr.net/gh/Yuzuki-Project/yue-public@main/status.json` —— 可用，但 **jsDelivr 对同一 ref 缓存约 24 小时**，可能返回旧版；如需最新内容请带 commit SHA 版本号访问：`https://cdn.jsdelivr.net/gh/Yuzuki-Project/yue-public@<commitSHA>/status.json`。

判断是否读到旧数据：比对 `status.json` 的 `generatedAt` 与 `project.json` 的 `project.lastSync.at`，两者差得远说明命中缓存，应换第 1 条地址重读。

## 已完成的独立可读性验证

2026-12-31 由一个不经本机、不用代理的外部数据中心网络实测：`raw` 200/11171B、`Pages` 200/11171B、`api.github.com` 匿名 200（仓库确为公开），`jsDelivr @main` 200/6298B（缓存旧版）、`jsDelivr @commitSHA` 200/11171B。逐条数据见 `project.json` 的 `readThisFirst.independentVerification`。

**这条验证的边界**：它只证明发布链路和仓库权限正常，不证明任何特定审查方能读到。审查方于同日再次尝试 raw 地址仍未取得内容，故 `verificationStatus` 记为 `partial`，独立复验未完成。在审查方自己取到正文前，不要把「外部已可读并核验」当成已成立的事实。

## 补丁交付约定（任何 AI 提交改动必须带全这 8 项）

目标仓库 / 目标 HEAD / 修改文件 / 修改原因 / 完整 Diff / 本地测试结果 / 安全扫描结果 / 回滚方式。

- 任一测试退出码非 0：不得推送，先报告失败原文。
- 没有真实执行过的测试：必须标 `NOT RUN`，禁止标通过；标通过要附命令与退出码。
- 补丁以最小 Diff 交付，不整包重传；`目标 HEAD` 必须是提交时的远端真实 HEAD。
- 公开内容一律走 `tools/validate.mjs`：该脚本扫描**全仓文本文件**，不是只查三个 JSON。

## 历史身份重写（2026-12-31）

为清除个人标识，历史做过两轮重写：第一轮替换提交身份里的邮箱，第二轮清除历史文件版本与提交说明中的个人标识、分享码字面量与权限范围字样。两轮都只改身份与个别内容，**提交数量、顺序、父子关系、说明结构、日期、各版本文件树全部保留**，仅因父哈希变化而重算所有 commit SHA。逐提交旧→新 SHA 映射见 `dev/history-rewrite-map.json`；被引用过的旧 SHA 已不可达，一律以该表换算，不得据「旧 SHA 返回 404」判定内容被删除。重写后由 `dev/audit-history.mjs` 对**全历史**（每个提交元数据 + 每个去重 blob 内容）复扫，结果记录在同表的 `postRewriteAudit`。

## Patch Submission & Release Gate（补丁交付与发布闸门 · 所有接入由月的 AI 必须遵守）

每个补丁必须提交以下八项，缺一不可：

1. **目标仓库**
2. **目标 HEAD**
3. **修改文件清单**
4. **修改原因**
5. **完整 Diff**
6. **实际测试结果及执行命令**
7. **安全扫描范围与结果**
8. **回滚方式**

强制纪律：

- **目标 HEAD 不一致，停止应用补丁。**
- **测试退出码非 0，禁止推送。**
- **没有实际运行的测试必须标注 `NOT RUN`。**
- **不得将推测、静态阅读或模拟结果冒充实测。**
- **安全扫描规则缺失、加载失败或扫描不完整，禁止标记验收通过。**
- **未经明确授权，不允许重写 Git 历史或强制推送。**
- **推送后记录新 HEAD，并重新生成远端快照。**

补充说明（便于执行，不改变上述规则）：

- 「安全扫描范围」必须写明扫描了哪些文件集合。本仓口径：公开仓**全部文本文件**递归扫描（非抽样、非只查 JSON），凭据类规则见 `tools/validate.mjs`；历史维度规则由仓外规则文件提供，实际参与审计的规则清单会随结果一起输出。
- 「实际测试结果」需附命令与退出码。例：`node tools/validate.mjs . → 0`。
- 本机验收命令：`node tools/validate.mjs .`；全历史审计：`node dev/audit-history.mjs`。
