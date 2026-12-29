import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {scanPage} from '../extension/scanner.mjs';
const fill=(page,token,choices)=>page.evaluate(scanPage,{action:'fill',token,choices});
test('A3 browser fill safety and verification',{timeout:60000},async t=>{
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage();
    await t.test('selected input, date and select only; dispatch events and no submit',async()=>{
      await page.setContent('<form><label>姓名<input id="name"></label><label>出生日期<input id="birth" type="date"></label><label>学历<select id="degree"><option value="">选择</option><option value="b">本科</option></select></label><label>项目描述<textarea id="project"></textarea></label><label>电话<input id="phone"></label><button type="submit">提交</button></form>');
      await page.evaluate(()=>{window.events=[];window.submits=0;document.querySelector('form').addEventListener('input',e=>events.push(e.target.id+':input'));document.querySelector('form').addEventListener('change',e=>events.push(e.target.id+':change'));document.querySelector('form').addEventListener('submit',e=>{e.preventDefault();window.submits++});});
      const scan=await page.evaluate(scanPage);const r=await fill(page,scan.token,[{scanId:'field-1',value:'虚构用户'},{scanId:'field-2',value:'2000-01-01'},{scanId:'field-3',value:'本科'},{scanId:'field-4',value:'虚构项目'}]);
      assert.equal(r.status,'complete');assert.ok(r.results.every(x=>x.status==='filled'));
      assert.equal(await page.locator('#name').inputValue(),'虚构用户');assert.equal(await page.locator('#birth').inputValue(),'2000-01-01');assert.equal(await page.locator('#degree').inputValue(),'b');assert.equal(await page.locator('#project').inputValue(),'虚构项目');assert.equal(await page.locator('#phone').inputValue(),'');
      assert.equal(await page.evaluate(()=>events.length),8);assert.equal(await page.evaluate(()=>submits),0);
      assert.equal((await fill(page,scan.token,[{scanId:'field-5',value:'x'}])).status,'stale');
    });
    await t.test('existing value, replaced element and changed label safely skipped',async()=>{
      await page.setContent('<label>姓名<input id="a"></label><label id="lb">学校<input id="b"></label><label>邮箱<input id="c"></label>');
      const scan=await page.evaluate(scanPage);
      await page.evaluate(()=>{document.querySelector('#a').value='人工输入';const b=document.querySelector('#b');b.replaceWith(b.cloneNode());const c=document.querySelector('#c');c.type='password';});
      const r=await fill(page,scan.token,scan.fields.map(f=>({scanId:f.scanId,value:'不得写入'})));
      assert.ok(r.results.every(x=>x.status==='skipped'));
      assert.equal(await page.locator('#a').inputValue(),'人工输入');assert.equal(await page.locator('#b').inputValue(),'');assert.equal(await page.locator('#c').inputValue(),'');
    });
    await t.test('invalid date, duplicate select options, radio and maxlength rejected',async()=>{
      await page.setContent('<label>日期<input id="d" type="date"></label><label>学历<select id="s"><option value="">请选择</option><option value="1">本科</option><option value="2">本科</option></select></label><label>选项<input id="r" type="radio"></label><label>短字段<input id="short" maxlength="2"></label>');
      const scan=await page.evaluate(scanPage);
      const r=await fill(page,scan.token,[{scanId:'field-1',value:'2025-02-29'},{scanId:'field-2',value:'本科'},{scanId:'field-3',value:'yes'},{scanId:'field-4',value:'长度过长'}]);
      assert.ok(r.results.every(x=>x.status==='skipped'));
      assert.equal(await page.locator('#d').inputValue(),'');assert.equal(await page.locator('#s').inputValue(),'');assert.equal(await page.locator('#r').isChecked(),false);assert.equal(await page.locator('#short').inputValue(),'');
    });
    await t.test('readback reports page handler rewriting value',async()=>{
      await page.setContent('<label>姓名<input id="n"></label>');
      await page.evaluate(()=>document.querySelector('#n').addEventListener('input',e=>{e.target.value='站点修改';}));
      const scan=await page.evaluate(scanPage);
      const r=await fill(page,scan.token,[{scanId:'field-1',value:'虚构用户'}]);assert.equal(r.results[0].status,'failed');assert.equal(await page.locator('#n').inputValue(),'站点修改');
    });
    await t.test('stale token and duplicate request rejected',async()=>{
      await page.setContent('<label>姓名<input id="n"></label>');
      const old=await page.evaluate(scanPage),fresh=await page.evaluate(scanPage);
      assert.equal((await fill(page,old.token,[{scanId:'field-1',value:'x'}])).status,'stale');
      assert.equal((await fill(page,fresh.token,[{scanId:'field-1',value:'x'},{scanId:'field-1',value:'y'}])).status,'invalid');
      assert.equal(await page.locator('#n').inputValue(),'');
    });
  }finally{await browser.close();}
});
