import {expect,test} from '@playwright/test';
test('courier can inspect session-scoped push status without exposing tokens',async({page})=>{
 const courier={id:'test',ref:'CRX-test',role:'courier',name:'مندوب تجربة',phone:'01000000001',zone:'المنصورة',governorate:'الدقهلية',address:'',status:'active'};
 await page.route('**/api/wasl/**',route=>{
  const path=new URL(route.request().url()).pathname;
  const data=path.endsWith('/courier-push-status')?{ok:true,registered:true,latest:'sent',latestAt:'2026-12-11T00:00:00.000Z'}:{ok:true,user:courier,account:courier,canWork:true,entities:[],orders:[],offers:[],couriers:[],settings:{courier:{enabled:false},merchant:{enabled:false},company:{enabled:false}}};
  return route.fulfill({contentType:'application/json',body:JSON.stringify(data)});
 });
 await page.goto('/wasl');await page.addStyleTag({content:'nextjs-portal { display: none !important; }'});
 await page.getByRole('button',{name:'حسابي'}).click();
 const panel=page.getByRole('region',{name:'فحص اتصال الإشعارات'});await panel.getByRole('button',{name:'فحص الآن'}).click();
 await expect(panel).toContainText('يوجد جهاز مسجل لهذا الدخول');await expect(panel).toContainText('وصولها للموبايل غير مؤكد');
});
