import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {scanPage} from '../extension/scanner.mjs';

test('A2 actual DOM scanner behavior in Chromium',{timeout:60000},async t=>{
  const browser=await chromium.launch({headless:true});
  try{
    const page=await browser.newPage();
    await t.test('labels, common controls, safe value state and groups',async()=>{
      await page.setContent('<form><fieldset><legend>教育经历</legend><label for="school">学校</label><input id="school" name="school" required value="不可返回的私有值"><label>专业<input name="major" placeholder="专业名称"></label><span id="degreeLabel">学历</span><select aria-labelledby="degreeLabel"><option value="">选择学历</option><option value="b">本科</option></select><textarea aria-label="项目描述"></textarea><label>到岗日期<input type="date"></label><label>实习<input type="radio" name="work" checked></label><label>远程<input type="checkbox"></label></fieldset></form>');
      const result=await page.evaluate(scanPage);
      assert.equal(result.fields.length,7);
      const school=result.fields[0];assert.equal(school.label,'学校');assert.equal(school.group,'教育经历');assert.equal(school.required,true);assert.equal(school.hasValue,true);
      assert.equal(result.fields[1].label,'专业');assert.equal(result.fields[2].label,'学历');assert.equal(result.fields[2].type,'select-one');assert.equal(result.fields[2].hasValue,false);
      assert.equal(result.fields[3].label,'项目描述');assert.equal(result.fields[4].type,'date');assert.equal(result.fields[5].hasValue,true);assert.equal(result.fields[6].hasValue,false);
      assert.ok(!JSON.stringify(result).includes('不可返回的私有值'));
      assert.ok(result.fields.every(f=>!Object.hasOwn(f,'value')));
      assert.equal(new Set(result.fields.map(f=>f.scanId)).size,7);
    });
    await t.test('exclude sensitive, hidden, disabled, readonly, submit and file controls',async()=>{
      await page.setContent('<input type="password"><input type="hidden"><input type="file"><input type="submit"><input name="verificationCode"><label>短信验证码<input></label><input autocomplete="one-time-code"><label>身份证号码<input></label><label>同意协议<input type="checkbox"></label><input style="display:none"><div hidden><input></div><div style="opacity:0"><input></div><div aria-hidden="true"><input></div><fieldset disabled><input></fieldset><input readonly><input aria-disabled="true"><input aria-readonly="true"><label>姓名<input></label>');
      const result=await page.evaluate(scanPage);
      assert.equal(result.fields.length,1);assert.equal(result.fields[0].label,'姓名');
      assert.deepEqual(result.skipped,{unsupported:3,uneditable:4,hidden:4,sensitive:5});assert.equal(result.attachments.length,1);
    });
    await t.test('dynamic fields rescan and IDs separate same-name fields',async()=>{
      await page.setContent('<fieldset><legend>项目一</legend><label>项目名称<input name="project"></label></fieldset>');
      let result=await page.evaluate(scanPage);assert.equal(result.fields.length,1);
      await page.evaluate(()=>{const el=document.createElement('fieldset');el.innerHTML='<legend>项目二</legend><label>项目名称<input name="project"></label>';document.body.append(el);});
      result=await page.evaluate(scanPage);assert.equal(result.fields.length,2);
      assert.deepEqual(result.fields.map(f=>f.group),['项目一','项目二']);
      assert.notEqual(result.fields[0].scanId,result.fields[1].scanId);
    });
    await t.test('result limits and read-only scan',async()=>{
      await page.setContent('<form>'+Array.from({length:260},(_,i)=>'<label>字段 '+i+'<input value="fixture"></label>').join('')+'<button type="submit">提交</button></form>');
      await page.evaluate(()=>{window.submitCount=0;document.querySelector('form').addEventListener('submit',e=>{e.preventDefault();window.submitCount++});});
      const result=await page.evaluate(scanPage);assert.equal(result.fields.length,250);assert.equal(result.totalCandidates,260);assert.equal(result.truncated,true);
      assert.equal(await page.locator('input').first().inputValue(),'fixture');
      assert.equal(await page.evaluate(()=>window.submitCount),0);
    });
  }finally{await browser.close();}
});
