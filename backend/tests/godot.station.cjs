// Run from repository root after godot.setup.cjs; Playwright stays in the local QA toolbox.
const { chromium } = require('../../.qa/node_modules/playwright');
const { PrismaClient } = require('@prisma/client');
const fs = require('fs'), assert = require('assert/strict');
const checks = [], errors = [], failures = [];
const pass = name => { checks.push(name); console.log('PASS', name); };
const fixture = JSON.parse(fs.readFileSync('.qa/godot-fixture.json'));
const number=fixture.station || 1, key=String(number).padStart(2,'0');
const definition=JSON.parse(fs.readFileSync(`simulation/scenes/station-${key}.json`));
const types=definition.types;
const creds = JSON.parse(fs.readFileSync('.local/database.json'));
const db = new PrismaClient({datasources:{db:{url:`postgresql://osce:${creds.password}@127.0.0.1:55432/osce_local`}}});
let browser, page;
async function currentFrame() {
 const element=await page.locator('iframe').elementHandle();
 return await element.contentFrame();
}
(async()=>{
 browser = await chromium.launch({channel:'msedge',headless:true});
 page = await browser.newPage({viewport:{width:1440,height:1200}});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400)failures.push({url:r.url(),status:r.status()})});
 await page.goto('http://127.0.0.1:5173/masuk');
 await page.locator('#login-email').fill(fixture.email);
 await page.locator('#login-password').fill(fixture.password);
 await page.getByRole('button',{name:'Masuk',exact:true}).click();
 await page.getByRole('button',{name:'Masuk Station',exact:true}).click();
 await page.locator('iframe').waitFor();
 let frame = await currentFrame();
 await frame.waitForFunction(()=>window.osceState?.ready && !window.osceState.locked,null,{timeout:45000});
 assert.equal(await frame.evaluate(()=>window.osceState.scenario),definition.code);
 assert.ok(frame.url().endsWith(`/station-${key}/index.html`));
 pass('Actual Godot WebAssembly renders and verifies active attempt through REST');
 const canvas=()=>frame.locator('#canvas');
 async function click(x,y) { const box=await canvas().boundingBox(); await canvas().click({position:{x:x*box.width/1100,y:y*box.height/720}}); }
 const normalize=v=>{const n=Math.hypot(...v);return v.map(x=>x/n)};
 const forward=normalize([-8,-7.5,-11]),right=normalize([11,0,-8]);
 const up=[right[1]*forward[2]-right[2]*forward[1],right[2]*forward[0]-right[0]*forward[2],right[0]*forward[1]-right[1]*forward[0]];
 const project=p=>{const v=p.map((n,i)=>n-[8,8,11][i]);return [550+v.reduce((s,n,i)=>s+n*right[i],0)*60,360-v.reduce((s,n,i)=>s+n*up[i],0)*60]};
 if(number===1) await click(405,338);
 else await click(...project(definition.props.find(p=>p.actions.includes(0)).position));
 await frame.waitForFunction(()=>window.osceState.selected===0);
 pass('Mouse raycast selects first scenario object in 3D room');
 const actionUrl=`**/api/participant/attempts/${fixture.attemptId}/actions`;
 let lostResponse = false, firstKey;
 await page.route(actionUrl,async route=>{
   if(route.request().method()!=='POST') return route.continue();
   firstKey=route.request().postDataJSON().idempotencyKey;
   const response=await route.fetch(); assert.ok(response.ok());
   await route.abort('connectionreset'); lostResponse=true;
 });
 await click(340,632);
 for(let n=0;n<50&&!lostResponse;n++) await page.waitForTimeout(100);
 assert.equal(lostResponse,true);
 await page.unroute(actionUrl);
 await page.waitForTimeout(1200);
 const retry=page.waitForRequest(r=>r.url().endsWith(`/attempts/${fixture.attemptId}/actions`) && r.method()==='POST');
 await click(340,632);
 assert.equal((await retry).postDataJSON().idempotencyKey,firstKey);
 await frame.waitForFunction(type=>window.osceState.completed.includes(type) && !window.osceState.pending && !window.osceState.saving,types[0]);
 assert.equal(await db.actionLog.count({where:{stationAttemptId:fixture.attemptId}}),1);
 pass('Lost HTTP response retries the same idempotency key without duplicate records');
 for(let i=1;i<types.length;i++){
   if(number!==1){
     const prop=definition.props.find(p=>p.actions.includes(i));
     const before=await frame.evaluate(()=>window.osceState.selected);
     await click(...project(prop.position));
     const next=prop.actions[(prop.actions.indexOf(before)+1)%prop.actions.length];
     await frame.waitForFunction(index=>window.osceState.selected===index,next);
   }
   await canvas().press(String(i+1));
   await frame.waitForFunction(index=>window.osceState.selected===index,i);
   const response=page.waitForResponse(r=>r.url().endsWith(`/attempts/${fixture.attemptId}/actions`) && r.request().method()==='POST');
   await click(340,632);
   const r=await response; const data=await r.json();
   assert.ok(r.ok(),JSON.stringify(data));
   await frame.waitForFunction(type=>window.osceState.completed.includes(type) && !window.osceState.pending && !window.osceState.saving,types[i]);
 }
 const logs=await db.actionLog.findMany({where:{stationAttemptId:fixture.attemptId}});
 assert.equal(logs.length,types.length); assert.ok(logs.every(l=>l.isValid && l.payload.sumber==='godot-4.3'));
 assert.deepEqual(logs.map(l=>l.tipeAksi).sort(),[...types].sort());
 pass(`All ${types.length} actions and each object raycast persist valid PostgreSQL records`);
 await page.getByRole('heading',{name:'Riwayat Tindakan'}).scrollIntoViewIfNeeded();
 for(const type of types) await page.getByRole('cell',{name:type,exact:true}).waitFor();
 pass('Parent action history updates after Godot postMessage notification');
 await page.locator('iframe').evaluate(e=>e.scrollIntoView({block:'center'}));
 await page.locator('iframe').screenshot({path:`.qa/godot-${key}-working.png`});
 await page.reload();
 await page.locator('iframe').waitFor();
 frame=await currentFrame();
 await frame.waitForFunction(count=>window.osceState?.ready && window.osceState.completed.length===count,types.length,{timeout:45000});
 pass('Reload restores all actions from server without losing progress');
 await frame.evaluate(()=>{
   window.dispatchEvent(new MessageEvent('message',{source:window.parent,origin:'https://attacker.invalid',data:{type:'osce:lock'}}));
   window.dispatchEvent(new MessageEvent('message',{source:window,origin:location.origin,data:{type:'osce:lock'}}));
 });
 assert.equal(await frame.evaluate(()=>window.osceParentLocked),false);
 pass('Bridge rejects foreign-origin and wrong-source messages');
 if(process.argv.includes('--routing')) {
   const wrong=number===1?'02':'01';
   await page.locator('iframe').evaluate((el,url)=>{el.src=url},`/godot-exports/station-${wrong}/index.html`);
   await page.waitForFunction(suffix=>Array.from(document.querySelectorAll('iframe')).some(el=>el.contentWindow?.osceState?.ready && el.contentWindow.osceState.station===Number(suffix)),wrong,{timeout:45000});
   frame=page.frames().find(f=>f.url().endsWith(`/station-${wrong}/index.html`));
   assert.equal(await frame.evaluate(()=>window.osceState.locked),true);
   await canvas().press('1'); await click(340,632);
   assert.equal(await db.actionLog.count({where:{stationAttemptId:fixture.attemptId}}),types.length);
   pass('A scene that does not match the server scenario stays locked');
   await page.reload();
   await page.locator('iframe').waitFor();
   frame=await currentFrame();
   await frame.waitForFunction(()=>window.osceState?.ready && !window.osceState.locked,null,{timeout:45000});
 }
 const owned=await db.stationAttempt.findUnique({where:{id:fixture.attemptId},include:{examParticipant:{include:{session:true}}}});
 assert.ok(owned.examParticipant.session.nama.startsWith('QA Godot '));
 await db.stationAttempt.update({where:{id:fixture.attemptId},data:{mulaiAt:new Date(Date.now()-601000)}});
 await frame.waitForFunction(()=>window.osceState.locked,null,{timeout:15000});
 await canvas().press('1');
 await click(340,632);
 await page.waitForTimeout(1000);
 assert.equal(await db.actionLog.count({where:{stationAttemptId:fixture.attemptId}}),types.length);
 await page.locator('iframe').evaluate(e=>e.scrollIntoView({block:'center'}));
 await page.locator('iframe').screenshot({path:`.qa/godot-${key}-locked.png`});
 pass('Server expiry locks Godot controls and cannot add an action');
 const denied = await page.evaluate(async ({id,type})=>{
   const {token}=JSON.parse(sessionStorage.getItem('osce.auth'));
   const r=await fetch(`/api/participant/attempts/${id}/actions`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({tipeAksi:type,payload:{},clientTimestamp:new Date().toISOString(),idempotencyKey:crypto.randomUUID()})});
   return r.status;
 },{id:fixture.attemptId,type:types[0]});
 assert.equal(denied,409);
 pass('Backend independently rejects action after expiry (409)');
 assert.deepEqual(errors,[]);
 pass('No browser JavaScript errors');
 console.log('HTTP diagnostics',JSON.stringify(failures));
 fs.writeFileSync(`.qa/godot-${key}-results.json`,JSON.stringify({station:number,scenario:definition.code,attemptId:fixture.attemptId,checkedAt:new Date().toISOString(),checks,errors,httpDiagnostics:failures},null,2));
})().catch(async e=>{console.error(e);await page?.screenshot({path:`.qa/godot-${key}-failure.png`,fullPage:true}).catch(()=>{});process.exitCode=1}).finally(async()=>{await db.$disconnect();await browser?.close()});
