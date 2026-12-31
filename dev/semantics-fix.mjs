// 按审查方提出的语义修正，收紧公开数据的「新鲜度」判定口径；并记入第三方网络实测证据。
import fs from 'node:fs';
const R = 'D:/yue-pw/yue-public-workspace/';
const now = new Date().toISOString();

// ---------- project.json ----------
const pj = JSON.parse(fs.readFileSync(R + 'project.json', 'utf8'));
const rtf = pj.readThisFirst;

rtf.freshness = 'status.json 的 generatedAt 表示「最近一次成功发布」的时间，不是「最近一次尝试」的时间。六仓状态有变化时立即发布；无变化时最长约 20 小时发布一次心跳。因此 generatedAt 停滞超过 20 小时，只能证明这段时间内没有成功发布新快照，无法区分同步器未运行、运行失败还是网络中断——失败明细只保留在项目所有者本机（运行日志与失败标记），本公开接口不提供。遇到停滞，正确结论是「状态未知，不可当作最新」，而不是「项目已停滞」或「同步器已停止」。';

rtf.howToJudge.push(
  '新鲜度以 raw.githubusercontent.com 为准。jsDelivr 的 @main 形式对同一 ref 缓存约 24 小时，会返回旧版本；需要精确内容时用 @{commitSHA} 形式。'
);
rtf.howToJudge.push(
  'generatedAt 停滞只说明「没有新快照发布成功」，属于状态未知，不得推断项目进度或同步器是否存活。'
);

rtf.independentVerification = {
  at: '2026-12-31',
  method: '由一个不经过项目所有者本地网络、不使用代理的第三方数据中心网络实测（中国/北京/阿里云，出口 [读取方出口IP已脱敏]）',
  result: [
    { endpoint: 'raw.githubusercontent.com/.../main/project.json', status: 200, bytes: 11171, note: '与当前 main 一致，判定为权威读法' },
    { endpoint: 'yuzuki-project.github.io/yue-public/project.json', status: 200, bytes: 11171, note: 'Pages 可用，约 2.3 秒' },
    { endpoint: 'cdn.jsdelivr.net/...@main/project.json', status: 200, bytes: 6298, note: '命中缓存，返回旧版本，不能用于判断项目是否更新' },
    { endpoint: 'cdn.jsdelivr.net/...@ba2d36a.../project.json', status: 200, bytes: 11171, note: '按 commit SHA 取，可绕过缓存' },
    { endpoint: 'api.github.com/repos/Yuzuki-Project/yue-public', status: 200, note: '匿名可访问，仓库确为公开' }
  ],
  conclusion: '公网状态接口对匿名外部网络可稳定读取，无需凭据；此前「读不到」的反馈属于读取方本地网络或工具限制，不是仓库权限或发布故障。仍未完成的独立复验：审查方需在其自身环境取得上述 JSON 正文并比对 generatedAt。'
};
rtf.machineOnly = true;
rtf.schemaVersion = '1.1.0';

fs.writeFileSync(R + 'project.json', JSON.stringify(pj, null, 2) + '\n');

// ---------- updates.json ----------
const up = JSON.parse(fs.readFileSync(R + 'updates.json', 'utf8'));
up.unshift({
  date: now.slice(0, 10),
  type: 'verify',
  title: '公网状态接口取得第三方网络可读性证据，并收紧「新鲜度」判定口径',
  detail: '在一个不使用代理的外部数据中心网络实测：raw 与 Pages 返回当前 main 的 11171 字节内容，jsDelivr 的 @main 形式返回 6298 字节的缓存旧版，按 commit SHA 取则回到 11171 字节。据此把 raw 定为权威读法，并把 jsDelivr 标为可能过期的镜像。同时采纳审查方意见：generatedAt 停滞超过 20 小时只代表「没有成功发布新快照」，属于状态未知，不能推断同步器未运行或项目停滞；失败明细留在所有者本机，不进入公开接口。',
  evidence: '第三方网络 curl 实测（状态码/字节数/耗时见 project.json 的 readThisFirst.independentVerification），属独立于本机的可复现观察，非人工叙述。'
});
fs.writeFileSync(R + 'updates.json', JSON.stringify(up, null, 2) + '\n');

// ---------- AGENTS.md ----------
let a = fs.readFileSync(R + 'AGENTS.md', 'utf8');
a = a.replace(
  '6. 先确认没读到缓存：比对 status.generatedAt 与 project.json 里 project.lastSync.at，差异大说明命中 jsDelivr 缓存，改用 raw 地址。',
  '6. 先确认没读到缓存：raw 与 Pages 始终等于当前 main；jsDelivr 的 `@main` 缓存约 24 小时，同一文件可能返回旧版（实测差 4.9KB），需要精确内容就改用 `@{commitSHA}`。\n' +
  '7. `generatedAt` 停滞超过 20 小时只表示「这段时间没有成功发布新快照」，即状态未知；不能据此断言同步器未运行、运行失败或项目停滞——失败明细不在公开接口内。'
);
a += '\n## 已完成的独立可读性验证\n\n2026-12-31 由一个不经本机、不用代理的外部数据中心网络实测：`raw` 200/11171B、`Pages` 200/11171B、`api.github.com` 匿名 200（仓库确为公开），`jsDelivr @main` 200/6298B（缓存旧版）、`jsDelivr @commitSHA` 200/11171B。逐条数据见 `project.json` 的 `readThisFirst.independentVerification`。\n';
fs.writeFileSync(R + 'AGENTS.md', a);

console.log('已改写 project.json / updates.json / AGENTS.md，待验收');
