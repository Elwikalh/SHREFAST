"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import CourierDirectory from "./courier-directory";
import styles from "./courier-dashboard-launcher.module.css";

// Replace only the legacy admin couriers view, whose data is not connected to courier accounts.
export default function CourierDashboardLauncher({children}: {children: ReactNode}) {
 const wrapper = useRef<HTMLDivElement>(null);
 const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);
 useEffect(() => {
  const root = wrapper.current;
  if (!root) return;
  let host: HTMLElement | null = null;
  let main: HTMLElement | null = null;
  const update = () => {
   const current = root.querySelector<HTMLElement>("main.main");
   const legacyButton = current && Array.from(current.querySelectorAll(".topbar button")).find(button => button.textContent?.trim() === "ترقية مندوب");
   if (legacyButton && current) {
    if (host && main === current && host.isConnected) return;
    if (main) delete main.dataset.realCourierView;
    host?.remove();
    main = current;
    host = document.createElement("div");
    host.dataset.courierRoot = "true";
    main.appendChild(host);
    main.dataset.realCourierView = "true";
    setPortalHost(host);
   } else if (host) {
    if (main) delete main.dataset.realCourierView;
    host.remove(); host = null; main = null; setPortalHost(null);
   }
  };
  const observer = new MutationObserver(update);
  observer.observe(root, {childList:true, subtree:true});
  update();
  return () => { observer.disconnect(); if (main) delete main.dataset.realCourierView; host?.remove(); };
 }, []);
 return <div ref={wrapper} className={styles.wrapper}>{children}{portalHost && createPortal(<CourierDirectory />, portalHost)}</div>;
}
