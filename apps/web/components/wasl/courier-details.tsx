"use client";
import {useEffect, useRef, useState} from "react";
import {apiFetch} from "@/lib/wasl-api";
import styles from "./courier-details.module.css";
type Details={ref:string;name:string;phone:string;zone:string;governorate:string;address:string;nationalId:string;vehicle:string;status:string;subActive:boolean;subUntil:string|null;createdAt:string|null};
const vehicles:Record<string,string>={moto:"موتوسيكل",bike:"دراجة",car:"سيارة"};
const statuses:Record<string,string>={active:"مفعّل",pending:"غير مفعّل",suspended:"موقوف"};
const date=(value:string|null)=>value && !Number.isNaN(Date.parse(value))?new Date(value).toLocaleDateString("ar-EG",{timeZone:"Africa/Cairo"}):"غير متاح";
export default function CourierDetails({refId,name,onClose}:{refId:string;name:string;onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [details,setDetails]=useState<Details|null>(null),[error,setError]=useState("");
 useEffect(()=>{dialog.current?.showModal();},[]);
 useEffect(()=>{let live=true; apiFetch(`/api/wasl/admin/couriers/details?ref=${encodeURIComponent(refId)}`,{cache:"no-store"}).then(async r=>{const data=await r.json();if(!r.ok||!data.ok||!data.account)throw new Error();if(live)setDetails(data.account)}).catch(()=>{if(live)setError("تعذر تحميل البيانات. اقفل النافذة وحاول تاني.")});return()=>{live=false}},[refId]);
 return <dialog ref={dialog} className={styles.dialog} aria-label={`بيانات ${name}`} onClose={onClose}>
  <div className={styles.header}><div><h2>بيانات المندوب</h2><p>{name}</p></div><button type="button" className={styles.close} onClick={()=>dialog.current?.close()} aria-label="إغلاق">×</button></div>
  {error?<p role="alert" className={styles.error}>{error}</p>:!details?<p>جارٍ تحميل البيانات…</p>:<>
   <dl className={styles.grid}>
    <div><dt>الاسم</dt><dd>{details.name}</dd></div><div><dt>رقم الموبايل</dt><dd dir="ltr">{details.phone}</dd></div>
    <div><dt>المحافظة</dt><dd>{details.governorate||"غير متاح"}</dd></div><div><dt>المنطقة</dt><dd>{details.zone||"غير متاح"}</dd></div>
    <div><dt>العنوان</dt><dd>{details.address||"غير مسجل"}</dd></div><div><dt>الرقم القومي</dt><dd>{details.nationalId||"غير مسجل"}</dd></div>
    <div><dt>وسيلة التوصيل</dt><dd>{vehicles[details.vehicle]||details.vehicle||"غير متاح"}</dd></div><div><dt>حالة الحساب</dt><dd>{statuses[details.status]||details.status}</dd></div>
    <div><dt>تاريخ التسجيل</dt><dd>{date(details.createdAt)}</dd></div><div><dt>الاشتراك</dt><dd>{details.subActive?`مفعّل حتى ${date(details.subUntil)}`:"غير مفعّل"}</dd></div>
    <div><dt>رقم الحساب</dt><dd>{details.ref}</dd></div>
   </dl>
   <p className={styles.note}><strong>كلمة المرور:</strong> لا يمكن عرض كلمة المرور الحالية لأنها محفوظة بشكل آمن.</p>
  </>}
 </dialog>;
}
