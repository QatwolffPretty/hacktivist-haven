export type Credential = {title:string;issuer:string;date:string;description?:string;published?:boolean;verified?:boolean;credentialId?:string;verificationUrl?:string;original?:string;approved?:string;privacyReviewed?:boolean};
export type Initiative = {title:string;status:string;description:string;url?:string};
export type Profile = {name:string;alias:string;designation:string;portrait:string;summary:string;biography:string;education:string;career:string;credentials:Credential[];initiatives:Initiative[];socials:{label:string;url:string}[];seoTitle:string;seoDescription:string};
export function safeUrl(v:unknown){if(typeof v!=='string')return '';try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}}
export function portraitUrl(v:string){return v==='/leadership/founder.webp'?v:/^[a-f0-9-]+\.webp$/.test(v)?'/api/leadership/portrait/'+v:''}
