import { expect, test, type Page } from '@playwright/test';

const pw = 'Qa-fixture-password!1';
const newPw = 'Qa-new-fixture-pass!2';
test.beforeEach(async ({request}) => {
  const reset = await request.post('http://127.0.0.1:54329/qa/reset');
  expect(reset.ok()).toBeTruthy();
});
async function login(page: Page, name: string, password = pw) {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(name+'@example.test');
  await page.getByLabel('Password',{exact:true}).fill(password);
  await page.getByRole('button',{name:'SIGN IN'}).click();
}
test('public direct dashboard URLs require sign-in; arbitrary next ignored', async ({page}) => {
  await page.goto('/dashboard/admin?next=https://example.invalid');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading',{name:'ACCOUNT LOGIN.'})).toBeVisible();
  await page.goto('/reset-password');
  await expect(page).toHaveURL(/\/forgot-password\?notice=link$/);
});
for (const [name,route] of [['student','student'],['admin','admin'],['superadmin','super-admin'],['tutor','tutor'],['guardian','guardian']]) {
  test('verified '+name+' only gets assigned dashboard', async ({page,context}) => {
    await login(page,name);
    await expect(page).toHaveURL('/dashboard/'+route);
    await expect(page.getByText(name+'@example.test',{exact:true})).toBeVisible();
    await expect(page.getByText('ACTIVE',{exact:true})).toBeVisible();
    const profile=page.locator('.hh-profile');
    const designation: Record<string,string> = {
      student:'Foundation',admin:'Admin',superadmin:'Super Admin',tutor:'Tutor',guardian:'Guardian',
    };
    await expect(profile.getByRole('heading',{name:designation[name],exact:true})).toBeVisible();
    await expect(profile.getByText('Member since (MYT)')).toBeVisible();
    if(name==='student') await expect(profile.getByText(/Not an external accreditation/)).toBeVisible();
    const authCookies = (await context.cookies()).filter(c=>c.name.includes('auth-token'));
    expect(authCookies.length).toBeGreaterThan(0);
    expect(authCookies.every(c=>c.httpOnly&&c.sameSite==='Lax')).toBeTruthy();
    const response=await page.reload();
    expect(response?.headers()['cache-control']).toContain('no-store');
    await expect(page.getByText(name+'@example.test',{exact:true})).toBeVisible();
    for(const other of ['student','admin','super-admin','tutor','guardian'].filter(r=>r!==route)) {
      const denied=await page.goto('/dashboard/'+other);
      expect(denied?.status()).toBe(404);
    }
    await page.goto('/dashboard/'+route);
    await page.getByRole('button',{name:'SIGN OUT'}).click();
    await expect(page).toHaveURL(/\/login\?notice=logout$/);
    await page.goto('/dashboard/'+route);
    await expect(page).toHaveURL(/\/login$/);
  });
}
test('multi-role switch is based on persisted assignments only',async({page})=>{
  await login(page,'multi');
  await expect(page).toHaveURL('/dashboard/student');
  await page.getByRole('navigation',{name:'Assigned workspaces'}).getByRole('link',{name:'Guardian'}).click();
  await expect(page).toHaveURL('/dashboard/guardian');
  expect((await page.goto('/dashboard/admin'))?.status()).toBe(404);
});
for(const name of ['suspended','unconfirmed','norole','missing']){
  test('denies '+name+' without revealing account state',async({page})=>{
    await login(page,name);
    await expect(page).toHaveURL(/\/login\?notice=invalid$/);
    await expect(page.getByRole('status')).toHaveText('Unable to continue. Check your details and try again.');
    await page.goto('/dashboard/student');
    await expect(page).toHaveURL(/\/login(\?notice=forbidden)?$/);
  });
}
test('forged auth cookie does not prove identity',async({context,page})=>{
  await context.addCookies([{name:'sb-127-auth-token',value:'base64-forged-session',domain:'127.0.0.1',path:'/'}]);
  await page.goto('/dashboard/super-admin');
  await expect(page).toHaveURL(/\/login$/);
});
test('short lifetime session refresh uses the actual SDK',async({page,request})=>{
  const before=(await (await request.get('http://127.0.0.1:54329/qa/stats')).json()).refresh;
  await login(page,'refresh');
  await expect(page).toHaveURL('/dashboard/student');
  await page.reload();
  await expect(page.getByText('refresh@example.test')).toBeVisible();
  const after=(await (await request.get('http://127.0.0.1:54329/qa/stats')).json()).refresh;
  expect(after).toBeGreaterThan(before);
});
test('adult signup displays generic response; PKCE confirmation grants only student',async({page,request})=>{
  await page.goto('/register');
  await page.getByLabel('Email address').fill('signup@example.test');
  await page.getByLabel('New password',{exact:true}).fill(pw);
  await page.getByLabel('Confirm password').fill(pw);
  await page.getByRole('checkbox').check();
  await page.getByRole('button',{name:'CREATE ACCOUNT'}).click();
  await expect(page).toHaveURL(/\/register\?notice=email$/);
  const code=(await (await request.get('http://127.0.0.1:54329/qa/code?email=signup@example.test')).json()).code;
  await page.goto('/auth/callback?code='+encodeURIComponent(code)+'&next=https://example.invalid');
  await expect(page).toHaveURL('/dashboard/student');
  expect((await page.goto('/dashboard/admin'))?.status()).toBe(404);
});
test('recovery requires same-browser signed intent, sets own password and signs out',async({page,request,browser})=>{
  await page.goto('/forgot-password');
  await page.getByLabel('Email address').fill('student@example.test');
  await page.getByRole('button',{name:'REQUEST RESET LINK'}).click();
  await expect(page).toHaveURL(/\/forgot-password\?notice=email$/);
  const code=(await (await request.get('http://127.0.0.1:54329/qa/code?email=student@example.test')).json()).code;
  const other=await browser.newPage();
  await other.goto('http://127.0.0.1:3104/auth/callback?flow=recovery&code='+code);
  await expect(other).toHaveURL(/\/login\?notice=link$/); await other.close();
  await page.goto('/auth/callback?flow=recovery&code='+code);
  await expect(page).toHaveURL('/reset-password');
  await page.getByLabel('New password',{exact:true}).fill(newPw);
  await page.getByLabel('Confirm password').fill(newPw);
  await page.getByRole('button',{name:'UPDATE PASSWORD'}).click();
  await expect(page).toHaveURL(/\/login\?notice=reset$/);
  await page.goto('/reset-password');
  await expect(page).toHaveURL(/\/forgot-password\?notice=link$/);
  await login(page,'student',newPw);
  await expect(page).toHaveURL('/dashboard/student');
});
test('invalid callback never follows supplied redirect',async({page})=>{
  await page.goto('/auth/callback?code=not-real&next=https://example.invalid');
  await expect(page).toHaveURL(/\/login\?notice=link$/);
});
test('login form fits small mobile screen',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/login');
  await expect(page.getByLabel('Password',{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
});

test('direct cross-origin Server Action is rejected before provider sign-in',async({page,request})=>{
  const before=(await (await request.get('http://127.0.0.1:54329/qa/stats')).json()).password;
  await page.goto('/login');
  const fields=await page.locator('form').first().evaluate(form=>
    Array.from(form.querySelectorAll('input[type="hidden"]')).map(input=>({name:(input as HTMLInputElement).name,value:(input as HTMLInputElement).value})));
  expect(fields.some(field=>field.name.startsWith('$ACTION_ID_'))).toBeTruthy();
  const form=Object.fromEntries(fields.map(field=>[field.name,field.value]));
  const response=await request.post('/login',{headers:{origin:'https://cross-origin.invalid'},multipart:{...form,email:'student@example.test',password:pw},maxRedirects:0});
  expect(response.status()).toBeGreaterThanOrEqual(400);
  const after=(await (await request.get('http://127.0.0.1:54329/qa/stats')).json()).password;
  expect(after).toEqual(before);
});
test('capture responsive account access when requested',async({page})=>{
  await page.goto('/login');
  await expect(page.getByRole('heading',{name:'ACCOUNT LOGIN.'})).toBeVisible();
  if(process.env.HH_CAPTURE_SCREENSHOTS){await page.screenshot({path:'/tmp/hh-auth-desktop.png',fullPage:true});}
  await page.setViewportSize({width:390,height:844});
  await expect(page.getByLabel('Password',{exact:true})).toBeVisible();
  if(process.env.HH_CAPTURE_SCREENSHOTS){await page.screenshot({path:'/tmp/hh-auth-mobile.png',fullPage:true});}
});

test('admin price form saves through SDK, stale edit fails, audit displays change (synthetic provider)',async({page,browser})=>{
  await login(page,'admin');
  await page.getByRole('link',{name:'Pricing'}).click();
  await expect(page.getByRole('heading',{name:'Programme pricing'})).toBeVisible();
  const monthly = page.locator('section.portal-card').filter({hasText:'Monthly membership'}).filter({has:page.getByRole('heading',{name:'Adult',exact:true})});
  await expect(monthly.getByLabel('Price (RM)')).toHaveValue('199.00');
  const stale = await browser.newPage();
  await login(stale,'superadmin');
  await stale.getByRole('link',{name:'Pricing'}).click();
  const staleMonthly=stale.locator('section.portal-card').filter({hasText:'Monthly membership'}).filter({has:stale.getByRole('heading',{name:'Adult',exact:true})});
  await expect(staleMonthly.getByLabel('Price (RM)')).toHaveValue('199.00');
  await monthly.getByLabel('Price (RM)').fill('205.50');
  await monthly.getByRole('button',{name:'Save price'}).click();
  await expect(page.getByRole('status')).toHaveText('Price updated and audited.');
  await expect(monthly.getByLabel('Price (RM)')).toHaveValue('205.50');
  await staleMonthly.getByLabel('Price (RM)').fill('210');
  await staleMonthly.getByRole('button',{name:'Save price'}).click();
  await expect(stale.getByRole('status')).toContainText('The price has changed');
  await expect(staleMonthly.getByLabel('Price (RM)')).toHaveValue('205.50');
  await stale.close();
  await page.getByRole('link',{name:'Price audit'}).click();
  await expect(page.getByRole('heading',{name:'Price audit'})).toBeVisible();
  await expect(page.getByRole('row').filter({hasText:'205.50'})).toHaveCount(1);
  await page.getByRole('link',{name:'Accounts'}).click();
  await expect(page.getByRole('row').filter({hasText:'QA guardian'})).toBeVisible();
});
test('guardian and tutor cannot open any management sections',async({page})=>{
  for (const [name,route] of [['guardian','guardian'],['tutor','tutor']]) {
    await login(page,name);
    await expect(page).toHaveURL('/dashboard/'+route);
    for (const section of ['pricing','accounts','audit']) {
      expect((await page.goto('/dashboard/'+route+'?section='+section))?.status()).toBe(404);
      expect((await page.goto('/dashboard/admin?section='+section))?.status()).toBe(404);
    }
    await page.goto('/dashboard/'+route);
    await page.getByRole('button',{name:'SIGN OUT'}).click();
  }
});
test('mobile admin pricing and accounts remain within viewport',async({page})=>{
  await page.setViewportSize({width:375,height:812});
  await login(page,'superadmin');
  await page.getByRole('link',{name:'Pricing'}).click();
  await expect(page.getByRole('heading',{name:'Programme pricing'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  await page.getByRole('link',{name:'Accounts'}).click();
  await expect(page.getByRole('heading',{name:'Accounts'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});

test('Batch 8A admin creates class and MYT session; assigned tutor only sees own class',async({page,browser})=>{
  await login(page,'superadmin');
  await page.getByRole('link',{name:'Classes & sessions'}).click();
  await expect(page.getByRole('heading',{name:'Classes & sessions.'})).toBeVisible();
  await page.getByLabel('Class title').fill('QA private cohort');
  await page.getByLabel('Programme').selectOption('adult');
  await page.getByRole('combobox',{name:'Tutor',exact:true}).selectOption({label:'QA tutor'});
  await page.getByLabel('Capacity').fill('20');
  await page.getByRole('button',{name:'CREATE CLASS'}).click();
  await expect(page.getByRole('status')).toHaveText('Class created.');
  await page.getByLabel('Session title').fill('QA introduction');
  await page.getByLabel('Start (MYT)').fill('2027-01-02T11:00');
  await page.getByLabel('End (MYT)').fill('2027-01-02T12:00');
  await page.getByRole('button',{name:'SCHEDULE SESSION'}).click();
  await expect(page.getByRole('status')).toHaveText('Session scheduled.');
  await expect(page.getByText('QA introduction',{exact:true}).first()).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
  for(const user of ['tutor','tutor2']){
    const other=await browser.newPage();
    await login(other,user);
    await expect(other).toHaveURL('/dashboard/tutor');
    await other.getByRole('link',{name:'Classes & sessions'}).click();
    if(user==='tutor') {
      await expect(other.getByRole('heading',{name:'QA private cohort'})).toBeVisible();
      await expect(other.getByText('QA introduction',{exact:true}).first()).toBeVisible();
    } else await expect(other.getByRole('heading',{name:'No classes yet.'})).toBeVisible();
    await expect(other.getByRole('button',{name:'CREATE CLASS'})).toHaveCount(0);
    expect((await other.goto('/dashboard/super-admin/classes'))?.status()).toBe(404);
    await other.close();
  }
});
test('Batch 8B unadmitted student has empty schedule; guardian denied',async({page})=>{
  for(const [user,route] of [['guardian','guardian'],['multi','student']]){
    await login(page,user);
    await expect(page).toHaveURL('/dashboard/'+route);
    if(route==='guardian') expect((await page.goto('/dashboard/'+route+'/classes'))?.status()).toBe(404);
    else { await page.goto('/dashboard/student/classes'); await expect(page.getByRole('heading',{name:'No classes yet.'})).toBeVisible(); }
    expect((await page.goto('/dashboard/admin/classes'))?.status()).toBe(404);
    await page.goto('/dashboard/'+route);
    await page.getByRole('button',{name:'SIGN OUT'}).click();
  }
});

test('Batch 8B approves verified learner and tutor, enrols only manual cohort and denies other learners',async({page,browser})=>{
  test.setTimeout(60000);
  await login(page,'superadmin');
  await expect(page).toHaveURL('/dashboard/super-admin');
  await page.getByRole('link',{name:'Learning admissions'}).click();
  await page.getByLabel('Email',{exact:true}).fill('onboard@example.test');
  await page.getByRole('combobox',{name:'Access type'}).selectOption('STUDENT');
  await page.getByRole('button',{name:'APPROVE EMAIL'}).click();
  await expect(page.getByRole('status')).toContainText('Email approved');
  await page.getByLabel('Email',{exact:true}).fill('newtutor@example.test');
  await page.getByRole('combobox',{name:'Access type'}).selectOption('INSTRUCTOR');
  await page.getByRole('button',{name:'APPROVE EMAIL'}).click();
  await expect(page.getByRole('status')).toContainText('Email approved');
  const learner=await browser.newPage();
  await login(learner,'onboard');
  await expect(learner).toHaveURL('/dashboard/student');
  await learner.getByRole('link',{name:'Learning admissions'}).click();
  await learner.getByRole('button',{name:'CLAIM ACCESS'}).click();
  await expect(learner.getByRole('status')).toContainText('Access approved');
  await expect(learner.getByRole('heading',{name:'Learner access approved'})).toBeVisible();
  const newTutor=await browser.newPage();
  await login(newTutor,'newtutor');
  await expect(newTutor).toHaveURL('/dashboard/student');
  await newTutor.getByRole('link',{name:'Learning admissions'}).click();
  await newTutor.getByRole('combobox',{name:'Access type'}).selectOption('INSTRUCTOR');
  await newTutor.getByRole('button',{name:'CLAIM ACCESS'}).click();
  await expect(newTutor.getByRole('status')).toContainText('Access approved');
  await newTutor.goto('/dashboard/tutor');
  await expect(newTutor.getByText('newtutor@example.test',{exact:true})).toBeVisible();
  expect((await newTutor.goto('/dashboard/admin'))?.status()).toBe(404);
  await page.goto('/dashboard/super-admin/classes');
  await page.getByLabel('Class title').fill('QA manual adult cohort');
  await page.getByRole('combobox',{name:'Programme'}).selectOption('adult');
  await page.getByRole('combobox',{name:'Tutor',exact:true}).selectOption({label:'QA newtutor'});
  await page.getByLabel('Capacity').fill('1');
  await page.getByRole('checkbox',{name:/Allow manual unpaid Adult enrolment/}).check();
  await page.getByRole('button',{name:'CREATE CLASS'}).click();
  await expect(page.getByRole('status')).toHaveText('Class created.');
  await page.goto('/dashboard/super-admin/admissions');
  await page.getByRole('combobox',{name:'Learner'}).selectOption({label:'QA onboard'});
  await page.getByRole('combobox',{name:'Class',exact:true}).selectOption({label:'QA manual adult cohort · capacity 1'});
  await page.getByRole('button',{name:'ENROL LEARNER'}).click();
  await expect(page.getByRole('status')).toHaveText('Student enrolled.');
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
  await learner.goto('/dashboard/student/classes');
  await expect(learner.getByRole('heading',{name:'QA manual adult cohort'})).toBeVisible();
  await expect(learner.getByRole('heading',{name:'QA private cohort'})).toHaveCount(0);
  await newTutor.goto('/dashboard/tutor/classes');
  await expect(newTutor.getByRole('heading',{name:'QA manual adult cohort'})).toBeVisible();
  const other=await browser.newPage();
  await login(other,'otherlearner');
  await expect(other).toHaveURL('/dashboard/student');
  await other.getByRole('link',{name:'Learning admissions'}).click();
  await other.getByRole('button',{name:'CLAIM ACCESS'}).click();
  await expect(other.getByRole('status')).toContainText('No valid approval');
  await other.goto('/dashboard/student/classes');
  await expect(other.getByRole('heading',{name:'No classes yet.'})).toBeVisible();
  expect((await other.goto('/dashboard/super-admin/admissions'))?.status()).toBe(404);
  await other.close(); await newTutor.close(); await learner.close();
});

test('Batch 8C tutor marks attendance, corrects with reason, saves progress; learner reads own history',async({page,browser,request})=>{
  test.setTimeout(60000);
  const seed=await request.post('http://127.0.0.1:54329/qa/seed-tracking');
  expect(seed.ok()).toBeTruthy();
  const {classId}=await seed.json();
  await login(page,'tracktutor');
  await expect(page).toHaveURL('/dashboard/tutor');
  await page.goto('/dashboard/tutor/tracking?class='+classId);
  await expect(page.getByRole('heading',{name:'Mark attendance'})).toBeVisible();
  await page.getByLabel('Attendance status').selectOption('PRESENT');
  await page.getByRole('button',{name:'SAVE ATTENDANCE'}).click();
  await expect(page.getByRole('status')).toHaveText('Record saved.');
  await page.getByLabel('Attendance status').selectOption('LATE');
  await page.getByRole('button',{name:'SAVE ATTENDANCE'}).click();
  await expect(page.getByRole('status')).toHaveText('A correction reason is required.');
  await page.getByLabel('Attendance status').selectOption('LATE');
  await page.getByLabel('Correction reason').fill('QA corrected arrival');
  await page.getByRole('button',{name:'SAVE ATTENDANCE'}).click();
  await expect(page.getByRole('status')).toHaveText('Record saved.');
  await page.getByLabel('Progress (%)').fill('40');
  await page.getByLabel('Feedback visible to learner').fill('QA practice completed');
  await page.getByRole('button',{name:'SAVE PROGRESS'}).click();
  await expect(page.getByRole('status')).toHaveText('Record saved.');
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
  const learner=await browser.newPage();
  await login(learner,'tracklearner');
  await expect(learner).toHaveURL('/dashboard/student');
  await learner.goto('/dashboard/student/tracking');
  await expect(learner.getByRole('heading',{name:'40%'})).toBeVisible();
  await expect(learner.getByText('QA practice completed',{exact:true})).toBeVisible();
  await expect(learner.getByText('LATE',{exact:true})).toBeVisible();
  await expect(learner.getByRole('heading',{name:'Attendance audit'})).toHaveCount(0);
  await expect(learner.getByRole('button',{name:'SAVE ATTENDANCE'})).toHaveCount(0);
  expect((await learner.goto('/dashboard/tutor/tracking'))?.status()).toBe(404);
  await learner.close();
});

test('calendar navigates month/week and selected day on mobile',async({page,request})=>{
  await request.post('http://127.0.0.1:54329/qa/seed-tracking');
  await login(page,'superadmin');
  await expect(page).toHaveURL('/dashboard/super-admin');
  const stamp=new Date(Date.now()-2*86400000+8*3600000).toISOString().slice(0,10);
  await page.goto('/dashboard/super-admin/classes?view=month&date='+stamp+'&day='+stamp);
  const calendar=page.getByRole('region',{name:'Class calendar'});
  await expect(calendar).toBeVisible();
  await expect(calendar.locator('#day-agenda').getByText('QA past lesson',{exact:true}).first()).toBeVisible();
  if(process.env.HH_CAPTURE_QA==='true')await calendar.screenshot({path:'/tmp/hh8d-calendar-desktop.png'});
  await calendar.getByRole('link',{name:'Week',exact:true}).click();
  await expect(page.getByRole('region',{name:'Class calendar'}).locator('.hh-calendar-day')).toHaveCount(7);
  await page.setViewportSize({width:390,height:844});
  await expect(page.getByRole('region',{name:'Class calendar'})).toBeVisible();
  await expect(calendar.locator('.hh-calendar-event-title').filter({hasText:'QA past lesson'}).first()).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  if(process.env.HH_CAPTURE_QA==='true')await calendar.screenshot({path:'/tmp/hh8d-calendar-mobile.png'});
  await calendar.getByRole('link',{name:'Next period'}).click();
  await expect(calendar.locator('.hh-calendar-day')).toHaveCount(7);
});

test('Super Admin can create private programme draft; Admin cannot open it',async({page,browser})=>{
  await login(page,'superadmin');
  await expect(page).toHaveURL('/dashboard/super-admin');
  await page.goto('/dashboard/super-admin/programmes');
  await expect(page.getByLabel('Programme name')).toHaveValue('Breaking Barriers: Women in Cybersecurity 2027');
  await page.getByRole('button',{name:'CREATE PRIVATE DRAFT'}).click();
  await expect(page.getByRole('status')).toContainText('Programme draft created');
  const draft=page.locator('section.portal-card').filter({has:page.getByRole('heading',{name:'Breaking Barriers: Women in Cybersecurity 2027'})});
  await expect(draft).toContainText('PRIVATE / INACTIVE');
  await expect(draft).toContainText(/RM\s*15/);
  const admin=await browser.newPage();
  await login(admin,'admin');
  await expect(admin).toHaveURL('/dashboard/admin');
  expect((await admin.goto('/dashboard/super-admin/programmes'))?.status()).toBe(404);
  await admin.close();
});

test('Batch 9 Super Admin assigns a pending cohort and learner sees only own placement',async({page,browser,request})=>{
  await request.post('http://127.0.0.1:54329/qa/seed-placements');
  await login(page,'superadmin');
  await expect(page).toHaveURL('/dashboard/super-admin');
  await page.goto('/dashboard/super-admin/admissions');
  const planning=page.locator('section.portal-card').filter({has:page.getByRole('heading',{name:'Breaking Barriers — Group planning'})});
  await planning.getByLabel('Approved learner').selectOption({label:'QA onboard'});
  await planning.getByLabel('Breaking Barriers group').selectOption({label:'Breaking Barriers — Class A'});
  await planning.getByRole('button',{name:'ASSIGN GROUP'}).click();
  await expect(page.getByRole('status')).toContainText('No paid access or seat reservation granted');
  await expect(planning.getByText('Breaking Barriers — Class A · Pending enrolment')).toBeVisible();
  await planning.getByLabel('Move group').selectOption({label:'Breaking Barriers — Class B'});
  await planning.getByRole('button',{name:'SAVE GROUP'}).click();
  await expect(planning.getByText('Breaking Barriers — Class B · Pending enrolment')).toBeVisible();
  const learner=await browser.newPage(); await login(learner,'onboard');await expect(learner).toHaveURL('/dashboard/student');
  await learner.goto('/dashboard/student/admissions');
  await expect(learner.getByRole('heading',{name:'Breaking Barriers — Class B'})).toBeVisible();
  await expect(learner.getByText('Group planned · pending verified enrolment.',{exact:false})).toBeVisible();
  await learner.goto('/dashboard/student/classes');
  await expect(learner.getByText('Breaking Barriers — Class B',{exact:true})).toHaveCount(0);
  await learner.close();
});

test('HH profile card fits mobile and keeps rank workspace-specific',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await login(page,'multi');
  await expect(page).toHaveURL('/dashboard/student');
  await expect(page.locator('.hh-profile').getByRole('heading',{name:'Foundation',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  if(process.env.HH_CAPTURE_QA) await page.screenshot({path:'/tmp/hh-profile-mobile.png',fullPage:true});
  await page.setViewportSize({width:1440,height:900});
  if(process.env.HH_CAPTURE_QA) await page.screenshot({path:'/tmp/hh-profile-desktop.png',fullPage:true});
  await page.getByRole('navigation',{name:'Assigned workspaces'}).getByRole('link',{name:'Guardian'}).click();
  await expect(page.locator('.hh-profile').getByRole('heading',{name:'Guardian',exact:true})).toBeVisible();
  await expect(page.locator('.hh-profile').getByRole('heading',{name:'Foundation',exact:true})).toHaveCount(0);
});

test('QA payment workspace is private and has actionable empty state',async({page,browser})=>{
  await page.goto('/dashboard/super-admin/payments');
  await expect(page).toHaveURL('/login');
  for(const [user,route] of [['superadmin','super-admin'],['admin','admin'],['student','student'],['tutor','tutor'],['guardian','guardian']]){
    const p=await browser.newPage({viewport:{width:390,height:844}});
    await login(p,user);
    await expect(p).toHaveURL('/dashboard/'+route);
    if(['super-admin','admin','student'].includes(route)){
      await p.getByRole('link',{name:'Payments & invoices'}).click();
      await expect(p).toHaveURL('/dashboard/'+route+'/payments');
      await expect(p.getByText('No invoices yet.')).toBeVisible();
      await expect(p.getByText(/Do not transfer real money/)).toBeVisible();
      expect(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
      if(route==='super-admin') {
        await expect(p.getByRole('heading',{name:'Configure QA QR'})).toBeVisible();
        if(process.env.HH_CAPTURE_QA) await p.screenshot({path:'/tmp/hh-qa-payments.png',fullPage:true});
      } else await expect(p.getByRole('heading',{name:'Configure QA QR'})).toHaveCount(0);
    }else expect((await p.goto('/dashboard/'+route+'/payments'))?.status()).toBe(404);
    if(route!=='super-admin')expect((await p.goto('/dashboard/super-admin/payments'))?.status()).toBe(404);
    await p.close();
  }
});

test('Batch 9C-A Super Admin edits a draft, schedules and moves a future session, places a learner and cancels',async({page,request,browser})=>{
  await request.post('http://127.0.0.1:54329/qa/seed-placements');
  await login(page,'superadmin');await expect(page).toHaveURL('/dashboard/super-admin');
  const tomorrow=new Date(Date.now()+86400000*3+8*3600000).toISOString().slice(0,10);
  const later=new Date(Date.now()+86400000*4+8*3600000).toISOString().slice(0,10);
  await page.goto('/dashboard/super-admin/classes?view=week&date='+tomorrow+'&day='+tomorrow);
  const card=page.locator('.learning-list > section').filter({has:page.getByRole('heading',{name:'Breaking Barriers — Class A',exact:true})});
  await card.getByRole('link',{name:'EDIT CLASS'}).click();
  let edit=page.locator('#edit-class');
  await edit.getByLabel('Class title').fill('QA Class A edited');
  await edit.getByLabel('Preferred timing').fill('Saturday afternoon');
  await edit.getByLabel('Reason for change').fill('QA adjustment');
  await edit.getByRole('button',{name:'SAVE CLASS'}).click();
  await expect(page.getByRole('status')).toHaveText('Class updated.');
  await page.locator('#day-agenda').getByRole('link',{name:'ADD SESSION ON THIS DATE'}).click();
  const schedule=page.locator('#schedule-session');
  await schedule.getByRole('combobox',{name:'Class',exact:true}).selectOption({label:'QA Class A edited'});
  await schedule.getByLabel('Session title').fill('QA new lesson');
  await schedule.getByLabel('Start (MYT)').fill(tomorrow+'T13:00');
  await schedule.getByLabel('End (MYT)').fill(tomorrow+'T14:00');
  await schedule.getByRole('button',{name:'SCHEDULE SESSION'}).click();
  await expect(page.getByRole('status')).toHaveText('Session scheduled.');
  await page.locator('#day-agenda').getByRole('link',{name:'EDIT SESSION'}).click();
  edit=page.locator('#edit-session');
  await edit.getByLabel('Session title').fill('QA revised lesson');
  await edit.getByLabel('Start (MYT)').fill(later+'T15:00');
  await edit.getByLabel('End (MYT)').fill(later+'T16:00');
  await edit.getByLabel('Reason for reschedule').fill('QA moved');
  await edit.getByRole('button',{name:'SAVE SESSION'}).click();
  await expect(page.getByRole('status')).toHaveText('Session updated.');
  await expect(page.locator('#day-agenda')).toContainText('QA revised lesson');
  const roster=page.locator('#class-roster details').filter({has:page.locator('summary strong').filter({hasText:/^QA Class A edited$/})});
  await roster.getByLabel('Add approved student').selectOption(await roster.getByLabel('Add approved student').locator('option').filter({hasText:'QA onboard'}).getAttribute('value')??'');
  await roster.getByRole('button',{name:'ADD TO GROUP'}).click();
  await expect(page.getByRole('status')).toContainText('Student group saved');
  await expect(roster.getByText('QA onboard',{exact:true})).toBeVisible();
  await roster.getByLabel('Move to group').selectOption({label:'Breaking Barriers — Class B'});
  await roster.getByRole('button',{name:'SAVE GROUP'}).click();
  await expect(page.getByRole('status')).toContainText('Student group saved');
  await expect(page.locator('#class-roster details').filter({has:page.locator('summary strong').filter({hasText:/^Breaking Barriers — Class B$/})}).locator('li strong').filter({hasText:'QA onboard'})).toBeVisible();
  await page.locator('.learning-list').getByRole('link',{name:'EDIT SESSION'}).first().click();
  await page.locator('#edit-session summary').click();
  await page.getByLabel('Cancellation reason').fill('QA cancelled');
  await page.getByRole('button',{name:'CONFIRM CANCELLATION'}).click();
  await expect(page.getByRole('status')).toHaveText('Session cancelled. History retained.');
  await expect(page.locator('.learning-list')).toContainText('QA revised lesson · CANCELLED');
  await expect(page.locator('#day-agenda')).not.toContainText('QA revised lesson');
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  const other=await browser.newPage();await login(other,'tutor');await expect(other).toHaveURL('/dashboard/tutor');
  await other.goto('/dashboard/tutor/classes');
  await expect(other.getByRole('link',{name:'EDIT CLASS'})).toHaveCount(0);
  await expect(other.locator('#class-roster')).toHaveCount(0);
  await other.close();
});


test('Batch 9C-B verified membership history displays paid term and class link',async({page,request,browser})=>{
  await request.post('http://127.0.0.1:54329/qa/seed-membership');
  await page.setViewportSize({width:390,height:844});
  await login(page,'student');await expect(page).toHaveURL('/dashboard/student');
  await page.goto('/dashboard/student/payments');
  await expect(page.getByText('QA MEMBERSHIP / ACTIVE')).toBeVisible();
  await expect(page.getByText(/Billing period:/)).toBeVisible();
  await expect(page.getByText(/Verified activation:/)).toBeVisible();
  await expect(page.getByRole('link',{name:'View my classes'})).toHaveAttribute('href','/dashboard/student/classes');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
  if(process.env.HH_CAPTURE_QA) await page.screenshot({path:'/tmp/hh-qa-membership.png',fullPage:true});
  const other=await browser.newPage();await login(other,'otherlearner');await expect(other).toHaveURL('/dashboard/student');await other.goto('/dashboard/student/payments');
  await expect(other.getByText('No invoices yet.')).toBeVisible();await other.close();
  const multi=await browser.newPage();await login(multi,'billingmulti');await expect(multi).toHaveURL('/dashboard/admin');await multi.goto('/dashboard/student/payments');
  await expect(multi.getByText('No invoices yet.')).toBeVisible();
  await multi.goto('/dashboard/admin/payments');await expect(multi.getByText('QA MEMBERSHIP / ACTIVE')).toBeVisible();await multi.close();
});

test('Batch 9C-C reconciliation preview is locked and tutor denied',async({page,browser})=>{
 await page.setViewportSize({width:390,height:844});
 await login(page,'superadmin');await expect(page).toHaveURL('/dashboard/super-admin');
 await page.getByRole('link',{name:'Recorded payments'}).click();
 await expect(page.getByRole('heading',{name:'Reconciliation locked.'})).toBeVisible();
 await expect(page.getByRole('button',{name:'RECORD VERIFIED PAYMENT'})).toBeDisabled();
 await expect(page.getByLabel('Bank transaction reference')).toBeDisabled();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 const student=await browser.newPage();await login(student,'student');await expect(student).toHaveURL('/dashboard/student');
 await student.goto('/dashboard/student/reconciliation');await expect(student.getByRole('heading',{name:'Your recorded payments.'})).toBeVisible();
 await expect(student.getByRole('button',{name:'RECORD VERIFIED PAYMENT'})).toHaveCount(0);await student.close();
 const tutor=await browser.newPage();await login(tutor,'tutor');await expect(tutor).toHaveURL('/dashboard/tutor');
 expect((await tutor.goto('/dashboard/tutor/reconciliation'))?.status()).toBe(404);await tutor.close();
});

test('Batch 10 learning syllabus, completion and guardian link/revoke across roles',async({page,request,browser})=>{
 test.setTimeout(90000);
 const seed=await request.post('http://127.0.0.1:54329/qa/seed-tracking');const {classId}=await seed.json();
 await page.setViewportSize({width:390,height:844});
 await login(page,'superadmin');await expect(page).toHaveURL('/dashboard/super-admin');
 await page.goto('/dashboard/super-admin/learning?class='+classId);
 const create=page.locator('section').filter({has:page.getByRole('heading',{name:'Create syllabus module'})});
 await create.getByLabel('Module title').fill('QA introduction');await create.getByLabel('Module order').fill('1');
 await create.getByLabel('Learning objectives').fill('Safe QA objectives');await create.getByLabel('Lesson notes and practice instructions').fill('Practice in the controlled environment.');
 await create.getByLabel('Publish to eligible learners').check();
 await create.getByRole('button',{name:'CREATE MODULE'}).click();
 await expect(page.getByRole('status')).toHaveText('Changes saved.');await expect(page.getByRole('heading',{name:'QA introduction'})).toBeVisible();
 const moduleCardAdmin=page.locator('article').filter({has:page.getByRole('heading',{name:'QA introduction'})});
 await moduleCardAdmin.getByText('Upload resource',{exact:true}).click();
 await moduleCardAdmin.getByLabel('Resource title').fill('QA handout');
 await moduleCardAdmin.getByLabel('PDF file (up to 3 MiB)').setInputFiles({name:'fixture.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n%%EOF')});
 await moduleCardAdmin.getByRole('button',{name:'UPLOAD PDF'}).click();
 await expect(page.getByRole('status')).toHaveText('Changes saved.');await expect(moduleCardAdmin.getByText('QA handout · READY')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 const tutor=await browser.newPage();await login(tutor,'tracktutor');await expect(tutor).toHaveURL('/dashboard/tutor');
 await tutor.goto('/dashboard/tutor/learning?class='+classId);
 const moduleCard=tutor.locator('article').filter({has:tutor.getByRole('heading',{name:'QA introduction'})});
 await moduleCard.getByText('Mark learner completion',{exact:true}).click();await moduleCard.locator('select[name=completed]').selectOption('yes');await moduleCard.getByRole('button',{name:'SAVE COMPLETION'}).click();
 await expect(tutor.getByRole('status')).toHaveText('Changes saved.');await tutor.close();
 const student=await browser.newPage();await login(student,'tracklearner');await expect(student).toHaveURL('/dashboard/student');await student.goto('/dashboard/student/learning?class='+classId);
 await expect(student.getByRole('heading',{name:'QA introduction'})).toBeVisible();await expect(student.getByText('MODULE 1 / PUBLISHED / COMPLETED',{exact:true})).toBeVisible();await expect(student.getByRole('button',{name:'CREATE MODULE'})).toHaveCount(0);await expect(student.getByText('QA handout · READY')).toBeVisible();await student.close();
 const other=await browser.newPage();await login(other,'tutor2');await expect(other).toHaveURL('/dashboard/tutor');expect((await other.goto('/dashboard/tutor/learning?class='+classId))?.status()).toBe(404);await other.close();
 await page.goto('/dashboard/super-admin/learning?view=guardians');await page.getByLabel('Guardian account email').fill('guardian@example.test');await page.getByLabel('Approved learner account email').fill('tracklearner@example.test');await page.getByLabel('I verified guardian authority and consent outside this system.').check();
 await page.getByRole('button',{name:'LINK VERIFIED GUARDIAN'}).click();await expect(page.getByRole('status')).toHaveText('Changes saved.');
 const guardian=await browser.newPage();await login(guardian,'guardian');await expect(guardian).toHaveURL('/dashboard/guardian');await guardian.goto('/dashboard/guardian/learning');await expect(guardian.getByRole('heading',{name:'QA tracklearner'})).toBeVisible();await expect(guardian.getByText('Completed modules: 1')).toBeVisible();
 await page.goto('/dashboard/super-admin/learning?view=guardians');await page.getByLabel('Revoke this relationship and access').check();await page.getByRole('button',{name:'REVOKE LINK'}).click();await expect(page.getByRole('status')).toHaveText('Changes saved.');
 await guardian.reload();await expect(guardian.getByRole('heading',{name:'No linked learners.'})).toBeVisible();await guardian.close();
});

test('Batch 11 Cyber Lab creation, learner evidence and tutor review',async({page,request,browser})=>{
 test.setTimeout(90000);
 const {classId}=await (await request.post('http://127.0.0.1:54329/qa/seed-tracking')).json();
 await page.setViewportSize({width:390,height:844});
 await login(page,'superadmin');await expect(page).toHaveURL('/dashboard/super-admin');
 await page.goto('/dashboard/super-admin/labs?class='+classId);
 await expect(page.getByText('Interactive runtime unavailable')).toBeVisible();
 await page.getByLabel('Lab title').fill('Fictional log analysis');await page.getByLabel('Lab type').selectOption('CHALLENGE');await page.getByLabel('Exercise instructions and permitted synthetic scope').fill('Review only a supplied fictional log.');await page.getByLabel('Publish for eligible learners').check();
 await page.getByRole('button',{name:'CREATE LAB'}).click();await expect(page.getByRole('status')).toHaveText('Lab saved.');
 await expect(page.getByRole('heading',{name:'Fictional log analysis',exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 const student=await browser.newPage();await login(student,'tracklearner');await expect(student).toHaveURL('/dashboard/student');await student.goto('/dashboard/student/labs?class='+classId);
 await student.getByRole('button',{name:'START / RESUME ATTEMPT'}).click();await expect(student.getByRole('status')).toContainText('Attempt ready');
 await student.getByLabel('Exercise evidence (text only)').fill('Fictional login log indicates repeated failures.');await student.getByRole('button',{name:'SUBMIT EVIDENCE'}).click();await expect(student.getByRole('status')).toContainText('Evidence submitted');
 const tutor=await browser.newPage();await login(tutor,'tracktutor');await expect(tutor).toHaveURL('/dashboard/tutor');await tutor.goto('/dashboard/tutor/labs?class='+classId);
 await tutor.getByLabel('Tutor feedback').fill('Verified synthetic evidence.');await tutor.getByRole('button',{name:'RECORD REVIEW'}).click();await expect(tutor.getByRole('status')).toHaveText('Review recorded.');
 await student.reload();await expect(student.getByText('COMPLETED — Verified synthetic evidence.').first()).toBeVisible();
 const other=await browser.newPage();await login(other,'tutor2');await expect(other).toHaveURL('/dashboard/tutor');expect((await other.goto('/dashboard/tutor/labs?class='+classId))?.status()).toBe(404);
 const guardian=await browser.newPage();await login(guardian,'guardian');await expect(guardian).toHaveURL('/dashboard/guardian');expect((await guardian.goto('/dashboard/guardian/labs'))?.status()).toBe(404);
 await student.close();await tutor.close();await other.close();await guardian.close();
});

test('Batch 12 assessment draft, practical submission and tutor review UI',async({page,request,browser})=>{
 test.setTimeout(90000);
 const {classId}=await (await request.post('http://127.0.0.1:54329/qa/seed-tracking')).json();
 await page.setViewportSize({width:390,height:844});
 await login(page,'superadmin');await expect(page).toHaveURL('/dashboard/super-admin');
 await page.goto('/dashboard/super-admin/assessments?class='+classId);
 await page.getByLabel('Title',{exact:true}).fill('Synthetic assessment');await page.getByLabel('Instructions').fill('Review fictional evidence');await page.getByRole('button',{name:'CREATE DRAFT'}).click();
 await expect(page.getByRole('status')).toHaveText('Saved.');
 await page.getByRole('button',{name:'PUBLISH',exact:true}).click();await expect(page.getByRole('status')).toHaveText('Saved.');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 const student=await browser.newPage();await login(student,'tracklearner');await expect(student).toHaveURL('/dashboard/student');await student.goto('/dashboard/student/assessments?class='+classId);
 await student.getByLabel('Practical evidence (synthetic data only)').fill('Fictional evidence report');await student.getByRole('button',{name:'SUBMIT ATTEMPT'}).click();await expect(student.getByRole('status')).toHaveText('Submission recorded.');
 const tutor=await browser.newPage();await login(tutor,'tracktutor');await expect(tutor).toHaveURL('/dashboard/tutor');await tutor.goto('/dashboard/tutor/assessments?class='+classId);
 await tutor.getByLabel('Tutor score (0–100)').fill('85');await tutor.getByLabel('Feedback').fill('Verified');await tutor.getByRole('button',{name:'RECORD REVIEW'}).click();await expect(tutor.getByRole('status')).toHaveText('Saved.');
 await student.reload();await expect(student.getByText('85% · PASS')).toBeVisible();
 const other=await browser.newPage();await login(other,'tutor2');await expect(other).toHaveURL('/dashboard/tutor');expect((await other.goto('/dashboard/tutor/assessments?class='+classId))?.status()).toBe(404);
 await student.close();await tutor.close();await other.close();
});

test('Batch 13 event draft, challenge publish, registration and isolation',async({page,request,browser})=>{
 test.setTimeout(90000);
 await request.post('http://127.0.0.1:54329/qa/seed-tracking');
 await page.setViewportSize({width:390,height:844});
 await login(page,'superadmin');await expect(page).toHaveURL('/dashboard/super-admin');
 await page.goto('/dashboard/super-admin/events');
 await page.getByLabel('Event title').fill('QA CTF event');await page.getByLabel('Description').fill('Synthetic CTF practice');
 const local=(days:number)=>new Date(Date.now()+days*86400000+28800000).toISOString().slice(0,16);
 await page.getByLabel('Starts (Malaysia time)').fill(local(2));await page.getByLabel('Ends (Malaysia time)').fill(local(3));await page.getByLabel('Registration closes (Malaysia time)').fill(local(1));
 await page.getByRole('button',{name:'CREATE EVENT'}).click();await expect(page.getByRole('status')).toHaveText('Changes saved.');
 await page.getByLabel('Challenge title').fill('Fictional log');await page.getByLabel('Instructions and permitted scope').fill('Use only fictional evidence.');await page.getByLabel('Private flag (8–256 characters)').fill('HH{fixture_only}');await page.getByRole('button',{name:'CREATE CHALLENGE'}).click();await expect(page.getByRole('heading',{name:'Fictional log'})).toBeVisible();
 await page.getByRole('button',{name:'PUBLISH EVENT'}).click();await expect(page.getByRole('status')).toHaveText('Changes saved.');
 const eid=new URL(page.url()).searchParams.get('event');expect(eid).toBeTruthy();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 const learner=await browser.newPage();await login(learner,'tracklearner');await expect(learner).toHaveURL('/dashboard/student');await learner.goto('/dashboard/student/events?event='+eid);
 await learner.getByLabel('Competition alias').fill('QA learner');await learner.getByRole('button',{name:'REGISTER',exact:true}).click();await expect(learner.getByRole('status')).toHaveText('Registration confirmed.');
 await expect(learner.getByText('QA learner — 0 points',{exact:false})).toBeVisible();await expect(learner.getByRole('button',{name:'SUBMIT FLAG'})).toHaveCount(0);
 const other=await browser.newPage();await login(other,'tutor2');await expect(other).toHaveURL('/dashboard/tutor');expect((await other.goto('/dashboard/tutor/events?event='+eid))?.status()).toBe(404);
 await learner.close();await other.close();
});


test('Batch 14 inbox, filtered reporting, protected CSV and mobile layout',async({page,browser})=>{
 test.setTimeout(90000);
 await page.setViewportSize({width:390,height:844});
 await login(page,'superadmin');await expect(page).toHaveURL('/dashboard/super-admin');
 await page.goto('/dashboard/super-admin/reports');await expect(page.getByRole('heading',{name:'Business analytics.'})).toBeVisible();
 await expect(page.getByText(/RM\s*15\.00/,{exact:false}).first()).toBeVisible();
 await page.getByLabel('Report section').selectOption('revenue_by_product');await page.getByRole('button',{name:'APPLY FILTERS'}).click();await expect(page.getByRole('heading',{name:'=SUM(1,2)'})).toBeVisible();
 const url=await page.getByRole('link',{name:'EXPORT CSV'}).getAttribute('href');const csv=await page.request.get(url!);expect(csv.status()).toBe(200);expect(await csv.text()).toContain(`"'=SUM(1,2)"`);expect(await csv.text()).not.toContain('Assessment review required');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await page.goto('/dashboard/super-admin/notifications');await page.getByRole('button',{name:'RUN REMINDER SWEEP'}).click();await expect(page.getByRole('status')).toContainText('Reminder sweep completed');
 const learner=await browser.newPage();await login(learner,'tracklearner');await expect(learner).toHaveURL('/dashboard/student');await learner.goto('/dashboard/student/notifications');
 await learner.getByRole('button',{name:'MARK AS READ'}).click();await expect(learner.getByRole('status')).toHaveText('Marked as read.');
 await learner.getByRole('checkbox').uncheck();await learner.getByRole('button',{name:'SAVE PREFERENCES'}).click();await expect(learner.getByRole('checkbox')).not.toBeChecked();expect((await learner.goto('/dashboard/student/reports'))?.status()).toBe(404);expect((await learner.request.get('/dashboard/super-admin/reports/csv')).status()).toBe(404);
 await learner.close();
});
