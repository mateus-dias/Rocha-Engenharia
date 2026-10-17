import { readFile, readdir, stat } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
async function walk(dir) {
  const paths = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = resolve(dir, e.name);
    if (e.isDirectory()) paths.push(...await walk(p));
    else if (/\.[cm]?[jt]sx?$/.test(e.name)) paths.push(p);
  }
  return paths;
}
const missing = [];
for (const file of await walk('src')) {
  const source = await readFile(file, 'utf8');
  const imports = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)["'](\.[^"']+)["']/g;
  for (const match of source.matchAll(imports)) {
    const base = resolve(dirname(file), match[1]);
    const candidates = ['', '.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx'];
    let found = false;
    for (const suffix of candidates) {
      try { if ((await stat(base + suffix)).isFile()) { found = true; break; } } catch {}
    }
    if (!found) missing.push(`${file}: ${match[1]}`);
  }
}
if (missing.length) {
  console.error('Arquivos ausentes ou nomes com maiúsculas/minúsculas divergentes. Substitua o projeto completo, incluindo src e scripts.\n' + missing.join('\n'));
  process.exit(1);
}
console.log('Integridade dos imports locais: OK');
