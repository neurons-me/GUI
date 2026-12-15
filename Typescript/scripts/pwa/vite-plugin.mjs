// A Vite plugin that makes a this.gui site installable: manifest.webmanifest, the icons, sw.js, and the head tags / register
// script in index.html. Opt in from the site's vite.config:
//
//   import { thisGuiPwa } from 'this.gui/scripts/pwa/vite-plugin.mjs';   // or a relative path to this file
//   plugins: [react(), thisGuiPwa({ name: 'cleaker.me', shortName: 'cleaker', themeColor: '#4fa99b', backgroundColor: '#f2f7f7' })]
//
// Build only: the files are emitted into the bundle (vite build); vite dev does not register a worker.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ICON_FILES_DIR, buildWebManifest, pwaHeadTags, registerSnippet, serviceWorkerSource } from './core.mjs';

export function thisGuiPwa(options = {}) {
  const iconsDir = options.iconsDir || ICON_FILES_DIR;
  return {
    name: 'this-gui-pwa',
    apply: 'build',
    transformIndexHtml() {
      return [
        ...pwaHeadTags(options),
        { tag: 'script', children: registerSnippet(options), injectTo: 'body' },
      ];
    },
    generateBundle(_o, bundle) {
      // The SVG icon (icon.svg, from make-svg-icons.mjs) ships next to the PNGs and is listed in the manifest when present.
      const svgPath = path.join(iconsDir, 'icon.svg');
      const hasSvg = fs.existsSync(svgPath);
      const manifest = buildWebManifest(options);
      if (hasSvg && !options.icons) manifest.icons = [...manifest.icons, { src: '/pwa/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }];
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: JSON.stringify(manifest, null, 2) + '\n' });
      for (const f of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png']) {
        const p = path.join(iconsDir, f);
        if (!fs.existsSync(p)) throw new Error('this-gui-pwa: icon missing: ' + p + ' (run scripts/pwa/make-icons.mjs)');
        this.emitFile({ type: 'asset', fileName: 'pwa/' + f, source: fs.readFileSync(p) });
      }
      // The shell: the entry page's own build files (what a first offline open needs), named by the build itself.
      const shell = new Set();
      for (const [name, item] of Object.entries(bundle)) {
        if (item.type === 'chunk' && item.isEntry) { shell.add('/' + name); for (const i of item.imports || []) shell.add('/' + i); }
        if (item.type === 'asset' && /\.css$/.test(name) && !/material-symbols/.test(name)) shell.add('/' + name);
      }
      if (hasSvg) this.emitFile({ type: 'asset', fileName: 'pwa/icon.svg', source: fs.readFileSync(svgPath) });
      const iconBytes = ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', ...(hasSvg ? ['icon.svg'] : [])].map((f) => fs.readFileSync(path.join(iconsDir, f)));
      // icon bytes too: a changed icon under the same name must drop the old cache-first copy
      const version = crypto.createHash('sha256').update([...shell].sort().join('|') + JSON.stringify(manifest)).update(Buffer.concat(iconBytes)).digest('hex').slice(0, 12);
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: serviceWorkerSource({ version, shell: [...shell, ...manifest.icons.map((i) => i.src)] }) });
    },
  };
}

