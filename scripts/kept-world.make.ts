// The map written down for kept-world.mjs, which says why: npx tsx scripts/kept-world.make.ts <file>
import fs from 'node:fs';
import v8 from 'node:v8';
import { generateWorld } from '../src/world/worldgen';

const s = new v8.Serializer();
s.writeHeader();
s.writeValue(generateWorld());
fs.writeFileSync(process.argv[2], s.releaseBuffer());
