import {test} from 'node:test';
import assert from 'node:assert/strict';
import {invitationRole,admissionsRoute} from '../src/lib/onboarding/policy.ts';
test('learning invitation cannot assign admin or guardian roles',()=>{
  for(const v of ['STUDENT','INSTRUCTOR'])assert.equal(invitationRole(v),v);
  for(const v of ['SUPER_ADMIN','ADMIN','GUARDIAN','student','__proto__',null])assert.equal(invitationRole(v),null);
  for(const r of ['super-admin','admin','student'])assert.equal(admissionsRoute(r),true);
  for(const r of ['guardian','tutor','public'])assert.equal(admissionsRoute(r),false);
});
