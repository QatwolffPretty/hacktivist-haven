import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { storefront,startMerchCheckout } from '@/lib/merchandise/server';
import { redirect } from 'next/navigation';
import Store from './store';

export const dynamic='force-dynamic';
export const metadata={title:'Merchandise'};
async function checkout(form:FormData){
 'use server';
 let url:string;
 try{url=await startMerchCheckout(JSON.parse(String(form.get('cart')??'[]')),String(form.get('destination')??''),Number(form.get('shipping_fee')??-1));}catch{redirect('/merchandise?notice=unavailable');}
 redirect(url);
}
export default async function Merchandise({searchParams}:{searchParams:Promise<{notice?:string}>}){
 const [shop,query]=await Promise.all([storefront(),searchParams]);
 return <><Header/><main id="main-content" className="grid-bg"><section className="section"><div className="wrap">
 <p className="eyebrow">HACKTIVIST HAVEN / STORE</p><h1 style={{fontSize:'clamp(2.5rem,6vw,5rem)',lineHeight:1.05}}>HH MERCHANDISE.</h1>
 <p>Official merchandise. Available to the public — no student account required.</p>
 {query.notice==='returned'&&<p role="status">Checkout returned. Payment is confirmed separately by Stripe; please check the email used at checkout.</p>}
 {query.notice==='cancelled'&&<p role="status">Checkout cancelled. Your cart is still available.</p>}
 {query.notice==='unavailable'&&<p role="alert">Checkout unavailable. Please check stock and try again later.</p>}
 <Store shop={shop} checkout={checkout}/>
 </div></section></main><Footer/></>;
}
