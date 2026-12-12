import { expect, test } from '@playwright/test';

const user={id:'admin-test',ref:'admin-test',role:'admin',name:'مدير الاختبار',phone:'01000000099',zone:'المنصورة',governorate:'الدقهلية',address:'',status:'active',phoneVerified:false};
const base={ok:true,user,account:user,canWork:true,entities:[],orders:[],couriers:[],clients:[],invites:[],partnerships:[],stats:{merchants:0,companies:0,couriers:0,orders:0},settings:{courier:{enabled:false},merchant:{enabled:false},company:{enabled:false}}};

test('couriers page lists real accounts and creates an active courier without review', async ({page}) => {
 let submitted:Record<string,unknown>|undefined;
 let accounts=[{ref:'CRX-existing',name:'مندوب موجود',phone:'01000000002',zone:'المنصورة',governorate:'الدقهلية',vehicle:'moto',status:'active'}];
 await page.route('**/api/wasl/**',route=>{
  const req=route.request(); const path=new URL(req.url()).pathname;
  if(path==='/api/wasl/admin/couriers' && req.method()==='POST'){
   submitted=req.postDataJSON();
   accounts=[{ref:'CRX-new',name:String(submitted!.name),phone:String(submitted!.phone),zone:String(submitted!.zone),governorate:'الدقهلية',vehicle:'moto',status:'active'},...accounts];
   return route.fulfill({status:201,contentType:'application/json',body:JSON.stringify({ok:true,ref:'CRX-new',pendingApproval:false})});
  }
  return route.fulfill({contentType:'application/json',body:JSON.stringify({...base,accounts})});
 });
 await page.goto('/wasl');
 await page.locator('aside.side').getByRole('button',{name:'المناديب',exact:true}).click();
 const directory=page.getByRole('region',{name:'حسابات المناديب'});
 await expect(directory.getByText('مندوب موجود')).toBeVisible();
 await expect(directory.getByText('01000000002')).toBeVisible();
 await expect(directory.getByText('4.7',{exact:true})).toHaveCount(0);
 await directory.getByRole('button',{name:'+ إضافة مندوب'}).click();
 const dialog=page.getByRole('dialog',{name:'إضافة حساب مندوب'});
 const form=dialog.getByRole('region',{name:'إضافة حساب مندوب'});
 await expect(form.getByRole('checkbox')).toHaveCount(0);
 await form.getByLabel('الاسم الكامل').fill('مندوب جديد');
 await form.getByLabel('رقم الموبايل').fill('01000000003');
 await form.getByLabel('المنطقة').fill('المنصورة');
 await form.getByLabel('كلمة مرور الحساب').fill('test-password-very-long');
 await form.getByRole('button',{name:'إضافة وتفعيل'}).click();
 await expect(form.getByRole('status')).toContainText('تمت إضافة المندوب وتفعيل حسابه');
 expect(submitted).toMatchObject({phone:'01000000003',activateAfterReview:true});
 await expect(form.getByLabel('كلمة مرور الحساب')).toHaveValue('');
 await dialog.getByRole('button',{name:'إغلاق'}).click();
 await expect(directory.getByText('مندوب جديد')).toBeVisible();
 await expect(directory.getByText('01000000003')).toBeVisible();
 await page.locator('aside.side').getByRole('button',{name:'نظرة عامة',exact:true}).click();
 await expect(directory).toHaveCount(0);
 await page.locator('aside.side').getByRole('button',{name:'المناديب',exact:true}).click();
 await expect(page.getByRole('region',{name:'حسابات المناديب'}).getByText('مندوب جديد')).toBeVisible();
});

test('existing pending account can be activated without a review step', async ({page}) => {
 let active=false; let submitted:Record<string,unknown>|undefined;
 const account={ref:'CRX-test',name:'مندوب قديم',phone:'01000000004',zone:'المنصورة',governorate:'الدقهلية',vehicle:'moto',status:'pending'};
 await page.route('**/api/wasl/**',route=>{
  const req=route.request();
  if(new URL(req.url()).pathname==='/api/wasl/admin/control'&&req.method()==='POST') {submitted=req.postDataJSON();active=true;return route.fulfill({contentType:'application/json',body:JSON.stringify({ok:true})});}
  return route.fulfill({contentType:'application/json',body:JSON.stringify({...base,accounts:[{...account,status:active?'active':'pending'}]})});
 });
 await page.goto('/wasl'); await page.locator('aside.side').getByRole('button',{name:'المناديب',exact:true}).click();
 const directory=page.getByRole('region',{name:'حسابات المناديب'});
 await expect(directory.getByText('غير مفعّل')).toBeVisible();
 await directory.getByRole('button',{name:'تفعيل حساب مندوب قديم'}).click();
 expect(submitted).toMatchObject({ref:'CRX-test',action:'activate'});
 await expect(directory.getByText('مفعّل',{exact:true})).toBeVisible();
 await expect(directory.getByRole('status')).toContainText('تم تفعيل مندوب قديم');
});

test('list errors are shown instead of reporting no accounts', async ({page}) => {
 await page.route('**/api/wasl/**',route=>{
  if(new URL(route.request().url()).pathname==='/api/wasl/admin/control')return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({ok:false})});
  return route.fulfill({contentType:'application/json',body:JSON.stringify({...base,accounts:[]})});
 });
 await page.goto('/wasl'); await page.locator('aside.side').getByRole('button',{name:'المناديب',exact:true}).click();
 const directory=page.getByRole('region',{name:'حسابات المناديب'});
 await expect(directory.getByRole('alert')).toContainText('تعذر تحميل المناديب');
 await expect(directory.getByText('لسه مفيش حسابات مناديب.',{exact:false})).toHaveCount(0);
});

test('top add form activates immediately too', async ({page}) => {
 let submitted:Record<string,unknown>|undefined;
 await page.route('**/api/wasl/**',route=>{
  if(new URL(route.request().url()).pathname==='/api/wasl/admin/couriers') {submitted=route.request().postDataJSON();return route.fulfill({status:201,contentType:'application/json',body:JSON.stringify({ok:true,pendingApproval:false})});}
  return route.fulfill({contentType:'application/json',body:JSON.stringify({...base,accounts:[]})});
 });
 await page.goto('/wasl');
 await page.locator('summary').filter({hasText:'إضافة مندوب'}).click();
 const form=page.locator('details').getByRole('region',{name:'إضافة حساب مندوب'});
 await form.getByLabel('الاسم الكامل').fill('مندوب اختبار'); await form.getByLabel('رقم الموبايل').fill('01000000003');
 await form.getByLabel('المنطقة').fill('المنصورة'); await form.getByLabel('كلمة مرور الحساب').fill('test-password-very-long');
 await form.getByRole('button',{name:'إضافة وتفعيل'}).click();
 await expect(form.getByRole('status')).toContainText('تمت إضافة المندوب وتفعيل حسابه');
 expect(submitted).toMatchObject({activateAfterReview:true});
});


test('suspend requires confirmation and suspended account can be reactivated', async ({page}) => {
 const account={ref:'CRX-stop',name:'مندوب تجربة',phone:'01000000007',zone:'المنصورة',governorate:'الدقهلية',vehicle:'moto',status:'active'};
 let status='active'; const actions:string[]=[];
 await page.route('**/api/wasl/**',route=>{
  const req=route.request();
  if(new URL(req.url()).pathname==='/api/wasl/admin/control' && req.method()==='POST'){
   const body=req.postDataJSON(); actions.push(body.action); status=body.action==='suspend'?'suspended':'active';
   return route.fulfill({contentType:'application/json',body:JSON.stringify({ok:true,account:{...account,status}})});
  }
  return route.fulfill({contentType:'application/json',body:JSON.stringify({...base,accounts:[{...account,status}]})});
 });
 await page.goto('/wasl'); await page.locator('aside.side').getByRole('button',{name:'المناديب',exact:true}).click();
 const directory=page.getByRole('region',{name:'حسابات المناديب'});
 const row=directory.locator('article').filter({hasText:'مندوب تجربة'});
 page.once('dialog',dialog=>dialog.dismiss());
 await row.getByRole('button',{name:'إيقاف حساب مندوب تجربة'}).click();
 expect(actions).toEqual([]); await expect(row.getByText('مفعّل',{exact:true})).toBeVisible();
 page.once('dialog',dialog=>dialog.accept());
 await row.getByRole('button',{name:'إيقاف حساب مندوب تجربة'}).click();
 await expect(row.getByText('موقوف',{exact:true})).toBeVisible();
 await expect(directory.getByRole('status')).toContainText('تم إيقاف حساب مندوب تجربة');
 await row.getByRole('button',{name:'إعادة تفعيل حساب مندوب تجربة'}).click();
 await expect(row.getByText('مفعّل',{exact:true})).toBeVisible();
 expect(actions).toEqual(['suspend','activate']);
});

test('a failed suspension does not claim success or change the account status', async ({page}) => {
 const account={ref:'CRX-fail',name:'مندوب اختبار',phone:'01000000008',zone:'المنصورة',governorate:'الدقهلية',vehicle:'moto',status:'active'};
 await page.route('**/api/wasl/**',route=>{
  if(new URL(route.request().url()).pathname==='/api/wasl/admin/control' && route.request().method()==='POST')return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({ok:false})});
  return route.fulfill({contentType:'application/json',body:JSON.stringify({...base,accounts:[account]})});
 });
 await page.goto('/wasl'); await page.locator('aside.side').getByRole('button',{name:'المناديب',exact:true}).click();
 const directory=page.getByRole('region',{name:'حسابات المناديب'}); const row=directory.locator('article').filter({hasText:'مندوب اختبار'});
 page.once('dialog',dialog=>dialog.accept());
 await row.getByRole('button',{name:'إيقاف حساب مندوب اختبار'}).click();
 await expect(directory.getByRole('status')).toContainText('تعذر تأكيد تغيير الحالة');
 await expect(row.getByText('مفعّل',{exact:true})).toBeVisible();
});

test('administrator can open courier details without exposing a password', async ({page}) => {
 const account={ref:'CRX-detail',name:'مندوب بيانات',phone:'01000000006',zone:'المنصورة',governorate:'الدقهلية',vehicle:'moto',status:'active',address:'عنوان الاختبار',nationalId:'12345678901234',createdAt:'2026-12-10T00:00:00.000Z',subActive:false,subUntil:null};
 await page.route('**/api/wasl/**',route=>{
  if(new URL(route.request().url()).pathname==='/api/wasl/admin/couriers/details')return route.fulfill({contentType:'application/json',body:JSON.stringify({ok:true,account})});
  return route.fulfill({contentType:'application/json',body:JSON.stringify({...base,accounts:[account]})});
 });
 await page.goto('/wasl'); await page.locator('aside.side').getByRole('button',{name:'المناديب',exact:true}).click();
 await page.getByRole('button',{name:'عرض بيانات مندوب بيانات'}).click();
 const dialog=page.getByRole('dialog',{name:'بيانات مندوب بيانات'});
 await expect(dialog.getByText('عنوان الاختبار')).toBeVisible();
 await expect(dialog.getByText('12345678901234')).toBeVisible();
 await expect(dialog.getByText('لا يمكن عرض كلمة المرور الحالية',{exact:false})).toBeVisible();
 await dialog.getByRole('button',{name:'إغلاق'}).click(); await expect(dialog).toHaveCount(0);
});
