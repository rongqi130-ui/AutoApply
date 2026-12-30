// Domain registry; an HTTPS platform match is not a guarantee of form compatibility.
const freezeAliases=aliases=>Object.freeze(Object.fromEntries(Object.entries(aliases).map(([key,values])=>[key,Object.freeze([...values])])));
const common={
  'personal.name':['中文姓名','真实姓名（中文）','candidateName'],
  'personal.phone':['移动电话','手机联系方式','mobileNumber','contactPhone'],
  'personal.email':['常用邮箱','联系邮箱','emailAddress','contactEmail'],
  'personal.city':['目前所在城市','当前所在城市','currentLocation'],
  'education.school':['在读院校','毕业院校名称','院校全称','schoolName','universityName'],
  'education.major':['就读专业','专业名称','majorName'],
  'education.degree':['学历层次','最高学历层次','degreeLevel'],
  'education.start':['入学年月','入学日期','enrollmentDate'],
  'education.end':['预计毕业年月','预计毕业日期','graduationDate'],
  'projects.name':['项目标题','projectTitle'],
  'projects.description':['项目概述','项目详情','projectOverview'],
  'preferences.targetCity':['工作城市意向','意向工作地点','preferredCity'],
  'preferences.availableDate':['可入职日期','预计到岗日期','availableStartDate'],
  'preferences.duration':['可实习周期','可实习时间长度','internshipPeriod']
};
const make=(id,name,hosts,aliases)=>Object.freeze({id,name,version:1,hosts:Object.freeze(hosts),aliases:freezeAliases({...common,...aliases}),verification:'entry-only'});
const adapters=Object.freeze([
  make('bytedance','字节跳动',['jobs.bytedance.com','bytedance.jobs.feishu.cn'],{'education.school':[...common['education.school'],'就读学校'],'preferences.availableDate':[...common['preferences.availableDate'],'最早到岗时间']}),
  make('alibaba','阿里巴巴',['campus-talent.alibaba.com','jobs.alibaba.com','talent.alibaba.com'],{'education.major':[...common['education.major'],'所学专业名称'],'preferences.duration':[...common['preferences.duration'],'可实习期限']}),
  make('jd','京东',['campus.jd.com'],{'personal.phone':[...common['personal.phone'],'联系手机'],'education.end':[...common['education.end'],'毕业年月（预计）']})
]);
export const GENERIC_ADAPTER=Object.freeze({id:'generic',name:'通用网页',version:1,hosts:Object.freeze([]),aliases:Object.freeze({}),verification:'generic'});
export const FEISHU_ADAPTER=Object.freeze({...make('feishu','飞书招聘',[],{}),verification:'indexed-projects'});
const feishuTenant=host=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.jobs\.feishu\.cn$/.test(host);
export function resolveAdapter(value){
  let url;try{url=new URL(value);}catch{return GENERIC_ADAPTER;}
  if(url.protocol!=='https:'||url.port||url.username||url.password)return GENERIC_ADAPTER;
  return adapters.find(a=>a.hosts.includes(url.hostname))||(feishuTenant(url.hostname)?FEISHU_ADAPTER:GENERIC_ADAPTER);
}
export function adapterStatus(adapter){
  if(adapter?.id==='feishu')return '专用项目编号匹配 · 真实页面待复验';
  return adapter?.verification==='entry-only'?'已识别官方入口 · 预设规则 · 真实表单待验收':'通用识别规则';
}

export function adapterById(id){return id==='feishu'?FEISHU_ADAPTER:adapters.find(a=>a.id===id)||GENERIC_ADAPTER;}
