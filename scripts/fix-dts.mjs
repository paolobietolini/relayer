// tsc keeps the ".ts" extension in generated declaration imports; consumers need ".js".
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = 'dist/types';
for (const file of readdirSync(dir)) {
  if (!file.endsWith('.d.ts')) continue;
  const path = join(dir, file);
  const src = readFileSync(path, 'utf8');
  writeFileSync(path, src.replace(/(from\s+['"]\.{1,2}\/[^'"]*)\.ts(['"])/g, '$1.js$2'));
}
