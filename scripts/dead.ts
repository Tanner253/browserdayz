// npx tsx scripts/dead.ts [--members] [--export] [--tests] [folder or file...]: WHAT NOTHING USES (2026-12-27, under a minute).
// It reads every TypeScript and JavaScript file of the repo with the compiler, starts from what really runs (the page,
// its workers, the server, the site's functions, the tests, the scripts, the dev pages) and follows every use from
// there, so a thing used only by another dead thing is dead too. It prints:
//   FILES    no entry reaches
//   DEAD     top-level functions, classes, constants and types nobody uses (exported or not)
//   MEMBERS  (--members) methods and fields of a class, `Game`'s in its folder too, that nobody names. A name the
//            scripts outside the compiler's sight mention (a headless game's .js) is marked `?`: look before deleting.
//   EXPORT   (--export) exported, but used only inside its own file: the word `export` can go
//   TESTS    (--tests) used by tests and dev pages only, not by the game: a fact, not a fault
// Exit 1 when there is a dead file or a dead top-level thing, so it can stand as a check.
import fs from 'node:fs';
import path from 'node:path';
import type * as TS from 'typescript';
import { ts } from './split/ts5';

const ROOT = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2), only = args.filter((a) => !a.startsWith('--')).map((a) => a.replace(/\\/g, '/').replace(/\/$/, ''));
const has = (f: string) => args.includes(f);
const rel = (f: string) => path.relative(ROOT, f).split(path.sep).join('/');

const t0 = Date.now(), lap = (s: string) => { if (has('--time')) console.error(`${((Date.now() - t0) / 1000).toFixed(1)} s ${s}`); };
const walkDir = (d: string, out: string[] = []): string[] => {
  if (!fs.existsSync(path.join(ROOT, d))) return out;
  for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = `${d}/${e.name}`;
    if (e.isDirectory()) walkDir(p, out); else out.push(p);
  }
  return out;
};
const everything = ['src', 'server', 'api', 'arena', 'test', 'scripts', 'tools', 'marketing', 'assets-src/_wf'].flatMap((d) => walkDir(d));
const code = [...everything.filter((f) => /\.(ts|mts|mjs|js)$/.test(f) && !f.startsWith('assets-src')), 'vite.config.ts'];
const program = ts.createProgram(code.map((f) => path.join(ROOT, f)), {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
  strict: true, skipLibCheck: true, resolveJsonModule: true, allowJs: true, checkJs: false, noEmit: true, types: ['node', 'vite/client'],
});
lap('read');
const checker = program.getTypeChecker();
const mine = program.getSourceFiles().filter((f) => !f.fileName.includes('node_modules') && !f.isDeclarationFile && !f.fileName.endsWith('.json'));
const byRel = new Map(mine.map((f) => [rel(f.fileName), f]));
const find = (from: string, spec: string) => {
  const p = path.posix.normalize(spec.startsWith('/') ? spec.slice(1) : path.posix.join(path.posix.dirname(from), spec));
  return [p, `${p}.ts`, p.replace(/\.js$/, '.ts'), `${p}/index.ts`].find((q) => byRel.has(q));
};

// ---- every thing that can be dead: top-level declarations, members of classes, and methods kept in a `<x>Methods` object
interface Thing { name: string; file: string; line: number; lines: number; kind: 'top' | 'member'; exported: boolean; users: Set<Thing | string> }
const things = new Map<TS.Node, Thing>();
const mk = (decl: TS.Node, name: string, sf: TS.SourceFile, kind: Thing['kind'], exported: boolean) => {
  const at = (p: number) => sf.getLineAndCharacterOfPosition(p).line + 1;
  things.set(decl, { name, file: rel(sf.fileName), line: at(decl.getStart(sf)), lines: at(decl.getEnd()) - at(decl.getStart(sf)) + 1, kind, exported, users: new Set() });
};
const exportedOf = (s: TS.Node) => ts.canHaveModifiers(s) && !!ts.getModifiers(s)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
for (const sf of mine) {
  const outs = new Set(checker.getSymbolAtLocation(sf) ? checker.getExportsOfModule(checker.getSymbolAtLocation(sf)!).map((s) => s.name) : []);
  for (const s of sf.statements) {
    if (ts.isVariableStatement(s)) {
      for (const d of s.declarationList.declarations) {
        if (!ts.isIdentifier(d.name)) continue;
        mk(d, d.name.text, sf, 'top', exportedOf(s) || outs.has(d.name.text));
        if (/Methods$/.test(d.name.text) && d.initializer && ts.isObjectLiteralExpression(d.initializer)) for (const m of d.initializer.properties) if (ts.isMethodDeclaration(m) && ts.isIdentifier(m.name)) mk(m, `${d.name.text}.${m.name.text}`, sf, 'member', false);
      }
    } else if ((ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s) || ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s) || ts.isEnumDeclaration(s)) && s.name) {
      mk(s, s.name.text, sf, 'top', exportedOf(s) || outs.has(s.name.text));
      const merged = ts.isInterfaceDeclaration(s) && checker.getSymbolAtLocation(s.name)?.declarations?.some((d) => ts.isClassDeclaration(d));
      if (ts.isClassDeclaration(s) || merged) for (const m of (s as TS.ClassDeclaration).members) {
        if (!m.name || !ts.isIdentifier(m.name) && !ts.isPrivateIdentifier(m.name)) continue;
        // (what an interface or a parent class asks for is used through them)
        const asked = ts.isClassDeclaration(s) && s.heritageClauses?.some((h) => h.types.some((t) => checker.getTypeAtLocation(t).getProperty(m.name!.getText(sf))));
        if (!asked) mk(m, `${s.name.text}.${m.name.getText(sf)}`, sf, 'member', false);
      }
    }
  }
}

const byName = new Map([...things.values()].filter((t) => t.kind === 'member').map((t) => [t.name, t]));

// ---- every use, and what holds it (a thing, or the file itself: what it does as it loads)
const imports = new Map<string, Set<string>>();
const use = (sym: TS.Symbol | undefined, by: Thing | string) => {
  if (!sym) return;
  if (sym.flags & ts.SymbolFlags.Alias) sym = checker.getAliasedSymbol(sym);
  for (const d of sym.declarations ?? []) { const t = things.get(d); if (t && t !== by) t.users.add(by); }
};
const loose = new Map<string, Set<Thing | string>>();
const wholeModule = (sym: TS.Symbol, by: Thing | string) => { for (const e of checker.getExportsOfModule(sym)) use(e, by); };
for (const sf of mine) {
  const f = rel(sf.fileName), out = new Set<string>();
  imports.set(f, out);
  for (const m of sf.text.matchAll(/(?:from\s*|import\s*\(?\s*|new URL\(\s*)(['"`])(\.{1,2}\/[^'"`]+?|\/src\/[^'"`]+?)(?:\?[\w&=]+)?\1/g)) { const t = find(f, m[2]); if (t) out.add(t); }
  const visit = (n: TS.Node, by: Thing | string): void => {
    const own = things.get(n);
    // (a constant made by calling something runs that call as the file loads, whether or not the constant is read)
    if (own) by = own.kind === 'top' && ts.isVariableDeclaration(n) && n.initializer && !ts.isFunctionLike(n.initializer) && !ts.isObjectLiteralExpression(n.initializer) && /[\w)]\(/.test(n.initializer.getText(sf)) ? f : own;
    if (ts.isImportDeclaration(n)) return;
    if (ts.isExportDeclaration(n)) return;
    if (ts.isExportAssignment(n)) { visit(n.expression, f); return; }
    // (one of two modules, chosen as it runs: the compiler folds their two types into one, so all of each is used)
    if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && ts.isAwaitExpression(n.parent) && ts.isConditionalExpression(n.parent.parent)) {
      const sym = checker.getSymbolAtLocation(n.arguments[0]);
      if (sym) wholeModule(sym, by);
    }
    if (ts.isObjectBindingPattern(n)) {
      const type = checker.getTypeAtLocation(n);
      for (const e of n.elements) use(type.getProperty((e.propertyName ?? e.name).getText(sf)), by);
    }
    if (ts.isIdentifier(n) || ts.isPrivateIdentifier(n)) {
      const p = n.parent, isName = (p as TS.NamedDeclaration).name === n && !ts.isPropertyAccessExpression(p) && !ts.isShorthandPropertyAssignment(p);
      if (!isName) {
        const sym = checker.getSymbolAtLocation(n);
        use(sym, by);
        // (a name asked of an `any`, as the films and the dev pages do, or of an interface a class may answer to: it may be anybody's)
        if (ts.isPropertyAccessExpression(p) && p.name === n && !sym?.declarations?.some((d) => things.has(d))) loose.set(n.text, (loose.get(n.text) ?? new Set()).add(by));
        if (ts.isShorthandPropertyAssignment(p)) use(checker.getShorthandAssignmentValueSymbol(p), by);
        const real = sym && sym.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(sym) : sym;
        if (real && real.flags & ts.SymbolFlags.ValueModule && !(ts.isPropertyAccessExpression(p) && p.expression === n) && !ts.isQualifiedName(p)) wholeModule(real, by);
      }
      return;
    }
    if (ts.isStringLiteralLike(n) && n.parent && (ts.isElementAccessExpression(n.parent) || ts.isLiteralTypeNode(n.parent))) use(checker.getSymbolAtLocation(n), by);
    if (ts.isPropertySignature(n) && own) { const m = /^Methods<typeof (\w+)>\['(\w+)'\]$/.exec(n.type?.getText(sf) ?? ''); if (m) byName.get(`${m[1]}.${m[2]}`)?.users.add(own); }
    n.forEachChild((c) => visit(c, by));
  };
  sf.forEachChild((c) => visit(c, f));
}

// (what a dev module gives out is taken by scripts typed into the page: src/dev/clip.ts)
for (const t of things.values()) if (t.file.startsWith('src/dev/') && t.exported) t.users.add(t.file);
for (const t of things.values()) if (t.kind === 'member') for (const by of loose.get(t.name.split('.')[1]) ?? []) t.users.add(by);

lap('uses');
// ---- from what runs, everything reached
const outside = everything.filter((f) => /\.(html|js|mjs|json|sh)$/.test(f)).concat('index.html', 'package.json').map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')] as const);
const htmlEntries = (keep: (f: string) => boolean) => outside.filter(([f]) => f.endsWith('.html') && keep(f)).flatMap(([f, t]) => [...t.matchAll(/(?:src=|from\s*|import\s*\(?\s*)["']([^"']+\.ts)["']/g)].map((m) => ({ page: t, file: find(f, m[1]) })).filter((x) => x.file));
const reach = (entries: string[], pages: { page: string; file?: string }[]) => {
  const files = new Set<string>(), todo = [...entries.filter((e) => byRel.has(e)), ...pages.map((p) => p.file!)];
  while (todo.length) { const f = todo.pop()!; if (files.has(f)) continue; files.add(f); for (const g of imports.get(f) ?? []) todo.push(g); }
  const live = new Set<Thing>();
  const alive = (u: Thing | string) => (typeof u === 'string' ? files.has(u) : live.has(u));
  // (what a dev page's own script takes from a module, and an api function's handler, are used by name from outside)
  for (const t of things.values()) if (pages.some((p) => p.file === t.file && t.exported && new RegExp(`\\b${t.name}\\b`).test(p.page))) live.add(t);
  for (let more = true; more;) { more = false; for (const t of things.values()) if (!live.has(t) && files.has(t.file) && [...t.users].some(alive)) { live.add(t); more = true; } }
  return { files, live };
};
const api = [...byRel.keys()].filter((f) => f.startsWith('api/') && !f.startsWith('api/_lib/'));
for (const t of things.values()) if (api.includes(t.file) && t.exported && /^(GET|POST|PUT|DELETE|OPTIONS|config|maxDuration)$/.test(t.name)) t.users.add(t.file);
const game = reach(['src/main.ts', 'server/index.ts', 'arena/server.ts', ...api], htmlEntries((f) => f === 'index.html'));
const all = reach(['src/main.ts', 'server/index.ts', 'arena/server.ts', ...api, 'vite.config.ts', ...[...byRel.keys()].filter((f) => /^(test|scripts|tools|marketing)\//.test(f) || f.startsWith('src/dev/') )], htmlEntries(() => true));

lap('reached');
// ---- the report
const wanted = (f: string) => /^(src|server|api|arena)\//.test(f) && (!only.length || only.some((o) => f === o || f.startsWith(`${o}/`)));
const say = (title: string, list: Thing[]) => {
  console.log(`\n${title}: ${list.length}, ${list.reduce((a, t) => a + t.lines, 0)} lines`);
  for (const t of list.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line)) console.log(`  ${t.file}:${t.line}  ${t.name}  (${t.lines})`);
};
const files = [...byRel.keys()].filter((f) => wanted(f) && !all.files.has(f));
console.log(`FILES no entry reaches: ${files.length}`);
for (const f of files) console.log(`  ${f}  (${byRel.get(f)!.text.split('\n').length})`);
const T = [...things.values()].filter((t) => wanted(t.file) && all.files.has(t.file));
const dead = T.filter((t) => t.kind === 'top' && !all.live.has(t));
say('DEAD top-level', dead);
if (has('--members')) {
  const words = outside.filter(([f]) => !byRel.has(f) || /^(tools|scripts|assets-src)/.test(f)).map(([, t]) => t).join('\n');
  const list = T.filter((t) => t.kind === 'member' && !all.live.has(t) && ![...dead].some((d) => t.name.startsWith(`${d.name}.`)));
  for (const t of list) if (new RegExp(`\\b${t.name.split('.')[1].replace('#', '')}\\b`).test(words)) t.name += ' ?';
  say('MEMBERS nobody names', list);
}
if (has('--export')) say('EXPORT not needed', T.filter((t) => t.kind === 'top' && t.exported && all.live.has(t) && [...t.users].every((u) => (typeof u === 'string' ? u : u.file) === t.file) && !api.includes(t.file)));
if (has('--tests')) say('TESTS and dev pages only', T.filter((t) => t.kind === 'top' && !t.file.startsWith('src/dev/') && !t.file.startsWith('src/trailer/') && all.live.has(t) && !game.live.has(t)));
process.exit(files.length || dead.length ? 1 : 0);
