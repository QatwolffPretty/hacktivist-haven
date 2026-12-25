import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileMetadata,fileSignature,billingMonth} from '../src/lib/billing/policy.ts';
test('receipt type, extension and size, QR size and type',()=>{
 assert.equal(fileMetadata('receipt.PDF','application/pdf',5242880),true);
 assert.equal(fileMetadata('receipt.pdf','image/png',100),false);
 assert.equal(fileMetadata('receipt.pdf','application/pdf',5242881),false);
 assert.equal(fileMetadata('qr.png','image/png',524288,true),true);
 assert.equal(fileMetadata('qr.pdf','application/pdf',100,true),false);
 assert.equal(fileMetadata('qr.png','image/png',524289,true),false);
 assert.equal(fileMetadata('qr.png','image/png',NaN),false);
});
test('signature and billing month validation',()=>{
 assert.equal(fileSignature(Uint8Array.from([137,80,78,71,13,10,26,10]),'image/png'),true);
 assert.equal(fileSignature(Uint8Array.from([137,80,78,71]),'image/png'),false);
 assert.equal(fileSignature(new TextEncoder().encode('%PDF-'),'application/pdf'),true);
 assert.equal(fileSignature(new TextEncoder().encode('not pdf'),'application/pdf'),false);
 assert.equal(billingMonth('2027-01'),'2027-01-01');
 assert.equal(billingMonth('2027-13'),null);
});
