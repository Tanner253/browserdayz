// A second working copy of the game beside this one, for a piece of work that must not break anybody else's pictures:
//   node scripts/lane.mjs add <name>      ../zona-lanes/<name> on the branch lane/<name>, with this copy's packages
//   node scripts/lane.mjs remove <name>   gone again, its branch kept
//   node scripts/lane.mjs tidy            every copy whose work is all in this branch, with nothing unsaved in it, gone;
//                                         and the test builds (dist-*) in the others. Run it after a merge: a copy is
//                                         1.2 GB, and fourteen of them with their builds filled the disk (2026-12-28)
// Its page: `VITE_CACHE=.vite npx vite --host 127.0.0.1 --port <a port of its own> --strictPort`, in its folder.
// The packages are a junction to this copy's, and git, asked to remove a copy, goes through it and deletes the real
// ones (it did, once): so the junction is unlinked first, and seen to be gone, before anything else is touched.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..'), [what, name] = process.argv.slice(2);
if (what === 'tidy') {
  const all = path.join(ROOT, '..', 'zona-lanes'), ask = (dir, ...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' }).trim(), here = ask(ROOT, 'rev-parse', 'HEAD');
  for (const n of fs.readdirSync(all)) {
    const at = path.join(all, n);
    if (!fs.existsSync(path.join(at, '.git'))) continue;
    for (const d of fs.readdirSync(at)) if (/^dist-/.test(d)) { fs.rmSync(path.join(at, d), { recursive: true, force: true }); console.log(`${n}: ${d} deleted`); }
    const ahead = +ask(at, 'rev-list', '--count', `${here}..HEAD`), unsaved = ask(at, 'status', '--short').split('\n').filter(Boolean).length;
    if (ahead || unsaved) console.log(`${n}: kept (${ahead} commits not in here, ${unsaved} files not committed)`);
    else execFileSync(process.execPath, [import.meta.filename, 'remove', n], { stdio: 'inherit' });
  }
  process.exit();
}
if (!/^(add|remove)$/.test(what ?? '') || !/^[a-z0-9-]+$/.test(name ?? '')) throw new Error('node scripts/lane.mjs add|remove <name>, or tidy');
const dir = path.join(ROOT, '..', 'zona-lanes', name), link = path.join(dir, 'node_modules');
const git = (...a) => execFileSync('git', a, { cwd: ROOT, stdio: 'inherit' });
if (what === 'add') {
  if (!fs.existsSync(dir)) git('worktree', 'add', '-q', dir, '-B', `lane/${name}`);
  if (!fs.existsSync(link)) fs.symlinkSync(path.join(ROOT, 'node_modules'), link, 'junction');
  console.log(dir);
} else {
  if (fs.lstatSync(link, { throwIfNoEntry: false })?.isSymbolicLink()) fs.unlinkSync(link);
  if (fs.existsSync(link)) throw new Error(`${link} is still there: nothing removed`);
  git('worktree', 'remove', '--force', dir);
  console.log(`${dir} removed; its work is on lane/${name}`);
}
