// The pictures of things in one file: three hundred small ones were two fifths of all the files a first visit asked for
// (2026-12-27). The very bytes `npm run icons` made, end to end behind a list of where each is, so nothing is
// compressed a second time; named by what is in it, so that it may be kept for ever. Read by src/ui/icon-pack.ts.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

const DIR = path.resolve('public/assets/icons');

/** four bytes the length of the list; the list, {id: [what it was made from, where, how long]}; the pictures */
function pack(): Buffer {
  const made = JSON.parse(fs.readFileSync(path.join(DIR, 'index.json'), 'utf8')) as Record<string, string>, list: Record<string, [string, number, number]> = {}, files: Buffer[] = [];
  let at = 0;
  for (const [id, sig] of Object.entries(made)) {
    const file = path.join(DIR, `${id.replace(/^slot:/, 'slot-')}.webp`);
    if (!fs.existsSync(file)) continue;
    const b = fs.readFileSync(file);
    list[id] = [sig, at, b.length];
    at += b.length;
    files.push(b);
  }
  const head = Buffer.from(JSON.stringify(list)), n = Buffer.alloc(4);
  n.writeUInt32LE(head.length);
  return Buffer.concat([n, head, ...files]);
}

export function iconPack(): Plugin {
  const bytes = pack(), name = `assets/icons-${createHash('sha1').update(bytes).digest('hex').slice(0, 10)}.bin`;
  return {
    name: 'icon-pack',
    config: () => ({ define: { __ICONS__: JSON.stringify(`/${name}`) } }),
    configureServer(server) {
      // (made again at each asking: `npm run icons` may have been run since the page was started)
      server.middlewares.use(`/${name}`, (_req, res) => (res.setHeader('cache-control', 'no-store'), res.end(pack())));
    },
    // (the built site served here keeps its files as the live one does, vercel.json: the start is timed on it)
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith('/assets/') && !/\.json(\?|$)/.test(req.url)) {
          const head = res.writeHead.bind(res);
          res.writeHead = ((code: number, headers: Record<string, string> = {}) => head(code, { ...headers, 'Cache-Control': 'public, max-age=31536000, immutable' })) as typeof res.writeHead;
        }
        next();
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: name, source: bytes });
    },
  };
}
