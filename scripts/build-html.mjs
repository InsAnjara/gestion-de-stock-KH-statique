// Génère un seul fichier HTML autonome (JS + CSS intégrés), ouvrable par double-clic sans serveur.
// Usage : npm run build:html -- 5.5   →   html/Prototype low-fi Stock TNR v5.5.html
import { build } from 'vite';
import { readFileSync, writeFileSync, readdirSync, rmSync } from 'fs';
import { join } from 'path';

const ver = process.argv[2] || '5.5', out = 'dist-html';
await build({ logLevel: 'warn', build: { outDir: out, emptyOutDir: true, assetsInlineLimit: 1e8, cssCodeSplit: false, rollupOptions: { output: { inlineDynamicImports: true } } } });

const dir = join(out, 'assets'), files = readdirSync(dir);
const js = files.filter(f => f.endsWith('.js')), css = files.filter(f => f.endsWith('.css'));
if (js.length !== 1) throw new Error(`Un seul bundle JS attendu, trouvé : ${js.join(', ')}`);
const read = f => readFileSync(join(dir, f), 'utf8').replace(/<\/(script|style)/gi, '<\\/$1'); // ne pas fermer la balise englobante
let html = readFileSync(join(out, 'index.html'), 'utf8')
  .replace(/<script type="module" crossorigin src="[^"]+"><\/script>/, () => '')
  .replace(/<link rel="stylesheet" crossorigin href="[^"]+">/, () => css.map(f => `<style>\n${read(f)}\n</style>`).join('\n'))
  .replace('</body>', () => `<script type="module">\n${read(js[0])}\n</script>\n</body>`);
if (/src="\.\/assets|href="\.\/assets/.test(html)) throw new Error('Une ressource externe reste référencée.');

const dest = `html/Prototype low-fi Stock TNR v${ver}.html`;
writeFileSync(dest, html);
rmSync(out, { recursive: true, force: true });
console.log(`${dest} (${(html.length / 1024).toFixed(0)} Ko)`);
