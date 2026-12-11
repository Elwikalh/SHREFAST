"use client";
import { useState } from "react";
import { apiFetch } from "@/lib/wasl-api";
type Result={registered:boolean;latest:string|null;latestAt:string|null};
export default function CourierPushStatus() {
 const [status,setStatus]=useState<Result|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState(false);
 async function check() {
  setLoading(true);setError(false);setStatus(null);
  try {const r=await apiFetch("/api/wasl/courier-push-status");const data=await r.json();
   if(!r.ok || data.ok!==true || typeof data.registered!=="boolean")throw Error();
   setStatus({registered:data.registered,latest:data.latest,latestAt:data.latestAt});
  } catch {setError(true)} finally {setLoading(false)}
 }
 return <section className="bigcard" aria-label="فحص اتصال الإشعارات">
  <b>فحص اتصال الإشعارات</b>
  <p>افحص ربط إشعارات الدخول الحالي بالخادم بدون إرسال إشعار أو كشف بيانات الجهاز.</p>
  <button type="button" className="btn btn-o" onClick={check} disabled={loading}>{loading?"جارٍ الفحص...":"فحص الآن"}</button>
  {error && <p role="alert">تعذر الفحص، حاول مرة أخرى.</p>}
  {status && <div role="status">
   <p>{status.registered?"يوجد جهاز مسجل لهذا الدخول.":"لا يوجد جهاز مسجل لهذا الدخول."}</p>
   {status.registered && <p>{status.latest==="sent"?"آخر محاولة قُبلت من خدمة الإشعارات؛ وصولها للموبايل غير مؤكد.":status.latest==="retry"?"آخر محاولة لم تكتمل، وستُعاد عند الإمكان.":status.latest==="sending"?"هناك محاولة إرسال قيد المعالجة.":"لا توجد محاولة إرسال مسجلة لهذا الدخول."}</p>}
   {status.latestAt && <p>وقت آخر محاولة: {new Date(status.latestAt).toLocaleString("ar-EG")}</p>}
  </div>}
 </section>;
}
