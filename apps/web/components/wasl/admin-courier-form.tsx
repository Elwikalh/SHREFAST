"use client";
import {useState, type FormEvent} from "react";
import {apiFetch} from "@/lib/wasl-api";
import {governorates} from "@/lib/wasl-auth-schema";
import styles from "./admin-courier-form.module.css";
export default function AdminCourierForm({onCreated}:{onCreated:()=>void}) {
 const [name,setName]=useState(""),[phone,setPhone]=useState(""),[password,setPassword]=useState(""),[governorate,setGovernorate]=useState("الدقهلية"),[zone,setZone]=useState(""),[address,setAddress]=useState(""),[vehicle,setVehicle]=useState("moto"),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function submit(e:FormEvent){e.preventDefault();if(busy)return;setBusy(true);setMessage("");
  try{const response=await apiFetch("/api/wasl/admin/couriers",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,phone,password,governorate,zone,address,vehicle,activateAfterReview:true})});
   const data=await response.json();if(!response.ok||!data.ok){setMessage(data.error==="account_exists"?"رقم الموبايل مسجل بالفعل. راجع الحساب الموجود قبل إعادة المحاولة.":"تعذر إنشاء الحساب. راجع البيانات وحاول تاني.");return}
   setName("");setPhone("");setPassword("");setZone("");setAddress("");setMessage(data.pendingApproval === false ? "تمت إضافة المندوب وتفعيل حسابه. يقدر يسجل الدخول برقم الموبايل وكلمة المرور." : "تم إنشاء الحساب، لكن لم يتأكد تفعيله. راجع حالته في قائمة المناديب.");onCreated();
  }catch{setMessage("تعذر تأكيد الإضافة؛ راجع حساب المندوب وحالته في لوحة الإدارة قبل إعادة المحاولة.")}finally{setBusy(false)}
 }
 return <section className={`card ${styles.card}`} aria-label="إضافة حساب مندوب"><h2>إضافة مندوب</h2>
  <p>الحساب بيتفعّل فور الإضافة، والمندوب يقدر يدخل برقم موبايله وكلمة المرور.</p>
  <form onSubmit={submit} className={styles.form}>
   <label>الاسم الكامل <input required minLength={2} maxLength={160} value={name} onChange={e=>setName(e.target.value)} /></label>
   <label>رقم الموبايل <input required type="tel" value={phone} onChange={e=>setPhone(e.target.value)} /></label>
   <label>المحافظة <select value={governorate} onChange={e=>setGovernorate(e.target.value)}>{governorates.map(g=><option key={g}>{g}</option>)}</select></label>
   <label>المنطقة <input required minLength={2} maxLength={100} value={zone} onChange={e=>setZone(e.target.value)} /></label>
   <label>عنوان التواصل (اختياري) <input maxLength={500} value={address} onChange={e=>setAddress(e.target.value)} /></label>
   <label>وسيلة التوصيل <select value={vehicle} onChange={e=>setVehicle(e.target.value)}><option value="moto">موتوسيكل</option><option value="bike">دراجة</option><option value="car">سيارة</option></select></label>
   <label>كلمة مرور الحساب <input required minLength={10} maxLength={128} type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} /></label>
   <p>سلّم كلمة المرور للمندوب بطريقة خاصة. لا يوجد تغيير إجباري لكلمة المرور بعد أول دخول حتى الآن.</p>
   <button className={styles.submit} type="submit" disabled={busy}>{busy?"جارٍ الإضافة…":"إضافة وتفعيل"}</button>
  </form>{message&&<p className={styles.status} role="status">{message}</p>}
 </section>;
}
