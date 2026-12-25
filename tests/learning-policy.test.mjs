import {test} from 'node:test';
import assert from 'node:assert/strict';
import {learningRoute,titleValue,capacityValue,programmeValue,malaysiaDateTime} from '../src/lib/learning/policy.ts';
test('learning permissions and input boundaries',()=>{
  for(const role of ['admin','super-admin','tutor']) assert.equal(learningRoute(role),true);
  for(const role of ['student','guardian','public','__proto__']) assert.equal(learningRoute(role),false);
  assert.equal(titleValue(' Intro '),'Intro');
  for(const bad of ['', ' '.repeat(10), 'x'.repeat(121), null]) assert.equal(titleValue(bad),null);
  assert.equal(programmeValue('adult'),'adult');
  assert.equal(programmeValue('other'),null);
  for(const bad of ['0','501','2.5','1e2','-1','abc',12]) assert.equal(capacityValue(bad),null);
  assert.equal(capacityValue('500'),500);
});
test('Malaysia time conversion rejects impossible dates and explicit foreign offsets',()=>{
  assert.equal(malaysiaDateTime('2027-01-02T11:00'),'2027-01-02T03:00:00.000Z');
  for(const bad of ['2027-02-30T10:00','2027-01-02T24:00','2027-01-02T11:00Z','2027-01-02T11:00+08:00','2027-13-02T11:00',null]) assert.equal(malaysiaDateTime(bad),null);
});
