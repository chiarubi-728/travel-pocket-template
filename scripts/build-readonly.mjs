import {fileURLToPath} from 'node:url';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve, join} from 'node:path';
import {validate} from './readonly/project.mjs';
import {render} from './readonly/render.mjs';

async function json(path, name) {
  const bytes = await readFile(path, 'utf8');
  let data;
  try { data = JSON.parse(bytes); }
  catch { throw Error(name + ' 不是合法 JSON'); } // Do not echo fragments of the source.
  // JSON.parse silently keeps the last duplicate. Count actual member names
  // (skipping string values) before accepting a selection or mode.
  if (name === '設定檔') {
    validate(data);
    const unique = Object.keys(data).length + Object.keys(data.pages).length +
      (typeof data.palette === 'object' ? Object.keys(data.palette).length : 0);
    const keys = [...bytes.matchAll(/"(?:\\.|[^"\\])*"\s*(:)?/g)].filter(m => m[1]);
    if (unique !== keys.length) throw Error('設定檔含重複欄位');
  }
  return data;
}

export async function build(configFile, tripFile, outDir) {
  const config = await json(configFile, '設定檔');
  const trip = await json(tripFile, '旅程');
  const html = await render(config, trip);
  // Exclusive new root: never mix with a previous selection or a full build.
  const out = resolve(outDir);
  await mkdir(out);
  await mkdir(join(out, 'static'));
  for (const path of ['static/index.html', 'travel-pocket.html']) {
    await writeFile(join(out, path), html, {flag:'wx'});
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.length !== 3 || args.some(arg => !arg.trim())) {
      throw Error('node scripts/build-readonly.mjs CONFIG.json TRIP.json NEW_OUTPUT_DIR');
    }
    await build(...args);
    console.log('唯讀輸出完成', resolve(args[2]));
  } catch (error) {
    console.error(error.code === 'EEXIST' ? '請指定全新的輸出目錄' : error.message);
    process.exitCode = 1;
  }
}
