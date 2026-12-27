// A classic script lets the standalone design preview share the player's tag
// reader even when browsers block ES module imports under file://.
import { readFileSync, writeFileSync } from 'node:fs'
import ts from 'typescript'

const source = readFileSync('src/lib/audioMetadata.ts', 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS }
})
writeFileSync('docs/preview/studio/metadata.js',
  '// Generated from src/lib/audioMetadata.ts by node scripts/build-studio-metadata.mjs\n' +
  'const studioTags = (exports => {\n' + outputText + 'return exports.readTags\n})({})\n')
