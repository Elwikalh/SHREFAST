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
 const form=page.getByRole('region',{name:'إضافة حساب مندوب'});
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
