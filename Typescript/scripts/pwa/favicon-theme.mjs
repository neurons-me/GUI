// The tab favicon follows the theme the GUI has selected: it draws the QR.me icon (qrme-svg.mjs) from the theme's own
// CSS custom properties (--palette-*) and sets <link rel="icon" type="image/svg+xml"> to it, again whenever the theme or
// the light/dark mode changes. The page's own PNG favicon stays as the fallback for browsers without SVG favicons.
//
// Only the tab icon can follow the theme: the installed app's icon is kept by the OS from install time.
import { paletteFromCssVars, qrMeIconColors, qrMeIconDataUri } from './qrme-svg.mjs';

export function currentMode(doc = document) {
  const root = doc.documentElement;
  const declared = root.getAttribute('data-mui-color-scheme') || root.getAttribute('data-theme-mode');
  if (declared === 'dark' || declared === 'light') return declared;
  const bg = getComputedStyle(doc.body).backgroundColor || getComputedStyle(root).getPropertyValue('--palette-background-default');
  const m = String(bg).match(/[\d.]+/g);
  if (m && m.length >= 3) return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) < 128 ? 'dark' : 'light';
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function themedFaviconHref({ size = 64 } = {}) {
  const cs = getComputedStyle(document.documentElement);
  const palette = paletteFromCssVars((n) => cs.getPropertyValue(n), currentMode());
  if (!palette.primary || !palette.background) return null;
  return qrMeIconDataUri({ size, colors: qrMeIconColors(palette), variant: 'favicon' });
}

function isAfterLastIcon(link) {
  const icons = [...document.head.querySelectorAll('link[rel~="icon"]')];
  return icons[icons.length - 1] !== link;
}

export function applyThemedFavicon(opts = {}) {
  const href = themedFaviconHref(opts);
  if (!href) return null;
  let link = document.querySelector('link[data-pwa-themed-favicon]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    link.type = 'image/svg+xml';
    link.setAttribute('data-pwa-themed-favicon', '');
    document.head.appendChild(link); // after the PNG links, so it wins where SVG favicons are supported
  }
  if (link.getAttribute('href') !== href) link.setAttribute('href', href);
  // The GUI's own favicon stack (namespaceFavicon.tsx useFavicon) detaches the page's other <link rel="icon"> tags while a
  // mark owns the tab. Put ours back, last, so the themed QR.me icon is the one the tab shows.
  if (!link.isConnected || document.head.lastElementChild !== link && isAfterLastIcon(link)) document.head.appendChild(link);
  return href;
}

/** Starts following the theme. Returns a function that stops. */
export function followThemeFavicon(opts = {}) {
  if (typeof document === 'undefined') return () => {};
  let queued = false;
  const update = () => { queued = false; try { applyThemedFavicon(opts); } catch { /* keep the PNG fallback */ } };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  update();
  const observer = new MutationObserver(queue);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class', 'data-mui-color-scheme', 'data-theme-mode'] });
  observer.observe(document.body, { attributes: true, attributeFilter: ['style', 'class'] });
  observer.observe(document.head, { childList: true }); // another favicon owner may detach ours
  const events = ['this.gui:themeId:changed', 'this.gui:themeMode:changed', 'storage'];
  events.forEach((e) => window.addEventListener(e, queue));
  const mq = matchMedia('(prefers-color-scheme: dark)');
  mq.addEventListener?.('change', queue);
  return () => { observer.disconnect(); events.forEach((e) => window.removeEventListener(e, queue)); mq.removeEventListener?.('change', queue); };
}

