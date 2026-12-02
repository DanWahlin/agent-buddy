/**
 * Compiles the firmware's animation engine to WebAssembly for the desktop app.
 *
 * The sources are the device's own, from firmware/AgentCompanion/src, so the
 * desktop draws exactly what the device draws. The result is committed
 * (prebuilt/engine.js), so only someone changing the engine or the firmware's
 * animation code needs to run this, and Emscripten (`em++` on PATH):
 * `brew install emscripten`, or https://emscripten.org. A test fails until it
 * is rebuilt after such a change.
 *
 *   npm run build:engine
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { compiledSources, fingerprint } from './fingerprint.mjs';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'prebuilt', 'engine.js');

mkdirSync(dirname(out), { recursive: true });
const compiler = process.env.EMXX ?? 'em++';
try {
  execFileSync(compiler, [
    '-std=c++17', '-O3', '-Wall', '-Wextra', '-Werror',
    '-sUSE_ZLIB=1',
    '-sALLOW_MEMORY_GROWTH=1',
    '-sMODULARIZE=1',
    '-sEXPORT_NAME=createEngine',
    '-sENVIRONMENT=web,node',
    // One file, so the page needs no second fetch for the .wasm.
    '-sSINGLE_FILE=1',
    '-sEXPORTED_RUNTIME_METHODS=HEAPU8,UTF8ToString',
    // Pages allocate short UTF-8 command strings explicitly and free them after each call.
    '-sEXPORTED_FUNCTIONS=_malloc,_free',
    ...compiledSources,
    '-o', out,
  ], { stdio: 'inherit' });
} catch (error) {
  if (error.code === 'ENOENT') {
    console.error('em++ was not found. Install Emscripten (brew install emscripten) and try again.');
    process.exit(1);
  }
  throw error;
}
// Older Emscripten builds add a space here even when the same symbol is minified elsewhere.
const generated = readFileSync(out, 'utf8').replace('var createEngine =', 'var createEngine=');
writeFileSync(out, generated);
// Emscripten writes CommonJS; the workspace is ES modules, so say so here.
writeFileSync(join(dirname(out), 'package.json'), '{ "type": "commonjs" }\n');
writeFileSync(join(dirname(out), 'sources.sha256'), fingerprint() + '\n');
console.log('built the device engine: ' + out);
