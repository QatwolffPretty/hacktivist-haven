'use client';
import { useState,useEffect } from 'react';
import Image from 'next/image';
import { products,money,type CartItem,type Variant } from '@/lib/merchandise/catalogue';
const key='hh-merch-cart-v1';
type Shop={enabled:boolean;shipping:number|null;variants:Variant[]};
export default function Store({shop,checkout}:{shop:Shop;checkout:(form:FormData)=>Promise<void>}){
 const [cart,setCart]=useState<CartItem[]>([]),[loaded,setLoaded]=useState(false),[sizes,setSizes]=useState<Record<string,string>>({}),[showGuide,setShowGuide]=useState(false),[notice,setNotice]=useState('');
 const known=products.flatMap(p=>p.sizes.map(size=>({sku:p.id+'-'+size,product:p,size})));
 useEffect(()=>{try{const stored=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(stored))setCart(stored.filter((x:CartItem)=>x&&typeof x.sku==='string'&&Number.isInteger(x.quantity)&&x.quantity>0&&x.quantity<=10).slice(0,10));}catch{}setLoaded(true);},[]);
 useEffect(()=>{if(loaded)try{localStorage.setItem(key,JSON.stringify(cart));}catch{}},[cart,loaded]);
 const variation=(sku:string)=>shop.variants.find(v=>v.sku===sku);
 const permitted=(sku:string,n:number)=>{const variant=variation(sku);return !!variant?.enabled&&(variant.stock===null||variant.stock>=n);};
 const rows=cart.flatMap(item=>{const p=known.find(k=>k.sku===item.sku);return p?[{...p,quantity:item.quantity}]:[]});
 const subtotal=rows.reduce((sum,r)=>sum+r.product.price*r.quantity,0),count=rows.reduce((sum,r)=>sum+r.quantity,0);
 const ready=shop.enabled&&rows.length>0&&rows.every(r=>permitted(r.sku,r.quantity));
 function add(sku:string){setCart(prev=>{const old=prev.find(x=>x.sku===sku);if(old){if(old.quantity===10)return prev;return prev.map(x=>x.sku===sku?{...x,quantity:x.quantity+1}:x);}return [...prev,{sku,quantity:1}];});setNotice('Added to cart.');}
 function quantity(sku:string,n:number){setCart(prev=>n<=0?prev.filter(x=>x.sku!==sku):prev.map(x=>x.sku===sku?{...x,quantity:Math.min(10,n)}:x));}
 return <div className="hh-shop">
 <style>{`
 .hh-shop{margin-top:34px}.hh-shop-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.hh-shop-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(260px,340px);gap:24px;align-items:start}.hh-shop-card,.hh-shop-cart{background:#111;border:1px solid #303030;padding:20px;min-width:0}.hh-shop-card h3{margin:12px 0 6px}.hh-shop-card p{color:#b8b8b8;font-size:.9rem}.hh-shop-thumb{background:#191919;aspect-ratio:4/3;display:grid;place-items:center;border:1px solid #303030;overflow:hidden}.hh-shop-thumb img{width:100%;height:100%;object-fit:cover;object-position:top}.hh-shop input,.hh-shop select{background:#0a0a0a;border:1px solid #555;color:#eee;padding:9px;font:inherit}.hh-shop-card button,.hh-shop-cart form button{width:100%;margin-top:12px}.hh-shop-cart{position:sticky;top:100px}.hh-shop-row{padding:14px 0;border-bottom:1px solid #333}.hh-shop-line{display:flex;justify-content:space-between;gap:10px;align-items:center}.hh-shop button:disabled{opacity:.5;cursor:not-allowed}.hh-shop-qty{display:flex;gap:6px;align-items:center;margin-top:10px}.hh-shop-qty button{color:#eee;background:#161616;border:1px solid #555;padding:6px 12px;cursor:pointer}.hh-shop-qty button:last-child{margin-left:auto}.hh-shop-guide{margin:16px 0}.hh-shop-guide img{width:100%;height:auto;max-width:650px}.hh-shop-cart strong{white-space:nowrap}@media(max-width:850px){.hh-shop-layout{grid-template-columns:1fr}.hh-shop-cart{position:static}}@media(max-width:520px){.hh-shop-grid{grid-template-columns:1fr}}
 `}</style>
 <div className="hh-shop-layout"><div><div className="hh-shop-grid">{products.map(p=>{
 const size=sizes[p.id]||p.sizes[0],sku=p.id+'-'+size,qty=cart.find(r=>r.sku===sku)?.quantity||0;
 const available=permitted(sku,qty+1);
 return <article className="hh-shop-card" key={p.id}><div className="hh-shop-thumb">{p.id==='hoodie'?<Image src="/brand/hh-hoodie-size.webp" alt="Front and back HH hoodie" width={920} height={1380}/>:<div style={{textAlign:'center'}}><Image src="/brand/hh.png" alt="" width={76} height={76}/><p>Product image coming soon</p></div>}</div>
 <h3>{p.name}</h3><strong style={{fontSize:'1.4rem'}}>{money(p.price)}</strong><p>{p.description}</p>
 {p.id==='hoodie'&&<><label>Size <select value={size} onChange={e=>setSizes(old=>({...old,[p.id]:e.target.value}))}>{p.sizes.map(s=><option key={s}>{s}</option>)}</select></label> <button type="button" className="btn secondary" onClick={()=>setShowGuide(v=>!v)}>{showGuide?'Hide size guide':'View size guide'}</button></>}
 <p>{shop.enabled?(available?(p.id==='gift'?'Available for pre-order':'Available'):'Currently unavailable'):'Catalogue preview · Checkout not yet open'}</p>
 <button className="btn primary" type="button" disabled={qty>=10||(shop.enabled&&!available)} onClick={()=>add(sku)}>ADD TO CART</button></article>
 })}</div>{showGuide&&<div className="hh-shop-guide"><h3>Hoodie size guide</h3><Image src="/brand/hh-hoodie-size.webp" alt="Size guide XS to 3XL in centimetres" width={920} height={1380}/><details><summary>Text measurements (cm)</summary><p>Shoulder / chest / sleeve / length</p><p>XS: 44 / 104 / 58.5 / 63.5<br/>S: 46 / 106.5 / 61 / 66<br/>M: 48 / 111.5 / 63.5 / 68.5<br/>L: 50 / 116.5 / 66 / 71<br/>XL: 52 / 122 / 68.5 / 73.5<br/>2XL: 54 / 127 / 71 / 76<br/>3XL: 56 / 132 / 73.5 / 79</p><p>Measurements may vary ±5%.</p></details></div>}</div>
 <aside className="hh-shop-cart" aria-label="Shopping cart"><h2 style={{fontSize:'1.6rem'}}>SHOPPING CART ({count})</h2><p role="status">{notice}</p>{!rows.length&&<p>Your cart is empty.</p>}{rows.map(r=><div key={r.sku} className="hh-shop-row"><div className="hh-shop-line"><span>{r.product.name}{r.size!=='Standard'?' / '+r.size:''}</span><strong>{money(r.product.price*r.quantity)}</strong></div><div className="hh-shop-qty"><button type="button" aria-label={'Decrease '+r.sku} onClick={()=>quantity(r.sku,r.quantity-1)}>−</button><span>{r.quantity}</span><button type="button" aria-label={'Increase '+r.sku} disabled={r.quantity>=10||(shop.enabled&&!permitted(r.sku,r.quantity+1))} onClick={()=>quantity(r.sku,r.quantity+1)}>+</button><button type="button" onClick={()=>quantity(r.sku,0)}>Remove</button></div>{shop.enabled&&!permitted(r.sku,r.quantity)&&<p>Quantity unavailable.</p>}</div>)}
 <p className="hh-shop-line">Subtotal <strong>{money(subtotal)}</strong></p><p className="hh-shop-line">Malaysia delivery <span>{shop.shipping===null?'To be confirmed':money(shop.shipping)}</span></p><p className="hh-shop-line">Total <strong>{shop.shipping===null?money(subtotal)+' + delivery':money(subtotal+shop.shipping)}</strong></p>
 {rows.some(r=>r.product.id==='gift')&&<p>Corporate Gift requires 5 working days of preparation before dispatch.</p>}
 <form action={checkout}><input type="hidden" name="cart" value={JSON.stringify(rows.map(r=>({sku:r.sku,quantity:r.quantity})))}/><button type="submit" className="btn primary" disabled={!ready}>SECURE CHECKOUT →</button></form>
 <p>{shop.enabled?'One-time payment via Stripe. Shipping details are collected at checkout.':'Checkout is not yet open; you can still prepare your cart.'}</p></aside>
 </div></div>;
}
