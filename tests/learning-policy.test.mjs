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

import { productionCoreAllowed, databaseEnvironmentAllowed, qaWorkspaceAllowed, classManagementAllowed } from '../src/lib/release/policy.ts';

test('production core requires explicit acceptance switch and designated project', () => {
  const env = { VERCEL_ENV:'production', NEXT_PUBLIC_SUPABASE_URL:'https://live.example.test', HH_PRODUCTION_SUPABASE_URL:'https://live.example.test', HH_ENABLE_PRODUCTION_CORE:'true', HH_ENABLE_LEARNING:'true' };
  assert.equal(productionCoreAllowed(env),true);
  assert.equal(classManagementAllowed(env),true);
  assert.equal(qaWorkspaceAllowed(env),false);
  for (const patch of [{HH_ENABLE_PRODUCTION_CORE:'false'},{HH_PRODUCTION_SUPABASE_URL:''},{NEXT_PUBLIC_SUPABASE_URL:'https://qa.example.test'},{HH_AUTH_LOCAL_QA:'true'},{HH_PRODUCTION_SUPABASE_URL:'http://live.example.test'},{HH_PRODUCTION_SUPABASE_URL:'https://live.example.test/other'}]) {
    const invalid = {...env,...patch};
    assert.equal(productionCoreAllowed(invalid),false);
    assert.equal(databaseEnvironmentAllowed(invalid),false);
    assert.equal(classManagementAllowed(invalid),false);
  }
});
test('preview and local QA reject designated production database', () => {
  for (const scope of [{VERCEL_ENV:'preview'},{HH_AUTH_LOCAL_QA:'true'}]) {
    const env={...scope,HH_ENABLE_LEARNING:'true',HH_PRODUCTION_SUPABASE_URL:'https://live.example.test',NEXT_PUBLIC_SUPABASE_URL:'https://live.example.test/'};
    assert.equal(databaseEnvironmentAllowed(env),false);
    assert.equal(qaWorkspaceAllowed(env),false);
    assert.equal(classManagementAllowed(env),false);
    const isolated={...env,NEXT_PUBLIC_SUPABASE_URL:'https://other.example.test'};
    assert.equal(qaWorkspaceAllowed(isolated),true);
    assert.equal(classManagementAllowed(isolated),true);
    assert.equal(productionCoreAllowed(isolated),false);
  }
});

import { learningWorkspaceAllowed, manualPaymentAllowed } from '../src/lib/release/policy.ts';
test('Hostinger production workspace needs explicit independent flag, exact database, never QA',()=>{
 const env={HH_DEPLOYMENT_ENV:'production',HH_ENABLE_PRODUCTION_CORE:'true',HH_ENABLE_LEARNING:'true',NEXT_PUBLIC_SUPABASE_URL:'https://live.example.test',HH_PRODUCTION_SUPABASE_URL:'https://live.example.test'};
 assert.equal(productionCoreAllowed(env),true);
 assert.equal(databaseEnvironmentAllowed({...env,VERCEL_ENV:'preview'}),false);
 assert.equal(databaseEnvironmentAllowed({...env,HH_DEPLOYMENT_ENV:'typo'}),false);
 assert.equal(learningWorkspaceAllowed(env),false);
 assert.equal(learningWorkspaceAllowed({...env,HH_ENABLE_PRODUCTION_WORKSPACE:'true'}),true);
 assert.equal(learningWorkspaceAllowed({...env,HH_ENABLE_PRODUCTION_WORKSPACE:'true',HH_AUTH_LOCAL_QA:'true'}),false);
 assert.equal(qaWorkspaceAllowed({...env,HH_AUTH_LOCAL_QA:'true'}),false);
 assert.equal(manualPaymentAllowed({...env,HH_ENABLE_MANUAL_RECONCILIATION:'true'}),true);
 assert.equal(manualPaymentAllowed({HH_DEPLOYMENT_ENV:'preview',HH_ENABLE_MANUAL_RECONCILIATION:'true',HH_AUTH_LOCAL_QA:'true'}),false);
});
