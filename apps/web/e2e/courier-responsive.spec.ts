import { expect, test, type Page } from '@playwright/test';
const courier = {id:'test-courier',ref:'CRX-1',role:'courier',name:'مندوب اختبار',phone:'01000000001',zone:'المنصورة',governorate:'الدقهلية',address:'',status:'active',phoneVerified:false};
const order = {id:'SX-TEST-100',real:true,courier:courier.name,status:'accepted',fee:20,merchant:'مطعم الاختبار',from:'عنوان اختبار شارع طويل TESTADDRESS000000000000000000000000000000',to:'عنوان تسليم طويل TESTDESTINATION000000000000000000000000000',custName:'عميل اختبار',cust:'01000000002',note:'[MAIN-261211-0001 / ORDER-TEST-0000000000000000000000000000000000000000]',pay:'كاش',total:150,ts:Date.now()};
async function mock(page:Page,status: string) {
 await page.route('**/api/wasl/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  let data:unknown={ok:true,user:courier,account:courier,canWork:true,entities:[],orders:[],couriers:[],invites:[],clients:[],partnerships:[],policy:{subscriptionExempt:false,subscriptionRequired:false,effectiveMonthlyFeeEGP:0},settings:{courier:{enabled:false},merchant:{enabled:false},company:{enabled:false}}};
  if(path.endsWith('/orders')) data={ok:true,orders:[{...order,status}]};
  if(path.endsWith('/freelance/settings')) data={ok:true,setting:{enabled:true,revision:1}};
  if(path.endsWith('/freelance/offers')) data={ok:true,available:true,busy:true,offers:[]};
  if(path.endsWith('/preparation')) data={ok:true,orders:[]};
  await route.fulfill({contentType:'application/json',body:JSON.stringify(data)});
 });
}
for(const width of [320,360,390,412]) for(const status of ['accepted','pickup']) test(`${status} order fits ${width}px without horizontal scrolling`,async({page})=>{
 await page.setViewportSize({width,height:800}); await mock(page,status);await page.goto('/wasl');
 await expect(page.getByText('رحلتك الحالية')).toBeVisible();
 const body=page.locator('.app-body');
 expect(await body.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 const card=page.locator('.bigcard').filter({has:page.getByText('رحلتك الحالية')});
 await expect(card.getByText(order.note)).toBeVisible();
 for (const address of [order.from,order.to]) {
   const element=card.getByText(address,{exact:true}); await expect(element).toHaveText(address);
   expect(await element.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
 }
 await expect(page.getByText('تحصيل نقدي — أنت مسؤول عن قيمة الأوردر')).toBeVisible();
 const action=status==='accepted' ? page.getByRole('button',{name:'استلمت الأوردر من المطعم'}) : card.getByRole('link',{name:'توجه'});await action.scrollIntoViewIfNeeded();await expect(action).toBeVisible();
 const box=await action.boundingBox();expect(box).not.toBeNull();expect(box!.x).toBeGreaterThanOrEqual(0);expect(box!.x+box!.width).toBeLessThanOrEqual(width+1);
});
