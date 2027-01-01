'use client';
import { useState,useEffect,useRef } from 'react';
import Image from 'next/image';
import { products,money,destinations,type CartItem,type Variant,type ShippingRate,type ProductPhoto } from '@/lib/merchandise/catalogue';
const key='hh-merch-cart-v1';
type Shop={enabled:boolean;rates:ShippingRate[];variants:Variant[];photos:ProductPhoto[]|null};
type Photo={src:string;alt:string};
const productPhotos:Record<string,Photo[]>={
 lanyard:[{src:'/brand/merchandise/lanyard-pedestal.webp',alt:'HH lanyard product display'},{src:'/brand/merchandise/lanyard-flat.webp',alt:'Full lanyard flat lay'},{src:'/brand/merchandise/lanyard-detail.webp',alt:'Close-up of lanyard clasp and printed branding'}],
 hoodie:[{src:'/brand/merchandise/hoodie-product.webp',alt:'HH hoodie front and back product view'},{src:'/brand/merchandise/hoodie-model.webp',alt:'Model wearing HH hoodie, front and back'}],
};
function ProductGallery({id,name,managed}:{id:string;name:string;managed:ProductPhoto[]|null}){
 const photos=managed===null?(productPhotos[id]??[]):managed.filter(p=>p.product_id===id);
 const [selected,setSelected]=useState(0);
 const touch=useRef<{x:number;y:number}|null>(null);
 const move=(step:number)=>setSelected(i=>(i+step+photos.length)%photos.length);
 if(!photos.length)return <div className="hh-shop-thumb"><div style={{textAlign:'center'}}><Image src="/brand/hh.png" alt="" width={76} height={76}/><p>Product images coming soon</p></div></div>;
 const current=photos[selected]??photos[0];
 return <div className="hh-gallery" role="group" aria-label={name+' product photos'}>
  <div className="hh-shop-thumb hh-gallery-stage" onTouchStart={e=>{touch.current={x:e.touches[0].clientX,y:e.touches[0].clientY};}} onTouchEnd={e=>{const start=touch.current;touch.current=null;if(!start)return;const dx=e.changedTouches[0].clientX-start.x,dy=e.changedTouches[0].clientY-start.y;if(photos.length>1&&Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.5)move(dx<0?1:-1);}} onTouchCancel={()=>{touch.current=null;}}>
   <Image src={current.src} alt={current.alt} unoptimized={current.src.startsWith('https://')} fill sizes="(max-width: 520px) 100vw, (max-width: 850px) 50vw, 33vw" />
   {photos.length>1&&<><button type="button" className="hh-gallery-arrow hh-gallery-prev" aria-label={name+' previous photo'} onClick={()=>move(-1)}>‹</button><button type="button" className="hh-gallery-arrow hh-gallery-next" aria-label={name+' next photo'} onClick={()=>move(1)}>›</button></>}
  </div>
  {photos.length>1&&<div className="hh-gallery-thumbs" aria-label="Choose photo">{photos.map((photo,i)=><button key={photo.src} type="button" aria-label={name+' photo '+(i+1)+': '+photo.alt} aria-pressed={selected===i} onClick={()=>setSelected(i)}><Image src={photo.src} alt="" unoptimized={photo.src.startsWith('https://')} fill sizes="80px"/></button>)}</div>}
  <p className="hh-gallery-caption" aria-live="polite">{current.alt} · {selected+1}/{photos.length}</p>
 </div>;
}
export default function Store({shop,checkout}:{shop:Shop;checkout:(form:FormData)=>Promise<void>}){
 const [cart,setCart]=useState<CartItem[]>([]),[loaded,setLoaded]=useState(false),[sizes,setSizes]=useState<Record<string,string>>({}),[location,setLocation]=useState(''),[showGuide,setShowGuide]=useState(false),[notice,setNotice]=useState('');
 const known=products.flatMap(p=>p.sizes.map(size=>({sku:p.id+'-'+size,product:p,size})));
 useEffect(()=>{try{const stored=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(stored))setCart(stored.filter((x:CartItem)=>x&&typeof x.sku==='string'&&Number.isInteger(x.quantity)&&x.quantity>0&&x.quantity<=10).slice(0,10));}catch{}setLoaded(true);},[]);
 useEffect(()=>{if(loaded)try{localStorage.setItem(key,JSON.stringify(cart));}catch{}},[cart,loaded]);
 const variation=(sku:string)=>shop.variants.find(v=>v.sku===sku);
 const permitted=(sku:string,n:number)=>{const variant=variation(sku);return !!variant?.enabled&&(variant.stock===null||variant.stock>=n);};
 const rows=cart.flatMap(item=>{const p=known.find(k=>k.sku===item.sku);return p?[{...p,quantity:item.quantity}]:[]});
 const subtotal=rows.reduce((sum,r)=>sum+r.product.price*r.quantity,0),count=rows.reduce((sum,r)=>sum+r.quantity,0);
 const rate=shop.rates.find(r=>r.destination===location&&r.enabled);const shipping=rate?.fee_sen??null;
 const ready=shop.enabled&&shipping!==null&&rows.length>0&&rows.every(r=>permitted(r.sku,r.quantity));
 function add(sku:string){setCart(prev=>{const old=prev.find(x=>x.sku===sku);if(old){if(old.quantity===10)return prev;return prev.map(x=>x.sku===sku?{...x,quantity:x.quantity+1}:x);}return [...prev,{sku,quantity:1}];});setNotice('Added to cart.');}
 function quantity(sku:string,n:number){setCart(prev=>n<=0?prev.filter(x=>x.sku!==sku):prev.map(x=>x.sku===sku?{...x,quantity:Math.min(10,n)}:x));}
 return <div className="hh-shop">
 <style>{`
 .hh-shop{margin-top:34px}.hh-shop-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.hh-shop-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(260px,340px);gap:24px;align-items:start}.hh-shop-card,.hh-shop-cart{background:#111;border:1px solid #303030;padding:20px;min-width:0}.hh-shop-card h3{margin:12px 0 6px}.hh-shop-card p{color:#b8b8b8;font-size:.9rem}.hh-shop-thumb{background:#191919;aspect-ratio:4/3;display:grid;place-items:center;border:1px solid #303030;overflow:hidden}.hh-shop-thumb img{width:100%;height:100%;object-fit:cover;object-position:top}.hh-gallery-stage{position:relative;touch-action:pan-y;background:#121212}.hh-gallery-stage img{object-fit:contain;object-position:center}.hh-gallery .hh-gallery-arrow{position:absolute;top:50%;transform:translateY(-50%);width:34px;height:42px;margin:0;padding:0;display:grid;place-items:center;background:rgba(15,15,15,.85);border:1px solid #555;color:#fff;cursor:pointer;font-size:26px;line-height:1;z-index:1}.hh-gallery-prev{left:7px}.hh-gallery-next{right:7px}.hh-gallery-thumbs{display:flex;gap:8px;overflow-x:auto;margin-top:9px}.hh-gallery .hh-gallery-thumbs button{width:65px;height:54px;flex:0 0 65px;margin:0;padding:0;position:relative;overflow:hidden;background:#181818;border:1px solid #484848;cursor:pointer}.hh-gallery-thumbs button[aria-pressed=true]{border:2px solid #e51a24}.hh-gallery-thumbs img{object-fit:contain;object-position:center}.hh-gallery .hh-gallery-caption{font-size:.76rem;color:#aaa;margin:8px 0 0;line-height:1.4}.hh-gallery button:focus-visible{outline:2px solid white;outline-offset:2px}.hh-shop input,.hh-shop select{background:#0a0a0a;border:1px solid #555;color:#eee;padding:9px;font:inherit}.hh-shop-card button,.hh-shop-cart form button{width:100%;margin-top:12px}.hh-shop-cart{position:sticky;top:100px}.hh-shop-row{padding:14px 0;border-bottom:1px solid #333}.hh-shop-line{display:flex;justify-content:space-between;gap:10px;align-items:center}.hh-shop button:disabled{opacity:.5;cursor:not-allowed}.hh-shop-qty{display:flex;gap:6px;align-items:center;margin-top:10px}.hh-shop-qty button{color:#eee;background:#161616;border:1px solid #555;padding:6px 12px;cursor:pointer}.hh-shop-qty button:last-child{margin-left:auto}.hh-shop-guide{margin:16px 0}.hh-shop-guide img{width:100%;height:auto;max-width:650px}.hh-shop-cart strong{white-space:nowrap}@media(max-width:850px){.hh-shop-layout{grid-template-columns:1fr}.hh-shop-cart{position:static}}@media(max-width:520px){.hh-shop-grid{grid-template-columns:1fr}}
 `}</style>
 <div className="hh-shop-layout"><div><div className="hh-shop-grid">{products.map(p=>{
 const size=sizes[p.id]||p.sizes[0],sku=p.id+'-'+size,qty=cart.find(r=>r.sku===sku)?.quantity||0;
 const available=permitted(sku,qty+1);
 return <article className="hh-shop-card" key={p.id}><ProductGallery id={p.id} name={p.name} managed={shop.photos}/>
 <h3>{p.name}</h3><strong style={{fontSize:'1.4rem'}}>{money(p.price)}</strong><p>{p.description}</p>
 {p.id==='hoodie'&&<><label>Size <select value={size} onChange={e=>setSizes(old=>({...old,[p.id]:e.target.value}))}>{p.sizes.map(s=><option key={s}>{s}</option>)}</select></label> <button type="button" className="btn secondary" onClick={()=>setShowGuide(v=>!v)}>{showGuide?'Hide size guide':'View size guide'}</button></>}
 <p>{shop.enabled?(available?(p.id==='gift'?'Available for pre-order':'Available'):'Currently unavailable'):'Catalogue preview · Checkout not yet open'}</p>
 <button className="btn primary" type="button" disabled={qty>=10||(shop.enabled&&!available)} onClick={()=>add(sku)}>ADD TO CART</button></article>
 })}</div>{showGuide&&<div className="hh-shop-guide"><h3>Hoodie size guide</h3><Image src="/brand/hh-hoodie-size.webp" alt="Size guide XS to 3XL in centimetres" width={920} height={1380}/><details><summary>Text measurements (cm)</summary><p>Shoulder / chest / sleeve / length</p><p>XS: 44 / 104 / 58.5 / 63.5<br/>S: 46 / 106.5 / 61 / 66<br/>M: 48 / 111.5 / 63.5 / 68.5<br/>L: 50 / 116.5 / 66 / 71<br/>XL: 52 / 122 / 68.5 / 73.5<br/>2XL: 54 / 127 / 71 / 76<br/>3XL: 56 / 132 / 73.5 / 79</p><p>Measurements may vary ±5%.</p></details></div>}</div>
 <aside className="hh-shop-cart" aria-label="Shopping cart"><h2 style={{fontSize:'1.6rem'}}>SHOPPING CART ({count})</h2><p role="status">{notice}</p>{!rows.length&&<p>Your cart is empty.</p>}{rows.map(r=><div key={r.sku} className="hh-shop-row"><div className="hh-shop-line"><span>{r.product.name}{r.size!=='Standard'?' / '+r.size:''}</span><strong>{money(r.product.price*r.quantity)}</strong></div><div className="hh-shop-qty"><button type="button" aria-label={'Decrease '+r.sku} onClick={()=>quantity(r.sku,r.quantity-1)}>−</button><span>{r.quantity}</span><button type="button" aria-label={'Increase '+r.sku} disabled={r.quantity>=10||(shop.enabled&&!permitted(r.sku,r.quantity+1))} onClick={()=>quantity(r.sku,r.quantity+1)}>+</button><button type="button" onClick={()=>quantity(r.sku,0)}>Remove</button></div>{shop.enabled&&!permitted(r.sku,r.quantity)&&<p>Quantity unavailable.</p>}</div>)}
 <p className="hh-shop-line">Subtotal <strong>{money(subtotal)}</strong></p><div style={{marginTop:16}}><label htmlFor="hh-destination">Delivery location</label><select id="hh-destination" style={{display:'block',width:'100%',marginTop:6}} value={location} onChange={e=>setLocation(e.target.value)}><option value="">Select your location</option><optgroup label="Malaysia">{destinations.filter(d=>d.country==='MY').map(d=><option key={d.id} value={d.id}>{d.label.replace('Malaysia — ','')}</option>)}</optgroup><optgroup label="International">{destinations.filter(d=>d.country!=='MY').map(d=><option key={d.id} value={d.id}>{d.label}</option>)}</optgroup><option value="OTHER">Other country — request a quote</option></select></div>
 {location==='OTHER'?<p><a href="mailto:kitten@nexaris.my?subject=HH%20merchandise%20international%20delivery">Contact HH for an international delivery quote.</a></p>:location&&shipping===null?<p>Postage is not configured for this location yet.</p>:null}
 {location&&location!=='OTHER'&&!location.startsWith('MY-')&&<p>International delivery may involve import charges at destination.</p>}
 <p className="hh-shop-line">Postage <span>{shipping===null?'To be confirmed':money(shipping)}</span></p><p className="hh-shop-line">Total <strong>{shipping===null?money(subtotal)+' + delivery':money(subtotal+shipping)}</strong></p>
 {rows.some(r=>r.product.id==='gift')&&<p>Corporate Gift requires 5 working days of preparation before dispatch.</p>}
 <form action={checkout}><input type="hidden" name="destination" value={location}/><input type="hidden" name="shipping_fee" value={shipping??-1}/><input type="hidden" name="cart" value={JSON.stringify(rows.map(r=>({sku:r.sku,quantity:r.quantity})))}/><button type="submit" className="btn primary" disabled={!ready}>SECURE CHECKOUT →</button></form>
 <p>{shop.enabled?'One-time payment via Stripe. Enter a shipping address matching your selected location at checkout.':'Checkout is not yet open; you can still prepare your cart.'}</p></aside>
 </div></div>;
}

