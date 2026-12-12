"use client";
import AdminCourierForm from "./admin-courier-form";
import styles from "./admin-courier-management.module.css";
export default function AdminCourierManagement(){
 return <details className={styles.management}><summary>إضافة مندوب</summary>
  <AdminCourierForm onCreated={()=>window.dispatchEvent(new Event("wasl:couriers-changed"))} />
 </details>;
}
