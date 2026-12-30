const rules=[
  ['personal','name',['姓名','真实姓名','全名','name','full name','real name']],
  ['personal','phone',['手机','手机号','手机号码','联系电话','联系方式','电话','phone','mobile','mobile phone','telephone','phone number']],
  ['personal','email',['邮箱','电子邮箱','电子邮件','email','email address','e-mail']],
  ['personal','city',['现居城市','居住城市','现居住地','current city','residence city']],
  ['personal','hometown',['籍贯','户籍地','hometown']],
  ['personal','birthDate',['出生日期','出生年月','生日','date of birth','birth date','birthday']],
  ['education','school',['学校','学校名称','毕业院校','院校名称','就读院校','school','university','college','institution']],
  ['education','major',['专业','所学专业','major','field of study']],
  ['education','degree',['学历','学位','最高学历','degree','education level']],
  ['education','start',['入学时间','入学年月','入学日期','education start','enrollment date'],['开始时间','开始年月','start date','start']],
  ['education','end',['毕业时间','毕业年月','毕业日期','预计毕业时间','graduation date','expected graduation date','education end'],['结束时间','结束年月','end date','end']],
  ['education','description',['教育经历说明','教育描述','education description'],['补充说明','描述','description']],
  ['projects','name',['项目名称','项目名','project name','project title'],['名称','name']],
  ['projects','role',['担任角色','项目角色','project role'],['角色','role']],
  ['projects','start',['项目开始时间','project start'],['开始时间','开始年月','start date','start']],
  ['projects','end',['项目结束时间','project end'],['结束时间','结束年月','end date','end']],
  ['projects','description',['项目描述','项目介绍','项目经历描述','project description'],['描述','description']],
  ['projects','url',['项目链接','作品链接','项目地址','project url','project link','portfolio url']],
  ['skills','name',['技能名称','专业技能名称','skill name'],['名称','name']],
  ['skills','description',['技能说明','熟练程度','skill description'],['描述','description']],
  ['certificates','name',['证书名称','certificate name'],['名称','name']],
  ['certificates','issuer',['颁发机构','发证机构','issuer','issuing organization']],
  ['certificates','date',['取得年月','获得日期','证书日期','certificate date']],
  ['preferences','targetRole',['求职岗位','意向岗位','申请职位','目标岗位','target role','desired position']],
  ['preferences','targetCity',['意向城市','期望工作城市','工作地点','desired city','target city','preferred location']],
  ['preferences','availableDate',['可到岗时间','可到岗日期','到岗日期','到岗时间','入职时间','available date','availability','start availability']],
  ['preferences','duration',['可实习时长','实习时长','实习周期','internship duration','duration']],
  ['preferences','expectedSalary',['期望薪资','期望工资','薪资期望','expected salary','salary expectation']],
  ['root','summary',['自我评价','个人总结','个人简介','自我介绍','self evaluation','personal summary','about me']]
];
const norm=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/[\s_\-:：*＊（）()]+/g,'');
const scopeOf=group=>{const text=norm(group);if(/教育|学校|education|academic/.test(text))return 'education';if(/项目|project/.test(text))return 'projects';if(/技能|skills?/.test(text))return 'skills';if(/证书|certificate/.test(text))return 'certificates';return '';};
const fillTypes=new Set(['text','email','tel','url','number','date','month','textarea','select-one']);
function compatible(field,value,key){
  if(field.type==='email')return key==='personal.email';
  if(field.type==='tel')return key==='personal.phone';
  if(field.type==='url')return key==='projects.url';
  if(field.type==='date')return /^\d{4}-\d{2}-\d{2}$/.test(value);
  if(field.type==='month')return /^\d{4}-\d{2}$/.test(value);
  if(field.type==='number')return /^-?\d+(?:\.\d+)?$/.test(value);
  return true;
}
function groupOrdinal(field){
  const scope=scopeOf(field.group);if(!['education','projects'].includes(scope))return null;
  const text=norm(field.group);
  const matched=scope==='education'?(text.match(/^(?:教育经历|教育背景|education|educationexperience)(?:第)?([1-9]\d?)(?:条|项)?$/)||text.match(/^第([1-9]\d?)(?:条|项)?(?:教育经历|教育背景|education|educationexperience)$/)):(text.match(/^(?:项目经历|项目经验|project|projects|projectexperience)(?:第)?([1-9]\d?)(?:条|项)?$/)||text.match(/^第([1-9]\d?)(?:条|项)?(?:项目经历|项目经验|project|projects|projectexperience)$/));
  return matched?{scope,index:Number(matched[1]),slot:scope+':'+matched[1]}:null;
}
function indexGroups(fields){
  const groups=new Map();
  for(const field of fields){const ordinal=groupOrdinal(field);if(!ordinal||!field.groupId)continue;if(!groups.has(ordinal.slot))groups.set(ordinal.slot,new Set());groups.get(ordinal.slot).add(field.groupId);}
  return groups;
}
function numberedSource(field,scope,source,groups){
  const ordinal=groupOrdinal(field);
  if(ordinal&&ordinal.scope===scope){
    if(!field.groupId||groups.get(ordinal.slot)?.size!==1||ordinal.index>source.length)return {invalid:true};
    return {entry:source[ordinal.index-1],index:ordinal.index};
  }
  return source.length===1?{entry:source[0],index:1}:source.length===0?{entry:null}:{invalid:true};
}
// Feishu: the real resume editor exposes project[0].name/role/link/desc.
// Only these observed keys and explicit zero-based indices are eligible.
// Dates and other widget shapes require separate evidence and verification.
const projectKeys={name:'name',role:'role',link:'url',desc:'description'};
const projectLabels={name:['项目名称','项目名','项目标题','project name','project title'],role:['项目角色','担任角色','角色','project role'],url:['项目链接','项目地址','project url','project link'],description:['描述','项目描述','项目介绍','项目经历描述','项目概述','项目详情','description','project description']};
function feishuProjectId(field){
  const match=String(field.domId??'').match(/^project\[(0|[1-9]\d?)\]\.(name|role|link|desc)$/);
  return match?{index:Number(match[1]),key:projectKeys[match[2]],id:match[0]}:null;
}
function feishuProjectConflict({field,hint}){
  const validLabels=new Set([...projectLabels[hint.key],hint.id].map(norm));
  const named=String(field.name??'');
  const groupScope=scopeOf(field.group),ordinal=groupOrdinal(field);
  return Boolean((field.label&&!validLabels.has(norm(field.label)))||(field.ariaLabel&&!validLabels.has(norm(field.ariaLabel)))||(/^project\[/.test(named)&&named!==hint.id)||(groupScope&&groupScope!=='projects')||(ordinal&&ordinal.index!==hint.index+1));
}
function feishuProjectRows(fields,profile,adapter){
  if(adapter?.id!=='feishu')return new Map();
  const indexed=fields.map(field=>({field,hint:feishuProjectId(field)}));
  const rows=new Map();
  const groups=new Map();
  for(const item of indexed)if(item.hint){const index=item.hint.index;if(!groups.has(index))groups.set(index,[]);groups.get(index).push(item);}
  for(const {field,hint} of indexed){
    const row={field,status:'ambiguous',reason:'飞书项目编号或字段语义冲突，需人工确认'};
    if(!hint){
      if(/^project\[/.test(String(field.domId??'')))rows.set(field.scanId,field.hasValue?{...row,status:'existing',reason:'已有内容，不覆盖'}:{...row,status:'manual',reason:'飞书未验证的项目控件，需手动填写'});
      continue;
    }
    const group=groups.get(hint.index),source=profile.projects;
    const label=projectLabels[hint.key][0];
    const display={...field,label:field.label&&norm(field.label)!==norm(hint.id)?field.label:label};
    const safeRow={...row,field:display};
    if(field.hasValue){rows.set(field.scanId,{...safeRow,status:'existing',reason:'已有内容，不覆盖'});continue;}
    if(field.manualOnly||!['text','textarea','url'].includes(field.type)||field.frameDepth||field.shadowDepth){rows.set(field.scanId,{...safeRow,status:'manual',reason:'该项目控件需手动填写'});continue;}
    // Duplicate IDs, existing project titles, or out-of-range records must not
    // silently mix two projects. A name control anchors every eligible group.
    const distinct=new Set(group.map(x=>x.hint.id));
    const anchor=group.find(x=>x.hint.key==='name');
    const ambiguous=distinct.size!==group.length||!anchor||anchor.field.hasValue||anchor.field.manualOnly||anchor.field.type!=='text'||hint.index>=source.length||!source[hint.index]?.name?.trim()||group.some(x=>x.field.frameDepth||x.field.shadowDepth||feishuProjectConflict(x));
    if(ambiguous){rows.set(field.scanId,{...safeRow,reason:anchor?.field.hasValue?'项目名称已有内容，无法验证与资料库序号一致，请手动核对填写':'项目编号、名称锚点或资料范围不明确，需人工确认'});continue;}
    const entry=source[hint.index],value=entry?.[hint.key],canonical='projects.'+hint.key;
    if(typeof value!=='string'||!value.trim()){rows.set(field.scanId,{...safeRow,status:'missing',reason:'资料库中缺少对应内容'});continue;}
    if(!compatible(field,value,canonical)){rows.set(field.scanId,{...safeRow,status:'manual',reason:'资料格式与控件类型不兼容'});continue;}
    rows.set(field.scanId,{field:display,status:'ready',reason:'飞书项目第 '+(hint.index+1)+' 条 → 资料库第 '+(hint.index+1)+' 条，请核对顺序',sourceKey:source.length>1?'projects.'+entry.id+'.'+hint.key:canonical,value});
  }
  return rows;
}
export function matchFields(fields,profile,adapter=null){
  const groups=indexGroups(fields);
  const indexedRows=feishuProjectRows(fields,profile,adapter);
  const rows=fields.map(field=>{
    const indexed=indexedRows.get(field.scanId);if(indexed)return indexed;
    const row={field,status:'unmatched',reason:'无可靠字段匹配'};
    if(field.hasValue)return {...row,status:'existing',reason:'已有内容，不覆盖'};
    if(field.manualOnly)return {...row,status:'manual',reason:'已识别名称，需确认分组或控件含义后手动填写'};
    if(!fillTypes.has(field.type))return {...row,status:'manual',reason:'该控件需手动填写'};
    const group=scopeOf(field.group);
    const hints=[field.label,field.ariaLabel,field.placeholder,field.name,field.domId].map(norm).filter(Boolean);
    const matched=rules.filter(([scope,key,aliases,groupAliases=[]])=>{
      if(group&&['education','projects','skills','certificates'].includes(scope)&&scope!==group)return false;
      if(group&&scope==='personal'&&key==='name'&&!hints.some(h=>['姓名','真实姓名','全名','fullname','realname'].includes(h)))return false;
      const preset=adapter?.aliases?.[scope+'.'+key];
      const candidates=[...aliases,...(group===scope?groupAliases:[]),...(Array.isArray(preset)?preset:[])].map(norm);
      return hints.some(h=>candidates.includes(h));
    });
    if(matched.length!==1)return {...row,status:matched.length?'ambiguous':'unmatched',reason:matched.length?'多个匹配候选，需人工确认':'无可靠字段匹配'};
    const [scope,key]=matched[0];
    const source=profile[scope];
    let entryIndex=null,entry=null;
    if(Array.isArray(source)){
      const resolution=numberedSource(field,scope,source,groups);
      if(resolution.invalid)return {...row,status:'ambiguous',reason:'多条经历缺少唯一明确编号，或编号超出资料范围'};
      entry=resolution.entry;entryIndex=resolution.index;
    }
    const value=scope==='root'?profile[key]:Array.isArray(source)?entry?.[key]:source?.[key];
    const canonical=scope+'.'+key;
    const sourceKey=Array.isArray(source)&&source.length>1?scope+'.'+entry.id+'.'+key:canonical;
    if(typeof value!=='string'||!value.trim())return {...row,status:'missing',reason:'资料库中缺少对应内容'};
    if(!compatible(field,value,canonical))return {...row,status:'manual',reason:'资料格式与控件类型不兼容'};
    return {...row,status:'ready',reason:Array.isArray(source)&&source.length>1?'按明确编号匹配资料库第 '+entryIndex+' 条经历，请核对顺序':'字段别名精确匹配',sourceKey,value};
  });
  const counts=new Map();
  for(const row of rows)if(row.status==='ready')counts.set(row.sourceKey,(counts.get(row.sourceKey)||0)+1);
  return rows.map(row=>row.status==='ready'&&counts.get(row.sourceKey)>1?{field:row.field,status:'ambiguous',reason:'页面有多个同类字段，需人工确认'}:row);
}

export const AI_FIELDS=Object.freeze(rules.map(([scope,key,aliases])=>Object.freeze({key:scope+'.'+key,label:aliases[0]})));
export function applyAiSuggestions(rows,profile,suggestions){
  const used=new Set(rows.filter(r=>r.status==='ready'||r.status==='ai').map(r=>r.sourceKey));
  const map=new Map(suggestions.map(s=>[s.fieldId,s]));
  const groups=indexGroups(rows.map(r=>r.field));
  const candidates=rows.map(row=>{
    if(row.status!=='unmatched'||row.field.manualOnly)return row;
    const suggestion=map.get(row.field.scanId);
    if(!suggestion||suggestion.confidence<0.85||used.has(suggestion.key))return row;
    const rule=rules.find(([scope,key])=>scope+'.'+key===suggestion.key);
    if(!rule)return row;
    const [scope,key]=rule,group=scopeOf(row.field.group);
    if(group&&['education','projects','skills','certificates'].includes(scope)&&scope!==group)return row;
    const source=profile[scope];
    if(Array.isArray(source)&&(source.length!==1||numberedSource(row.field,scope,source,groups).invalid))return row;
    const value=scope==='root'?profile[key]:Array.isArray(source)?source[0]?.[key]:source?.[key];
    if(typeof value!=='string'||!value.trim()||!fillTypes.has(row.field.type)||!compatible(row.field,value,suggestion.key))return row;
    return {...row,status:'ai',reason:'AI 建议（模型自评 '+Math.round(suggestion.confidence*100)+'%），请人工核对',sourceKey:suggestion.key,value};
  });
  const counts=new Map();
  for(const row of candidates)if(row.status==='ai')counts.set(row.sourceKey,(counts.get(row.sourceKey)||0)+1);
  return candidates.map(row=>row.status==='ai'&&counts.get(row.sourceKey)>1?{field:row.field,status:'ambiguous',reason:'AI 多个候选指向同一资料项，需人工处理'}:row);
}
