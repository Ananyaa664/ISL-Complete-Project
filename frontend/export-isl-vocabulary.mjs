import { build } from 'esbuild';
import fs from 'node:fs';

const result = await build({
  entryPoints: ['src/communicate-engine/src/data/islVocabulary.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
  external: [],
});

const code = result.outputFiles[0].text;
const output = await import(
  'data:text/javascript;base64,' + Buffer.from(code).toString('base64')
);

fs.writeFileSync(
  'islVocabulary.export.json',
  JSON.stringify(output.ISL_VOCABULARY, null, 2),
  'utf8'
);

console.log(`Exported ${output.ISL_VOCABULARY.length} vocabulary entries.`);
