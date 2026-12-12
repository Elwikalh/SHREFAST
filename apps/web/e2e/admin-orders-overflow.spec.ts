import { expect, test } from '@playwright/test';
const admin={id:'test-admin',ref:'AD-1',role:'admin',name:'حساب الاختبار',phone:'01000000001',zone:'المنصورة',governorate:'الدقهلية',address:'عنوان تجريبي',status:'active',phoneVerified:false};
for (const width of [390, 1440, 1920]) {
 test(`latest orders table is contained and scrollable with long addresses at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:900});
  await page.route('**/api/wasl/**',route=>{
   const orders=[{id:'SX-TEST-24',real:true,merchant:'مطعم اختبار',to:'المنطقة: المنصورة — الشارع: شارع اختبار طويل جدًا للتأكد من احتواء الجدول '.repeat(3),courier:'مندوب اختبار',fee:20,status:'delivered',time:'من ساعة',ts:Date.now()}];
   const dataOrders=new URL(route.request().url()).pathname.endsWith('/dispatch-queue') ? [] : orders;
   return route.fulfill({contentType:'application/json',body:JSON.stringify({ok:true,user:admin,account:admin,orders:dataOrders,entities:[],canWork:true,couriers:[],accounts:[],clients:[],invites:[],partnerships:[],stats:{merchants:0,companies:0,couriers:0,orders:0},settings:{courier:{enabled:false},merchant:{enabled:false},company:{enabled:false}}})});
  });
  await page.goto('/wasl');
  const card=page.locator('.card').filter({has:page.getByRole('heading',{name:'أحدث الطلبات',exact:true})});
  await expect(card.getByText('SX-TEST-24')).toBeVisible();
  const container=card.locator(':scope > .bd');
  const metrics=await container.evaluate(el=>({overflow:getComputedStyle(el).overflowX,clientWidth:el.clientWidth,scrollWidth:el.scrollWidth,left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right,parentLeft:el.parentElement!.getBoundingClientRect().left,parentRight:el.parentElement!.getBoundingClientRect().right}));
  expect(['auto','scroll']).toContain(metrics.overflow);
  expect(metrics.left).toBeGreaterThanOrEqual(metrics.parentLeft-1);
  expect(metrics.right).toBeLessThanOrEqual(metrics.parentRight+1);
  if (metrics.scrollWidth > metrics.clientWidth + 1) {
   await container.evaluate(el=>{ el.scrollLeft = -el.scrollWidth; });
   expect(Math.abs(await container.evaluate(el=>el.scrollLeft))).toBeGreaterThan(0);
  }
  await expect(card.getByText('المنطقة: المنصورة',{exact:false})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 });
}
