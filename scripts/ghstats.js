// Fill the sidebar GitHub stats (followers/following/repos) at build time.
// The theme normally fetches api.github.com from the visitor's browser,
// which often fails or stalls for visitors in mainland China, leaving
// empty numbers. Fetch once during generate and bake the values into the
// HTML instead; the client-side fetch may still refresh them afterwards.
'use strict';

const USERNAME = 'miyune1314';
// Last known values, used when the build environment cannot reach GitHub.
let stats = { followers: 1, following: 2, public_repos: 2 };

hexo.extend.filter.register('before_generate', async () => {
  try {
    const resp = await fetch(`https://api.github.com/users/${USERNAME}`, {
      headers: { 'User-Agent': 'miyune-blog-build', Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(8000)
    });
    if (!resp.ok) return;
    const data = await resp.json();
    for (const key of Object.keys(stats)) {
      if (Number.isFinite(data[key])) stats[key] = data[key];
    }
  } catch (_) {
    // Keep fallback values; a stats row with slightly stale numbers
    // beats an empty one.
  }
});

hexo.extend.filter.register('after_render:html', (html) => {
  if (!html.includes('brand-stat__value')) return html;
  for (const [key, value] of Object.entries(stats)) {
    html = html.replace(
      new RegExp(`(<span class="brand-stat__value" type="text" id="${key}">)(</span>)`),
      `$1${value}$2`
    );
  }
  return html;
});
