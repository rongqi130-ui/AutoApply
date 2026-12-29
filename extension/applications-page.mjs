import {APPLICATION_KEY,MAX_APPLICATION_BYTES,STATUSES,newStore,newApplication,normalizeApplication,readApplications,saveApplications,parseApplications,serializeApplications,filterApplications} from './applications.mjs';
import {adapterById} from './adapters.mjs';
const $=id=>document.getElementById(id);
const storage=chrome.storage.local,form=$('form'),editor=$('editor'),records=$('records');
const controls=['company','role','date','recordStatus','url','notes'];
const withLock=fn=>navigator.locks.request('autoapply.applications.v1',{mode:'exclusive'},fn);
let data=newStore(),draft=newApplication(),editing=false,dirty=false,busy=false,ready=false,externalChange=false;
function status(message,error=false){$('status').textContent=message;$('status').classList.toggle('error',error);}
function create(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
function button(text,handler,cls){const b=create('button',cls,text);b.type='button';b.addEventListener('click',handler);return b;}
function sync(){editor.disabled=busy||!ready||externalChange;for(const id of ['new','import','export','reload'])$(id).disabled=busy||(!ready&&id!=='reload');$('new').disabled=busy||!ready||externalChange;$('import').disabled=busy||!ready||externalChange;$('export').disabled=busy||!ready||externalChange;for(const b of records.querySelectorAll('button'))b.disabled=busy||!ready||externalChange;}
function fillEditor(record,isEditing){
  draft={...record};editing=isEditing;dirty=false;
  for(const id of controls)$(id).value=id==='recordStatus'?record.status:record[id];
  $('editorTitle').textContent=editing?'编辑记录':'新增记录';$('cancel').textContent=editing?'取消编辑':'清空表单';
}
function readEditor(){return {...draft,company:$('company').value,role:$('role').value,date:$('date').value,status:$('recordStatus').value,url:$('url').value,notes:$('notes').value};}
function abandon(){return !dirty||confirm('当前有未保存的修改，是否放弃？');}
function render(){
  const view=filterApplications(data.records,{query:$('search').value,status:$('statusFilter').value,sort:$('sort').value});
  $('count').textContent='（'+view.length+' / '+data.records.length+'）';
  records.replaceChildren();$('empty').textContent=view.length?'':data.records.length?'没有符合条件的记录':'还没有投递记录';
  for(const r of view){
    const row=create('tr'),info=create('td');info.append(create('span','role',r.role),create('span','company',r.company));
    if(r.url){const a=create('a','entry-url','招聘入口');a.href=r.url;a.target='_blank';a.rel='noopener noreferrer';info.append(a);}
    const date=create('td',null,r.date||'未填写'),state=create('td');state.append(create('span','pill '+r.status,STATUSES[r.status]));
    const actions=create('td'),area=create('div','controls');
    area.append(button('编辑',()=>{if(!abandon())return;fillEditor(r,true);status('正在编辑记录');}),button('删除',()=>remove(r.id),'delete'));
    actions.append(area);row.append(info,date,state,actions);records.append(row);
  }
  sync();
}
async function commit(items){
  busy=true;sync();
  try{data=await saveApplications(storage,data.revision,items,withLock);externalChange=false;return true;}
  catch(error){status('保存失败：'+error.message,true);if(/其他页面/.test(error.message))externalChange=true;return false;}
  finally{busy=false;render();}
}
async function remove(id){
  if(!ready||busy||externalChange)return;
  if(!confirm('确认删除这条投递记录？此操作会修改本地记录。'))return;
  if(await commit(data.records.filter(r=>r.id!==id))){
    if(editing&&draft.id===id)fillEditor(newApplication(),false);
    status('记录已删除');
  }
}
form.addEventListener('submit',async e=>{
  e.preventDefault();if(!ready||busy||externalChange)return;
  let record;try{record=normalizeApplication(readEditor());}catch(error){status(error.message,true);return;}
  if(editing&&!data.records.some(r=>r.id===draft.id)){status('记录已变化，请重新加载。',true);return;}
  if(!editing&&data.records.some(r=>r.id===record.id)){status('记录 ID 冲突，请重新建立。',true);return;}
  const next=editing?data.records.map(r=>r.id===draft.id?record:r):[...data.records,record];
  if(await commit(next)){fillEditor(newApplication(),false);status('记录已保存在本地');}
});
for(const id of controls)$(id).addEventListener('input',()=>{dirty=true;status('存在未保存的修改');});
for(const id of ['search','statusFilter','sort'])$(id).addEventListener(id==='search'?'input':'change',render);
$('new').addEventListener('click',()=>{if(abandon()){fillEditor(newApplication(),false);status('新增草稿，尚未保存');}});
$('cancel').addEventListener('click',()=>{if(abandon()){fillEditor(newApplication(),false);status('已清空编辑表单');}});
$('import').addEventListener('click',()=>$('importFile').click());
$('importFile').addEventListener('change',async()=>{
  const selected=$('importFile').files[0];$('importFile').value='';if(!selected||busy||externalChange)return;
  let incoming;
  busy=true;sync();
  try{if(selected.size>MAX_APPLICATION_BYTES)throw new Error('文件超过 2 MB');incoming=parseApplications(await selected.text());}
  catch(error){status('导入失败，原记录未修改：'+error.message,true);return;}
  finally{busy=false;sync();}
  if(!confirm('导入 '+incoming.length+' 条记录将替换当前 '+data.records.length+' 条本地记录'+(dirty?'，并丢弃未保存修改':'')+'。请确认。'))return;
  if(await commit(incoming)){fillEditor(newApplication(),false);status('导入完成，记录已保存在本地');}
});
$('export').addEventListener('click',()=>{
  try{if(!confirm('导出文件包含你的投递信息。确认在本地下载？'))return;
    const content=serializeApplications(data.records),url=URL.createObjectURL(new Blob([content],{type:'application/json'}));
    const a=create('a');a.href=url;a.download='autoapply-applications.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('已触发本地下载');
  }catch(error){status('导出失败：'+error.message,true);}
});
async function load(initial=false){
  if(busy||(!initial&&!abandon()))return;busy=true;sync();
  try{
    data=await readApplications(storage);ready=true;externalChange=false;
    const adapter=initial?adapterById(new URL(location.href).searchParams.get('platform')):null;
    fillEditor(newApplication(adapter?.id!=='generic'?adapter?.name||'':''),false);
    status(adapter&&adapter.id!=='generic'?'已预填平台名称，请核对并补充岗位；尚未保存。':'本地投递记录已加载');
  }catch(error){ready=false;status('读取失败，原记录未修改：'+error.message,true);}
  finally{busy=false;render();}
}
$('reload').addEventListener('click',()=>load());
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='local'&&Object.hasOwn(changes,APPLICATION_KEY)&&!busy&&ready&&changes[APPLICATION_KEY].newValue?.revision!==data.revision){
    externalChange=true;status('其他页面修改了投递记录，请重新加载后再编辑。',true);sync();
  }
});
for(const [value,name] of Object.entries(STATUSES)){
  for(const select of [$('recordStatus'),$('statusFilter')]){const opt=create('option',null,name);opt.value=value;select.append(opt);}
}
load(true);
