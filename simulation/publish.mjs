import fs from 'node:fs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { DEFAULT_STATIONS_DATA } from '../backend/src/data/defaultStationScenarios.js';
const root = new URL('./', import.meta.url);
const modelSource=fs.readFileSync(new URL('props.gd',root),'utf8');
const models=new Set([...modelSource.matchAll(/^\t\t((?:"[a-z_]+"(?:, )?)+):$/gm)].flatMap(match=>[...match[1].matchAll(/"([a-z_]+)"/g)].map(part=>part[1])));
const definitions = fs.readdirSync(new URL('scenes/', root)).filter(f=>/^station-\d{2}\.json$/.test(f)).map(f=>JSON.parse(fs.readFileSync(new URL('scenes/'+f, root))));
for (const def of definitions) {
  const scenario = DEFAULT_STATIONS_DATA.find(s=>s.urutan===def.number)?.skenarioConfig;
  assert.ok(scenario, 'Unknown scene number');
  assert.equal(def.code, scenario.kodeSkenario);
  assert.deepEqual(def.types, scenario.aksiTersedia.map(a=>a.tipeAksi));
  assert.equal(def.names.length, def.types.length);
  if (def.number !== 1) {
    assert.deepEqual(def.props.flatMap(p=>p.actions).sort(), def.types.map((_,i)=>i));
    for (const prop of def.props) {
      assert.equal(prop.position.length,3);
      assert.ok(models.has(prop.kind),`Unknown 3D model: ${prop.kind}`);
    }
  }
}
if (!process.argv.includes('--validate')) {
  const output = new URL('../frontend/public/godot-exports/',root);
  const html = fs.readFileSync(new URL('shared/index.html',output),'utf8')
    .replaceAll('index.', '/godot-exports/shared/index.')
    .replace('"executable":"index"','"executable":"/godot-exports/shared/index"')
    .replace('src="bridge.js"','src="/godot-exports/shared/bridge.js"');
  const manifest={};
  for(const def of definitions){
    const path=`station-${String(def.number).padStart(2,'0')}/`;
    fs.mkdirSync(new URL(path,output),{recursive:true});
    fs.writeFileSync(new URL(path+'index.html',output),html);
    manifest[def.code]={number:def.number,title:def.title,url:`/godot-exports/${path}index.html`};
  }
  fs.writeFileSync(new URL('../frontend/src/features/peserta/godotScenes.json',root),JSON.stringify(manifest,null,2)+'\n');
  console.log(`Published ${definitions.length} scenes with one shared WASM engine to ${fileURLToPath(output)}`);
} else console.log(`Validated ${definitions.length} scene definitions against backend`);
