import {AI_CONFIG_KEY,AI_SESSION_KEY,DEFAULT_AI_CONFIG,validateAiConfig,permissionOrigin,validateApiKey,readAiConfig,readAiKey} from './ai.mjs';
const $=id=>document.getElementById(id);
const local=chrome.storage.local,session=chrome.storage.session,form=$('settings'),editor=$('editor');
let saved={...DEFAULT_AI_CONFIG},busy=false;
function status(message,error=false){$('status').textContent=message;$('status').classList.toggle('error',error);}
function sync(){editor.disabled=busy;}
async function renderKey(){
  const has=saved.enabled&&Boolean(await readAiKey(session,saved));
  $('keyStatus').textContent=has?'本次浏览器会话已保存密钥；留空可保留同地址密钥。':'当前没有会话密钥。';
}
form.addEventListener('submit',async event=>{
  event.preventDefault();if(busy)return;
  let cfg,key;
  try{cfg=validateAiConfig({enabled:$('enabled').checked,endpoint:$('endpoint').value,model:$('model').value});key=cfg.enabled?validateApiKey($('key').value):'';}
  catch(error){status(error.message,true);return;}
  busy=true;sync();
  let granted=false,newOrigin='';
  try{
    if(cfg.enabled){
      newOrigin=permissionOrigin(cfg);
      // Request directly from the user gesture, before awaiting any other operation.
      granted=await chrome.permissions.request({origins:[newOrigin]});
      if(!granted){status('未授予模型站点权限，原配置保持不变。',true);return;}
    }
    const oldOrigin=saved.enabled?permissionOrigin(saved):'';
    const oldKey=cfg.enabled&&saved.endpoint===cfg.endpoint?await readAiKey(session,saved):'';
    // Store secret only in trusted extension session storage, never local/sync storage.
    if(cfg.enabled&&(key||oldKey))await session.set({[AI_SESSION_KEY]:{endpoint:cfg.endpoint,key:key||oldKey}});
    else await session.remove(AI_SESSION_KEY);
    await local.set({[AI_CONFIG_KEY]:cfg});
    saved=cfg;
    if(oldOrigin&&oldOrigin!==newOrigin)await chrome.permissions.remove({origins:[oldOrigin]});
    $('key').value='';$('endpoint').value=cfg.endpoint;$('model').value=cfg.model;$('enabled').checked=cfg.enabled;
    await renderKey();status(cfg.enabled?'已保存。使用时仍需确认发送范围。':'AI 已关闭，配置及会话密钥已清除。');
  }catch{if(granted&&newOrigin&&(!saved.enabled||permissionOrigin(saved)!==newOrigin)){try{await chrome.permissions.remove({origins:[newOrigin]});}catch{}}status('保存或权限调整失败，请检查配置并重试。',true);}
  finally{busy=false;sync();}
});
$('clear').addEventListener('click',async()=>{if(busy)return;busy=true;sync();try{await session.remove(AI_SESSION_KEY);$('key').value='';await renderKey();status('会话密钥已清除。');}catch{status('无法清除会话密钥。',true);}finally{busy=false;sync();}});
(async()=>{busy=true;sync();try{saved=await readAiConfig(local);$('enabled').checked=saved.enabled;$('endpoint').value=saved.endpoint;$('model').value=saved.model;await renderKey();status(saved.enabled?'AI 已启用，发送前确认。':'AI 当前关闭。');}catch{status('配置读取失败，请重新保存。',true);}finally{busy=false;sync();}})();
