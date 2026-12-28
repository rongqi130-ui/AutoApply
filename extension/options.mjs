import { PERSONAL,PREFERENCES,GROUPS,MAX_IMPORT_BYTES,newEntry,newProfile,readProfile,saveProfile,parseProfile,serializeProfile } from './profile.mjs';
const storage=chrome.storage.local;
const byId=id=>document.getElementById(id);
const sections=byId('sections'),form=byId('profile-form'),file=byId('file');
const editor=byId('editor'),save=byId('save'),importButton=byId('import'),exportButton=byId('export');
let draft=newProfile(),dirty=false,ready=false,busy=false;
function status(message,error=false){byId('status').textContent=message;byId('status').classList.toggle('error',error);}
function sync(){editor.disabled=!ready||busy;save.disabled=!ready||busy;importButton.disabled=busy;exportButton.disabled=!ready||busy;}
function markDirty(){dirty=true;status('有尚未保存的修改');}
function create(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
function button(text,handler){const el=create('button',null,text);el.type='button';el.addEventListener('click',handler);return el;}
function fields(target,definitions){
  const grid=create('div','fields');
  for(const [key,label,type] of definitions){
    const wrapper=create('label',type==='textarea'?'wide':null,label);
    const input=create(type==='textarea'?'textarea':'input');
    if(type!=='textarea') input.type=type||'text';
    input.value=target[key]; if(type!=='date'&&type!=='month') input.maxLength=5000;
    input.addEventListener('input',()=>{target[key]=input.value;markDirty();});
    wrapper.append(input);grid.append(wrapper);
  }
  return grid;
}
function simple(label,obj,defs){const section=create('section');section.append(create('h2',null,label),fields(obj,defs));return section;}
function render(){
  sections.replaceChildren(simple('基本信息',draft.personal,PERSONAL));
  for(const [group,config] of Object.entries(GROUPS)){
    const section=create('section'),head=create('div','section-head');
    const add=button('添加',()=>{if(draft[group].length>=100){status('最多添加 100 条',true);return;}draft[group].push(newEntry(group));render();markDirty();});
    head.append(create('h2',null,config.label),add);section.append(head);
    if(!draft[group].length)section.append(create('p','empty','尚未添加'));
    draft[group].forEach((entry,index)=>{
      const card=create('div','entry'),title=create('div','entry-head');
      title.append(create('strong',null,config.label+' '+(index+1)),button('删除',()=>{draft[group].splice(index,1);render();markDirty();}));
      card.append(title,fields(entry,config.fields));section.append(card);
    });
    sections.append(section);
  }
  sections.append(simple('求职意向',draft.preferences,PREFERENCES),simple('自我评价',draft,[['summary','自我评价','textarea']]));
}
window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
form.addEventListener('submit',async event=>{
  event.preventDefault();if(!ready||busy)return;
  busy=true;sync();
  try{draft=await saveProfile(storage,draft);dirty=false;render();status('已保存到本地');}
  catch(error){status('保存失败：'+error.message,true);}
  finally{busy=false;sync();}
});
importButton.addEventListener('click',()=>file.click());
file.addEventListener('change',async()=>{
  const selected=file.files[0];file.value='';if(!selected||busy)return;
  busy=true;sync();
  try{
    if(selected.size>MAX_IMPORT_BYTES)throw new Error('文件超过 1 MB');
    const candidate=parseProfile(await selected.text());
    if(dirty&&!confirm('导入将替换当前未保存的修改，是否继续？'))return;
    draft=candidate;ready=true;render();dirty=true;status('导入成功，检查后点击保存资料');
  }catch(error){status('导入失败，现有资料未修改：'+error.message,true);}
  finally{busy=false;sync();}
});
exportButton.addEventListener('click',()=>{
  try{
    const content=serializeProfile(draft);
    if(!confirm('导出的 JSON 包含个人信息。确认在本地下载？'))return;
    const url=URL.createObjectURL(new Blob([content],{type:'application/json'}));
    const a=create('a');a.href=url;a.download='autoapply-profile.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    status('已触发本地下载');
  }catch(error){status('导出失败：'+error.message,true);}
});
sync();
(async()=>{busy=true;sync();try{draft=await readProfile(storage);render();ready=true;status('本地资料已加载');}
catch(error){status('读取失败：'+error.message+'。可导入有效的 JSON 后手动保存。原资料未覆盖。',true);}
finally{busy=false;sync();}})();
