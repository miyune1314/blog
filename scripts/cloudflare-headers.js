// Generates public/_headers for Cloudflare Workers static assets.
// Rules stack in _headers (matching blocks merge, duplicate headers are
// comma-joined), so asset rules detach the catch-all Cache-Control first.
// Rules evaluate in lexicographic pattern order: /* runs before /css/* etc.
hexo.extend.generator.register('cloudflare-headers', function () {
  const lines = [
    '# HTML and everything else: short browser cache, serve stale while',
    '# revalidating so repeat visits and PJAX fetches feel instant.',
    '/*',
    '  Cache-Control: public, max-age=10, stale-while-revalidate=3600',
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '',
    '# Versioned (?v=<content hash>) theme assets: cache forever.',
    '/css/*',
    '  ! Cache-Control',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
    '/js/*',
    '  ! Cache-Control',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
    '# Images are not versioned: a month, with stale-while-revalidate.',
    '/img/*',
    '  ! Cache-Control',
    '  Cache-Control: public, max-age=2592000, stale-while-revalidate=604800',
    '',
    '# Search index / feeds / sitemap: moderate.',
    '/search.json',
    '  ! Cache-Control',
    '  Cache-Control: public, max-age=3600, stale-while-revalidate=86400',
    '',
    '/atom.xml',
    '  ! Cache-Control',
    '  Cache-Control: public, max-age=3600, stale-while-revalidate=86400',
    '',
    '/sitemap.xml',
    '  ! Cache-Control',
    '  Cache-Control: public, max-age=3600, stale-while-revalidate=86400',
    ''
  ];
  return { path: '_headers', data: lines.join('\n') };
});
