import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

test('Chromium MV3 local application manager CRUD, filtering, import/export and revision protection',{timeout:120_000},async()=>{
  const userDir=await mkdtemp(join(tmpdir(),'autoapply-applications-'));const extension=resolve('extension');let context;
  try{
    context=await chromium.launchPersistentContext(userDir,{channel:'chromium',headless:true,args:['--disable-extensions-except='+extension,'--load-extension='+extension],acceptDownloads:true});
    const page=await context.newPage();await page.goto('chrome://extensions/');
    const item=page.locator('extensions-item').filter({hasText:'AutoApply'});await item.waitFor({timeout:15000});const id=await item.getAttribute('id');assert.match(id,/^[a-p]{32}$/);
    const url='chrome-extension://'+id+'/applications.html',requests=[];page.on('request',req=>{if(/^https?:\/\//i.test(req.url()))requests.push(req.url());});
    await page.goto(url+'?platform=bytedance');
    await page.getByText('已预填平台名称，请核对并补充岗位；尚未保存。',{exact:true}).waitFor();
    assert.equal(await page.locator('#company').inputValue(),'字节跳动');
    assert.equal(await page.locator('#recordStatus').inputValue(),'planned');
    assert.equal(await page.locator('#records tr').count(),0);
    await page.locator('#company').fill('示例公司 A');await page.locator('#role').fill('AI 实习');await page.locator('#date').fill('2026-12-20');
    await page.locator('#recordStatus').selectOption('applied');await page.locator('#url').fill('https://example.test/job?token=private#profile');await page.locator('#notes').fill('虚构备注');
    await page.getByRole('button',{name:'保存记录'}).click();await page.getByText('记录已保存在本地',{exact:true}).waitFor();
    assert.equal(await page.locator('#records tr').count(),1);
    assert.equal(await page.locator('#records a').getAttribute('href'),'https://example.test/job');
    await page.locator('#company').fill('示例公司 B');await page.locator('#role').fill('软件实习');await page.locator('#recordStatus').selectOption('interview');
    await page.getByRole('button',{name:'保存记录'}).click();await page.getByText('记录已保存在本地',{exact:true}).waitFor();assert.equal(await page.locator('#records tr').count(),2);
    await page.reload();await page.getByText(/本地投递记录已加载|已预填平台名称/).waitFor();assert.equal(await page.locator('#records tr').count(),2);
    await page.locator('#search').fill('AI');assert.equal(await page.locator('#records tr').count(),1);await page.locator('#search').fill('');
    await page.locator('#statusFilter').selectOption('interview');assert.equal(await page.locator('#records tr').count(),1);assert.match(await page.locator('#records tr').textContent(),/软件实习/);
    await page.getByRole('button',{name:'编辑',exact:true}).click();await page.locator('#recordStatus').selectOption('offer');
    await page.getByRole('button',{name:'保存记录'}).click();await page.getByText('记录已保存在本地',{exact:true}).waitFor();assert.equal(await page.locator('#records tr').count(),0);
    await page.locator('#statusFilter').selectOption('all');assert.equal(await page.locator('#records tr').count(),2);
    page.once('dialog',d=>d.accept());const dlPromise=page.waitForEvent('download');await page.getByRole('button',{name:'导出 JSON'}).click();const dl=await dlPromise;assert.equal(dl.suggestedFilename(),'autoapply-applications.json');const exported=JSON.parse(await readFile(await dl.path(),'utf8'));assert.equal(exported.records.length,2);
    await page.locator('#importFile').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{')});await page.getByText(/导入失败，原记录未修改/).waitFor();assert.equal(await page.locator('#records tr').count(),2);
    const dismissed=page.waitForEvent('dialog').then(d=>d.dismiss());await page.locator('#importFile').setInputFiles({name:'valid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({schemaVersion:1,records:[exported.records[0]]}))});await dismissed;assert.equal(await page.locator('#records tr').count(),2);
    page.once('dialog',d=>d.accept());await page.locator('#importFile').setInputFiles({name:'valid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({schemaVersion:1,records:[exported.records[0]]}))});await page.getByText('导入完成，记录已保存在本地',{exact:true}).waitFor();assert.equal(await page.locator('#records tr').count(),1);
    const second=await context.newPage();await second.goto(url);await second.getByText('本地投递记录已加载',{exact:true}).waitFor();
    page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'删除',exact:true}).click();await page.getByText('记录已删除',{exact:true}).waitFor();assert.equal(await page.locator('#records tr').count(),0);
    await second.getByText('其他页面修改了投递记录，请重新加载后再编辑。',{exact:true}).waitFor();assert.equal(await second.getByRole('button',{name:'保存记录'}).isDisabled(),true);
    await second.getByRole('button',{name:'重新加载'}).click();await second.getByText('本地投递记录已加载',{exact:true}).waitFor();assert.equal(await second.locator('#records tr').count(),0);
    assert.deepEqual(requests,[],'local record page must not send HTTP requests');
  }finally{await context?.close();await rm(userDir,{recursive:true,force:true});}
});
