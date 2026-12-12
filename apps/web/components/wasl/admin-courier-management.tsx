"use client";
import {useCallback, useState} from "react";
import {apiFetch} from "@/lib/wasl-api";
import AdminCourierForm from "./admin-courier-form";
import styles from "./admin-courier-management.module.css";
type Account={ref:string;name:string;phone:string;zone:string;status:string};
export default function AdminCourierManagement(){
 const [pending,setPending]=useState<Account[]>([]),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false);
 const reload=useCallback(async()=>{try{const r=await apiFetch("/api/wasl/admin/control",{cache:"no-store"});const j=await r.json();if(!r.ok||!j.ok)throw Error();setPending(j.accounts.filter((a:Account)=>a.status==="pending"));setLoaded(true);}catch{setPending([]);setLoaded(false);setMessage("تعذر تحديث قائمة المراجعة.")}},[]);
 async function activate(a:Account){if(busy||!window.confirm(`هل راجعت هوية ${a.name} ورخصه خارج التطبيق؟`))return;setBusy(true);setMessage("");try{const r=await apiFetch("/api/wasl/admin/control",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({ref:a.ref,action:"activate"})});const j=await r.json();if(!r.ok||!j.ok)throw Error();setMessage("تم تفعيل حساب المندوب.");await reload()}catch{setMessage("تعذر تأكيد التفعيل. راجع الحالة قبل المحاولة.")}finally{setBusy(false)}}
 return <details className={styles.management} onToggle={e=>{if(e.currentTarget.open)void reload()}}><summary>إضافة ومراجعة المناديب</summary>
  <div className={styles.content}><AdminCourierForm onCreated={()=>void reload()} /><section className={styles.pending} aria-label="المناديب في انتظار المراجعة"><h2>في انتظار المراجعة</h2>
  {!loaded?<p>لم تُحمّل قائمة المراجعة بعد.</p>:pending.length===0?<p>لا يوجد مناديب قيد المراجعة حاليًا.</p>:pending.map(a=><div className={styles.pendingRow} key={a.ref}><span>{a.name} — {a.phone} — {a.zone}</span> <button type="button" disabled={busy} onClick={()=>void activate(a)}>تفعيل بعد المراجعة</button></div>)}
  {message&&<p role="status">{message}</p>}</section></div></details>;
}
