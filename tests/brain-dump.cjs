const assert=require('node:assert/strict');
const fs=require('node:fs');
const {itemsFromText,taskId,validItems}=require('../brain-dump.js');
(async()=>{
 const items=itemsFromText('Vender celular\n\nPreocupada com janeiro');assert.equal(items.length,2);assert(items.every(x=>x.kind==='note'));items[0].taskId='linked';
 assert.equal(itemsFromText('Vender celular',items)[0].id,items[0].id);assert.equal(itemsFromText('Vender celular',items)[0].taskId,'linked');
 assert.equal(await taskId('a','d','i'),await taskId('a','d','i'));assert.notEqual(await taskId('a','d','i'),await taskId('b','d','i'));assert(validItems(items));
 const {chromium}=require('playwright');const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1200,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const index=fs.readFileSync('index.html','utf8'),html=index.match(/<section class="page" data-page="todoist">([\s\S]*?)<\/section>\s*\n\s*<section class="page" data-page="reunioes">/)[0].split('<section class="page" data-page="reunioes">')[0];
 await page.route('http://localhost:3000/**',route=>route.fulfill({body:'<!doctype html><html><body>'+html+'</body></html>',contentType:'text/html'}));await page.goto('http://localhost:3000');
 await page.evaluate(()=>{
 window.currentUserId='owner-a';window.records={os_brain_dumps:[],os_tasks:[],os_task_lists:[]};
 window.sb={from(table){let mode='read',payload,filters=[],single=false;const q={select(){return q},eq(k,v){filters.push([k,v]);return q},order(){return q},range(){return q},single(){single=true;return q},maybeSingle(){single=true;return q},insert(p){mode='insert';payload=p;return q},upsert(p){mode='upsert';payload=p;return q},update(p){mode='update';payload=p;return q},then(ok,bad){let data,error=null;if(mode==='insert'||mode==='upsert'){if(records[table].some(x=>x.id===payload.id)){data=[];if(mode==='insert')error={code:'23505'};}else{const row={status:'open',priority:1,description:'',...structuredClone(payload)};records[table].push(row);data=[row];}}else {data=records[table].filter(r=>filters.every(([k,v])=>r[k]===v));if(mode==='update')data.forEach(r=>Object.assign(r,structuredClone(payload)));}return Promise.resolve({data:single?data[0]||null:structuredClone(data),error}).then(ok,bad)}};return q;}};
 window.loadTodoistTasks=async()=>{const data=await NativeTasks.call();NativeTasks.render(data);return data};window.loadJamesTodoist=async()=>{};window.todoistCall=b=>NativeTasks.call(b);window.callEdge=async()=>({text:'Comprar material\nConversar sobre projeto'});window.openOSPage=()=>{};
 });
 await page.addStyleTag({path:'brain-dump.css'});await page.addScriptTag({path:'native-tasks.js'});await page.addScriptTag({path:'brain-dump.js'});
 await page.click('#bdTab');await page.click('#bdNew');await page.fill('#bdText','Vender celular\nTenho dúvidas');await page.selectOption('#bdFormat','tasks');assert.equal(await page.locator('.bd-item').count(),2);await page.click('#bdSave');await page.waitForTimeout(200);
 await page.locator('[data-task]').first().click();await page.waitForSelector('#ntEditor[open]');assert.equal(await page.inputValue('#ntContent'),'Vender celular');assert.equal(await page.inputValue('#ntDue'),'');await page.click('#ntSave');await page.waitForTimeout(250);assert.equal(await page.evaluate(()=>records.os_tasks.length),1);
 await page.locator('[data-task]').first().click();await page.waitForSelector('#ntEditor[open]');await page.click('#ntSave');await page.waitForTimeout(150);assert.equal(await page.evaluate(()=>records.os_tasks.length),1,'repeat uses same task');
 for(const format of ['mind','sticky','bullet','text','free']){await page.selectOption('#bdFormat',format);if(format!=='free')assert.equal(await page.locator('.bd-item').count(),2);}
 const c=page.locator('#bdCanvas'),box=await c.boundingBox();await page.mouse.move(box.x+20,box.y+20);await page.mouse.down();await page.mouse.move(box.x+70,box.y+40);await page.mouse.up();await page.click('#bdRecognize');await page.waitForFunction(()=>document.getElementById('bdTranscript').value.includes('Comprar'));await page.check('#bdReviewed');page.once('dialog',d=>d.accept());await page.click('#bdUse');assert.equal(await page.locator('.bd-item').count(),4);await page.click('#bdSave');await page.waitForTimeout(200);
 assert.equal(await page.evaluate(()=>records.os_brain_dumps[0].body.strokes.length),1,'ink persisted with transcript');
 await page.selectOption('#bdFormat','sticky');await page.locator('.bd-drag').first().focus();await page.keyboard.press('ArrowRight');await page.click('#bdSave');await page.waitForTimeout(200);assert.equal(await page.evaluate(()=>records.os_brain_dumps[0].body.items[0].x),40);
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:'/tmp/brain-dump-mobile.png',fullPage:true});
 assert.deepEqual(errors,[]);await browser.close();console.log('PASS: capture, formats, ink, OCR review, native task editor, no duplicate tasks, positions and mobile.');
})().catch(e=>{console.error(e);process.exit(1)});
