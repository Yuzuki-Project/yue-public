// 给 Actions 用的极小 GitHub App JWT 签发器（RS256），避免为此再装依赖。
// 用法：node tools/app-jwt.mjs <私钥文件> <app-id>
import fs from 'node:fs';
import crypto from 'node:crypto';

const [keyFile, appId] = process.argv.slice(2);
if (!keyFile || !appId) { console.error('用法: node app-jwt.mjs <私钥路径> <APP_ID>'); process.exit(1); }

const b64url = buf => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const now = Math.floor(Date.now() / 1000);
const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
const claims = b64url(JSON.stringify({ iat: now - 60, exp: now + 540, iss: String(appId) }));
const signingInput = `${header}.${claims}`;
const sig = b64url(crypto.createSign('RSA-SHA256').update(signingInput).sign(fs.readFileSync(keyFile)));
process.stdout.write(`${signingInput}.${sig}`);
