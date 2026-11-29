/**
 * @fileoverview Production build: minifies frontend CSS/JS with esbuild and points
 * every HTML page at the minified, cache-busted assets.
 *   - css/core.min.css  = variables + base + components + animations + accessibility (one request)
 *   - css/theme.min.css = theme layer (kept separate so page-level <style> blocks keep their cascade order)
 *   - js/min/*.min.js   = each classic script minified (top-level names kept, so shared globals still work)
 * Source files in css/ and js/ stay readable and are the only files to edit. Run: npm run build
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const esbuild = require('esbuild');

const FRONT = path.join(__dirname, '..', 'frontend');
const CORE = ['variables', 'base', 'components', 'animations', 'accessibility'];
const read = f => fs.readFileSync(path.join(FRONT, f), 'utf8');
const write = (f, s) => fs.writeFileSync(path.join(FRONT, f), s);

function minCss(src) { return esbuild.transformSync(src, { loader: 'css', minify: true, target: ['chrome100', 'safari15', 'firefox100'] }).code; }
function minJs(src) { return esbuild.transformSync(src, { loader: 'js', minify: true, target: 'es2020' }).code; }

const core = minCss(CORE.map(n => read(`css/${n}.css`)).join('\n'));
const theme = minCss(read('css/theme.css'));
write('css/core.min.css', core);
write('css/theme.min.css', theme);

fs.mkdirSync(path.join(FRONT, 'js', 'min'), { recursive: true });
const jsFiles = fs.readdirSync(path.join(FRONT, 'js')).filter(f => f.endsWith('.js'));
const jsHash = crypto.createHash('sha256');
jsFiles.forEach(f => { const out = minJs(read(`js/${f}`)); jsHash.update(out); write(`js/min/${f.replace(/\.js$/, '.min.js')}`, out); });

const ver = crypto.createHash('sha256').update(core + theme).update(jsHash.digest('hex')).digest('hex').slice(0, 10);

const pages = ['index.html', ...['pages', 'candidate', 'hr', 'company', 'admin'].flatMap(d =>
  fs.readdirSync(path.join(FRONT, d)).filter(f => f.endsWith('.html')).map(f => `${d}/${f}`))];

pages.forEach(p => {
  let html = read(p);
  const pre = p.includes('/') ? '../' : '';
  // collapse the 5 core stylesheet links into one
  const coreRe = new RegExp(`\\s*<link rel="stylesheet" href="(?:\\.\\./)?css/(?:${CORE.join('|')}|core\\.min)\\.css(?:\\?v=\\w+)?"\\s*/?>`, 'g');
  let first = true;
  html = html.replace(coreRe, () => { if (!first) return ''; first = false; return `\n  <link rel="stylesheet" href="${pre}css/core.min.css?v=${ver}">`; });
  html = html.replace(/href="((?:\.\.\/)?)css\/theme(?:\.min)?\.css(?:\?v=\w+)?"/g, `href="$1css/theme.min.css?v=${ver}"`);
  html = html.replace(/src="((?:\.\.\/)?)js\/(?:min\/)?([\w-]+?)(?:\.min)?\.js(?:\?v=\w+)?"/g, `src="$1js/min/$2.min.js?v=${ver}"`);
  write(p, html);
});

const kb = n => `${(n / 1024).toFixed(1)} KB`;
const srcCss = CORE.concat('theme').reduce((a, n) => a + read(`css/${n}.css`).length, 0);
const srcJs = jsFiles.reduce((a, f) => a + read(`js/${f}`).length, 0);
const minJsTotal = jsFiles.reduce((a, f) => a + read(`js/min/${f.replace(/\.js$/, '.min.js')}`).length, 0);
console.log(`CSS ${kb(srcCss)} → ${kb(core.length + theme.length)} · JS ${kb(srcJs)} → ${kb(minJsTotal)} · ${pages.length} pages · v=${ver}`);
