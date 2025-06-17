const fs = require('fs');
const key=fs.readFileSync('./eduloop-auth-firebase-adminsdk-fbsvc-5e9c214038.json','utf-8');
const base64=Buffer.from(key).toString('base64');
console.log(base64);