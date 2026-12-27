// Atom feed + sitemap generators, plus feed autodiscovery and an
// og:image fallback injected into <head>.
//
// Written by hand instead of pulling hexo-generator-feed /
// hexo-generator-sitemap: the blog already carries small custom
// scripts for headers/minify, and two XML templates do not justify
// new dependencies in the Workers Builds install.
'use strict';

function xmlEscape(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function cdata(s) {
  return '<![CDATA[' + String(s == null ? '' : s).replace(/\]\]>/g, ']]]]><![CDATA[>') + ']]>';
}

function iso(d) {
  const date = d && d.toDate ? d.toDate() : new Date(d);
  return date.toISOString();
}

function base() {
  return String(hexo.config.url || '').replace(/\/+$/, '');
}

hexo.extend.generator.register('atom-feed', function (locals) {
  const posts = locals.posts.sort('-date').limit(20).toArray();
  const updated = posts.length ? iso(posts[0].updated || posts[0].date) : new Date().toISOString();
  const entries = posts.map((post) => {
    const link = post.permalink;
    const cats = (post.categories ? post.categories.toArray() : [])
      .concat(post.tags ? post.tags.toArray() : [])
      .map((c) => `    <category term="${xmlEscape(c.name)}"/>`)
      .join('\n');
    return [
      '  <entry>',
      `    <title>${xmlEscape(post.title)}</title>`,
      `    <link href="${xmlEscape(link)}"/>`,
      `    <id>${xmlEscape(link)}</id>`,
      `    <published>${iso(post.date)}</published>`,
      `    <updated>${iso(post.updated || post.date)}</updated>`,
      `    <author><name>${xmlEscape(hexo.config.author || 'Miyune')}</name></author>`,
      cats,
      `    <content type="html">${cdata(post.content)}</content>`,
      '  </entry>'
    ].filter(Boolean).join('\n');
  }).join('\n');

  const xml = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom">',
    `  <title>${xmlEscape(hexo.config.title)}</title>`,
    `  <subtitle>${xmlEscape(hexo.config.description || '')}</subtitle>`,
    `  <link href="${base()}/atom.xml" rel="self"/>`,
    `  <link href="${base()}/"/>`,
    `  <id>${base()}/</id>`,
    `  <updated>${updated}</updated>`,
    `  <author><name>${xmlEscape(hexo.config.author || 'Miyune')}</name></author>`,
    '  <generator uri="https://hexo.io/">Hexo</generator>',
    entries,
    '</feed>',
    ''
  ].join('\n');

  return { path: 'atom.xml', data: xml };
});

hexo.extend.generator.register('sitemap', function (locals) {
  const urls = new Map();
  const add = (loc, lastmod) => {
    if (!urls.has(loc)) urls.set(loc, lastmod || null);
  };

  add(base() + '/');
  locals.posts.sort('-date').forEach((post) => {
    add(post.permalink, iso(post.updated || post.date).slice(0, 10));
  });
  locals.pages.forEach((page) => {
    if (page.path && page.path.endsWith('.html')) {
      add(base() + '/' + page.path.replace(/index\.html$/, ''),
        page.updated ? iso(page.updated).slice(0, 10) : null);
    }
  });
  add(base() + '/archives/');
  add(base() + '/categories/');
  add(base() + '/tags/');
  if (locals.categories) {
    locals.categories.forEach((c) => add(base() + '/' + c.path));
  }
  if (locals.tags) {
    locals.tags.forEach((t) => add(base() + '/' + t.path));
  }

  const body = [...urls.entries()].map(([loc, lastmod]) => [
    '  <url>',
    `    <loc>${xmlEscape(loc)}</loc>`,
    lastmod ? `    <lastmod>${lastmod}</lastmod>` : null,
    '  </url>'
  ].filter(Boolean).join('\n')).join('\n');

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    body,
    '</urlset>',
    ''
  ].join('\n');

  return { path: 'sitemap.xml', data: xml };
});

// Feed autodiscovery for readers/browsers, and an og:image fallback
// (homepage and index pages ship without one, so shared links render
// as bare text). Per-post covers already set og:image; only fill gaps.
hexo.extend.filter.register('after_render:html', (html) => {
  if (!html.includes('</head>')) return html;
  let inject = '';
  if (!html.includes('rel="alternate"')) {
    inject += `<link rel="alternate" type="application/atom+xml" title="${xmlEscape(hexo.config.title)}" href="${base()}/atom.xml">`;
  }
  if (!html.includes('property="og:image"')) {
    inject += `<meta property="og:image" content="${base()}/img/banner.webp">`;
    inject += '<meta name="twitter:card" content="summary_large_image">';
  }
  if (!inject) return html;
  return html.replace('</head>', inject + '</head>');
});
