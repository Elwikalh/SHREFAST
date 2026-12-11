import { expect, test, type Page } from '@playwright/test';

async function mockPortal(page: Page, role: 'merchant' | 'company' | 'admin') {
 const user={id:'test-account',ref:'SX-test',role,name:'حساب الاختبار',phone:'01000000001',zone:'المنصورة',governorate:'الدقهلية',address:'عنوان اختبار',status:'active',phoneVerified:false};
 await page.route('**/api/wasl/**', route => {
  const body={ok:true,user,account:user,canWork:true,entities:[],orders:[],accounts:[],couriers:[],clients:[],invites:[],partnerships:[],stats:{merchants:0,companies:0,couriers:0,orders:0},setting:{enabled:false,revision:1},settings:{courier:{enabled:false},merchant:{enabled:false},company:{enabled:false}},policy:{subscriptionExempt:false,subscriptionRequired:false,effectiveMonthlyFeeEGP:0}};
  return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
 });
 await page.goto('/wasl');
 await expect(page.locator('aside.side')).toBeVisible();
}

test('merchant gets a clear network state and dispatch caveat',async({page})=>{
 await mockPortal(page,'merchant');
 const panel=page.getByRole('region',{name:'عروض شبكة المناديب'});
 await expect(panel.getByText('عروض الشبكة متوقفة')).toBeVisible();
 await expect(panel.getByRole('button',{name:'تفعيل عروض الشبكة'})).toBeVisible();
 await expect(panel.getByText('تنبيه: الإتاحة لا تعني الإسناد لأقرب مندوب تلقائيًا؛ يُؤكَّد الإسناد بعد قبول مندوب مؤهل.')).toBeVisible();
});

test('company receives demo warning, and selector fits the viewport',async({page})=>{
 await mockPortal(page,'company');
 await expect(page.locator('.portal-review-notice').first()).toContainText('بيانات توضيحية');
 const info=page.locator('.cobar').first();
 await expect(info).toBeVisible();
 const box=await info.locator('div').nth(1).boundingBox();
 expect(box).not.toBeNull(); expect(box!.width).toBeGreaterThan(100);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1)).toBe(true);
});

test('admin sees a data warning and both management tools',async({page})=>{
 await mockPortal(page,'admin');
 await expect(page.locator('.portal-review-notice').first()).toContainText('بيانات توضيحية');
 const tools=page.getByRole('navigation',{name:'أدوات إدارة المنصة'});
 await expect(tools.getByRole('link',{name:'إعدادات تسعيرة التوصيل'})).toBeVisible();
 await expect(tools.getByRole('link',{name:'سياسة الحبوب والفروع الموثقة'})).toBeVisible();
});
