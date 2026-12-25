export const receiptBucket='hh-qa-payment-receipts';
export const qrBucket='hh-qa-payment-qr';
export const acceptableMime=['image/png','image/jpeg','application/pdf'];
export function fileMetadata(name: string,mime: string,size: number,qr=false) {
  if(!Number.isSafeInteger(size)||size<1||size>(qr?524288:5242880))return false;
  if(!acceptableMime.includes(mime)||(qr&&mime==='application/pdf'))return false;
  return mime==='image/png'?/\.png$/i.test(name):mime==='image/jpeg'?/\.jpe?g$/i.test(name):/\.pdf$/i.test(name);
}
export function fileSignature(bytes: Uint8Array,mime:string) {
  const signature=mime==='image/png'?[137,80,78,71,13,10,26,10]:mime==='image/jpeg'?[255,216,255]:mime==='application/pdf'?[37,80,68,70,45]:[];
  return signature.length>0&&signature.every((b,i)=>bytes[i]===b);
}
export function billingMonth(value: unknown) {
  return typeof value==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(value)?value+'-01':null;
}
