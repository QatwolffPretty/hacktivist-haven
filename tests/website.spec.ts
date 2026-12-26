import { expect, test } from '@playwright/test';

for (const width of [1440, 768, 390]) {
  test('home layout and links at '+width, async ({page}) => {
    await page.setViewportSize({width,height:900});
    const errors:string[]=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.goto('/');
    if (process.env.HH_CAPTURE_SCREENSHOTS) { await page.evaluate(()=>document.fonts.ready); await page.screenshot({path:'/tmp/hh-home-'+width+'.png',fullPage:false,animations:'disabled'}); }
    await expect(page.getByRole('heading',{name:/cyber education.*real.*environments.*practical.*knowledge/i})).toBeVisible();
    await expect(page.getByText('Initial reference catalogue', {exact:false}).first()).toBeVisible();
    await expect(page.getByRole('heading',{name:'Class listings are not available yet.'})).toBeVisible();
    await expect(page.getByRole('link',{name:'VIEW PROGRAMS'})).toBeVisible();
    await page.getByRole('link',{name:'VIEW PROGRAMS'}).click();
    await expect(page).toHaveURL(/#programmes$/);
    await page.getByText('How does IT Student verification work?',{exact:true}).click();
    await expect(page.getByText('Eligible college, university', {exact:false})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
}
test('mobile menu opens login and account access is disabled',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/');
 await page.locator('.mobile-nav summary').click();
 await page.getByRole('navigation',{name:'Mobile navigation'}).getByRole('link',{name:'Student login'}).click();
 await expect(page.getByText('Account registration and sign-in are not active yet.',{exact:false})).toBeVisible();
});
for (const role of ['admin','super-admin','student','tutor','guardian']) {
 test(role+' preview navigation',async({page})=>{
   await page.goto('/preview/'+role);
   if (process.env.HH_CAPTURE_SCREENSHOTS && role==='admin') { await page.evaluate(()=>document.fonts.ready); await page.screenshot({path:'/tmp/hh-admin.png',animations:'disabled'}); }
   await expect(page.getByText('DEVELOPMENT PREVIEW — layout only.',{exact:false})).toBeVisible();
   const menu=page.getByRole('navigation',{name:/navigation$/}).last();
   const link=menu.getByRole('link').nth(1);
   await link.click();
   await expect(page).toHaveURL(/\?view=/);
   await expect(page.getByText('No records loaded.',{exact:false})).toBeVisible();
   await page.getByRole('link',{name:'BACK TO OVERVIEW'}).click();
   await expect(page.getByText('NOT CONNECTED').first()).toBeVisible();
 });
}
test('production blocks every preview role and no preview links',async({request})=>{
 for(const role of ['admin','super-admin','student','tutor','guardian','unknown']){
  expect((await request.get('http://127.0.0.1:3103/preview/'+role)).status()).toBe(404);
 }
 const home=await request.get('http://127.0.0.1:3103/');
 const html=await home.text();
 expect(html).not.toContain('/preview/admin');
 expect(html).not.toContain('Initial reference catalogue');
 expect(html).toContain('Live pricing is temporarily unavailable');
});
test('invalid preview roles return 404',async({request})=>{
 expect((await request.get('/preview/unknown')).status()).toBe(404);
});

test('baseline security headers cover public and protected routes', async ({request}) => {
  for (const origin of ['http://127.0.0.1:3102', 'http://127.0.0.1:3103']) {
    for (const route of ['/', '/login', '/dashboard/student', '/preview/unknown']) {
      const response = await request.get(origin + route, {maxRedirects: 0});
      const h = response.headers();
      expect(h['x-content-type-options']).toBe('nosniff');
      expect(h['x-frame-options']).toBe('DENY');
      expect(h['referrer-policy']).toBe('no-referrer');
      expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
      expect(h['content-security-policy']).toContain("object-src 'none'");
      expect(h['permissions-policy']).toContain('camera=()');
      expect(h['x-powered-by']).toBeUndefined();
    }
  }
});

test('liveness has no private data and does not claim database readiness', async ({request}) => {
  const response = await request.get('/api/health');
  expect(response.status()).toBe(200);
  expect(response.headers()['cache-control']).toContain('no-store');
  expect(await response.json()).toEqual({status: 'ok', check: 'application-liveness'});
});
