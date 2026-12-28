// Self-contained function: Chrome serializes it into the current tab.
export function scanPage() {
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
  const candidates=document.querySelectorAll('input,textarea,select');
  const fields=[],skipped={unsupported:0,uneditable:0,hidden:0,sensitive:0};
  let inspected=0;
  for(const candidate of candidates){
    if(inspected>=MAX_CANDIDATES||fields.length>=MAX_FIELDS)break;
    inspected++;
    const result=describe(candidate);
    if(result.field)fields.push({scanId:'field-'+(fields.length+1),...result.field});
    else skipped[result.skip]++;
  }
  return {version:1,fields,skipped,inspected,totalCandidates:candidates.length,truncated:inspected<candidates.length};
}
