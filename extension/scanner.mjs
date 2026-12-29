// Self-contained function: Chrome serializes it into the current tab.
export async function scanPage(request = {}) {
  const MAX_FIELDS=250, MAX_CANDIDATES=3000, MAX_TEXT=160, MAX_ATTACHMENTS=40, MAX_NODES=20000;
  const types=new Set(['text','email','tel','url','number','date','month','datetime-local','week','time','radio','checkbox','file']);
  const sensitive=/(密码|口令|验证码|校验码|动态码|短信码|身份证|个人证件|证件号码|证件号|银行卡|安全码|支付密码|护照号码|同意|已阅读|协议条款|隐私政策|password|passcode|captcha|one.?time.?code|verification.?code|sms.?code|credit.?card|card.?number|cvv|cvc|social.?security|identity.?number|passport.?number|\botp\b|\bconsent\b|\bterms\b|privacy.?policy)/i;
  const clean=value=>String(value??'').replace(/\s+/g,' ').trim().slice(0,MAX_TEXT);
  const labelText=node=>{
    if(!node)return '';
    // A wrapping label may include option text; avoid serializing controls.
    const copy=node.cloneNode(true);
    copy.querySelectorAll('input,select,textarea,button,script,style').forEach(child=>child.remove());
    return clean(copy.textContent);
  };
  const composedParent=node=>{
    if(node.assignedSlot)return node.assignedSlot;
    if(node.parentElement)return node.parentElement;
    const root=node.getRootNode();
    if(root.host)return root.host;
    if(node.ownerDocument!==document){try{return node.ownerDocument.defaultView?.frameElement??null;}catch{return null;}}
    return null;
  };
  const topReachable=element=>{
    if(!element.isConnected)return false;
    for(let doc=element.ownerDocument;doc!==document;){
      let frame;try{frame=doc.defaultView?.frameElement;if(!frame||!frame.isConnected||frame.contentDocument!==doc)return false;}catch{return false;}
      doc=frame.ownerDocument;
    }
    let root=element.getRootNode();
    while(root.host){if(root.mode!=='open'||root.host.shadowRoot!==root)return false;root=root.host.getRootNode();}
    return true;
  };
  const contextOf=element=>{
    let frameDepth=0,shadowDepth=0;
    for(let node=element;node;node=composedParent(node)){
      if(node.localName==='iframe'||node.localName==='frame')frameDepth++;
      if(node.getRootNode()?.host&&node.getRootNode().host===composedParent(node))shadowDepth++;
    }
    return {frameDepth,shadowDepth};
  };
  const nearestFieldset=element=>{
    for(let node=element;node&&node.ownerDocument===element.ownerDocument;node=composedParent(node))if(node.localName==='fieldset')return node;
    return null;
  };
  const visible=element=>{
    if(!topReachable(element))return false;
    for(let node=element;node;node=composedParent(node)){
      if(node.hidden||node.inert||node.getAttribute('aria-hidden')==='true')return false;
      const style=node.ownerDocument.defaultView.getComputedStyle(node);
      if(style.display==='none'||style.visibility==='hidden'||style.visibility==='collapse'||style.opacity==='0'||style.contentVisibility==='hidden')return false;
      if((node.localName==='iframe'||node.localName==='frame')&&!Array.from(node.getClientRects()).some(r=>r.width>0&&r.height>0))return false;
    }
    return Array.from(element.getClientRects()).some(rect=>rect.width>0&&rect.height>0);
  };
  const editable=element=>{
    if(element.matches(':disabled')||element.readOnly)return false;
    for(let node=element;node;node=composedParent(node)){
      if(node.getAttribute('aria-disabled')==='true'||node.getAttribute('aria-readonly')==='true')return false;
      if(node!==element&&node.localName==='fieldset'&&node.disabled&&!element.matches(':disabled'))return false;
    }
    return true;
  };
  const customKind=element=>{
    const tag=element.localName,role=String(element.getAttribute('role')??'').trim().toLowerCase();
    // Native input backing a combobox may trigger custom selection logic; leave it manual.
    if(tag==='input'&&(role==='combobox'||['list','both'].includes(element.getAttribute('aria-autocomplete'))))return 'custom-combobox';
    if(['input','select','textarea'].includes(tag))return '';
    if(role==='combobox'||role==='listbox'||role==='textbox')return 'custom-'+role;
    if(element.isContentEditable&&['','true','plaintext-only'].includes(String(element.getAttribute('contenteditable')??'missing').toLowerCase()))return 'custom-editable';
    return '';
  };
  // A non-semantic form item often uses a static div/span before a wrapped input.
  // Never walk across multi-control sections or return arbitrary neighboring page text.
  const neighborTerms=new Map([
    '姓名','真实姓名','中文姓名','全名','手机','手机号','手机号码','联系电话','联系方式','电话','邮箱','电子邮箱','电子邮件','联系邮箱','常用邮箱',
    '现居城市','居住城市','现居住地','目前所在城市','当前所在城市','籍贯','户籍地','出生日期','出生年月','生日',
    '学校','学校名称','毕业院校','院校名称','就读院校','就读学校','在读院校','院校全称','专业','所学专业','专业名称','就读专业','学历','学位','最高学历','学历层次',
    '入学时间','入学年月','入学日期','毕业时间','毕业年月','毕业日期','预计毕业时间','预计毕业年月','预计毕业日期',
    '项目名称','项目名','项目标题','担任角色','项目角色','项目开始时间','项目结束时间','项目描述','项目介绍','项目经历描述','项目链接','作品链接','项目地址',
    '技能名称','专业技能名称','技能说明','熟练程度','证书名称','颁发机构','发证机构','取得年月','获得日期','证书日期',
    '求职岗位','意向岗位','申请职位','目标岗位','意向城市','期望工作城市','工作地点','可到岗时间','可到岗日期','到岗日期','到岗时间','入职时间','最早到岗时间','可实习时长','实习时长','实习周期','期望薪资','期望工资','自我评价','个人总结','个人简介','自我介绍'
  ].map(text=>[text,text]));
  // Exact visible labels seen on the real resume page, but their mapping or
  // repeat-entry context is not established. Display only; never auto-fill.
  const siteManualTerms=new Set(['期望工作地点','学历类型','学院','实验室','领域方向','导师','起止时间','描述','作品链接','作品附件','语言','精通程度','社交平台','URL / ID','URL/ID']);
  const officialSite=element=>{const url=element.ownerDocument.location;return Boolean(url&&url.protocol==='https:'&&!url.port&&['jobs.bytedance.com','bytedance.jobs.feishu.cn'].includes(url.hostname));};
  const controlSelector='input,textarea,select,button,[role="combobox"],[role="listbox"],[role="textbox"],[contenteditable]';
  const neighborLabel=element=>{
    let found='',unsafe=false;
    for(let branch=element,depth=0;branch?.parentElement&&depth<4;branch=branch.parentElement,depth++){
      const parent=branch.parentElement;
      if(['body','html','main','form','fieldset','section','article','table'].includes(parent.localName)||parent.children.length>12)break;
      const controls=parent.querySelectorAll(controlSelector);
      if(controls.length!==1||controls[0]!==element)break;
      const previous=branch.previousElementSibling;
      if(!previous||!['label','div','span','p','strong','b','dt'].includes(previous.localName)||previous.matches(controlSelector)||previous.querySelector(controlSelector)||!visible(previous))continue;
      // Do not export arbitrary text (which could contain private values).
      const raw=String(previous.innerText??'').normalize('NFKC').trim();
      if(raw.length>100)continue;
      if(sensitive.test(raw)){unsafe=true;break;}
      const text=raw.replace(/^[\s*＊]+|[\s*＊:：]+$/g,'').trim();
      const known=officialSite(element)&&siteManualTerms.has(text)?text:neighborTerms.get(text);
      if(!known)continue;
      if(found&&found!==known)return {label:'',unsafe:false};
      found=known;
    }
    return {label:found,unsafe};
  };
  // Observed on the real ByteDance resume editor: the native input has
  // data-form-field-i18n-name="姓名", data-form-field-name="name",
  // data-form-field-id="name", but an empty HTML label and no name/id.
  // Trust only known static labels on the exact official HTTPS host.
  const siteMetadata=element=>{
    if(!officialSite(element))return {label:'',unsafe:false};
    const meta=['data-form-field-i18n-name','data-form-field-name','data-form-field-id'].map(key=>String(element.getAttribute(key)??''));
    const unsafe=meta.some(raw=>sensitive.test(raw)||/(?:id[_ .-]?(?:card|number|no)|identity|passport|document[_ .-]?number|credential)/i.test(raw));
    const text=meta[0].normalize('NFKC').replace(/^[\s*＊]+|[\s*＊:：]+$/g,'').trim();
    // Never export raw custom attribute values: they may contain identifiers or personal data.
    return {label:text.length<=100?(siteManualTerms.has(text)?text:neighborTerms.get(text)||''):'',unsafe};
  };
  const describe=element=>{
    const tag=element.localName;
    const custom=customKind(element);
    const type=custom||(tag==='input'?element.type:tag==='select'?(element.multiple?'select-multiple':'select-one'):tag);
    if(tag==='input'&&!types.has(element.type))return {skip:'unsupported'};
    if(!editable(element))return {skip:'uneditable'};
    if(!visible(element))return {skip:'hidden'};
    const labels=Array.from(element.labels??[],labelText).filter(Boolean);
    const ariaLabel=clean(element.getAttribute('aria-label'));
    const labelledBy=clean(String(element.getAttribute('aria-labelledby')??'').split(/\s+/).filter(Boolean).map(id=>labelText(element.getRootNode().getElementById?.(id))).filter(Boolean).join(' '));
    const name=clean(element.getAttribute('name'));
    const domId=clean(element.getAttribute('id'));
    const placeholder=clean(element.getAttribute('placeholder'));
    const autocomplete=clean(element.getAttribute('autocomplete'));
    const fieldset=nearestFieldset(element);
    const group=fieldset?labelText(fieldset.querySelector(':scope > legend')):'';
    const site=siteMetadata(element),nearby=neighborLabel(element);
    if(site.unsafe||nearby.unsafe)return {skip:'sensitive'};
    const semantic=labelledBy||ariaLabel||labels.join(' ');
    const label=clean(semantic||site.label||nearby.label||placeholder||name||domId);
    const manualOnly=officialSite(element)&&[site.label,nearby.label,semantic].some(text=>siteManualTerms.has(text.normalize('NFKC').replace(/^[\s*＊]+|[\s*＊:：]+$/g,'').trim()));
    const labelSource=!semantic&&site.label?'platform-metadata':!semantic&&nearby.label?'adjacent-label':'';
    // Inspect full identifying attributes as well as truncated display text.
    const safety=[...labels,ariaLabel,labelledBy,name,domId,placeholder,autocomplete,group,
      element.getAttribute('name'),element.getAttribute('id'),element.getAttribute('placeholder'),
      element.getAttribute('aria-label'),element.getAttribute('autocomplete')].join(' ');
    if(sensitive.test(safety)||/(?:^|\s)(?:cc-[\w-]+|current-password|new-password|one-time-code)(?:\s|$)/i.test(autocomplete))return {skip:'sensitive'};
    // Never return existing field values, option values, DOM HTML or cookies.
    const hasValue=custom?null:type==='file'?Boolean(element.files?.length):type==='radio'||type==='checkbox'?element.checked:tag==='select'?Array.from(element.selectedOptions).some(option=>option.value.trim()!==''):String(element.value??'').trim()!=='';
    return {field:{label,...(labelSource?{labelSource}:{}),...(manualOnly?{manualOnly:true}:{}),name,domId,placeholder,ariaLabel,group,autocomplete,type,tag,required:Boolean(element.required||element.getAttribute('aria-required')==='true'),hasValue:custom?null:Boolean(hasValue),...contextOf(element),...(type==='file'?{accept:clean(element.getAttribute('accept')),multiple:element.multiple}:{})}};
  };
  const stateKey='__autoapplyScanStateV3';
  const sameContext=record=>topReachable(record.element)&&record.element.ownerDocument===record.ownerDocument&&record.element.getRootNode()===record.root&&nearestFieldset(record.element)===record.groupElement;
  const makeRecord=(element,field)=>({element,ownerDocument:element.ownerDocument,root:element.getRootNode(),groupElement:nearestFieldset(element),fingerprint:JSON.stringify(field)});
  if(request?.action==='locateField'){
    const state=globalThis[stateKey];
    if(!state||typeof request.token!=='string'||state.token!==request.token||state.href!==location.href)return {status:'stale'};
    const record=state.records.get(request.scanId);
    if(!record||!sameContext(record))return {status:'stale'};
    const current=describe(record.element).field;
    if(!current||JSON.stringify(current)!==record.fingerprint)return {status:'stale'};
    // Read-only positioning: no focus, clicks, value writes or form events.
    try{record.element.scrollIntoView({block:'center',inline:'nearest'});return {status:'located'};}catch{return {status:'failed'};}
  }
  if(request?.action==='locateAttachment'){
    const state=globalThis[stateKey];
    if(!state||state.token!==request.token||state.href!==location.href)return {status:'stale'};
    const record=state.attachments.get(request.attachmentId);
    if(!record||!sameContext(record))return {status:'stale'};
    const current=describe(record.element).field;
    if(!current||current.type!=='file'||JSON.stringify(current)!==record.fingerprint)return {status:'stale'};
    try{record.element.scrollIntoView({block:'center',inline:'nearest'});record.element.focus({preventScroll:true});return {status:'located'};}catch{return {status:'failed'};}
  }
  const fillTypes=new Set(['text','email','tel','url','number','date','month','textarea','select-one']);
  const normalize=value=>String(value??'').normalize('NFKC').trim().toLowerCase();
  const validChoice=choice=>choice&&typeof choice.scanId==='string'&&typeof choice.value==='string'&&choice.value.trim()!==''&&choice.value.length<=5000;
  if(request?.action==='fill'){
    const state=globalThis[stateKey];
    // Single-use, document-bound preview; no ID fallback after DOM changes.
    if(!state||typeof request.token!=='string'||state.token!==request.token||state.href!==location.href)return {status:'stale',results:[]};
    delete globalThis[stateKey];
    const choices=request.choices;
    if(!Array.isArray(choices)||choices.length===0||choices.length>MAX_FIELDS||!choices.every(validChoice)||new Set(choices.map(c=>c.scanId)).size!==choices.length)return {status:'invalid',results:[]};
    const results=[];
    for(const choice of choices){
      const record=state.records.get(choice.scanId);
      const recordResult=(status,reason='')=>results.push({scanId:choice.scanId,status,reason});
      if(!record||state.href!==location.href){recordResult('skipped','页面或字段已变化');continue;}
      const element=record.element;
      if(!sameContext(record)){recordResult('skipped','字段或所属页面分组已变化');continue;}
      const current=describe(element).field;
      if(!current||JSON.stringify(current)!==record.fingerprint||current.hasValue){recordResult('skipped','字段已变化或已有内容');continue;}
      if(current.manualOnly||!fillTypes.has(current.type)){recordResult('skipped','此类型需手动填写');continue;}
      let requested=choice.value;
      if(current.type==='select-one'){
        const target=normalize(requested);
        const matching=Array.from(element.options).filter(option=>!option.disabled&&!option.closest('optgroup[disabled]')&&normalize(option.value)!==''&&(normalize(option.label)===target||normalize(option.value)===target));
        if(matching.length!==1){recordResult('skipped','下拉选项缺失或存在歧义');continue;}
        requested=matching[0].value;
        if(Array.from(element.options).filter(option=>option.value===requested).length!==1){recordResult('skipped','下拉选项值重复');continue;}
      }else{
        // Validate native coercion and constraints without mutating the live DOM.
        const probe=element.cloneNode(false);probe.value=requested;
        if(probe.value!==requested||(element.maxLength>=0&&requested.length>element.maxLength)||!probe.checkValidity()){recordResult('skipped','数据格式不适合该控件');continue;}
      }
      try{
        const view=element.ownerDocument.defaultView;
        const proto=current.tag==='select'?view.HTMLSelectElement.prototype:current.tag==='textarea'?view.HTMLTextAreaElement.prototype:view.HTMLInputElement.prototype;
        const setter=Object.getOwnPropertyDescriptor(proto,'value')?.set;
        if(!setter)throw new Error('missing setter');
        setter.call(element,requested);
        element.dispatchEvent(new view.Event('input',{bubbles:true,composed:true}));
        if(sameContext(record)&&state.href===location.href)element.dispatchEvent(new view.Event('change',{bubbles:true,composed:true}));
        await Promise.resolve();
        const after=sameContext(record)?describe(element).field:null;
        if(!after||state.href!==location.href||element.value!==requested){recordResult('failed','写入后回读不一致或控件变化');continue;}
        recordResult('filled');
      }catch{recordResult('failed','控件写入异常');}
    }
    return {status:'complete',results};
  }
  // Enumerate bounded DOM, open shadow roots and accessible same-origin frame documents.
  const candidates=[],stack=[document.documentElement],skipped={unsupported:0,uneditable:0,hidden:0,sensitive:0};
  const diagnostics={sameOriginFrames:0,unavailableFrames:0,shadowRoots:0,nodeLimit:false};
  let visited=0,totalCandidates=0;
  while(stack.length&&visited<MAX_NODES){
    const node=stack.pop();if(!node)continue;visited++;
    if(['input','textarea','select'].includes(node.localName)||customKind(node)){
      totalCandidates++;if(candidates.length<MAX_CANDIDATES)candidates.push(node);
    }
    const children=Array.from(node.children??[]);
    for(let i=children.length-1;i>=0;i--)stack.push(children[i]);
    if(node.shadowRoot?.mode==='open'){
      diagnostics.shadowRoots++;const shadowChildren=Array.from(node.shadowRoot.children);
      for(let i=shadowChildren.length-1;i>=0;i--)stack.push(shadowChildren[i]);
    }
    if(node.localName==='iframe'||node.localName==='frame'){
      try{
        const frameDoc=node.contentDocument;
        if(frameDoc?.documentElement){diagnostics.sameOriginFrames++;stack.push(frameDoc.documentElement);}
        else diagnostics.unavailableFrames++;
      }catch{diagnostics.unavailableFrames++;}
    }
  }
  diagnostics.nodeLimit=stack.length>0;
  const fields=[],attachments=[],records=new Map(),attachmentRecords=new Map(),groupIds=new Map();
  let inspected=0,truncated=diagnostics.nodeLimit||totalCandidates>candidates.length;
  for(const candidate of candidates){
    if(inspected>=MAX_CANDIDATES||fields.length>=MAX_FIELDS){truncated=true;break;}
    inspected++;
    const result=describe(candidate);
    if(!result.field){skipped[result.skip]++;continue;}
    const field=result.field,groupElement=nearestFieldset(candidate);
    if(groupElement&&!groupIds.has(groupElement))groupIds.set(groupElement,'group-'+(groupIds.size+1));
    const groupId=groupElement?groupIds.get(groupElement):'';
    if(field.type==='file'){
      if(attachments.length>=MAX_ATTACHMENTS){truncated=true;continue;}
      const attachmentId='attachment-'+(attachments.length+1);
      const {label,group,required,hasValue,accept,multiple,frameDepth,shadowDepth}=field;
      attachments.push({attachmentId,label,group,groupId,required,hasValue,accept,multiple,frameDepth,shadowDepth});
      attachmentRecords.set(attachmentId,makeRecord(candidate,field));continue;
    }
    const scanId='field-'+(fields.length+1);
    fields.push({scanId,...field,groupId});records.set(scanId,makeRecord(candidate,field));
  }
  const token=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
  globalThis[stateKey]={token,href:location.href,records,attachments:attachmentRecords};
  return {version:3,token,fields,attachments,diagnostics,skipped,inspected,totalCandidates,truncated};
}
