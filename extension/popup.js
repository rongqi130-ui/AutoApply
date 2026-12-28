import {scanPage} from './scanner.mjs';

const scan=document.getElementById('scan');
const open=document.getElementById('open');
const status=document.getElementById('status');
const summary=document.getElementById('summary');
const fields=document.getElementById('fields');
function setStatus(message,error=false){status.textContent=message;status.classList.toggle('error',error);}
function clearResults(){summary.hidden=true;summary.textContent='';fields.replaceChildren();}
function render(result){
  let skipped=Object.values(result.skipped).reduce((a,b)=>a+b,0);
  summary.textContent='已识别 '+result.fields.length+' 个字段 · 已排除 '+skipped+' 个'+(result.truncated?' · 达到扫描上限':'');
  summary.hidden=false;
  for(const field of result.fields){
    const row=document.createElement('li');
    const main=document.createElement('div'); main.className='field-main';
    const label=document.createElement('div');label.className='field-label';label.textContent=field.label||'未命名字段';
    const meta=document.createElement('div');meta.className='field-meta';meta.textContent=[field.type,field.group,field.required?'必填':''].filter(Boolean).join(' · ');
    const state=document.createElement('span');state.className='state';state.textContent=field.hasValue?'已有内容':'待填写';
    main.append(label,meta);row.append(main,state);fields.append(row);
  }
  setStatus(result.fields.length?'识别完成。尚未填写任何内容。':'当前页面未发现符合条件的表单字段。');
}
open.addEventListener('click',()=>chrome.runtime.openOptionsPage().catch(()=>setStatus('无法打开资料管理页面',true)));
scan.addEventListener('click',async()=>{
  scan.disabled=true;clearResults();setStatus('正在识别当前网页…');
  try{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    if(!tab?.id||!/^https?:\/\//i.test(tab.url||'')){setStatus('请先打开普通 HTTP 或 HTTPS 招聘网页。',true);return;}
    const [injection]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:scanPage});
    const result=injection?.result;
    if(!result||!Array.isArray(result.fields))throw new Error('invalid scan result');
    render(result);
  }catch{setStatus('无法识别当前网页，请确认页面已加载并重新点击扩展。',true);}
  finally{scan.disabled=false;}
});
