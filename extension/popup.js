import {scanPage} from './scanner.mjs';
import {matchFields} from './matcher.mjs';
import {readProfile} from './profile.mjs';
const $=id=>document.getElementById(id);
const scan=$('scan'),open=$('open'),status=$('status'),summary=$('summary'),fields=$('fields'),fill=$('fill'),selectAll=$('selectAll'),toolbar=$('toolbar'),selectedCount=$('selectedCount');
let preview=null,busy=false;
const statuses={ready:'可填写',existing:'已有内容',manual:'手动处理',ambiguous:'待确认',unmatched:'未匹配',missing:'缺少资料',filled:'已填写',skipped:'已跳过',failed:'失败'};
function setStatus(message,error=false){status.textContent=message;status.classList.toggle('error',error);}
function create(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function selections(){return Array.from(fields.querySelectorAll('input[type="checkbox"]:checked')).map(e=>e.dataset.scanId);}
function sync(){
  const selected=selections().length,total=preview?.rows.filter(r=>r.status==='ready').length||0;
  selectedCount.textContent='已选 '+selected+' / '+total;
  selectAll.checked=total>0&&selected===total;selectAll.indeterminate=selected>0&&selected<total;
  selectAll.disabled=busy||!total;fill.disabled=busy||!preview||!selected;scan.disabled=busy;open.disabled=busy;
  for(const input of fields.querySelectorAll('input[type="checkbox"]'))input.disabled=busy;
}
function clearResults(){preview=null;summary.hidden=true;toolbar.hidden=true;fields.replaceChildren();sync();}
function render(rows,skipped,truncated,allowSelection){
  fields.replaceChildren();
  summary.hidden=false;summary.textContent='已识别 '+rows.length+' 个字段 · 可填写 '+rows.filter(r=>r.status==='ready').length+' 个 · 排除 '+skipped+' 个'+(truncated?' · 达到扫描上限':'');
  toolbar.hidden=!allowSelection;
  for(const row of rows){
    const li=create('li');
    if(allowSelection&&row.status==='ready'){
      const input=create('input');input.type='checkbox';input.dataset.scanId=row.field.scanId;input.setAttribute('aria-label','选择 '+(row.field.label||'未命名字段'));input.addEventListener('change',sync);li.append(input);
    }
    const main=create('div','field-main');
    main.append(create('div','field-label',row.field.label||'未命名字段'));
    const meta=[row.field.type,row.field.group,row.field.required?'必填':''].filter(Boolean).join(' · ');
    main.append(create('div','field-meta',meta),create('div','reason',row.reason));
    if(allowSelection&&row.status==='ready')main.append(create('div','value-preview',row.value));
    li.append(main,create('span','state '+row.status,statuses[row.status]||'待确认'));fields.append(li);
  }
  sync();
}
selectAll.addEventListener('change',()=>{
  for(const input of fields.querySelectorAll('input[type="checkbox"]'))input.checked=selectAll.checked;
  sync();
});
open.addEventListener('click',()=>chrome.runtime.openOptionsPage().catch(()=>setStatus('无法打开资料管理页面',true)));
scan.addEventListener('click',async()=>{
  busy=true;clearResults();setStatus('正在扫描并匹配…');
  try{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    if(!tab?.id||!/^https?:\/\//i.test(tab.url||'')){setStatus('请先打开普通 HTTP 或 HTTPS 招聘网页。',true);return;}
    const profile=await readProfile(chrome.storage.local);
    const [injection]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:scanPage});
    const result=injection?.result;
    if(!result||!Array.isArray(result.fields)||!result.token||!injection.documentId)throw new Error('invalid scan result');
    const rows=matchFields(result.fields,profile);
    const skipped=Object.values(result.skipped).reduce((a,b)=>a+b,0);
    preview={tabId:tab.id,documentId:injection.documentId,token:result.token,rows,skipped,truncated:result.truncated};
    render(rows,skipped,result.truncated,true);
    setStatus(rows.some(r=>r.status==='ready')?'请核对拟填内容并选择字段。':'未找到可可靠匹配的字段，请检查资料库或手动填写。');
  }catch{clearResults();setStatus('扫描或资料读取失败，请检查资料库并重新打开扩展。',true);}
  finally{busy=false;sync();}
});
fill.addEventListener('click',async()=>{
  if(!preview||busy)return;
  const ids=new Set(selections()),choices=preview.rows.filter(r=>r.status==='ready'&&ids.has(r.field.scanId)).map(r=>({scanId:r.field.scanId,value:r.value}));
  if(!choices.length)return; // The explicit click confirms the selected preview.
  const snapshot=preview;preview=null;busy=true;sync();setStatus('正在填写与回读校验…');
  try{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    if(tab?.id!==snapshot.tabId)throw new Error('tab changed');
    const [injection]=await chrome.scripting.executeScript({target:{tabId:tab.id,documentIds:[snapshot.documentId]},func:scanPage,args:[{action:'fill',token:snapshot.token,choices}]});
    const result=injection?.result;
    if(result?.status!=='complete'||!Array.isArray(result.results))throw new Error('stale preview');
    const results=new Map(result.results.map(r=>[r.scanId,r]));
    const rows=snapshot.rows.map(r=>{
      const outcome=results.get(r.field.scanId);
      return outcome?{field:r.field,status:outcome.status,reason:outcome.reason||'写入及回读校验通过'}:{field:r.field,status:r.status==='ready'?'skipped':r.status,reason:r.status==='ready'?'本轮未选择':r.reason};
    });
    render(rows,snapshot.skipped,snapshot.truncated,false);
    const ok=result.results.filter(r=>r.status==='filled').length;
    setStatus('回读成功 '+ok+' 个，跳过或失败 '+(choices.length-ok)+' 个。请核对网页，不会自动提交。');
  }catch{clearResults();setStatus('页面已变化或权限失效。可能已部分写入，请检查页面并重新扫描。',true);}
  finally{busy=false;sync();}
});
