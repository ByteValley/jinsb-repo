// node build.mjs - 把 src/ 打包成 jinsb 能订阅的 repo.json、packages/、icons/
import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto';
const root = import.meta.dirname, at = (...p) => path.join(root, ...p), json = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const source = json(at('src/source.json'));
for (const d of ['packages', 'icons']) { fs.rmSync(at(d), { recursive: true, force: true }); fs.mkdirSync(at(d)); }
fs.copyFileSync(at('src/icon.png'), at('icon.png'));
const FIELDS = ['id', 'name', 'version', 'author', 'description', 'section', 'only', 'app'];
export function script(dir) {        // data/x.txt 变成字符串常量 X（t2s -> T2S_PAIRS），data/x.js 原样放在最前面
  const data = path.join(dir, 'data'), names = { 't2s.txt': 'T2S_PAIRS', 'hokkien.txt': 'HOKKIEN' };
  const parts = fs.existsSync(data) ? fs.readdirSync(data).sort().map(f => { const s = fs.readFileSync(path.join(data, f), 'utf8');
    return f.endsWith('.js') ? s : `const ${names[f]} = ${JSON.stringify(s)};`; }) : [];
  return [...parts, fs.readFileSync(path.join(dir, 'tweak.js'), 'utf8')].join('\n');
}
const packages = [];
for (const name of fs.readdirSync(at('src')).sort()) {
  const dir = at('src', name); if (!fs.existsSync(path.join(dir, 'package.json'))) continue;
  const p = json(path.join(dir, 'package.json')), entry = Object.fromEntries(FIELDS.filter(k => k in p).map(k => [k, p[k]]));
  const body = Buffer.from(JSON.stringify({ ...entry, prefs: p.prefs || [], script: script(dir) }));
  if (body.length > 2 * 1024 * 1024) throw Error(name + '：超过 jinsb 的 2 MB 上限');
  const file = `packages/${p.id}-${p.version}.json`; fs.writeFileSync(at(file), body);
  const e = { ...entry, file, sha256: createHash('sha256').update(body).digest('hex') };
  if (fs.existsSync(path.join(dir, 'icon.png'))) { e.icon = `icons/${p.id}.png`; fs.copyFileSync(path.join(dir, 'icon.png'), at(e.icon)); }
  packages.push(e); console.log(p.name, p.version, (body.length / 1024).toFixed(0) + ' KB');
}
fs.writeFileSync(at('repo.json'), JSON.stringify({ ...source, packages }, null, 1) + '\n');
