export const APPLICATION_KEY='autoapply.applications.v1';
export const APPLICATION_SCHEMA=1;
export const MAX_APPLICATIONS=2000;
export const MAX_APPLICATION_BYTES=2*1024*1024;
export const STATUSES=Object.freeze({
  planned:'待投递',applied:'已投递',screening:'筛选中',interview:'面试中',offer:'收到 Offer',rejected:'不匹配/拒绝',withdrawn:'已撤回',closed:'流程结束'
});
const text=(value,label,max,required=false)=>{
  if(typeof value!=='string')throw new Error(label+' 必须为文本');
  const v=value.trim();if((required&&!v)||v.length>max)throw new Error(label+' 长度无效');return v;
};
const exact=(value,keys,label)=>{
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!keys.includes(k)))throw new Error(label+' 格式无效');
};
export function sanitizeEntryUrl(value){
  const v=text(value,'招聘链接',2048);
  if(!v)return '';
  let u;try{u=new URL(v);}catch{throw new Error('招聘链接格式无效');}
  if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw new Error('招聘链接仅允许普通 HTTP(S)，不得包含账号密码');
  // Queries and fragments may contain one-time login or applicant identifiers.
  return u.origin+u.pathname;
}
function validateDate(value){
  if(typeof value!=='string')throw new Error('投递日期格式无效');
  if(!value)return '';
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith('0000'))throw new Error('投递日期格式无效');
  const d=new Date(value+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==value)throw new Error('投递日期无效');
  return value;
}
export function normalizeApplication(value){
  exact(value,['id','company','role','url','date','status','notes'],'投递记录');
  const id=text(value.id,'记录 ID',128,true);if(!/^[a-zA-Z0-9_-]+$/.test(id))throw new Error('记录 ID 无效');
  if(typeof value.status!=='string'||!Object.hasOwn(STATUSES,value.status))throw new Error('投递状态无效');
  return {id,company:text(value.company,'公司',128,true),role:text(value.role,'岗位',128,true),url:sanitizeEntryUrl(value.url),date:validateDate(value.date),status:value.status,notes:text(value.notes,'备注',2000)};
}
export function newApplication(company='',id=crypto.randomUUID()){
  return {id,company,role:'',url:'',date:'',status:'planned',notes:''};
}
export function normalizeRecords(value){
  if(!Array.isArray(value)||value.length>MAX_APPLICATIONS)throw new Error('最多保存 '+MAX_APPLICATIONS+' 条记录');
  const seen=new Set(),records=value.map(v=>{
    const normalized=normalizeApplication(v);
    if(seen.has(normalized.id))throw new Error('存在重复记录 ID');seen.add(normalized.id);return normalized;
  });
  const result={schemaVersion:APPLICATION_SCHEMA,records};
  if(new TextEncoder().encode(JSON.stringify(result,null,2)).length>MAX_APPLICATION_BYTES)throw new Error('数据总量超过 2 MB');
  return records;
}
export function newStore(){return {schemaVersion:APPLICATION_SCHEMA,revision:'initial',records:[]};}
export function normalizeStore(raw){
  exact(raw,['schemaVersion','revision','records'],'存储');
  if(raw.schemaVersion!==APPLICATION_SCHEMA)throw new Error('不支持的投递记录版本');
  const revision=text(raw.revision,'版本标识',128,true);if(!/^[a-zA-Z0-9_-]+$/.test(revision))throw new Error('版本标识无效');
  return {schemaVersion:APPLICATION_SCHEMA,revision,records:normalizeRecords(raw.records)};
}
export async function readApplications(storage){
  const found=await storage.get(APPLICATION_KEY);
  return Object.hasOwn(found,APPLICATION_KEY)?normalizeStore(found[APPLICATION_KEY]):newStore();
}
export async function saveApplications(storage,expectedRevision,records,withLock,idFactory=()=>crypto.randomUUID()){
  const normalized=normalizeRecords(records);
  if(typeof withLock!=='function')throw new Error('当前环境无法安全保存记录');
  return withLock(async()=>{
    const current=await readApplications(storage);
    if(current.revision!==expectedRevision)throw new Error('记录已在其他页面更新，请重新加载后重试');
    const changed=normalizeStore({schemaVersion:APPLICATION_SCHEMA,revision:idFactory(),records:normalized});
    if(changed.revision===current.revision)throw new Error('版本标识未更新');
    await storage.set({[APPLICATION_KEY]:changed});return changed;
  });
}
export function serializeApplications(records){return JSON.stringify({schemaVersion:APPLICATION_SCHEMA,records:normalizeRecords(records)},null,2);}
export function parseApplications(value){
  if(typeof value!=='string'||new TextEncoder().encode(value).length>MAX_APPLICATION_BYTES)throw new Error('JSON 无效或超过 2 MB');
  let raw;try{raw=JSON.parse(value);}catch{throw new Error('JSON 格式无效');}
  exact(raw,['schemaVersion','records'],'导入文件');if(raw.schemaVersion!==APPLICATION_SCHEMA)throw new Error('不支持的投递记录版本');
  return normalizeRecords(raw.records);
}
export function filterApplications(records,{query='',status='all',sort='newest'}={}){
  const term=String(query).trim().toLowerCase();
  const result=records.filter(r=>(status==='all'||r.status===status)&&(!term||[r.company,r.role,r.notes,r.url].some(v=>v.toLowerCase().includes(term))));
  return result.sort((a,b)=>{
    if(!a.date&&b.date)return 1;if(a.date&&!b.date)return -1;
    const cmp=a.date.localeCompare(b.date);if(cmp)return sort==='oldest'?cmp:-cmp;
    return a.company.localeCompare(b.company,'zh-CN')||a.role.localeCompare(b.role,'zh-CN')||a.id.localeCompare(b.id);
  });
}
