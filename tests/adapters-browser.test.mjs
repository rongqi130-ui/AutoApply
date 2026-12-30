import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {scanPage} from '../extension/scanner.mjs';
import {matchFields} from '../extension/matcher.mjs';
import {resolveAdapter} from '../extension/adapters.mjs';
import {newProfile,newEntry} from '../extension/profile.mjs';
const mockProfile=()=>{const p=newProfile();p.personal.phone='13800000000';p.education.push({...newEntry('education','edu'),school:'示例大学',major:'软件工程',end:'2028-07'});p.preferences.availableDate='2027-01-01';return p;};
test('A6 isolated synthetic platform fixtures, not real website DOM',{timeout:60000},async t=>{
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage();
    await page.route('**/*',route=>route.abort()); // block any non-fixture traffic
    await t.test('three verified entry hosts select presets against anonymous fixture pages',async()=>{
      const fixtures=[
        ['https://jobs.bytedance.com/autoapply-fixture','字节跳动','就读学校','最早到岗时间','date','示例大学','2027-01-01'],
        ['https://campus-talent.alibaba.com/autoapply-fixture','阿里巴巴','在读院校','所学专业名称','text','示例大学','软件工程'],
        ['https://campus.jd.com/autoapply-fixture','京东','联系手机','毕业年月（预计）','month','13800000000','2028-07']
      ];
      for(const [url,platform,label1,label2,type2,v1,v2] of fixtures){
        // Route locally: no live official network navigation or actual applicant information.
        await page.route(url,route=>route.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><meta charset="utf-8"><label>'+label1+'<input id="a"></label><label>'+label2+'<input id="b" type="'+type2+'"></label><label>验证码<input id="secret"></label><button type="submit">投递</button>'}));
        await page.goto(url);assert.equal(await page.evaluate(()=>document.characterSet),'UTF-8');assert.equal(await page.locator('label').last().textContent(),'验证码');const adapter=resolveAdapter(page.url());assert.equal(adapter.name,platform);
        const scan=await page.evaluate(scanPage);assert.equal(scan.fields.length,2);
        const rows=matchFields(scan.fields,mockProfile(),adapter);
        assert.deepEqual(rows.map(r=>r.value),[v1,v2]);assert.ok(rows.every(r=>r.status==='ready'));
        const result=await page.evaluate(scanPage,{action:'fill',token:scan.token,choices:rows.map(r=>({scanId:r.field.scanId,value:r.value}))});
        assert.ok(result.results.every(x=>x.status==='filled'));assert.equal(await page.locator('#a').inputValue(),v1);assert.equal(await page.locator('#b').inputValue(),v2);assert.equal(await page.locator('#secret').inputValue(),'');
        await page.unroute(url);
      }
    });
    await t.test('RC5 Feishu project IDs from real observed structure, two synthetic rows, safe fill and no submit',async()=>{
      const url='https://dptechnology.jobs.feishu.cn/index/resume/fixture/apply';
      const makeRow=i=>'<div><label>项目名称 *<input id="project['+i+'].name"></label><label>项目角色<input id="project['+i+'].role"></label><label>项目链接<input id="project['+i+'].link"></label><label>描述<textarea id="project['+i+'].desc"></textarea></label></div>';
      await page.route(url,route=>route.fulfill({contentType:'text/html; charset=utf-8',body:'<form>'+makeRow(0)+makeRow(1)+'<button>提交简历</button></form>'}));await page.goto(url);
      await page.evaluate(()=>{window.submits=0;document.querySelector('form').addEventListener('submit',e=>{e.preventDefault();window.submits++;});});
      const p=mockProfile();p.projects.push({...newEntry('projects','p0'),name:'虚构项目甲',role:'开发',url:'https://example.test/a',description:'甲描述'},{...newEntry('projects','p1'),name:'虚构项目乙',role:'设计',url:'https://example.test/b',description:'乙描述'});
      const scan=await page.evaluate(scanPage),adapter=resolveAdapter(url),rows=matchFields(scan.fields,p,adapter);
      assert.equal(adapter.id,'feishu');assert.equal(rows.length,8);assert.ok(rows.every(r=>r.status==='ready'));
      assert.deepEqual(rows.map(r=>r.value),['虚构项目甲','开发','https://example.test/a','甲描述','虚构项目乙','设计','https://example.test/b','乙描述']);
      await page.locator('[id="project[1].desc"]').evaluate(el=>el.id='project[2].desc');
      const result=await page.evaluate(scanPage,{action:'fill',token:scan.token,choices:rows.map(r=>({scanId:r.field.scanId,value:r.value}))});
      assert.equal(result.results.filter(x=>x.status==='filled').length,7);assert.equal(result.results.at(-1).status,'skipped');
      assert.equal(await page.locator('[id="project[0].desc"]').inputValue(),'甲描述');assert.equal(await page.locator('[id="project[2].desc"]').inputValue(),'');
      assert.equal(await page.evaluate(()=>window.submits),0);await page.unroute(url);
    });
    await t.test('A8-R2 real observed metadata shape on exact ByteDance host; no form values exposed',async()=>{
      const url='https://jobs.bytedance.com/autoapply-metadata-fixture';
      const markup='<form><div><div>姓名*</div><div><label class="ud__input-input-wrap"><div><div><div><input class="ud__native-input" options="" data-form-field-id="name" data-form-field-name="name" data-form-field-i18n-name="姓名" bordered="normal" value=""></div></div></div></label></div></div><div><input data-form-field-i18n-name="手机号码" value="已填入的虚构值"></div><div><input data-form-field-i18n-name="个人证件" data-form-field-id="identityNumber"></div><div><input data-form-field-i18n-name="未知私有标识" data-form-field-id="private-fixture-id"></div><div><input aria-label="邮箱" data-form-field-i18n-name="姓名"></div></form>';
      await page.route(url,route=>route.fulfill({contentType:'text/html; charset=utf-8',body:markup}));
      await page.goto(url);
      const scan=await page.evaluate(scanPage);
      assert.deepEqual(scan.fields.map(f=>f.label),['姓名','手机号码','','邮箱']);
      assert.equal(scan.fields[0].labelSource,'platform-metadata');assert.equal(scan.skipped.sensitive,1);
      assert.ok(!JSON.stringify(scan).includes('private-fixture-id'));assert.ok(!JSON.stringify(scan).includes('未知私有标识'));assert.ok(!JSON.stringify(scan).includes('已填入的虚构值'));
      const profile=mockProfile();profile.personal.name='虚构姓名';
      const rows=matchFields(scan.fields,profile,resolveAdapter(url));
      assert.deepEqual(rows.map(r=>r.status),['ready','existing','unmatched','missing']);
      const result=await page.evaluate(scanPage,{action:'fill',token:scan.token,choices:[{scanId:rows[0].field.scanId,value:rows[0].value}]});
      assert.equal(result.results[0].status,'filled');assert.equal(await page.locator('input').first().inputValue(),'虚构姓名');assert.equal(await page.locator('input').nth(2).inputValue(),'');
      await page.unroute(url);
    });
    await t.test('RC4 visible labels are display-only, unknown controls can be located without writes',async()=>{
      const url='https://jobs.bytedance.com/autoapply-rc4-fixture';
      const markup='<input data-form-field-i18n-name="描述"><input data-form-field-i18n-name="作品链接"><div><div>起止时间*</div><input></div><div style="height:1800px"></div><input data-form-field-i18n-name="未知私有标识"><input data-form-field-i18n-name="学院" value="虚构已填">';
      await page.route(url,route=>route.fulfill({contentType:'text/html; charset=utf-8',body:markup}));await page.goto(url);
      const scan=await page.evaluate(scanPage), rows=matchFields(scan.fields,mockProfile(),resolveAdapter(url));
      assert.deepEqual(scan.fields.map(f=>f.label),['描述','作品链接','起止时间','','学院']);
      assert.deepEqual(rows.map(r=>r.status),['manual','manual','manual','unmatched','existing']);
      assert.ok(!JSON.stringify(scan).includes('未知私有标识'));assert.ok(!JSON.stringify(scan).includes('虚构已填'));
      await page.evaluate(()=>{window.fixtureEvents=0;for(const event of ['focusin','input','change','click'])document.addEventListener(event,()=>window.fixtureEvents++);});
      const unknown=scan.fields[3].scanId;
      assert.equal((await page.evaluate(scanPage,{action:'locateField',token:'bad',scanId:unknown})).status,'stale');
      assert.equal((await page.evaluate(scanPage,{action:'locateField',token:scan.token,scanId:unknown})).status,'located');
      assert.ok(await page.evaluate(()=>scrollY>1000));assert.equal(await page.evaluate(()=>window.fixtureEvents),0);
      await page.locator('input').nth(3).evaluate(el=>el.setAttribute('aria-label','姓名'));
      assert.equal((await page.evaluate(scanPage,{action:'locateField',token:scan.token,scanId:unknown})).status,'stale');
      const result=await page.evaluate(scanPage,{action:'fill',token:scan.token,choices:scan.fields.slice(0,3).map(f=>({scanId:f.scanId,value:'不得填写'}))});
      assert.ok(result.results.every(r=>r.status==='skipped'));assert.deepEqual(await page.locator('input').evaluateAll(els=>els.slice(0,3).map(e=>e.value)),['','','']);
      assert.equal((await page.evaluate(scanPage,{action:'locateField',token:scan.token,scanId:unknown})).status,'stale');
      await page.unroute(url);
    });
    await t.test('A8-R2 metadata from lookalike domains not trusted',async()=>{
      const url='https://jobs.bytedance.com.example.test/autoapply-fixture';
      await page.route(url,route=>route.fulfill({contentType:'text/html; charset=utf-8',body:'<input data-form-field-i18n-name="姓名" data-form-field-id="name">'}));
      await page.goto(url);const scan=await page.evaluate(scanPage);assert.equal(scan.fields[0].label,'');assert.equal(scan.fields[0].labelSource,undefined);await page.unroute(url);
    });
    await t.test('A8-R2 metadata changes invalidate a prior preview',async()=>{
      const url='https://jobs.bytedance.com/autoapply-metadata-change';
      await page.route(url,route=>route.fulfill({contentType:'text/html; charset=utf-8',body:'<input data-form-field-i18n-name="姓名" data-form-field-id="name">'}));
      await page.goto(url);const scan=await page.evaluate(scanPage);
      await page.locator('input').evaluate(el=>el.setAttribute('data-form-field-i18n-name','个人证件'));
      const result=await page.evaluate(scanPage,{action:'fill',token:scan.token,choices:[{scanId:scan.fields[0].scanId,value:'虚构姓名'}]});assert.equal(result.results[0].status,'skipped');assert.equal(await page.locator('input').inputValue(),'');
      await page.unroute(url);
    });
    await t.test('custom widgets identified but never written or read for values',async()=>{
      await page.setContent('<label for="native">学校</label><input id="native" role="combobox" value="私有已填项"><div role="listbox" aria-label="学历">私有列表内容</div><div contenteditable="true" aria-label="项目描述">私有富文本</div><div role="textbox" aria-label="身份证号码"></div><div role="combobox" style="display:none" aria-label="隐藏"></div><label>专业<input id="major"></label>');
      const scan=await page.evaluate(scanPage);
      assert.equal(scan.fields.length,4);assert.deepEqual(scan.fields.map(f=>f.type),['custom-combobox','custom-listbox','custom-editable','text']);
      assert.ok(!JSON.stringify(scan).includes('私有'));
      const rows=matchFields(scan.fields,mockProfile(),resolveAdapter('https://campus.jd.com'));assert.deepEqual(rows.map(r=>r.status),['manual','manual','manual','ready']);
      const result=await page.evaluate(scanPage,{action:'fill',token:scan.token,choices:scan.fields.slice(0,3).map(f=>({scanId:f.scanId,value:'不得写入'}))});
      assert.ok(result.results.every(r=>r.status==='skipped'));assert.equal(await page.locator('#native').inputValue(),'私有已填项');assert.equal(await page.locator('[contenteditable]').textContent(),'私有富文本');
    });
  }finally{await browser.close();}
});
