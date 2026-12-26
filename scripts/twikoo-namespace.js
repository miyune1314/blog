// Namespace Twikoo comment threads by full URL.
//
// The Twikoo backend (https://twikoo.zako.net.cn) is shared with
// zatursure.com, and Twikoo keys comments by the `path` passed to
// twikoo.init(). Stellar passes window.location.pathname, and both
// sites use the same permalink shape (posts/:title/) plus pages like
// /about/ — identical paths would merge the two sites' threads.
// Stellar reads a `comment_id` attribute on #twikoo_container and
// uses it as the path when present, so stamp the full canonical URL
// here at build time. Future posts/pages are covered automatically;
// an explicit comment_id in front matter (comments.id) is left alone.
'use strict';

hexo.extend.filter.register('after_render:html', (html, data) => {
  if (!html.includes('id="twikoo_container"')) return html;
  if (/id="twikoo_container"[^>]*\bcomment_id=/.test(html)) return html;
  const pagePath = String(data?.page?.path || '').replace(/index\.html$/, '');
  if (!pagePath) return html;
  const base = String(hexo.config.url || '').replace(/\/+$/, '');
  const commentId = `${base}/${pagePath}`;
  return html.replace(
    'id="twikoo_container"',
    `id="twikoo_container" comment_id="${commentId}"`
  );
});
