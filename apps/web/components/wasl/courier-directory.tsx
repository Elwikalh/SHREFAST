"use client";
import {useCallback, useEffect, useRef, useState} from "react";
import {apiFetch} from "@/lib/wasl-api";
import AdminCourierForm from "./admin-courier-form";
import CourierDetails from "./courier-details";
import styles from "./courier-directory.module.css";

type Account={ref:string;name:string;phone:string;zone:string;governorate:string;vehicle:string;status:string};
const vehicleNames:Record<string,string>={moto:"موتوسيكل",bike:"دراجة",car:"سيارة"};
const statusNames:Record<string,string>={active:"مفعّل",pending:"غير مفعّل",suspended:"موقوف"};
export default function CourierDirectory(){
 const [accounts,setAccounts]=useState<Account[]>([]), [loading,setLoading]=useState(true), [error,setError]=useState(""), [busy,setBusy]=useState(""), [notice,setNotice]=useState(""), [open,setOpen]=useState(false);
 const [selected,setSelected]=useState<Account|null>(null);
 const dialog=useRef<HTMLDialogElement>(null);
 const reload=useCallback(async()=>{
  try { const r=await apiFetch("/api/wasl/admin/control",{cache:"no-store"}); const data=await r.json();
   if(!r.ok || !data.ok || !Array.isArray(data.accounts)) throw new Error("unavailable");
   setError(""); setAccounts(data.accounts);
  } catch { setError("تعذر تحميل المناديب. تأكد من الاتصال وحاول تاني."); } finally {setLoading(false)}
 },[]);
 useEffect(()=>{void Promise.resolve().then(reload); const refresh=()=>void reload(); window.addEventListener("wasl:couriers-changed",refresh); return()=>window.removeEventListener("wasl:couriers-changed",refresh)},[reload]);
 useEffect(()=>{if(open && dialog.current && !dialog.current.open) dialog.current.showModal()},[open]);
 async function changeStatus(account:Account, action:"activate"|"suspend"){
  if(busy)return;
  if(action==="suspend" && !window.confirm(`إيقاف حساب ${account.name} (${account.phone})؟ لن يستطيع استخدام حسابه حتى تعيد تفعيله.`)) return;
  setBusy(account.ref); setNotice("");
  try {
   const r=await apiFetch("/api/wasl/admin/control",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({ref:account.ref,action})});
   const data=await r.json(); if(!r.ok||!data.ok)throw new Error("unavailable");
   setNotice(action==="suspend"?`تم إيقاف حساب ${account.name}.`:`تم تفعيل ${account.name}.`); await reload();
  } catch {setNotice("تعذر تأكيد تغيير الحالة. حدّث القائمة وراجع الحالة قبل المحاولة مرة تانية.")} finally {setBusy("")}
 }
 return <section className={styles.directory} aria-label="حسابات المناديب">
  <header className={styles.header}><div><h1>المناديب</h1><p>حسابات المناديب المسجلة وحالة كل حساب</p></div><button className={styles.primary} type="button" onClick={()=>setOpen(true)}>+ إضافة مندوب</button></header>
  <div className={styles.summary}><strong>{loading||error?"—":accounts.length}</strong><span>حساب في القائمة</span></div>
  <div className={styles.list}><div className={styles.listHeader}><div><h2>كل المناديب</h2><p>أحدث 200 حساب مسجل</p></div><button className={styles.secondary} type="button" onClick={()=>void reload()}>تحديث</button></div>
   {loading?<p className={styles.empty}>جارٍ تحميل المناديب…</p>:error?<p className={styles.error} role="alert">{error}</p>:accounts.length===0?<p className={styles.empty}>لسه مفيش حسابات مناديب. اضغط «إضافة مندوب» للبدء.</p>:<div className={styles.rows}>{accounts.map(a=><article key={a.ref} className={styles.row}>
    <div><strong>{a.name}</strong><span className={styles.ref}>{a.ref}</span></div><div><span className={styles.label}>الموبايل</span><b dir="ltr">{a.phone}</b></div><div><span className={styles.label}>المنطقة</span>{a.zone || "—"}{a.governorate?`، ${a.governorate}`:""}</div><div><span className={styles.label}>المركبة</span>{vehicleNames[a.vehicle] || "—"}</div><div><span className={styles.label}>حالة الحساب</span><span className={a.status==="active"?styles.active:styles.inactive}>{statusNames[a.status] || a.status}</span></div>
    <div className={styles.actions}><button className={styles.secondary} type="button" aria-label={`عرض بيانات ${a.name}`} onClick={()=>setSelected(a)}>البيانات</button>
    {a.status==="active" && <button className={styles.danger} type="button" aria-label={`إيقاف حساب ${a.name}`} disabled={!!busy} onClick={()=>void changeStatus(a,"suspend")}>{busy===a.ref?"جارٍ الإيقاف…":"إيقاف الحساب"}</button>}
    {(a.status==="pending" || a.status==="suspended") && <button className={styles.secondary} type="button" aria-label={`${a.status==="suspended"?"إعادة تفعيل":"تفعيل"} حساب ${a.name}`} disabled={!!busy} onClick={()=>void changeStatus(a,"activate")}>{busy===a.ref?"جارٍ التفعيل…":a.status==="suspended"?"إعادة التفعيل":"تفعيل الحساب"}</button>}</div>
   </article>)}</div>}
   {notice && <p className={styles.notice} role="status">{notice}</p>}
  </div>
  {selected && <CourierDetails refId={selected.ref} name={selected.name} onClose={()=>setSelected(null)} />}
  {open && <dialog ref={dialog} className={styles.dialog} aria-label="إضافة حساب مندوب" onClose={()=>setOpen(false)}><button type="button" className={styles.close} onClick={()=>dialog.current?.close()} aria-label="إغلاق">×</button><AdminCourierForm onCreated={()=>{window.dispatchEvent(new Event("wasl:couriers-changed"))}} /></dialog>}
 </section>;
}
