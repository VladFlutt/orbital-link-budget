import { mkdir, writeFile } from 'node:fs/promises';
const fingerprint=process.argv[2]?.toUpperCase();
if(!/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(fingerprint||'')) throw new Error('Provide the public signing certificate SHA-256 fingerprint, colon separated. Never provide a private key.');
await mkdir('public/.well-known',{recursive:true});
await writeFile('public/.well-known/assetlinks.json',JSON.stringify([{relation:['delegate_permission/common.handle_all_urls'],target:{namespace:'android_app',package_name:'ru.vladflutt.orbital',sha256_cert_fingerprints:[fingerprint]}}],null,2));
console.log('Public Digital Asset Links file generated. Rebuild and deploy the PWA.');
