import { expect, test } from '@playwright/test';

test('admin can create a reviewed courier for immediate login', async ({page}) => {
 const user={id:'admin-test',ref:'admin-test',role:'admin',name:'مدير الاختبار',phone:'01000000099',zone:'المنصورة',governorate:'الدقهلية',address:'',status:'active',phoneVerified:false};
 let submitted: Record<string, unknown> | undefined;
 await page.route('**/api/wasl/**', route => {
  const request=route.request();
  if (new URL(request.url()).pathname === '/api/wasl/admin/couriers' && request.method() === 'POST') {
   submitted=request.postDataJSON();
   return route.fulfill({status:201,contentType:'application/json',body:JSON.stringify({ok:true,ref:'CRX-test',pendingApproval:false})});
  }
  const body={ok:true,user,account:user,canWork:true,entities:[],orders:[],accounts:[],couriers:[],clients:[],invites:[],partnerships:[],stats:{merchants:0,companies:0,couriers:0,orders:0},settings:{courier:{enabled:false},merchant:{enabled:false},company:{enabled:false}},policy:{subscriptionExempt:false,subscriptionRequired:false,effectiveMonthlyFeeEGP:0}};
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
 });
 await page.goto('/wasl');
 await page.getByText('إضافة ومراجعة المناديب',{exact:true}).click();
 const management=page.locator('details').filter({has:page.getByText('إضافة ومراجعة المناديب',{exact:true})});
 await expect(management).toHaveCSS('display','block');
 const form=management.getByRole('region',{name:'إضافة حساب مندوب'});
 await expect(form.getByLabel('رقم الموبايل')).toHaveCSS('border-top-width','1px');
 await form.getByLabel('الاسم الكامل').fill('مندوب اختبار');
 await form.getByLabel('رقم الموبايل').fill('01000000003');
 await form.getByLabel('المنطقة').fill('المنصورة');
 await form.getByLabel('كلمة مرور الحساب').fill('test-password-very-long');
 const review=form.getByRole('checkbox',{name:'راجعت هوية المندوب ومستنداته وأريد تفعيل الحساب فورًا'});
 await expect(review).not.toBeChecked();
 await expect(form.getByRole('button',{name:'إضافة للمراجعة'})).toBeVisible();
 await review.check();
 await form.getByRole('button',{name:'إضافة وتفعيل'}).click();
 await expect(form.getByRole('status')).toContainText('تمت إضافة المندوب وتفعيل حسابه');
 expect(submitted).toMatchObject({phone:'01000000003',activateAfterReview:true});
 await expect(review).not.toBeChecked();
 await expect(form.getByLabel('كلمة مرور الحساب')).toHaveValue('');
});

test('couriers page button opens the real creation form and submits', async ({page}) => {
 const user={id:'admin-test',ref:'admin-test',role:'admin',name:'مدير الاختبار',phone:'01000000099',zone:'المنصورة',governorate:'الدقهلية',address:'',status:'active',phoneVerified:false};
 let submitted: Record<string, unknown> | undefined;
 await page.route('**/api/wasl/**', route => {
  const request=route.request();
  if (new URL(request.url()).pathname === '/api/wasl/admin/couriers' && request.method() === 'POST') {
   submitted=request.postDataJSON();
   return route.fulfill({status:201,contentType:'application/json',body:JSON.stringify({ok:true,ref:'CRX-test',pendingApproval:false})});
  }
  const body={ok:true,user,account:user,canWork:true,entities:[],orders:[],accounts:[],couriers:[],clients:[],invites:[],partnerships:[],stats:{merchants:0,companies:0,couriers:0,orders:0},settings:{courier:{enabled:false},merchant:{enabled:false},company:{enabled:false}},policy:{subscriptionExempt:false,subscriptionRequired:false,effectiveMonthlyFeeEGP:0}};
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
 });
 await page.goto('/wasl');
 await page.locator('aside.side').getByRole('button',{name:'المناديب',exact:true}).click();
 const button=page.getByRole('button',{name:'ترقية مندوب',exact:true});
 await button.click();
 const modal=page.getByRole('dialog',{name:'إضافة حساب مندوب'});
 await expect(modal).toBeVisible();
 const form=modal.getByRole('region',{name:'إضافة حساب مندوب'});
 await expect(form).toBeVisible();
 await expect(form.getByLabel('الاسم الكامل')).toHaveCSS('border-top-style', 'solid');
 await expect(form.getByLabel('الاسم الكامل')).toHaveCSS('border-top-width', '1px');
 await form.getByLabel('الاسم الكامل').fill('مندوب تجربة');
 await form.getByLabel('رقم الموبايل').fill('01000000003');
 await form.getByLabel('المنطقة').fill('المنصورة');
 await form.getByLabel('كلمة مرور الحساب').fill('test-password-very-long');
 await form.getByRole('checkbox',{name:'راجعت هوية المندوب ومستنداته وأريد تفعيل الحساب فورًا'}).check();
 await form.getByRole('button',{name:'إضافة وتفعيل'}).click();
 await expect(form.getByRole('status')).toContainText('تمت إضافة المندوب وتفعيل حسابه');
 expect(submitted).toMatchObject({phone:'01000000003',activateAfterReview:true});
 await modal.getByRole('button',{name:'إغلاق'}).click();
 await expect(modal).toHaveCount(0);
});

test('pending courier review still activates an account after layout changes', async ({page}) => {
 const user={id:'admin-test',ref:'admin-test',role:'admin',name:'مدير الاختبار',phone:'01000000099',zone:'المنصورة',governorate:'الدقهلية',address:'',status:'active',phoneVerified:false};
 const courier={ref:'CRX-test',name:'مندوب تجريبي',phone:'01000000003',zone:'المنصورة',status:'pending'};
 let active=false; let submitted:Record<string,unknown>|undefined;
 await page.route('**/api/wasl/**',route=>{
  const request=route.request();
  if(new URL(request.url()).pathname==='/api/wasl/admin/control' && request.method()==='POST') { submitted=request.postDataJSON(); active=true; return route.fulfill({contentType:'application/json',body:JSON.stringify({ok:true})}); }
  const body={ok:true,user,account:user,canWork:true,entities:[],orders:[],accounts:active?[]:[courier],couriers:[],clients:[],invites:[],partnerships:[],stats:{merchants:0,companies:0,couriers:0,orders:0},settings:{courier:{enabled:false},merchant:{enabled:false},company:{enabled:false}}};
  return route.fulfill({contentType:'application/json',body:JSON.stringify(body)});
 });
 await page.goto('/wasl');
 await page.getByText('إضافة ومراجعة المناديب',{exact:true}).click();
 const pending=page.getByRole('region',{name:'المناديب في انتظار المراجعة'});
 await expect(pending.getByText('مندوب تجريبي',{exact:false})).toBeVisible();
 page.once('dialog',dialog=>dialog.accept());
 await pending.getByRole('button',{name:'تفعيل بعد المراجعة'}).click();
 await expect(pending.getByRole('status')).toContainText('تم تفعيل حساب المندوب');
 expect(submitted).toMatchObject({ref:'CRX-test',action:'activate'});
 await expect(pending.getByText('لا يوجد مناديب قيد المراجعة حاليًا.')).toBeVisible();
});
