// npx tsx scripts/split/state.ts <plan.json> [--write] [--any]: MOVES A GIANT CLASS'S STATE INTO A CLASS OF ITS OWN (2026-12-27).
// `Game` (src/game/game.ts) held 234 fields every feature reaches into. This takes the fields a plan names, with their
// comments and first values, into a class in a file of its own; the giant keeps one field holding it; and every
// `x.lift` in the program that is the giant's own (found by its type, not its name) becomes `x.below.lift`. No statement
// changes otherwise. What it cannot follow it says and will not write over: a field whose first value reads `this`, a
// field taken apart (`const { lift } = game`). Names asked of an `any` (the films) are listed, and with --any moved too
// where what is asked is called `g`, `game` or `S.game`; scripts typed into the page (assets-src/_wf) are not looked at.
//
// plan.json: { "file": "src/game/game.ts", "class": "Game", "field": "below", "to": "src/game/below.ts", "name": "Below",
//   "about": "one line said at the new file's head", "fields": ["lift", "bolt", ...] or { "liftOld": "newName", ... } }
import fs from 'node:fs';
import path from 'node:path';
import type * as TS from 'typescript';
import { ts } from './ts5';

interface Plan { file: string; class: string; field: string; to: string; name: string; about: string; fields: string[] | Record<string, string> }
const plan = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) as Plan, write = process.argv.includes('--write');
const want = new Map(Array.isArray(plan.fields) ? plan.fields.map((f) => [f, f]) : Object.entries(plan.fields));
const root = process.cwd(), abs = (f: string) => path.resolve(root, f).split(path.sep).join('/');
const cfg = ts.getParsedCommandLineOfConfigFile(abs('tsconfig.json'), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: (d) => { throw new Error(String(d.messageText)); } })!;
const program = ts.createProgram(cfg.fileNames, cfg.options), checker = program.getTypeChecker();
const home = program.getSourceFile(abs(plan.file))!, text = home.text;
const cls = home.statements.find((s): s is TS.ClassDeclaration => ts.isClassDeclaration(s) && s.name?.text === plan.class)!;
const wrong: string[] = [], loose: string[] = [];
const at = (n: TS.Node) => { const sf = n.getSourceFile(); return `${path.relative(root, sf.fileName).split(path.sep).join('/')}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}`; };

// ---- the fields, each with the comments above it
const moved = new Map<TS.Node, string>(), cuts: [number, number][] = [], said: string[] = [];
let prevEnd = cls.members.pos;
for (const m of cls.members) {
  const from = prevEnd;
  prevEnd = m.getEnd();
  if (!ts.isPropertyDeclaration(m) || !want.has(m.name.getText(home))) continue;
  const name = m.name.getText(home), to = want.get(name)!;
  const reads = (n: TS.Node): boolean => n.kind === ts.SyntaxKind.ThisKeyword || !!n.forEachChild((c) => reads(c) || undefined);
  if (m.initializer && reads(m.initializer)) wrong.push(`${at(m)} ${name}: its first value reads this`);
  // (a comment on the last member's own line is that member's)
  const nl = text.indexOf('\n', from), start = nl >= 0 && nl < m.getStart(home) ? nl + 1 : from;
  let end = text.indexOf('\n', m.getEnd());
  if (!/^\s*(\/\/.*)?\r?$/.test(text.slice(m.getEnd(), end))) end = m.getEnd();
  const t = text.slice(start, end), nameAt = m.name.getStart(home) - start;
  said.push((t.slice(0, nameAt) + to + t.slice(nameAt + name.length)).replace(/^\s*\n/, ''));
  cuts.push([start, end + 1]);
  moved.set(m, to);
  want.delete(name);
}
if (want.size) wrong.push(`no such field: ${[...want.keys()].join(', ')}`);

// ---- every use of one of them
const names = new Set(Array.isArray(plan.fields) ? plan.fields : Object.keys(plan.fields));
const edits = new Map<TS.SourceFile, [number, number, string][]>();
const inCut = (p: number) => cuts.some(([a, b]) => p >= a && p < b);
let n = 0;
for (const sf of program.getSourceFiles()) {
  if (sf.fileName.includes('node_modules')) continue;
  const visit = (x: TS.Node): void => {
    if (ts.isPropertyAccessExpression(x) && names.has(x.name.text)) {
      const sym = checker.getSymbolAtLocation(x.name), d = sym?.declarations?.find((d) => moved.has(d));
      if (d) { n++; edits.set(sf, [...(edits.get(sf) ?? []), [x.name.getStart(sf), x.name.getEnd(), `${plan.field}.${moved.get(d)}`]]); }
      else if (!sym && /^(g|game|S\.game|this)$/.test(x.expression.getText(sf))) {
        loose.push(`${at(x)} ${x.getText(sf).slice(0, 60)}`);
        if (process.argv.includes('--any')) edits.set(sf, [...(edits.get(sf) ?? []), [x.name.getStart(sf), x.name.getEnd(), `${plan.field}.${Array.isArray(plan.fields) ? x.name.text : plan.fields[x.name.text]}`]]);
      }
    }
    if (ts.isObjectBindingPattern(x)) { const type = checker.getTypeAtLocation(x); for (const e of x.elements) if (type.getProperty((e.propertyName ?? e.name).getText(sf))?.declarations?.some((d) => moved.has(d))) wrong.push(`${at(x)} takes ${e.getText(sf)} apart`); }
    x.forEachChild(visit);
  };
  visit(sf);
}

// ---- what the fields' own words use, for the new file's imports; and what the giant's file no longer uses
const uses = (node: TS.Node, out: Map<TS.Symbol, boolean>, inType = false): void => {
  if (ts.isIdentifier(node)) { const s = checker.getSymbolAtLocation(node); if (s) out.set(s, (out.get(s) ?? false) || !inType); return; }
  node.forEachChild((c) => uses(c, out, inType || ts.isTypeNode(c) && !ts.isExpressionWithTypeArguments(c)));
};
const needs = new Map<TS.Symbol, boolean>();
for (const m of moved.keys()) uses(m, needs);
const left = new Set<TS.Symbol>();
const walkLeft = (x: TS.Node): void => {
  if (moved.has(x) || ts.isImportDeclaration(x)) return;
  if (ts.isIdentifier(x)) { let s = checker.getSymbolAtLocation(x); if (ts.isShorthandPropertyAssignment(x.parent)) s = checker.getShorthandAssignmentValueSymbol(x.parent); if (ts.isExportSpecifier(x.parent)) s = checker.getExportSpecifierLocalTargetSymbol(x.parent) ?? s; if (s) left.add(s); }
  x.forEachChild(walkLeft);
};
walkLeft(home);
const relTo = (spec: string) => {
  if (!spec.startsWith('.')) return spec;
  const r = path.relative(path.dirname(abs(plan.to)), path.resolve(path.dirname(home.fileName), spec)).split(path.sep).join('/');
  return r.startsWith('.') ? r : `./${r}`;
};
const imports: string[] = [], homeEdits: [number, number, string][] = [];
for (const s of home.statements) {
  if (!ts.isImportDeclaration(s) || !s.importClause) continue;
  const spec = (s.moduleSpecifier as TS.StringLiteral).text, c = s.importClause, nb = c.namedBindings;
  if (nb && ts.isNamespaceImport(nb)) { const y = checker.getSymbolAtLocation(nb.name)!; if (needs.has(y)) imports.push(`import ${needs.get(y) ? '' : 'type '}* as ${nb.name.text} from '${relTo(spec)}';`); continue; }
  if (!nb || !ts.isNamedImports(nb)) continue;
  const mine = nb.elements.filter((e) => needs.has(checker.getSymbolAtLocation(e.name)!));
  if (mine.length) {
    const value = (e: TS.ImportSpecifier) => !c.isTypeOnly && !e.isTypeOnly && needs.get(checker.getSymbolAtLocation(e.name)!)!, any = mine.some(value);
    imports.push(`import ${any ? '' : 'type '}{ ${mine.map((e) => `${any && !value(e) ? 'type ' : ''}${e.propertyName ? `${e.propertyName.text} as ` : ''}${e.name.text}`).join(', ')} } from '${relTo(spec)}';`);
  }
  const gone = mine.filter((e) => !left.has(checker.getSymbolAtLocation(e.name)!));
  if (gone.length === nb.elements.length && !c.name) homeEdits.push([s.getStart(home), s.getEnd() + 1, '']);
  else if (gone.length) homeEdits.push([nb.getStart(home), nb.getEnd(), `{ ${nb.elements.filter((e) => !gone.includes(e)).map((e) => e.getText(home)).join(', ')} }`]);
}
const tops = [...needs.keys()].flatMap((y) => (y.declarations ?? []).filter((d) => d.getSourceFile() === home && d !== cls && (d.parent === home || d.parent?.parent?.parent === home) && !ts.isImportSpecifier(d) && !ts.isNamespaceImport(d) && !ts.isImportClause(d)).map(() => y));
if (tops.length) imports.push(`import ${tops.some((y) => needs.get(y)) ? '' : 'type '}{ ${tops.map((y) => y.name).join(', ')} } from '${relTo(`./${path.basename(plan.file, '.ts')}`)}';`);

const toRel = (() => { const r = path.relative(path.dirname(home.fileName), abs(plan.to)).replace(/\.ts$/, '').split(path.sep).join('/'); return r.startsWith('.') ? r : `./${r}`; })();
const file = [...plan.about.split('\n').map((l) => `// ${l}`), '', ...(imports.length ? [...imports, ''] : []), `export class ${plan.name} {`, said.join('\n'), '}', ''].join('\n');
console.log(`${moved.size} fields of ${plan.class}, ${n} uses in ${edits.size} files -> ${plan.to}`);
if (loose.length) console.log(`  asked of an any, by hand:\n    ${loose.join('\n    ')}`);
if (wrong.length) { console.log(`  CANNOT:\n    ${wrong.join('\n    ')}`); process.exit(1); }
if (!write) { console.log(file); process.exit(0); }

const apply = (src: string, list: [number, number, string][]) => { for (const [a, b, r] of [...list].sort((x, y) => y[0] - x[0])) src = src.slice(0, a) + r + src.slice(b); return src; };
for (const [sf, list] of edits) if (sf !== home) fs.writeFileSync(sf.fileName, apply(sf.text, list));
const lastImport = [...home.statements].filter((s) => ts.isImportDeclaration(s)).pop()!.getEnd();
const first = Math.min(...cuts.map(([a]) => a));
homeEdits.push(...(edits.get(home) ?? []).filter(([a]) => !inCut(a)), ...cuts.map(([a, b]): [number, number, string] => [a, b, a === first ? `  /** ${plan.about.split(/[:.;]/)[0].replace(/\s+/g, ' ')} (${plan.to}) */\n  readonly ${plan.field} = new ${plan.name}();\n` : '']), [lastImport, lastImport, `\nimport { ${plan.name} } from '${toRel}';`]);
fs.writeFileSync(home.fileName, apply(text, homeEdits));
fs.writeFileSync(abs(plan.to), file);
console.log('written: now node scripts/typecheck.mjs');
