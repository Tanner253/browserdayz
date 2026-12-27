// npx tsx scripts/split/imports.ts [file...]: THE IMPORTS A FILE NO LONGER USES, TAKEN OUT (2026-12-27). After code is
// moved by hand the type-check names them one by one; this drops them all, and touches nothing else. With no file said:
// every changed TypeScript file.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ts } from './ts5';

const root = process.cwd(), said = process.argv.slice(2);
const files = (said.length ? said : execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).split('\n').map((l) => l.slice(3))).filter((f) => /\.ts$/.test(f) && fs.existsSync(f)).map((f) => path.resolve(root, f).split(path.sep).join('/'));
const host: import('typescript').LanguageServiceHost = {
  getCompilationSettings: () => ({ target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, noResolve: true }),
  getScriptFileNames: () => files, getScriptVersion: () => '1', getCurrentDirectory: () => root, getDefaultLibFileName: ts.getDefaultLibFilePath,
  getScriptSnapshot: (f) => (fs.existsSync(f) ? ts.ScriptSnapshot.fromString(fs.readFileSync(f, 'utf8')) : undefined), fileExists: fs.existsSync, readFile: (f) => fs.readFileSync(f, 'utf8'),
};
const service = ts.createLanguageService(host);
for (const f of files) {
  const text = fs.readFileSync(f, 'utf8');
  const edits = service.organizeImports({ type: 'file', fileName: f, mode: ts.OrganizeImportsMode.RemoveUnused }, { newLineCharacter: text.includes('\r\n') ? '\r\n' : '\n', insertSpaceAfterCommaDelimiter: true, insertSpaceAfterOpeningAndBeforeClosingNonemptyBraces: true }, { quotePreference: 'single' }).flatMap((c) => c.textChanges);
  if (!edits.length) continue;
  let out = text;
  for (const e of [...edits].sort((a, b) => b.span.start - a.span.start)) out = out.slice(0, e.span.start) + e.newText + out.slice(e.span.start + e.span.length);
  if (out !== text) { fs.writeFileSync(f, out); console.log(`${path.relative(root, f)}: ${text.split('\n').length - out.split('\n').length} lines fewer`); }
}
