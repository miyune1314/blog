const META_ID = 'stellar-navigation-config';
const STATE_KEY = 'stellarNavigation';

export function readNavigation(documentRef) {
  try {
    if (documentRef.querySelectorAll(`#${META_ID}`).length !== 1) return null;
    if ([...documentRef.querySelectorAll('script:not([data-stellar-script])')].some(script => {
      // Cloudflare injects its own scripts into HTML responses: the bot
      // check (__CF$cv$params / cdn-cgi) and, intermittently, the Web
      // Analytics beacon (static.cloudflareinsights.com, type=module).
      // They are not page code and must not disable partial navigation —
      // the beacon variant was making fetched pages "incompatible", so
      // every tab click fell back to a full-page navigation in Safari.
      const src = script.getAttribute('src') || '';
      if (src.includes('/cdn-cgi/') || src.includes('cloudflareinsights.com')
        || script.hasAttribute('data-cf-beacon')
        || (script.textContent || '').includes('__CF$cv$params')) return false;
      const type = (script.getAttribute('type') || '').trim().toLowerCase();
      return !type || ['module', 'importmap', 'speculationrules'].includes(type) || /^(?:text|application)\/(?:java|ecma)script$/.test(type);
    })) return null;
    const data = JSON.parse(documentRef.getElementById(META_ID)?.textContent || 'null');
    return data && typeof data.collection === 'string' && typeof data.signature === 'string'
      && typeof data.url === 'string' ? data : null;
  } catch { return null; }
}

export function navigationMatches(current, next) {
  // Local customization: partial navigation covers the whole site, so any
  // page carrying a valid navigation config is an acceptable target. The
  // shell (leftbar/search/scripts) is persistent; main + rightbar swap and
  // region extensions remount through the runtime.
  return !!current && !!next;
}

export function createNavigationQueue() {
  let pending = Promise.resolve();
  let controller;
  return {
    begin() { controller?.abort(); controller = new AbortController(); return controller; },
    stop() { controller?.abort(); },
    commit(signal, action) {
      const operation = pending.then(() => { if (!signal.aborted) return action(); });
      pending = operation.catch(() => {});
      return operation;
    }
  };
}

function sameDocument(a, b) {
  return a.origin === b.origin && a.pathname === b.pathname && a.search === b.search;
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// --- Top progress bar (NProgress-style, local customization) ---
const progress = (() => {
  let bar = null;
  let value = 0;
  let timer = null;
  let hideTimer = null;
  let startedAt = 0;
  function ensure() {
    if (!bar || !bar.isConnected) {
      bar = document.createElement('div');
      bar.id = 'miyune-progress';
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-hidden', 'true');
      document.body.append(bar);
    }
    return bar;
  }
  function render() {
    ensure().style.transform = `scaleX(${value})`;
  }
  return {
    start() {
      clearTimeout(hideTimer);
      const el = ensure();
      el.classList.add('is-active');
      startedAt = performance.now();
      value = Math.max(value, 0.15);
      render();
      cancelAnimationFrame(timer);
      // rAF trickle: smooth exponential approach instead of interval steps.
      const tick = () => {
        value += (0.92 - value) * 0.04;
        render();
        if (value < 0.919) timer = requestAnimationFrame(tick);
      };
      timer = requestAnimationFrame(tick);
    },
    done() {
      cancelAnimationFrame(timer);
      if (!bar) return;
      // Keep the bar visible at least ~450ms so fast (cached) navigations
      // still read as a progress bar instead of an invisible flash.
      const wait = Math.max(0, 450 - (performance.now() - startedAt));
      hideTimer = setTimeout(() => {
        value = 1;
        render();
        hideTimer = setTimeout(() => {
          bar.classList.remove('is-active');
          value = 0;
          render();
        }, 320);
      }, wait);
    }
  };
})();

// --- Sliding indicator for the listing-nav tabs (local customization) ---
function listingTabs(documentRef) {
  const nav = documentRef.querySelector('.listing-nav nav');
  if (!nav) return null;
  const tabs = [...nav.querySelectorAll(':scope > a')];
  const active = tabs.findIndex(tab => tab.classList.contains('active'));
  return { nav, tabs, active };
}

function placeTabIndicator(from) {
  const found = listingTabs(document);
  if (!found || found.active < 0) return;
  const { nav, tabs, active } = found;
  const tab = tabs[active];
  let indicator = nav.querySelector(':scope > .listing-nav__indicator');
  if (!indicator) {
    indicator = document.createElement('span');
    indicator.className = 'listing-nav__indicator';
    indicator.setAttribute('aria-hidden', 'true');
    nav.prepend(indicator);
  }
  nav.classList.add('has-indicator');
  const place = (left, width) => {
    indicator.style.width = `${width}px`;
    indicator.style.height = `${tab.offsetHeight}px`;
    indicator.style.transform = `translate(${left}px, ${tab.offsetTop}px)`;
  };
  if (from && !reducedMotion() && (from.left !== tab.offsetLeft || from.width !== tab.offsetWidth)) {
    indicator.classList.add('no-transition');
    place(from.left, from.width);
    // Force reflow so the transition to the target position animates.
    void indicator.offsetWidth;
    indicator.classList.remove('no-transition');
  }
  place(tab.offsetLeft, tab.offsetWidth);
}

function captureTabPosition() {
  const found = listingTabs(document);
  if (!found || found.active < 0) return null;
  const tab = found.tabs[found.active];
  return { index: found.active, left: tab.offsetLeft, width: tab.offsetWidth };
}

function syncSelectedLinks(next) {
  for (const id of ['topbar-region', 'leftbar-region']) {
    const current = document.getElementById(id);
    const target = next.getElementById(id);
    if (!current || !target) continue;
    const oldDot = current.querySelector('.ui-collection__indicator')?.getBoundingClientRect();
    const links = [...target.querySelectorAll('a[href]')];
    current.querySelectorAll('a[href]').forEach((link, index) => {
      const source = links[index];
      if (!source || link.getAttribute('href') !== source.getAttribute('href')) return;
      link.classList.toggle('is-active', source.classList.contains('is-active'));
      const selected = source.getAttribute('aria-current');
      if (selected) link.setAttribute('aria-current', selected);
      else link.removeAttribute('aria-current');
      link.querySelector('.ui-collection__indicator')?.remove();
      const indicator = source.querySelector('.ui-collection__indicator');
      if (indicator) link.append(indicator.cloneNode(true));
    });
    // Slide the active dot from its previous position (local customization).
    const dot = current.querySelector('.ui-collection__indicator');
    if (dot && oldDot && !reducedMotion() && dot.animate) {
      const rect = dot.getBoundingClientRect();
      const dx = oldDot.left - rect.left;
      const dy = oldDot.top - rect.top;
      if (dx || dy) {
        dot.animate(
          [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }],
          { duration: 320, easing: 'cubic-bezier(.22, .61, .36, 1)' }
        );
      }
    }
  }
}

// In-memory HTML cache so prefetched tab pages switch instantly.
const pageCache = new Map();
function fetchPage(url, signal) {
  const key = url.href;
  if (!signal && pageCache.has(key)) return pageCache.get(key);
  const promise = fetch(url.href, { signal, credentials: 'same-origin', headers: { Accept: 'text/html' } })
    .then(async response => {
      if (!response.ok || response.redirected || !response.headers.get('content-type')?.includes('text/html')) throw new Error('navigation response unavailable');
      return response.text();
    });
  if (!signal) {
    pageCache.set(key, promise);
    promise.catch(() => pageCache.delete(key));
  }
  return promise;
}
function prefetch(url) {
  if (pageCache.has(url.href)) return;
  fetchPage(url).catch(() => {});
}

export function mount(root, context) {
  let current = readNavigation(document);
  if (!current || !context.runtime) return;
  const queue = createNavigationQueue();
  const lifetime = new AbortController();
  let currentURL = new URL(location.href);
  const oldRestoration = history.scrollRestoration;
  history.scrollRestoration = 'manual';
  let scrollFrame = null;

  placeTabIndicator();
  window.addEventListener('resize', () => placeTabIndicator(), { passive: true, signal: lifetime.signal });

  // Prefetch the four listing tabs when idle so switching is instant,
  // and prefetch any internal link on hover / touchstart.
  const idle = window.requestIdleCallback || (fn => setTimeout(fn, 600));
  idle(() => {
    document.querySelectorAll('.listing-nav nav > a[href]').forEach(link => {
      const url = new URL(link.href);
      if (url.origin === location.origin && !sameDocument(url, new URL(location.href))) prefetch(url);
    });
    // Also warm the first post cards on listing pages, staggered.
    [...document.querySelectorAll('.post-list a[data-stellar-navigation][href]')]
      .slice(0, 6)
      .forEach((link, index) => {
        const url = new URL(link.href);
        if (url.origin === location.origin && !sameDocument(url, new URL(location.href))) {
          setTimeout(() => prefetch(url), 400 + index * 250);
        }
      });
  });
  const prefetchFromEvent = event => {
    const link = event.target.closest?.('a[data-stellar-navigation][href]');
    if (!link) return;
    const url = new URL(link.href);
    if (url.origin === location.origin && !sameDocument(url, new URL(location.href))) prefetch(url);
  };
  document.addEventListener('mouseover', prefetchFromEvent, { passive: true, signal: lifetime.signal });
  document.addEventListener('touchstart', prefetchFromEvent, { passive: true, signal: lifetime.signal });

  function remember() {
    // During popstate the URL may already belong to the incoming document.
    if (!sameDocument(currentURL, new URL(location.href))) return;
    history.replaceState({ ...history.state, [STATE_KEY]: {
      collection: current.collection, url: location.href, position: { x: scrollX, y: scrollY }
    } }, '', location.href);
  }
  function fallback(url, pop) {
    progress.done();
    if (pop) location.replace(url.href);
    else location.assign(url.href);
  }
  async function navigate(url, { pop = false, position } = {}) {
    const request = queue.begin();
    progress.start();
    const tabFrom = captureTabPosition();
    const loading = document.createElement('div');
    loading.className = 'loading-wrap navigation-loading';
    loading.setAttribute('role', 'status');
    const icon = document.createElement('div');
    icon.className = 'lazy-icon';
    icon.setAttribute('aria-hidden', 'true');
    loading.append(icon);
    // Fast navigations should finish without flashing a loading indicator.
    const loadingTimer = setTimeout(() => document.body.append(loading), 150);
    const clearLoading = () => {
      clearTimeout(loadingTimer);
      loading.remove();
    };
    request.signal.addEventListener('abort', clearLoading, { once: true });
    let timedOut = false;
    const timeout = setTimeout(() => { timedOut = true; request.abort(); }, 15000);
    if (!pop) remember();
    try {
      const html = pageCache.has(url.href)
        ? await pageCache.get(url.href)
        : await fetchPage(url, request.signal);
      const next = new DOMParser().parseFromString(html, 'text/html');
      const data = readNavigation(next);
      if (!navigationMatches(current, data) || new URL(data.url).pathname !== url.pathname
        || next.querySelectorAll('#main').length !== 1 || next.querySelectorAll('#stellar-runtime-config').length !== 1) throw new Error('navigation document incompatible');
      const manifest = context.runtime.readManifest(next);
      // Load page styles before disposing usable content. Do not replay HTML scripts.
      await Promise.all([...next.querySelectorAll('link[data-stellar-page-style][href]')].map(link => {
        const attributes = {};
        for (const name of ['integrity', 'crossorigin', 'media']) if (link.hasAttribute(name)) attributes[name === 'crossorigin' ? 'crossOrigin' : name] = link.getAttribute(name);
        return context.assets.style(new URL(link.getAttribute('href'), url).href, attributes);
      }));
      clearTimeout(timeout);
      await queue.commit(request.signal, async () => {
        if (!navigationMatches(current, data)) throw new Error('navigation collection changed');
        window.stellar?.cancelPagePosition?.();
        // Direction-aware content transition between listing tabs.
        const nextTabs = listingTabs(next);
        let direction = '';
        if (tabFrom && nextTabs && nextTabs.active >= 0 && nextTabs.active !== tabFrom.index) {
          direction = nextTabs.active > tabFrom.index ? 'forward' : 'back';
        }
        const oldMain = document.getElementById('main');
        if (!reducedMotion() && oldMain) {
          oldMain.classList.add(direction ? `pjax-leave-${direction}` : 'pjax-leave');
          await new Promise(resolve => setTimeout(resolve, 150));
          if (request.signal.aborted) { oldMain.classList.remove('pjax-leave', 'pjax-leave-forward', 'pjax-leave-back'); return; }
        }
        const previousManifest = context.runtime.readManifest(document);
        await context.runtime.unmountPage();
        if (request.signal.aborted) { await context.runtime.mountPage(previousManifest); return; }
        if (!pop) history.pushState({ ...history.state, [STATE_KEY]: { collection: data.collection, url: url.href, position: { x: 0, y: 0 } } }, '', url.href);
        const main = document.getElementById('main');
        const rightbar = document.getElementById('rightbar-region');
        const nextMain = next.getElementById('main');
        const nextRightbar = next.getElementById('rightbar-region');
        // Inline scripts in inserted HTML stay inert; page enhancements belong to the runtime.
        main.replaceWith(nextMain);
        if (direction && !reducedMotion()) nextMain.classList.add(`pjax-enter-${direction}`);
        if (rightbar) {
          if (nextRightbar) rightbar.replaceWith(nextRightbar);
          else rightbar.remove();
        } else if (nextRightbar) nextMain.after(nextRightbar);
        for (const name of ['data-page-type', 'data-page-layout', 'data-article-style', 'data-text-indent']) {
          if (next.body.hasAttribute(name)) document.body.setAttribute(name, next.body.getAttribute(name));
          else document.body.removeAttribute(name);
        }
        document.querySelector('.site-shell').setAttribute('data-regions', next.querySelector('.site-shell').getAttribute('data-regions'));
        document.querySelectorAll('[data-stellar-page-meta]').forEach(node => node.remove());
        next.querySelectorAll('[data-stellar-page-meta]').forEach(node => document.head.append(node.cloneNode(true)));
        document.getElementById('stellar-runtime-config').textContent = next.getElementById('stellar-runtime-config').textContent;
        document.getElementById(META_ID).textContent = JSON.stringify(data);
        if (window.canonical?.param) window.canonical.param.permalink = data.url;
        syncSelectedLinks(next);
        current = data;
        currentURL = new URL(url.href);
        window.stellar?.syncPageShell?.();
        await context.runtime.mountPage(manifest);
        placeTabIndicator(tabFrom);
        idle(() => {
          document.querySelectorAll('.listing-nav nav > a[href]').forEach(link => {
            const target = new URL(link.href);
            if (target.origin === location.origin && !sameDocument(target, new URL(location.href))) prefetch(target);
          });
        });
        if (!request.signal.aborted) window.stellar?.positionPage?.({ partial: true, position });
        document.dispatchEvent(new CustomEvent('stellar:navigation-complete', { detail: { url: url.href } }));
      });
      progress.done();
    } catch (error) {
      if ((!request.signal.aborted || timedOut) && !lifetime.signal.aborted) fallback(url, pop);
      else progress.done();
    } finally {
      clearTimeout(timeout);
      clearLoading();
    }
  }

  document.addEventListener('click', event => {
    const link = event.target.closest?.('a[data-stellar-navigation][href]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
      || link.hasAttribute('download') || (link.target && link.target !== '_self') || link.relList.contains('external')) return;
    const url = new URL(link.href);
    if (url.origin !== location.origin || sameDocument(url, new URL(location.href))) return;
    event.preventDefault();
    void navigate(url);
  }, { signal: lifetime.signal });
  window.addEventListener('popstate', event => {
    const url = new URL(location.href);
    if (sameDocument(url, currentURL)) {
      queue.stop();
      window.stellar?.positionPage?.({ position: url.hash ? undefined : event.state?.[STATE_KEY]?.position });
      return;
    }
    const state = event.state?.[STATE_KEY];
    void navigate(url, { pop: true, position: state?.position });
  }, { signal: lifetime.signal });
  window.addEventListener('scroll', () => {
    if (scrollFrame !== null) return;
    scrollFrame = requestAnimationFrame(() => { scrollFrame = null; remember(); });
  }, { passive: true, signal: lifetime.signal });
  window.addEventListener('pagehide', remember, { signal: lifetime.signal });
  remember();
  return () => {
    lifetime.abort();
    queue.stop();
    if (scrollFrame !== null) cancelAnimationFrame(scrollFrame);
    history.scrollRestoration = oldRestoration;
  };
}
