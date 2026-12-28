// The front page (2026-12-28, the owner: "lets redo the front end of the site"): what is seen at the bare address, in the
// same page as the game, so that PLAY goes nowhere. Its words are in index.html; its look and its script in src/front/.
// This puts the two into the page and takes the game's own tags out of it: src/front/gate.js writes them back at once
// for any address but the bare one, and src/front/front.js when PLAY is pressed.
import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

const read = (f: string) => fs.readFileSync(path.resolve('src/front', f), 'utf8');
/** a script without the lines that are only said to us */
const bare = (js: string) => js.replace(/^\s*\/\/.*\n/gm, '');
/** the game's tags, as the dev page has them (with the hour after them once a file has been saved) and as a build writes them */
const GAME = /[ \t]*<script type="module"[^>]*src="\/(?:src\/main\.ts(?:\?[^"]*)?|assets\/[^"]+)"[^>]*><\/script>\n?|[ \t]*<link rel="modulepreload"[^>]*>\n?|[ \t]*<link rel="stylesheet"[^>]*href="\/assets\/[^>]*>\n?/g;

/** where a computer's packed copies of the models are (leanOf in src/core/assets.ts, which chooses by the same rule) */
const LEAN = 'assets/lean/512-256';

export function frontPage(): Plugin[] {
  let out = 'dist', built = false;
  return [{
    name: 'front-page-films',
    // (a film not in public/front/ yet is not spoken of: no button that plays nothing. Before the build looks for what the page names)
    transformIndexHtml: { order: 'pre', handler: (html) => html.replace(/<!--with:([\w. -]+)-->([\s\S]*?)<!--\/with-->/g, (_, need: string, part: string) => (need.split(' ').every((f) => fs.existsSync(path.resolve('public/front', f))) ? part : '')) },
  }, {
    name: 'front-page',
    configResolved: (c) => void ((out = path.resolve(c.root, c.build.outDir)), (built = c.command === 'build')),
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        if (!html.includes('<!--front:gate-->')) return html;
        const tags = (html.match(GAME) ?? []).map((t) => t.trim());
        if (!tags.some((t) => t.startsWith('<script'))) throw new Error('front-page: the game’s own script was not found in the page');
        // (`</` would end the script it is written in)
        const said = JSON.stringify(tags).replaceAll('</', '<\\/');
        return html
          .replace(GAME, '')
          .replace('<!--front:css-->', () => `<style id="front-css">\n${fs.readFileSync(path.resolve('src/ui/tokens.css'), 'utf8')}${read('front.css')}</style>`.replace(/\/\*[\s\S]*?\*\/\n?/g, ''))
          .replace('<!--front:gate-->', () => `<script>\n${bare(read('gate.js')).replace("'/*TAGS*/'", () => said)}</script>`)
          .replace('<!--front:js-->', () => `<script>\n${bare(read('front.js')).replace("'/*AHEAD*/'", String(built)).replace("'/*SHEETS*/'", () => (built ? '[]' : `['<link rel="stylesheet" href="/src/ui/style.css">']`))}</script>`);
      },
    },
    handleHotUpdate({ file, server }) {
      if (/src[\\/]front[\\/]/.test(file)) server.ws.send({ type: 'full-reload' });
    },
    /** front-ahead.json: what the front page has the browser fetch while it is read, by the addresses the game asks by */
    writeBundle(_, bundle) {
      const has = (f: string) => fs.existsSync(path.join(out, f));
      if (!has('assets/versions.json')) return;
      const v = JSON.parse(fs.readFileSync(path.join(out, 'assets/versions.json'), 'utf8')) as Record<string, string>;
      const list: string[] = Object.keys(bundle).filter((f) => /(^|\/)(world\.worker-[\w-]+\.js|[\w.-]+\.wasm)$/.test(f)).map((f) => `/${f}`);
      // (the map beside its worker, first of all: the longest wait of a start. The vite config's worldFile writes it, maybe after this)
      list.unshift(...list.filter((f) => /world\.worker/.test(f)).map((f) => f.replace(/\.js$/, '.bin')));
      for (const rel of JSON.parse(fs.readFileSync(path.resolve('src/core/first-files.json'), 'utf8')) as string[]) {
        // ('!': as it was made; the rest as `ahead` in src/core/assets.ts chooses them)
        let at = rel.replace(/^!/, '');
        const of = (dir: string, ext: string) => `${dir}/${at.slice('assets/'.length).replace(/\.\w+$/, '')}.${v[at]}.${ext}`;
        if (rel[0] !== '!') at = at.endsWith('.glb') ? [...(/holo_sight/.test(at) ? [] : [of(`${LEAN}k`, 'glb')]), of(LEAN, 'glb'), at].find((f) => v[f])! : [of('assets/first', 'webp'), at].find((f) => v[f])!;
        if (at && v[at]) list.push(`/${at}?v=${v[at]}`);
      }
      const bytes = list.reduce((n, f) => { const file = path.join(out, f.split('?')[0]); return n + (fs.existsSync(file) ? fs.statSync(file).size : 0); }, 0);
      fs.writeFileSync(path.join(out, 'front-ahead.json'), JSON.stringify(list));
      this.info(`the front page fetches ahead ${list.length} files, ${(bytes / 1048576).toFixed(0)} MB`);
    },
  }];
}
