export const SCHEMA_VERSION = 1;
export const STORAGE_KEY = 'autoapply.profile.v1';
export const MAX_IMPORT_BYTES = 1024 * 1024;

export const PERSONAL = [
  ['name','姓名'],['phone','手机号','tel'],['email','电子邮箱','email'],
  ['city','现居城市'],['hometown','籍贯'],['birthDate','出生日期','date']
];
export const PREFERENCES = [
  ['targetRole','求职岗位'],['targetCity','意向城市'],
  ['availableDate','可到岗日期','date'],['duration','可实习时长'],
  ['expectedSalary','期望薪资']
];
export const GROUPS = {
  education: {label:'教育经历', fields:[['school','学校'],['major','专业'],['degree','学历'],['start','开始年月','month'],['end','结束年月（预计）','month'],['description','补充说明','textarea']]},
  projects: {label:'项目经历', fields:[['name','项目名称'],['role','担任角色'],['start','开始年月','month'],['end','结束年月','month'],['description','项目描述','textarea'],['url','项目链接']]},
  skills: {label:'专业技能', fields:[['name','技能名称'],['description','熟练程度与说明','textarea']]},
  certificates: {label:'证书', fields:[['name','证书名称'],['issuer','颁发机构'],['date','取得年月','month']]}
};

const blankFields = fields => Object.fromEntries(fields.map(([key]) => [key,'']));
export function newProfile() {
  return {schemaVersion:SCHEMA_VERSION,personal:blankFields(PERSONAL),education:[],projects:[],skills:[],certificates:[],preferences:blankFields(PREFERENCES),summary:''};
}
export function newEntry(group, id = crypto.randomUUID()) {
  if (!Object.hasOwn(GROUPS,group)) throw new Error('未知经历类型');
  return {id,...blankFields(GROUPS[group].fields)};
}
function checkObject(value,path,allowed) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(path+' 必须为对象');
  for (const key of Object.keys(value)) if (!allowed.includes(key)) throw new Error(path+' 含未知字段：'+key);
}
function dateValid(value,type) {
  if (type==='month') return /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && !value.startsWith('0000');
  if (type==='date') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
    const d = new Date(value+'T00:00:00Z');
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10)===value;
  }
  return true;
}
function checkedString(value,path,type) {
  if (typeof value !== 'string') throw new Error(path+' 必须为文本');
  if (value.length > 5000) throw new Error(path+' 超过 5000 字符');
  if (value && !dateValid(value,type)) throw new Error(path+' 日期格式无效');
  if (value && type==='email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new Error(path+' 邮箱格式无效');
  return value;
}
function checkedFields(value,fields,path,hasId=false) {
  checkObject(value,path,[...(hasId?['id']:[]),...fields.map(([key])=>key)]);
  const out={};
  if (hasId) {
    if (typeof value.id!=='string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(value.id)) throw new Error(path+' 的 ID 无效');
    out.id=value.id;
  }
  for(const [key,label,type] of fields) out[key]=checkedString(Object.hasOwn(value,key)?value[key]:'',path+' / '+label,type);
  if (out.start && out.end && out.start>out.end) throw new Error(path+' 的结束年月不能早于开始年月');
  return out;
}
export function normalizeProfile(value) {
  const keys=['schemaVersion','personal','education','projects','skills','certificates','preferences','summary'];
  checkObject(value,'资料',keys);
  if (value.schemaVersion!==SCHEMA_VERSION) throw new Error('不支持的资料版本');
  const result=newProfile();
  result.personal=checkedFields(value.personal,PERSONAL,'基本信息');
  result.preferences=checkedFields(value.preferences,PREFERENCES,'求职意向');
  result.summary=checkedString(value.summary,'自我评价');
  for (const [group,config] of Object.entries(GROUPS)) {
    const list=value[group];
    if (!Array.isArray(list)||list.length>100) throw new Error(config.label+' 必须为数组且不超过 100 条');
    const seen=new Set();
    result[group]=list.map((item,i)=>{
      const normalized=checkedFields(item,config.fields,config.label+' '+(i+1),true);
      if(seen.has(normalized.id)) throw new Error(config.label+' 中存在重复 ID');
      seen.add(normalized.id);
      return normalized;
    });
  }
  if (new TextEncoder().encode(JSON.stringify(result,null,2)).length>MAX_IMPORT_BYTES) throw new Error('资料总量超过 1 MB');
  return result;
}
export function parseProfile(text) {
  if (typeof text!=='string' || new TextEncoder().encode(text).length>MAX_IMPORT_BYTES) throw new Error('JSON 文件过大或无效（上限 1 MB）');
  let value;
  try { value=JSON.parse(text); } catch { throw new Error('JSON 格式无效'); }
  return normalizeProfile(value);
}
export function serializeProfile(value) {
  return JSON.stringify(normalizeProfile(value),null,2);
}
export async function readProfile(storage) {
  const result=await storage.get(STORAGE_KEY);
  return Object.hasOwn(result,STORAGE_KEY)?normalizeProfile(result[STORAGE_KEY]):newProfile();
}
export async function saveProfile(storage,value) {
  const normalized=normalizeProfile(value);
  await storage.set({[STORAGE_KEY]:normalized});
  return normalized;
}
