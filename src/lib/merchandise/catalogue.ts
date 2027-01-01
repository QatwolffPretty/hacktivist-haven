export const products = [
 {id:'lanyard',name:'HH Lanyard',price:1300,description:'Official Hacktivist Haven lanyard.',sizes:['Standard']},
 {id:'hoodie',name:'HH Hoodie',price:9000,description:'Black unisex pullover · 65% polyester, 35% cotton · 250 g/m².',sizes:['XS','S','M','L','XL','2XL','3XL']},
 {id:'stickers',name:'Sticker Collection',price:600,description:'Hacktivist Haven sticker collection.',sizes:['Standard']},
 {id:'gift',name:'Corporate Gift',price:5000,description:'Planner book, pen and stainless steel tumbler. Pre-order: 5 working days for preparation.',sizes:['Standard']},
] as const;
export const money=(sen:number)=>'RM '+(sen/100).toFixed(2);
export type CartItem={sku:string;quantity:number};
export type Variant={sku:string;stock:number|null;enabled:boolean};
export type Settings={enabled:boolean;shipping_sen:number|null};

// The shipping prices are maintained by Super Admin, not fetched from J&T.
export const destinations=[
 {id:'MY-WEST',country:'MY',label:'Malaysia — Peninsular Malaysia'},
 {id:'MY-SABAH',country:'MY',label:'Malaysia — Sabah'},
 {id:'MY-SARAWAK',country:'MY',label:'Malaysia — Sarawak'},
 {id:'MY-LABUAN',country:'MY',label:'Malaysia — Labuan'},
 {id:'SG',country:'SG',label:'Singapore'},
 {id:'BN',country:'BN',label:'Brunei'},
 {id:'CN',country:'CN',label:'China'},
 {id:'HK',country:'HK',label:'Hong Kong'},
 {id:'ID',country:'ID',label:'Indonesia'},
 {id:'PH',country:'PH',label:'Philippines'},
 {id:'TH',country:'TH',label:'Thailand'},
 {id:'VN',country:'VN',label:'Vietnam'},
] as const;
export type ShippingRate={destination:string;fee_sen:number|null;enabled:boolean};
export function destinationFor(id:string){return destinations.find(d=>d.id===id);}

export type ProductPhoto={id:string;product_id:string;src:string;alt:string;position:number};
