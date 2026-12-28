// Self-contained function: Chrome serializes it into the current tab.
export async function scanPage(request = {}) {
  const MAX_FIELDS=250, MAX_CANDIDATES=3000, MAX_TEXT=160;
  const types=new Set(['text','email','tel','url','number','date','month','datetime-local','week','time','radio','checkbox']);
  const sensitive=/(密码|口令|验证码|校验码|动态码|短信码|身份证|证件号码|银行卡|安全码|支付密码|护照号码|同意|已阅读|协议条款|隐私政策|password|passcode|captcha|one.?time.?code|verification.?code|sms.?code|credit.?card|card.?number|cvv|cvc|social.?security|identity.?number|passport.?number|\botp\b|\bconsent\b|\bterms\b|privacy.?policy)/i;
  const clean=value=>String(value??'').replace(/\s+/g,' ').trim().slice(0,MAX_TEXT);
  const labelText=node=>{
    if(!node)return '';
    // A wrapping label may include option text; avoid serializing controls.
    const copy=node.cloneNode(true);
    copy.querySelectorAll('input,select,textarea,button,script,style').forEach(child=>child.remove());
    return clean(copy.textContent);
  };
  const visible=element=>{
    if(!element.isConnected)return false;
    for(let node=element;node;node=node.parentElement){
      if(node.hidden||node.inert||node.getAttribute('aria-hidden')==='true')return false;
      const style=getComputedStyle(node);
      if(style.display==='none'||style.visibility==='hidden'||style.visibility==='collapse'||style.opacity==='0'||style.contentVisibility==='hidden')return false;
    }
    return Array.from(element.getClientRects()).some(rect=>rect.width>0&&rect.height>0);
  };
  const describe=element=>{
    const tag=element.localName;
    const type=tag==='input'?element.type:tag==='select'?(element.multiple?'select-multiple':'select-one'):tag;
    if(tag==='input'&&!types.has(type))return {skip:'unsupported'};
    if(element.matches(':disabled')||element.readOnly||element.closest('[aria-disabled="true"],[aria-readonly="true"]'))return {skip:'uneditable'};
    if(!visible(element))return {skip:'hidden'};
    const labels=Array.from(element.labels??[],labelText).filter(Boolean);
    const ariaLabel=clean(element.getAttribute('aria-label'));
    const labelledBy=clean(String(element.getAttribute('aria-labelledby')??'').split(/\s+/).filter(Boolean).map(id=>labelText(document.getElementById(id))).filter(Boolean).join(' '));
    const name=clean(element.getAttribute('name'));
    const domId=clean(element.getAttribute('id'));
    const placeholder=clean(element.getAttribute('placeholder'));
    const autocomplete=clean(element.getAttribute('autocomplete'));
    const fieldset=element.closest('fieldset');
    const group=fieldset?labelText(fieldset.querySelector(':scope > legend')):'';
    const label=clean(labelledBy||ariaLabel||labels.join(' ')||placeholder||name||domId);
    // Inspect full identifying attributes as well as truncated display text.
    const safety=[...labels,ariaLabel,labelledBy,name,domId,placeholder,autocomplete,group,
      element.getAttribute('name'),element.getAttribute('id'),element.getAttribute('placeholder'),
      element.getAttribute('aria-label'),element.getAttribute('autocomplete')].join(' ');
    if(sensitive.test(safety)||/(?:^|\s)(?:cc-[\w-]+|current-password|new-password|one-time-code)(?:\s|$)/i.test(autocomplete))return {skip:'sensitive'};
    // Never return existing field values, option values, DOM HTML or cookies.
    const hasValue=type==='radio'||type==='checkbox'?element.checked:tag==='select'?Array.from(element.selectedOptions).some(option=>option.value.trim()!==''):String(element.value??'').trim()!=='';
    return {field:{label,name,domId,placeholder,ariaLabel,group,autocomplete,type,tag,required:element.required||element.getAttribute('aria-required')==='true',hasValue:Boolean(hasValue)}};
  };
  const stateKey='__autoapplyScanStateV2';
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
      if(!element.isConnected){recordResult('skipped','字段已移除');continue;}
      const current=describe(element).field;
      if(!current||JSON.stringify(current)!==record.fingerprint||current.hasValue){recordResult('skipped','字段已变化或已有内容');continue;}
      if(!fillTypes.has(current.type)){recordResult('skipped','此类型需手动填写');continue;}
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
        const proto=current.tag==='select'?HTMLSelectElement.prototype:current.tag==='textarea'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
        const setter=Object.getOwnPropertyDescriptor(proto,'value')?.set;
        if(!setter)throw new Error('missing setter');
        setter.call(element,requested);
        element.dispatchEvent(new Event('input',{bubbles:true,composed:true}));
        if(element.isConnected&&state.href===location.href)element.dispatchEvent(new Event('change',{bubbles:true,composed:true}));
        await Promise.resolve();
        const after=element.isConnected?describe(element).field:null;
        if(!after||state.href!==location.href||element.value!==requested){recordResult('failed','写入后回读不一致或控件变化');continue;}
        recordResult('filled');
      }catch{recordResult('failed','控件写入异常');}
    }
    return {status:'complete',results};
  }
  const candidates=document.querySelectorAll('input,textarea,select');
  const fields=[],skipped={unsupported:0,uneditable:0,hidden:0,sensitive:0},records=new Map();
  let inspected=0;
  for(const candidate of candidates){
    if(inspected>=MAX_CANDIDATES||fields.length>=MAX_FIELDS)break;
    inspected++;
    const result=describe(candidate);
    if(result.field){
      const scanId='field-'+(fields.length+1);
      fields.push({scanId,...result.field});
      records.set(scanId,{element:candidate,fingerprint:JSON.stringify(result.field)});
    }else skipped[result.skip]++;
  }
  const token=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
  globalThis[stateKey]={token,href:location.href,records};
  return {version:2,token,fields,skipped,inspected,totalCandidates:candidates.length,truncated:inspected<candidates.length};
}
