# 由月 · 后台记录台账

只记「后台/中转站那边实际发出来过什么」和我对应的处置，按时间倒序。不写推测，不写计划。

---

## 2026-12-31（第三轮·全量发布）

**所有者指令**：所有产生的文件全部发布到公开仓。

**处置**

- 发布 31 个文件、约 117 KB，目录分布：根 9 / `dev` 14 / `tools` 6 / `logs` 1 / `notes` 1，HEAD `7cebd85`。
- 发布前先扫描本地每个文件：`_push1.mjs` 内嵌**明文令牌**、`_semfix.mjs` 含**读取方出口 IP**。两份入库时替换为占位符，未原样上传。
- 未上传：`.yz-token`（凭据本体）、`build/`（临时产物）、`.git/`。
- 发布后**从远端逐 blob 回读复检**（不信本地副本）：29→31 文件，命中 **0 处**凭据/IP/sharecode/用户目录。审计脚本本身也入仓（`dev/audit-remote.mjs`）。
- 两个 Actions 工作流进不了 `.github/workflows/`（令牌无 `workflow` 作用域，Trees 与 Contents 均实测拒绝），原文按 `dev/workflows/` 发布留证，内容与将来启用时完全一致。
- `tools/validate.mjs` 修了两条自己的规则：分享码规则原会拦英文单词本身，收紧为只拦 `sharecode=<值>`；白名单补上本仓自发布的公开产物名，否则 README 引用自己目录结构会被误判成内部路径泄露。改后验收 0 错误。
- `README.md` 重写为当前口径（含读取优先级），删掉已过期的「手工编辑 JSON」流程说明。

**需要所有者知道的一条**

- `notes/handoff-log.md`（本文件）已公开。它如实写着「一把带 [权限范围已脱敏] 的 classic 令牌曾暴露、尚未撤销」以及中转站写入口只凭分享码这件事。这等于把待办弱点公开挂了出来——虽然没写任何凭据值，但会提示攻击方向。你要是想撤掉这段，说一声我就从公开仓删掉或做脱敏版，本机保留全文。

---

## 2026-12-31（第二轮）

**后台发出（审查方 AI 第二轮回执）**

- 再次尝试读取 Raw 地址，仍无法通过其当前访问环境取得内容。
- 明确定性：「你提供的外部机房 200 响应是有效的外部测试记录，但不是我的独立复验。」
- 重申安全遗留项仍然有效：**撤销已暴露的 classic token、轮换 sharecode、检查上传日志**。
- 表态：后续以这套口径审查由月，不把未验证的事项标成已完成。

**我的处置**

- 接受定性，把公开数据里的复验状态**降级**：`readThisFirst.independentVerification.verificationStatus = partial`，新增 `whatThisProves` / `whatThisDoesNotProve` / `openAttempt` 三个字段，把「外部测试记录」和「审查方独立复验」显式分开。
- 撤掉一句我写过头的归因：原来写「读取方属于本地网络限制」，改成「连接层受限，具体原因未定」；`AGENTS.md` 同步加了一段「这条验证的边界」，并在 `howToJudge` 增加「外部测试记录 ≠ 你的独立复验」。
- 已上线：`AGENTS.md 5a74bd6` / `project.json 547e8ef` / `updates.json b863bc4`，上线前验收 **0 错误 0 提示**。
- 三项安全遗留我只记录、不代做：撤销 PAT 与轮换 sharecode 属你账号/你应用的控制权，检查上传日志需在中转站侧看。

**需要你知道的一处连带影响**

- 那把 classic token 目前是本机同步器唯一的凭据（`D:\yue-pw\.yz-token`）。你一撤销，`local-sync.mjs` 下一次运行就会 401 停摆，线上 `generatedAt` 从此停滞——按新口径这会被外部读成「状态未知」，而不是「同步失败原因」。所以顺序应是：**先建新令牌（只给 yue-public 写、六仓只读）→ 覆盖 `.yz-token` → 跑一次确认成功 → 再删旧的**。
- GitHub 没有删除个人 PAT 的 REST 接口，撤销只能在网页上做（Settings → Developer settings → Personal access tokens → tokens(classic) → Delete），我无法代你点。
- sharecode 轮换后，已发出去的邀请词/任务书链接会失效，需要重新发给每个已接入的 AI；`/gpt-upload` 若共用同一个码，轮换等于同时踢掉所有在途上传，建议错开或在应用里另发一次性码。

---

## 2026-12-31

**后台发出（中转站）**

- 页面：`AI 协作邀请模板（复制给任何 AI 用）`，路径 `/docs/ai-invite-template.md`，带 sharecode（值已在会话中，此处不重复抄录）。
- 邀请词正文要求新接入的 AI：先读两份文档（`/docs/ai-collab-task-board.md`、`/docs/relay-write-api-for-gpt.md?v=2`）→ 对齐基线（`/all` 头部 ZIP 的 SHA256）→ 在任务板认领「待认领」任务 → 交付方式二选一：有出站网络走 `GET /gpt-upload` 上传补丁，无网络则把 diff 分块贴在对话里由 duplex 捕获。
- 纪律条款原文：基线对齐前不写代码；不重建第二套系统；如实报告，不猜；中文沟通。
- 使用说明原文要点：每个**新开**的对话粘一次即可，已聊过的发链接刷新；若目标 AI 打不开链接，让它把报错原文发回来由所有者适配接口；认领声明与补丁链接经 duplex/会话自动汇总。
- 实测：该页在不用代理的外部数据中心网络匿名 GET 返回 **200 / 1437 B**，即 sharecode 就是唯一访问凭据，无需登录。

**后台发出（审查方 AI 的回执）**

- 确认公网同步的正式执行入口为 `tools/local-sync.mjs`，并复述架构：本机同步器为执行体、不依赖 Actions；六仓是数据来源、`yue-public` 是公开出口；先拉线上再生成、验收通过才提交；无变化不重复提交、最长 20 小时心跳；失败保留旧版并留日志与失败标记；不为启用 Actions 扩大令牌权限。
- 提出一处语义修正：`generatedAt` 超 20 小时的准确含义是「超过 20 小时没有**成功发布**的同步心跳」，不一定等于程序没运行，也可能是运行失败或网络中断，需结合运行日志与失败标记判断。
- 报告未完成的动作：其自身环境访问 raw / github.com / Pages 均未建立连接，明确说明这不是 404、也不算公网故障，因此**尚未独立复验成功**；并声明不会在用户的 Windows 机器上执行本地命令，审查时会把「用户提供的运行记录」与「自己独立取得的公网证据」分开。
- 结论性表态：这套同步方案作为由月当前的公网状态维护基线。

**我的处置**

1. 撤销我在本机注册的计划任务 `YuePublicStatusSync`，执行体交回你的程序；同步器脚本与令牌文件保留。
2. 采纳语义修正：改写 `project.json.readThisFirst.freshness`、追加 2 条 `howToJudge`、更新 `AGENTS.md` 第 6/7 条，明确「停滞 > 20h = 状态未知，不得推断同步器死活或项目停滞」，并注明失败明细不进公开接口。
3. 补做他缺的那一步（第三方网络实测，作为可复现证据写进 `readThisFirst.independentVerification`）：
   - `raw/.../main/project.json` → 200 / 11171 B（当前 main）
   - `yuzuki-project.github.io/yue-public/project.json` → 200 / 11171 B（约 2.3 s）
   - `api.github.com/repos/Yuzuki-Project/yue-public` → 200（匿名，确认仓库公开）
   - `cdn.jsdelivr.net/...@main/project.json` → 200 / **6298 B（缓存旧版）**
   - `cdn.jsdelivr.net/...@<commitSHA>/project.json` → 200 / 11171 B
   据此把 raw 定为权威读法、jsDelivr `@main` 标为可能过期的镜像。
4. 验收器在上线前拦下一次泄露：我写进去的云主机公网 IP 字面量（命中「公网 IPv4 字面量」规则），已摘除；改后 **0 错误 0 提示** 才提交。
5. 已上线 commit：`AGENTS.md 0532a0d` / `project.json 0339e29` / `updates.json 3017b72`；线上实测大小 AGENTS.md 2851 B、project.json 13478 B、updates.json 3648 B、status.json 3377 B。

**遗留与风险（如实记）**

- 审查方仍**没有**拿到那两个 JSON 的正文，公网侧可读已由第三方网络证明，但「读取方环境能否连通 GitHub」不是我能替他解决的，验收未闭环。
- sharecode 是中转站文档的唯一凭据，任何匿名网络可直读；若 `GET /gpt-upload` 同样只凭 sharecode 授权，则拿到链接者可向你的中转站投补丁——写入口建议再加一层独立密钥或一次性码。
- 那把 classic PAT 已在对话中明文出现过，且带 `[权限范围已脱敏]`，权限远大于同步所需；建议换成只对 `yue-public` 有 contents 写、对六仓有只读的 fine-grained 令牌，并撤销旧的。
- 两个 workflow 文件仍未上线：GitHub 拒绝无 `workflow` 作用域的令牌写 `.github/workflows/`（Trees 与 Contents 接口分别实测 404）。
- fine-grained 令牌的取值此前多次索要，至今未交付：GitHub 无创建该类令牌的 REST 接口，只能网页操作。
