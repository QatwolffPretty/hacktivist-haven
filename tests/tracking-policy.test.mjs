import {test} from 'node:test';
import assert from 'node:assert/strict';
import {attendanceValue,boundedInteger,boundedText,trackingRoute} from '../src/lib/tracking/policy.ts';
test('tracking status and revision validation',()=>{assert.equal(attendanceValue('PRESENT'),'PRESENT');assert.equal(attendanceValue('present'),null);for(const v of ['-1','1.5','1e2','101','',null])assert.equal(boundedInteger(v,100),null);assert.equal(boundedInteger('100',100),100);assert.equal(boundedInteger('0',100),0);});
test('tracking text and role boundary',()=>{assert.equal(boundedText('   text   ',4),'text');assert.equal(boundedText('abc',2),null);assert.equal(boundedText(null,2),null);assert.equal(trackingRoute('guardian'),false);assert.equal(trackingRoute('tutor'),true);});
