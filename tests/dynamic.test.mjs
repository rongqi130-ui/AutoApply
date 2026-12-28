import test from 'node:test';
import assert from 'node:assert/strict';
import {matchFields,applyAiSuggestions} from '../extension/matcher.mjs';
import {newProfile,newEntry} from '../extension/profile.mjs';
const profile=()=>{const p=newProfile();p.education.push({...newEntry('education','edu1'),school:'甲大学',major:'软件'},{...newEntry('education','edu2'),school:'乙大学',major:'物理'});p.projects.push({...newEntry('projects','p1'),name:'项目甲',url:'https://example.test/a'},{...newEntry('projects','p2'),name:'项目乙',url:'https://example.test/b'});return p;};
const field=(scanId,label,group,groupId,extra={})=>({scanId,label,group,groupId,type:'text',name:'',placeholder:'',domId:'',ariaLabel:'',hasValue:false,...extra});
test('explicit numbered group mapping independent of DOM order',()=>{
  const rows=matchFields([field('field-1','学校','教育经历 2','g2'),field('field-2','学校','教育经历 1','g1'),field('field-3','专业','教育经历 2','g2')],profile());
  assert.deepEqual(rows.map(r=>r.value),['乙大学','甲大学','物理']);assert.ok(rows.every(r=>r.status==='ready'));assert.notEqual(rows[0].sourceKey,rows[1].sourceKey);
});
test('numbered project names and URL type',()=>{
  const rows=matchFields([field('field-1','项目名称','项目经历 1','g1',{name:'name'}),field('field-2','项目链接','第2条项目经历','g2',{type:'url'})],profile());
  assert.deepEqual(rows.map(r=>r.value),['项目甲','https://example.test/b']);
});
test('duplicate group ordinal is ambiguous',()=>{
  const rows=matchFields([field('field-1','学校','教育经历 1','g1'),field('field-2','专业','教育经历 1','g2')],profile());
  assert.deepEqual(rows.map(r=>r.status),['ambiguous','ambiguous']);
});
test('unnumbered, missing group ID and out-of-range do not infer order',()=>{
  for(const f of [field('field-1','学校','教育经历','g1'),field('field-1','学校','教育经历 1',''),field('field-1','学校','教育经历 3','g3')])assert.equal(matchFields([f],profile())[0].status,'ambiguous');
  const p=profile();p.education.splice(1);assert.equal(matchFields([field('field-1','学校','教育经历 2','g2')],p)[0].status,'ambiguous');
});
test('AI cannot bypass invalid explicit ordinal',()=>{
  const p=profile();p.education.splice(1);
  const a={field:field('field-1','院所','教育经历 2','g2'),status:'unmatched'};
  assert.equal(applyAiSuggestions([a],p,[{fieldId:'field-1',key:'education.school',confidence:.99}])[0].status,'unmatched');
});
