"use client";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import AdminCourierForm from "./admin-courier-form";
import styles from "./courier-dashboard-launcher.module.css";

// The recovered legacy portal has an inert "ترقية مندوب" button and no callback prop.
// Restrict the bridge to that button inside the administrator's main portal.
export default function CourierDashboardLauncher({children}: {children: ReactNode}) {
 const [open, setOpen] = useState(false);
 const dialog = useRef<HTMLDialogElement>(null);
 useEffect(() => { if (open && dialog.current && !dialog.current.open) dialog.current.showModal(); }, [open]);
 function launch(event: MouseEvent<HTMLDivElement>) {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const button = target.closest("main button");
  if (button?.textContent?.trim() !== "ترقية مندوب") return;
  event.preventDefault();
  setOpen(true);
 }
 return <>
  <div onClickCapture={launch}>{children}</div>
  {open && <dialog ref={dialog} className={styles.dialog} aria-label="إضافة حساب مندوب" onClose={() => setOpen(false)}>
   <button type="button" className={styles.close} onClick={() => dialog.current?.close()} aria-label="إغلاق">×</button>
   <AdminCourierForm onCreated={() => {}} />
   <p className={styles.hint}>لمراجعة الحسابات المسجلة افتح «الاشتراكات والإيرادات» ثم «حسابات المناديب المسجلين». أرقام صفحة المناديب الحالية لا تعرض تلك الحسابات.</p>
  </dialog>}
 </>;
}
