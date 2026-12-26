// Minify generated CSS/JS/HTML in public/ after `hexo generate` writes
// files. Theme source stays readable; only build output is minified.
// Cloudflare serves brotli, but minifying first still cuts ~20% and
// reduces parse time on mobile.
const fs = require('fs');
const path = require('path');

function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

function minifyHtml(html) {
  // Conservative: protect pre/textarea/script/style bodies, collapse
  // whitespace between tags and inside tags, drop HTML comments
  // (keep conditional/important ones starting with !).
  const blocks = [];
  html = html.replace(/<(pre|textarea|script|style)\b[\s\S]*?<\/\1>/gi, (m) => {
    blocks.push(m);
    return `\u0000${blocks.length - 1}\u0000`;
  });
  html = html.replace(/<!--(?!!)[\s\S]*?-->/g, '');
  html = html.replace(/>\s+</g, '><');
  html = html.replace(/\s{2,}/g, ' ');
  html = html.replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[Number(i)]);
  return html.trim() + '\n';
}

let done = false;
hexo.on('exit', () => {
  if (done) return;
  done = true;
  const pub = hexo.public_dir;
  if (!fs.existsSync(path.join(pub, 'index.html'))) return;
  let esbuild;
  try {
    esbuild = require('esbuild');
  } catch {
    return;
  }
  let before = 0;
  let after = 0;
  for (const file of walk(pub, [])) {
    const ext = path.extname(file).toLowerCase();
    if (!['.css', '.js', '.html'].includes(ext)) continue;
    const src = fs.readFileSync(file, 'utf8');
    let out = src;
    try {
      if (ext === '.html') {
        out = minifyHtml(src);
      } else {
        out = esbuild.transformSync(src, {
          loader: ext === '.css' ? 'css' : 'js',
          minify: true,
          charset: 'utf8',
        }).code;
      }
    } catch {
      continue; // leave file untouched on any parse issue
    }
    if (out.length < src.length) {
      fs.writeFileSync(file, out);
      before += src.length;
      after += out.length;
    }
  }
  if (before) {
    hexo.log.info(
      `minify: ${(before / 1024).toFixed(0)}KB -> ${(after / 1024).toFixed(0)}KB`
    );
  }
});
