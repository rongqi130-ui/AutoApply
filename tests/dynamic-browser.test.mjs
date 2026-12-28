import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {scanPage} from '../extension/scanner.mjs';
import {matchFields} from '../extension/matcher.mjs';
import {newProfile,newEntry} from '../extension/profile.mjs';
const fill=(page,token,choices)=>page.evaluate(scanPage,{action:'fill',token,choices});
test('A5 dynamic, frame, shadow and attachment behavior',{timeout:60000},async t=>{
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage();
    await t.test('same-origin iframe and open shadow controls, cross-origin inaccessible',async()=>{
      await page.setContent('<iframe id="same" srcdoc="<label>学校<input id=school></label>"></iframe><iframe id="blocked" sandbox srcdoc="<input id=hidden>"></iframe><div id="host"></div><div id="invisible" style="display:none"></div>');
      await page.frameLocator('#same').locator('#school').waitFor();
      await page.evaluate(()=>{const root=document.querySelector('#host').attachShadow({mode:'open'});root.innerHTML='<span id="label">项目描述</span><textarea id="project" aria-labelledby="label"></textarea>';document.querySelector('#invisible').attachShadow({mode:'open'}).innerHTML='<label>不可见<input></label>';});
      const scan=await page.evaluate(scanPage);
      const school=scan.fields.find(f=>f.label==='学校'),project=scan.fields.find(f=>f.label==='项目描述');
      assert.ok(school&&project);assert.equal(school.frameDepth,1);assert.equal(project.shadowDepth,1);assert.equal(scan.fields.length,2);
      assert.equal(scan.diagnostics.sameOriginFrames,1);assert.equal(scan.diagnostics.unavailableFrames,1);assert.equal(scan.diagnostics.shadowRoots,2);
      const result=await fill(page,scan.token,[{scanId:school.scanId,value:'虚构大学'},{scanId:project.scanId,value:'虚构项目'}]);
      assert.ok(result.results.every(x=>x.status==='filled'));assert.equal(await page.frameLocator('#same').locator('#school').inputValue(),'虚构大学');assert.equal(await page.locator('#host').locator('#project').inputValue(),'虚构项目');
    });
    await t.test('numbered groups with new dynamic group and same label map separately',async()=>{
      await page.setContent('<fieldset id="one"><legend>教育经历 1</legend><label>学校<input id="s1"></label></fieldset>');
      assert.equal((await page.evaluate(scanPage)).fields.length,1);
      await page.evaluate(()=>{const el=document.createElement('fieldset');el.innerHTML='<legend>教育经历 2</legend><label>学校<input id="s2"></label>';document.body.append(el);});
      const scan=await page.evaluate(scanPage);assert.equal(scan.fields.length,2);assert.notEqual(scan.fields[0].groupId,scan.fields[1].groupId);
      const profile=newProfile();profile.education.push({...newEntry('education','a'),school:'甲大学'},{...newEntry('education','b'),school:'乙大学'});
      const rows=matchFields(scan.fields,profile);assert.deepEqual(rows.map(r=>r.value),['甲大学','乙大学']);
      const result=await fill(page,scan.token,rows.map(r=>({scanId:r.field.scanId,value:r.value})));assert.ok(result.results.every(x=>x.status==='filled'));
      assert.equal(await page.locator('#s1').inputValue(),'甲大学');assert.equal(await page.locator('#s2').inputValue(),'乙大学');
    });
    await t.test('moving field to identical-looking group invalidates original snapshot',async()=>{
      await page.setContent('<fieldset id="one"><legend>教育经历 1</legend><label>学校<input id="school"></label></fieldset><fieldset id="two"><legend>教育经历 1</legend></fieldset>');
      const scan=await page.evaluate(scanPage);
      await page.evaluate(()=>document.querySelector('#two').append(document.querySelector('#one label')));
      const result=await fill(page,scan.token,[{scanId:scan.fields[0].scanId,value:'不写'}]);
      assert.equal(result.results[0].status,'skipped');assert.equal(await page.locator('#school').inputValue(),'');
    });
    await t.test('removed iframe and replaced shadow control are not written',async()=>{
      await page.setContent('<iframe id="same" srcdoc="<label>学校<input id=s></label>"></iframe><div id="host"></div>');
      await page.frameLocator('#same').locator('#s').waitFor();
      await page.evaluate(()=>document.querySelector('#host').attachShadow({mode:'open'}).innerHTML='<label>姓名<input id="n"></label>');
      const scan=await page.evaluate(scanPage);assert.equal(scan.fields.length,2);
      await page.evaluate(()=>{document.querySelector('#same').remove();const n=document.querySelector('#host').shadowRoot.querySelector('#n');n.replaceWith(n.cloneNode());});
      const result=await fill(page,scan.token,scan.fields.map(f=>({scanId:f.scanId,value:'不写'})));
      assert.ok(result.results.every(r=>r.status==='skipped'));assert.equal(await page.locator('#host').locator('#n').inputValue(),'');
    });
    await t.test('attachment metadata and user-initiated locating without click or filename disclosure',async()=>{
      await page.setContent('<label>简历附件<input id="resume" type="file" accept=".pdf,.docx" required></label><label>身份证号码附件<input type="file"></label><input type="file" hidden>');
      await page.locator('#resume').setInputFiles({name:'private-fixture.pdf',mimeType:'application/pdf',buffer:Buffer.from('fixture')});
      await page.evaluate(()=>{window.fileClicks=0;document.querySelector('#resume').addEventListener('click',()=>window.fileClicks++);});
      const scan=await page.evaluate(scanPage);assert.equal(scan.fields.length,0);assert.equal(scan.attachments.length,1);const a=scan.attachments[0];
      assert.equal(a.label,'简历附件');assert.equal(a.accept,'.pdf,.docx');assert.equal(a.required,true);assert.equal(a.hasValue,true);assert.ok(!JSON.stringify(scan).includes('private-fixture.pdf'));
      const r=await page.evaluate(scanPage,{action:'locateAttachment',token:scan.token,attachmentId:a.attachmentId});assert.equal(r.status,'located');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'resume');assert.equal(await page.evaluate(()=>fileClicks),0);assert.equal(await page.locator('#resume').evaluate(e=>e.files.length),1);
      await page.evaluate(()=>{const e=document.querySelector('#resume');e.replaceWith(e.cloneNode());});
      assert.equal((await page.evaluate(scanPage,{action:'locateAttachment',token:scan.token,attachmentId:a.attachmentId})).status,'stale');
    });
  }finally{await browser.close();}
});
