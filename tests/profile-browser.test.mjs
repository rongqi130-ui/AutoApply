import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

test('Chromium MV3 profile editor: save, reload, export and import', {timeout:120_000}, async()=>{
  const userDir=await mkdtemp(join(tmpdir(),'autoapply-browser-'));
  const extension=resolve('extension');
  let context;
  try {
    context=await chromium.launchPersistentContext(userDir,{
      channel:'chromium',headless:true,
      args:['--disable-extensions-except='+extension,'--load-extension='+extension],
      acceptDownloads:true
    });
    const page=await context.newPage();
    await page.goto('chrome://extensions/');
    const item=page.locator('extensions-item').filter({hasText:'AutoApply'});
    await item.waitFor({timeout:15000});
    const id=await item.getAttribute('id');
    assert.match(id,/^[a-p]{32}$/);
    const requests=[];
    page.on('request',req=>{if(/^https?:\/\//i.test(req.url())) requests.push(req.url());});
    await page.goto('chrome-extension://'+id+'/options.html');
    await page.getByText('本地资料已加载',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>chrome.runtime.getManifest().manifest_version),3);
    assert.deepEqual((await page.evaluate(()=>chrome.runtime.getManifest().permissions)).sort(),['activeTab','scripting','storage']);
    await page.getByLabel('姓名',{exact:true}).fill('虚构测试用户');
    await page.getByLabel('电子邮箱',{exact:true}).fill('fixture@example.com');
    const education=page.locator('section').filter({has:page.getByRole('heading',{name:'教育经历',exact:true})});
    await education.getByRole('button',{name:'添加'}).click();
    await education.getByRole('button',{name:'添加'}).click();
    await page.getByLabel('学校',{exact:true}).nth(0).fill('示例大学 A');
    await page.getByLabel('学校',{exact:true}).nth(1).fill('示例大学 B');
    await page.getByRole('button',{name:'保存资料'}).click();
    await page.getByText('已保存到本地',{exact:true}).waitFor();
    await page.reload();
    await page.getByText('本地资料已加载',{exact:true}).waitFor();
    assert.equal(await page.getByLabel('姓名',{exact:true}).inputValue(),'虚构测试用户');
    assert.equal(await page.getByLabel('学校',{exact:true}).count(),2);
    assert.equal(await page.getByLabel('学校',{exact:true}).nth(1).inputValue(),'示例大学 B');
    page.once('dialog',dialog=>dialog.accept());
    const downloadPromise=page.waitForEvent('download');
    await page.getByRole('button',{name:'导出 JSON'}).click();
    const download=await downloadPromise;
    assert.equal(download.suggestedFilename(),'autoapply-profile.json');
    const saved=JSON.parse(await readFile(await download.path(),'utf8'));
    assert.equal(saved.personal.name,'虚构测试用户');
    assert.equal(saved.education.length,2);
    await page.locator('#file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{')});
    await page.getByText(/导入失败，现有资料未修改/).waitFor();
    assert.equal(await page.getByLabel('姓名',{exact:true}).inputValue(),'虚构测试用户');
    await page.locator('#file').setInputFiles({name:'incompatible.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...saved,schemaVersion:2}))});
    await page.getByText(/不支持的资料版本/).waitFor();
    assert.equal(await page.getByLabel('姓名',{exact:true}).inputValue(),'虚构测试用户');
    saved.personal.name='虚构导入用户';
    await page.locator('#file').setInputFiles({name:'valid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(saved))});
    await page.getByText('导入成功，检查后点击保存资料',{exact:true}).waitFor();
    assert.equal(await page.getByLabel('姓名',{exact:true}).inputValue(),'虚构导入用户');
    const persisted=await page.evaluate(async()=> (await chrome.storage.local.get('autoapply.profile.v1'))['autoapply.profile.v1'].personal.name);
    assert.equal(persisted,'虚构测试用户','import must not save automatically');
    await page.getByRole('button',{name:'保存资料'}).click();
    await page.getByText('已保存到本地',{exact:true}).waitFor();
    await page.reload();
    await page.getByText('本地资料已加载',{exact:true}).waitFor();
    assert.equal(await page.getByLabel('姓名',{exact:true}).inputValue(),'虚构导入用户');
    await page.goto('chrome-extension://'+id+'/ai-settings.html');
    await page.getByText('AI 当前关闭。',{exact:true}).waitFor();
    assert.equal(await page.locator('#enabled').isChecked(),false);
    assert.equal(await page.locator('#key').inputValue(),'');
    assert.equal(await page.evaluate(async()=>Object.hasOwn(await chrome.storage.local.get('autoapply.ai.config.v1'),'autoapply.ai.config.v1')),false);
    assert.equal(await page.evaluate(async()=>chrome.permissions.contains({origins:['https://example.test/*']})),false);
    await page.goto('chrome-extension://'+id+'/popup.html');
    await page.getByRole('button',{name:'扫描并匹配'}).waitFor();
    assert.equal(await page.getByRole('button',{name:'AI 辅助未匹配字段'}).isDisabled(),true);
    assert.deepEqual(requests,[],'extension pages must not send HTTP requests by default');
  } finally {
    await context?.close();
    await rm(userDir,{recursive:true,force:true});
  }
});
