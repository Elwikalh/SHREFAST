import {test,expect,type Page} from '@playwright/test';
const user={id:'test-account',ref:'SX-test',role:'merchant',name:'مطعم تجريبي',phone:'01000000001',zone:'المنصورة',governorate:'الدقهلية',address:'عنوان تجريبي',status:'active',phoneVerified:false};
async function setup(page:Page,fail:boolean){
 let writes=0;
 await page.route('**/api/wasl/**',async route=>{
  const request=route.request();
  if(request.url().includes('/orders')&&request.method()==='POST'){
   writes++; await new Promise(resolve=>setTimeout(resolve,500));
   if(fail){await route.abort('failed');return;}
   await route.fulfill({status:201,contentType:'application/json',body:JSON.stringify({ok:true,order:{id:'SX-123',fee:25,real:true,ts:Date.now(),status:'searching'}})});return;
  }
  await route.fulfill({contentType:'application/json',body:JSON.stringify({ok:true,user,account:user,canWork:true,entities:[{...user,type:'merchant'}],orders:[],settings:{courier:{enabled:false},merchant:{enabled:false},company:{enabled:false}},accounts:[],couriers:[],clients:[],invites:[],partnerships:[],setting:{enabled:false,revision:1},stats:{},policy:{}})});
 });
 await page.goto('/wasl#merchant?page=newreq');
 await page.getByPlaceholder('01xxxxxxxxx').fill('01012345678');
 await page.getByPlaceholder('الشارع، رقم العمارة، علامة مميزة…').fill('شارع اختبار بجانب الميدان');
 return ()=>writes;
}
test('a double click sends only one request and shows success',async({page})=>{
 const writes=await setup(page,false);
 await page.getByRole('button',{name:'إرسال طلب المندوب'}).dblclick({delay:50});
 await expect(page.getByText('تم حفظ الطلب بنجاح')).toBeVisible();
 expect(writes()).toBe(1);
});
test('an interrupted request warns the restaurant to check orders',async({page})=>{
 const writes=await setup(page,true);
 await page.getByRole('button',{name:'إرسال طلب المندوب'}).dblclick({delay:50});
 await expect(page.getByText('تعذر تأكيد الإرسال. راجع طلباتك قبل إنشاء طلب جديد.')).toBeVisible();
 expect(writes()).toBe(1);
});
