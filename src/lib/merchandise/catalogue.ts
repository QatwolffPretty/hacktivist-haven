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
