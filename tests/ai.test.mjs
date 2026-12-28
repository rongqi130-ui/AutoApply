import test from 'node:test';
import assert from 'node:assert/strict';
import {AI_CONFIG_KEY,AI_SESSION_KEY,DEFAULT_AI_CONFIG,validateAiConfig,permissionOrigin,validateApiKey,readAiConfig,readAiKey,buildAiPayload,validateAiResponse,requestAiSuggestions} from '../extension/ai.mjs';
import {applyAiSuggestions} from '../extension/matcher.mjs';
import {newProfile,newEntry} from '../extension/profile.mjs';
const config={enabled:true,endpoint:'https://example.test/v1/chat/completions',model:'fixture-model'};
const row=(label,extra={})=>({status:'unmatched',field:{scanId:'field-1',label,type:'text',group:'',...extra},value:'敏感虚构简历值'});
const payload=()=>buildAiPayload([row('称谓')]);
const result=(content)=>new Response(JSON.stringify({choices:[{message:{content:JSON.stringify(content)}}]}),{status:200});
const suggestion=(key='personal.name',confidence=.95,fieldId='field-1')=>({fieldId,key,confidence});
test('default disabled; no network request',async()=>{
  assert.deepEqual(await readAiConfig({get:async()=>({})}),DEFAULT_AI_CONFIG);
  let called=false;await assert.rejects(requestAiSuggestions({config:DEFAULT_AI_CONFIG,payload:payload(),fetchImpl:async()=>{called=true;}}),/未启用/);assert.equal(called,false);
});
test('endpoint restrictions and optional permission',()=>{
  assert.equal(permissionOrigin(config),'https://example.test/*');
  assert.equal(permissionOrigin({...config,endpoint:'http://127.0.0.1:8080/v1/chat/completions'}),'http://127.0.0.1/*');
  for(const endpoint of ['http://example.test/v1/chat/completions','https://user:pass@example.test/v1/chat/completions','https://example.test/v1/chat/completions?key=hidden','https://example.test/api','file:///chat/completions','https://example.test/v1/chat/completions#secret'])assert.throws(()=>validateAiConfig({...config,endpoint}));
});
test('session secret bound to exact endpoint',async()=>{
  const storage={get:async()=>({[AI_SESSION_KEY]:{endpoint:config.endpoint,key:'fixture-key'}})};
  assert.equal(await readAiKey(storage,config),'fixture-key');assert.equal(await readAiKey(storage,{...config,endpoint:'https://other.test/v1/chat/completions'}),'');assert.throws(()=>validateApiKey('x\ny'));
});
test('payload contains only unmatched reviewed labels and fixed catalog, no actual values or raw identifiers',()=>{
  const rows=[row('称谓',{name:'secret-attribute',domId:'private-id',hasValue:false}),{...row('学校',{scanId:'field-2'}),status:'ready'},{...row('someone@example.test',{scanId:'field-3'}),value:'secret'},row('编号123456789',{scanId:'field-4'}),row('https://example.test/details',{scanId:'field-5'}),row('不支持',{scanId:'field-6',type:'radio'})];
  const p=buildAiPayload(rows);assert.deepEqual(p.fields,[{fieldId:'field-1',label:'称谓',type:'text'}]);const encoded=JSON.stringify(p);
  for(const forbidden of ['敏感虚构简历值','secret-attribute','private-id','someone@example.test','123456789','https://example.test/details'])assert.ok(!encoded.includes(forbidden));
  assert.ok(p.standardFields.some(x=>x.key==='personal.name'));
});
test('limit AI fields to 20',()=>assert.equal(buildAiPayload(Array.from({length:25},(_,i)=>row('字段 '+i,{scanId:'field-'+(i+1)}))).fields.length,20));
test('HTTP request exact endpoint, restricted payload and credentials policy',async()=>{
  const p=payload();p.profile='NEVER-SEND';p.fields[0].value='NEVER-SEND';p.fields[0].domId='NEVER-SEND';p.standardFields.push({key:'bad',label:'NEVER-SEND'});
  const matches=await requestAiSuggestions({config,key:'fixture-key',payload:p,fetchImpl:async(url,opts)=>{
    assert.equal(url,config.endpoint);assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');assert.equal(opts.referrerPolicy,'no-referrer');assert.equal(opts.headers.Authorization,'Bearer fixture-key');assert.ok(!opts.body.includes('NEVER-SEND'));assert.ok(!opts.body.includes('fixture-key'));
    const wire=JSON.parse(JSON.parse(opts.body).messages[1].content);assert.deepEqual(wire.fields,[{fieldId:'field-1',label:'称谓',type:'text'}]);
    return result({matches:[suggestion()]});
  }});assert.deepEqual(matches,[suggestion()]);
});
test('strict response rejects invented keys, IDs, extra keys, duplicate matches and confidence out of range',()=>{
  for(const value of [{matches:[suggestion('unknown.key')]},{matches:[suggestion('personal.name',.95,'field-999')]},{matches:[{...suggestion(),command:'fill'}]},{matches:[suggestion(),suggestion()]},{matches:[suggestion('personal.name',1.1)]},{matches:[],extra:'oops'}])assert.throws(()=>validateAiResponse(JSON.stringify(value),payload()));
  assert.throws(()=>validateAiResponse('not JSON',payload()));
});
test('oversized response fails closed',async()=>{
  await assert.rejects(requestAiSuggestions({config,payload:payload(),fetchImpl:async()=>new Response('x'.repeat(70000))}),/响应格式无效或过大/);
});
test('HTTP error and malformed service output fail closed',async()=>{
  await assert.rejects(requestAiSuggestions({config,payload:payload(),fetchImpl:async()=>new Response('failure',{status:503})}),/HTTP 503/);
  await assert.rejects(requestAiSuggestions({config,payload:payload(),fetchImpl:async()=>new Response('{}')}),/缺少文本/);
});
test('timeout aborts fetch',async()=>{
  await assert.rejects(requestAiSuggestions({config,payload:payload(),timeoutMs:10,fetchImpl:async(url,opts)=>new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true}))}),/aborted/);
});
test('AI candidate resolved only locally, rules untouched and low confidence rejected',()=>{
  const p=newProfile();p.personal.name='虚构用户';p.personal.city='示例城市';
  const a=row('称谓');const rule={field:{scanId:'field-2'},status:'ready',sourceKey:'personal.city',value:'示例城市'};
  const rows=applyAiSuggestions([a,rule],p,[suggestion()]);
  assert.equal(rows[0].status,'ai');assert.equal(rows[0].value,'虚构用户');assert.deepEqual(rows[1],rule);assert.equal(applyAiSuggestions([a],p,[suggestion('personal.name',.6)])[0].status,'unmatched');
});
test('AI cannot replace existing, ambiguous, missing or matched rule fields',()=>{
  const p=newProfile();p.personal.name='虚构用户';
  for(const status of ['existing','ambiguous','missing','ready','manual']){const a={...row('称谓'),status};assert.deepEqual(applyAiSuggestions([a],p,[suggestion()]),[a]);}
});
test('AI duplicate targets and prior proposals rejected conservatively',()=>{
  const p=newProfile();p.personal.name='虚构用户';const rows=[row('称谓'),row('联系名称',{scanId:'field-2'})];
  assert.deepEqual(applyAiSuggestions(rows,p,[suggestion(),suggestion('personal.name',.96,'field-2')]).map(r=>r.status),['ambiguous','ambiguous']);
  const prior={...rows[1],status:'ai',sourceKey:'personal.name',value:p.personal.name};assert.equal(applyAiSuggestions([rows[0],prior],p,[suggestion()])[0].status,'unmatched');
});
test('AI cannot infer repeated education entries or incompatible controls',()=>{
  const p=newProfile();p.education.push({...newEntry('education','one'),school:'甲'},{...newEntry('education','two'),school:'乙'});p.personal.name='虚构用户';
  assert.equal(applyAiSuggestions([row('学校称谓')],p,[suggestion('education.school')])[0].status,'unmatched');
  assert.equal(applyAiSuggestions([row('称谓',{type:'email'})],p,[suggestion()])[0].status,'unmatched');
});
