import fs from 'node:fs';
const R = 'D:/yue-pw/yue-public-workspace/';
const up = JSON.parse(fs.readFileSync(R + 'updates.json', 'utf8'));
up.unshift({
  date: '2026-12-31',
  type: 'ops',
  title: '本次全部工作产物入仓，并对远端实际内容做凭据审计',
  detail: '按「所有产生的文件全部发布」的要求，把搭建过程的探针脚本、修复脚本、两个 Actions 工作流原文、同步器运行日志、交接台账一并发布到本公开仓（dev/、logs/、notes/）。发布前扫描发现两处需处理：一个脚本内嵌明文令牌、一个脚本含读取方出口 IP，均已在入库时替换为占位符；sharecode 同样不落仓。发布后改为从远端逐 blob 回读复检（不信任本地副本），共 29 个文件，命中 0 处凭据/IP/sharecode/用户目录。README 同步重写为当前口径，删除已过期的手工编辑流程说明。',
  evidence: '远端 git/blobs 逐文件回读扫描结果（HEAD ccb76b5，29 文件 0 泄露），属可复现机器核对，非人工叙述。'
});
fs.writeFileSync(R + 'updates.json', JSON.stringify(up, null, 2) + '\n');
console.log('updates.json 已追加');