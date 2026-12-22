// 暗証番号の点検(index.html の PIN-CORE)が正しいかのテスト。node scripts/test-pin.js
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const m = html.match(/\/\* ==== PIN-CORE START ==== \*\/([\s\S]*?)\/\* ==== PIN-CORE END ==== \*\//);
if (!m) { console.error('PIN-CORE が見つからない'); process.exit(1); }
const pinProblem = new Function(m[1] + '; return pinProblem;')();

const ng = ['', '4827', '4827163', '4827163950284', '4827a163', '00000000', '12121212', '48274827',
  '12345678', '87654321', '78901234', '20100401', '19991231'];
const ok = ['48271639', '90317264', '482716395028', '20109999'];
let bad = 0;
for (const p of ng) if (!pinProblem(p)) { bad++; console.error('断るはずなのに通った:', p); }
for (const p of ok) if (pinProblem(p)) { bad++; console.error('通るはずなのに断った:', p); }
console.log(bad ? `NG ${bad}件` : `OK ${ng.length + ok.length}件すべて合格`);
process.exit(bad ? 1 : 0);
