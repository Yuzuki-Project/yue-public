const T='[令牌已脱敏·不出仓]';
const fs=require ? null : await import('node:fs');
const H={Authorization:'Bearer '+T,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'p','Content-Type':'application/json'};
const b=fs.readFileSync('D:/yue-pw/yue-public-workspace/tools/local-sync.mjs').toString('base64');
const c=await (await fetch('https://api.github.com/repos/Yuzuki-Project/yue-public/contents/tools/local-sync.mjs',{headers:H})).json();
const r=await fetch('https://api.github.com/repos/Yuzuki-Project/yue-public/contents/tools/local-sync.mjs',{method:'PUT',headers:H,body:JSON.stringify({message:'chore: 本机自动同步器（Actions 前的过渡执行体）',content:b,branch:'main',sha:c.sha})});
console.log('local-sync.mjs 提交:',r.status);

