import {scanPage} from './scanner.mjs';
import {matchFields,applyAiSuggestions} from './matcher.mjs';
import {readProfile} from './profile.mjs';
import {resolveAdapter,adapterStatus} from './adapters.mjs';
import {readAiConfig,readAiKey,permissionOrigin,buildAiPayload,requestAiSuggestions} from './ai.mjs';
const $=id=>document.getElementById(id);
$('version').textContent=chrome.runtime.getManifest().version_name||chrome.runtime.getManifest().version;
const scan=$('scan'),open=$('open'),status=$('status'),summary=$('summary'),fields=$('fields'),fill=$('fill'),selectAll=$('selectAll'),toolbar=$('toolbar'),selectedCount=$('selectedCount');
const aiSettings=$('aiSettings'),aiPreview=$('aiPreview'),aiReview=$('aiReview'),aiSend=$('aiSend'),aiCancel=$('aiCancel');
const platform=$('platform');
const attachmentPanel=$('attachments'),attachmentList=$('attachmentList'),diagnostics=$('diagnostics');
let preview=null,busy=false,pendingAi=null;
const canSelect=row=>row.status==='ready'||row.status==='ai';
const statuses={ready:'可填写',ai:'AI 建议',existing:'已有内容',manual:'手动处理',ambiguous:'待确认',unmatched:'未匹配',missing:'缺少资料',filled:'已填写',skipped:'已跳过',failed:'失败'};
function setStatus(message,error=false){status.textContent=message;status.classList.toggle('error',error);}
function create(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function selections(){return Array.from(fields.querySelectorAll('input[type="checkbox"]:checked')).map(e=>e.dataset.scanId);}
function sync(){
  const selected=selections().length,total=preview?.rows.filter(canSelect).length||0;
  const readyInputs=Array.from(fields.querySelectorAll('input[data-source="rule"]')),ruleSelected=readyInputs.filter(e=>e.checked).length;
  selectedCount.textContent='已选 '+selected+' / '+total;
  selectAll.checked=readyInputs.length>0&&ruleSelected===readyInputs.length;selectAll.indeterminate=ruleSelected>0&&ruleSelected<readyInputs.length;
  selectAll.disabled=busy||!readyInputs.length;fill.disabled=busy||!preview||!selected||Boolean(pendingAi);scan.disabled=busy;open.disabled=busy;aiSettings.disabled=busy;$('applications').disabled=busy;
  aiPreview.disabled=busy||!preview||!preview.config?.enabled||!preview.rows.some(r=>r.status==='unmatched')||Boolean(pendingAi);
  aiSend.disabled=busy||!pendingAi;aiCancel.disabled=busy;
  for(const input of fields.querySelectorAll('input[type="checkbox"]'))input.disabled=busy;
  for(const button of [...attachmentList.querySelectorAll('button'),...fields.querySelectorAll('button')])button.disabled=busy||!preview||Boolean(pendingAi);
}
function hideAiReview(){pendingAi=null;aiReview.hidden=true;$('aiPayload').textContent='';}
function clearResults(){hideAiReview();preview=null;platform.hidden=true;summary.hidden=true;toolbar.hidden=true;fields.replaceChildren();attachmentList.replaceChildren();attachmentPanel.hidden=true;diagnostics.hidden=true;sync();}
function render(rows,skipped,truncated,allowSelection){
  fields.replaceChildren();
  summary.hidden=false;summary.textContent='已识别 '+rows.length+' 个字段 · 可填写 '+rows.filter(canSelect).length+' 个 · 排除 '+skipped+' 个'+(truncated?' · 达到扫描上限':'');
  const count=status=>rows.filter(r=>r.status===status).length;
  summary.append(create('div','field-meta','未命名 '+rows.filter(r=>!r.field.label).length+' · 已有 '+count('existing')+' · 已填 '+count('filled')+' · 手动 '+count('manual')+' · 缺资料 '+count('missing')+' · 未匹配 '+count('unmatched')+' · 待确认 '+count('ambiguous')));
  toolbar.hidden=!allowSelection;
  for(const row of rows){
    const li=create('li');
    if(allowSelection&&canSelect(row)){
      const input=create('input');input.type='checkbox';input.dataset.scanId=row.field.scanId;input.dataset.source=row.status==='ai'?'ai':'rule';input.setAttribute('aria-label','选择 '+(row.field.label||'未命名字段'));input.addEventListener('change',sync);li.append(input);
    }
    const main=create('div','field-main');
    main.append(create('div','field-label',row.field.label||'未命名字段'));
    const meta=[row.field.type,row.field.group,row.field.frameDepth?'iframe':'',row.field.shadowDepth?'Shadow DOM':'',row.field.required?'必填':''].filter(Boolean).join(' · ');
    main.append(create('div','field-meta',meta),create('div','reason',row.reason));
    if(allowSelection&&canSelect(row))main.append(create('div','value-preview',row.value));
    if(allowSelection&&(!row.field.label||['manual','unmatched','ambiguous','missing'].includes(row.status))){
      const button=create('button','locate-field','定位字段');button.type='button';button.addEventListener('click',()=>locateField(row.field.scanId));main.append(button);
    }
    li.append(main,create('span','state '+row.status,statuses[row.status]||'待确认'));fields.append(li);
  }
  renderAttachments();sync();
}
function renderAttachments(){
  attachmentList.replaceChildren();
  const items=preview?.attachments||[],info=preview?.diagnostics;
  attachmentPanel.hidden=!items.length;
  diagnostics.hidden=!info;
  if(info)diagnostics.textContent='同源框架 '+info.sameOriginFrames+' · 开放影子根 '+info.shadowRoots+' · 不可访问框架 '+info.unavailableFrames+(info.nodeLimit?' · 页面扫描达到节点上限':'');
  for(const item of items){
    const row=create('li'),main=create('div','field-main');
    main.append(create('div','field-label',item.label||'未命名附件'));
    main.append(create('div','field-meta',[item.group,item.required?'必填':'',item.multiple?'可选多个文件':'',item.frameDepth?'iframe':'',item.shadowDepth?'Shadow DOM':''].filter(Boolean).join(' · ')));
    main.append(create('div','reason',item.hasValue?'已选择文件（不读取文件名）':'尚未选择文件'));
    if(item.accept)main.append(create('div','field-meta','接收类型：'+item.accept));
    const button=create('button',null,'定位');button.type='button';button.setAttribute('aria-label','定位 '+(item.label||'未命名附件'));
    button.addEventListener('click',()=>locateAttachment(item.attachmentId));
    row.append(main,button);attachmentList.append(row);
  }
}
async function locateField(scanId){
  if(!preview||busy||pendingAi)return;
  const snapshot=preview;busy=true;sync();
  try{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    if(tab?.id!==snapshot.tabId)throw new Error('tab changed');
    const [injection]=await chrome.scripting.executeScript({target:{tabId:tab.id,documentIds:[snapshot.documentId]},func:scanPage,args:[{action:'locateField',token:snapshot.token,scanId}]});
    if(injection?.result?.status!=='located')throw new Error('stale field');
    window.close();
  }catch{setStatus('字段已变化或不可访问，请重新扫描。',true);}
  finally{busy=false;sync();}
}
async function locateAttachment(attachmentId){
  if(!preview||busy||pendingAi)return;
  const snapshot=preview;busy=true;sync();
  try{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    if(tab?.id!==snapshot.tabId)throw new Error('tab changed');
    const [injection]=await chrome.scripting.executeScript({target:{tabId:tab.id,documentIds:[snapshot.documentId]},func:scanPage,args:[{action:'locateAttachment',token:snapshot.token,attachmentId}]});
    if(injection?.result?.status!=='located')throw new Error('stale attachment');
    setStatus('已定位附件控件，请在网页中亲自选择文件。');window.close();
  }catch{setStatus('附件控件已变化或不可访问，请重新扫描或在网页上手动选择文件。',true);}
  finally{busy=false;sync();}
}
selectAll.addEventListener('change',()=>{
  for(const input of fields.querySelectorAll('input[data-source="rule"]'))input.checked=selectAll.checked;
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
    const adapter=resolveAdapter(tab.url);
    platform.hidden=false;platform.textContent=adapter.name+' · '+adapterStatus(adapter);
    const rows=matchFields(result.fields,profile,adapter);
    let config=null;try{config=await readAiConfig(chrome.storage.local);}catch{}
    const skipped=Object.values(result.skipped).reduce((a,b)=>a+b,0);
    preview={tabId:tab.id,documentId:injection.documentId,token:result.token,rows,profile,config,adapterId:adapter.id,skipped,truncated:result.truncated,attachments:Array.isArray(result.attachments)?result.attachments:[],diagnostics:result.diagnostics};
    render(rows,skipped,result.truncated,true);
    setStatus(rows.some(r=>r.status==='ready')?'请核对拟填内容并选择字段。':preview.attachments.length?'发现附件控件，请在网页中自行选择文件。':'本轮无可直接填写的字段。请查看分类统计，缺资料请补充，未命名或手动字段可定位检查。');
  }catch{clearResults();setStatus('扫描或资料读取失败，请检查资料库并重新打开扩展。',true);}
  finally{busy=false;sync();}
});
$('applications').addEventListener('click',async()=>{
  try{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    const adapter=resolveAdapter(tab?.url);
    // Only public platform ID, never the active page URL or form values.
    const url=new URL(chrome.runtime.getURL('applications.html'));
    if(adapter.id!=='generic')url.searchParams.set('platform',adapter.id);
    await chrome.tabs.create({url:url.href});
  }catch{setStatus('无法打开投递记录。',true);}
});
aiSettings.addEventListener('click',()=>chrome.tabs.create({url:chrome.runtime.getURL('ai-settings.html')}).catch(()=>setStatus('无法打开 AI 设置。',true)));
aiPreview.addEventListener('click',()=>{
  if(!preview?.config?.enabled||busy)return;
  const payload=buildAiPayload(preview.rows);
  if(!payload.fields.length){setStatus('没有适合发送的未匹配字段。',true);return;}
  pendingAi={snapshot:preview,payload,config:preview.config};
  $('aiDestination').textContent='发送至 '+pendingAi.config.endpoint+'（'+pendingAi.config.model+'）';
  $('aiPayload').textContent=JSON.stringify(payload,null,2);aiReview.hidden=false;sync();
});
aiCancel.addEventListener('click',()=>{hideAiReview();sync();});
aiSend.addEventListener('click',async()=>{
  if(!pendingAi||busy||pendingAi.snapshot!==preview)return;
  const {snapshot,payload,config}=pendingAi;
  busy=true;sync();setStatus('正在请求 AI 语义建议…');
  try{
    const current=await readAiConfig(chrome.storage.local);
    if(JSON.stringify(current)!==JSON.stringify(config)||!await chrome.permissions.contains({origins:[permissionOrigin(config)]}))throw new Error('config changed');
    const key=await readAiKey(chrome.storage.session,config);
    const suggestions=await requestAiSuggestions({config,key,payload});
    if(preview!==snapshot)throw new Error('preview changed');
    const alreadySelected=new Set(selections());
    preview.rows=applyAiSuggestions(preview.rows,preview.profile,suggestions);
    hideAiReview();render(preview.rows,preview.skipped,preview.truncated,true);
    for(const input of fields.querySelectorAll('input[data-source="rule"]'))input.checked=alreadySelected.has(input.dataset.scanId);
    setStatus('AI 建议 '+preview.rows.filter(r=>r.status==='ai').length+' 项，请逐项核对并手动勾选；未自动填写。');
  }catch{hideAiReview();setStatus('AI 请求失败、权限失效或响应不可用，原规则结果保留。',true);}
  finally{busy=false;sync();}
});
fill.addEventListener('click',async()=>{
  if(!preview||busy)return;
  const ids=new Set(selections()),choices=preview.rows.filter(r=>canSelect(r)&&ids.has(r.field.scanId)).map(r=>({scanId:r.field.scanId,value:r.value}));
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
      return outcome?{field:r.field,status:outcome.status,reason:outcome.reason||'写入及回读校验通过'}:{field:r.field,status:canSelect(r)?'skipped':r.status,reason:canSelect(r)?'本轮未选择':r.reason};
    });
    render(rows,snapshot.skipped,snapshot.truncated,false);
    const ok=result.results.filter(r=>r.status==='filled').length;
    setStatus('回读成功 '+ok+' 个，跳过或失败 '+(choices.length-ok)+' 个。请核对网页；如需定位剩余字段，请重新扫描。不会自动提交。');
  }catch{clearResults();setStatus('页面已变化或权限失效。可能已部分写入，请检查页面并重新扫描。',true);}
  finally{busy=false;sync();}
});
