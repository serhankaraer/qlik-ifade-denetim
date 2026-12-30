#!/usr/bin/env node
/** Projeyi tek metin dosyasına toplar: node tools/bundle.js [çıktı] */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const outFile = path.resolve(process.argv[2] || 'qlik-ifade-denetim.bundle.txt');
const SKIP = new Set(['node_modules', 'dist', 'data', '.git', '.vite', 'public', 'docs']);
const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (!/\.(pem|png|jpg|ico|key)$|^local\.json$|\.bundle\.txt$/.test(e.name) && path.resolve(p) !== outFile) files.push(p);
  }
})(root);
let out = '# qlik-ifade-denetim bundle\n#\n# Geri açmak için: node unbundle.js qlik-ifade-denetim.bundle.txt [hedef-klasör]\n';
out += `# ${files.length} dosya\n\n`;
for (const f of files) {
  const rel = path.relative(root, f).split(path.sep).join('/');
  const content = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  out += `<<<<<<<<<< BUNDLE FILE: ${rel} >>>>>>>>>>\n${content}\n<<<<<<<<<< BUNDLE END: ${rel} >>>>>>>>>>\n\n`;
}
fs.writeFileSync(outFile, out, 'utf8');
console.log(`${files.length} dosya -> ${outFile}`);
