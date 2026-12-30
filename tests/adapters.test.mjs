import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveAdapter,adapterStatus,GENERIC_ADAPTER} from '../extension/adapters.mjs';
import {matchFields} from '../extension/matcher.mjs';
import {newProfile,newEntry} from '../extension/profile.mjs';
const profile=()=>{const p=newProfile();p.personal.phone='13800000000';p.preferences.availableDate='2027-01-01';p.education.push({...newEntry('education','edu'),school:'虚构大学',major:'软件工程',end:'2028-07'});return p;};
const field=(label,extra={})=>({scanId:'field-1',label,type:'text',group:'',ariaLabel:'',name:'',placeholder:'',domId:'',hasValue:false,...extra});
test('official entry hosts exact matching',()=>{
  for(const [url,id] of [['https://jobs.bytedance.com/campus','bytedance'],['https://bytedance.jobs.feishu.cn/campus/position','bytedance'],['https://campus-talent.alibaba.com/campus/index','alibaba'],['https://talent.alibaba.com/','alibaba'],['https://jobs.alibaba.com/','alibaba'],['https://campus.jd.com/#/','jd']])assert.equal(resolveAdapter(url).id,id);
});
test('lookalike, subdomain, nonstandard ports, HTTP and credential URLs fallback',()=>{
  for(const url of ['https://jobs.bytedance.com.evil.test/','https://evil.jobs.bytedance.com/','https://evil.dptechnology.jobs.feishu.cn/','https://dptechnology.jobs.feishu.cn.evil.test/','http://dptechnology.jobs.feishu.cn/','https://dptechnology.jobs.feishu.cn:8443/','https://user:pass@dptechnology.jobs.feishu.cn/','https://campus.jd.com:8443/','http://campus.jd.com/','https://user:pass@campus.jd.com/','file:///jobs.bytedance.com','not a url'])assert.equal(resolveAdapter(url),GENERIC_ADAPTER);
});
test('platform identity does not claim real form verified',()=>assert.match(adapterStatus(resolveAdapter('https://campus.jd.com')),/真实表单待验收/));
test('preset aliases map conservatively only on recognized platforms',()=>{
  const p=profile(),f=field('在读院校');
  assert.equal(matchFields([f],p,resolveAdapter('https://campus-talent.alibaba.com'))[0].value,'虚构大学');
  assert.equal(matchFields([f],p,GENERIC_ADAPTER)[0].status,'unmatched');
});
test('presets keep existing and custom widget safeguards',()=>{
  const p=profile(),adapter=resolveAdapter('https://campus.jd.com');
  assert.equal(matchFields([field('联系手机',{hasValue:true})],p,adapter)[0].status,'existing');
  assert.equal(matchFields([field('在读院校',{type:'custom-combobox'})],p,adapter)[0].status,'manual');
});
test('alias conflicts and duplicate aliases remain ambiguous',()=>{
  const p=profile(),adapter=resolveAdapter('https://jobs.bytedance.com');
  assert.equal(matchFields([field('在读院校',{name:'majorName'})],p,adapter)[0].status,'ambiguous');
  assert.deepEqual(matchFields([field('在读院校'),field('schoolName',{scanId:'field-2'})],p,adapter).map(r=>r.status),['ambiguous','ambiguous']);
});

test('Feishu tenant family matches a single HTTPS tenant label, explicit company precedence retained',()=>{
  for(const url of ['https://dptechnology.jobs.feishu.cn/index/resume/example/apply','https://another.jobs.feishu.cn/'])assert.equal(resolveAdapter(url).id,'feishu');
  assert.equal(resolveAdapter('https://bytedance.jobs.feishu.cn/').id,'bytedance');
  assert.match(adapterStatus(resolveAdapter('https://dptechnology.jobs.feishu.cn/')),/真实页面待复验/);
});
test('Feishu indexed project fields use zero-based ID and explicit labels, not generic guessing',()=>{
  const p=profile();p.projects.push({...newEntry('projects','p0'),name:'虚构项目甲',role:'开发',url:'https://example.test/a',description:'甲描述'},{...newEntry('projects','p1'),name:'虚构项目乙',role:'设计',url:'https://example.test/b',description:'乙描述'});
  const adapter=resolveAdapter('https://dptechnology.jobs.feishu.cn/');
  const f=(i,key,label,extra={})=>field(label,{scanId:i+'-'+key,domId:'project['+i+'].'+key,...extra});
  const fields=[f(0,'name','项目名称'),f(0,'role','项目角色'),f(0,'link','项目链接'),f(0,'desc','描述',{type:'textarea'}),f(1,'name','项目名称'),f(1,'desc','描述',{type:'textarea'})];
  assert.deepEqual(matchFields(fields,p,adapter).map(r=>r.value),['虚构项目甲','开发','https://example.test/a','甲描述','虚构项目乙','乙描述']);
  assert.ok(matchFields(fields,p,GENERIC_ADAPTER).every(r=>r.status!=='ready'));
  assert.ok(matchFields([f(2,'name','项目名称')],p,adapter).every(r=>r.status==='ambiguous'));
  assert.equal(matchFields([f(0,'desc','描述',{type:'textarea'})],p,adapter)[0].status,'ambiguous');
  assert.ok(matchFields([fields[0],{...fields[0],scanId:'duplicate'},fields[1]],p,adapter).every(r=>r.status==='ambiguous'));
  assert.deepEqual(matchFields([{...fields[0],hasValue:true},fields[1]],p,adapter).map(r=>r.status),['existing','ambiguous']);
  assert.equal(matchFields([fields[0],f(0,'desc','邮箱',{type:'textarea'})],p,adapter)[1].status,'ambiguous');
  assert.equal(matchFields([fields[0],f(0,'dateRange','起止时间')],p,adapter)[1].status,'manual');
});
