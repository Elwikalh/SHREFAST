"use client";
import { useEffect, useRef, useState } from "react";
import type { MapPoint } from "@/lib/road-preview";
import { apiFetch } from "@/lib/wasl-api";
import styles from "./road-preview.module.css";

// Leaflet is pinned and integrity-checked; no API key is ever sent to the browser.
type MapInstance = { setView: (point: [number, number], zoom: number) => MapInstance; on: (name: string, cb: (e: {latlng: {lat: number; lng: number}}) => void) => void; remove: () => void };
type LayerGroup = { addTo: (map: MapInstance) => LayerGroup; clearLayers: () => void };
type Leaflet = { map: (el: HTMLElement, options: object) => MapInstance; tileLayer: (url: string, options: object) => {addTo: (map: MapInstance) => void}; layerGroup: () => LayerGroup; circleMarker: (point: [number, number], options: object) => {bindTooltip: (label: string) => {addTo: (group: LayerGroup) => void}} };
let leafletPromise: Promise<Leaflet> | null = null;
function loadLeaflet(): Promise<Leaflet> {
  if (leafletPromise) return leafletPromise;
  leafletPromise = new Promise((resolve, reject) => {
    const css = document.createElement("link");
    css.rel = "stylesheet"; css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"; css.integrity = "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="; css.crossOrigin = "anonymous";
    document.head.appendChild(css);
    const script = document.createElement("script");
    script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"; script.integrity = "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo="; script.crossOrigin = "anonymous";
    script.onload = () => { const L = (window as Window & {L?: Leaflet}).L; if (L) resolve(L); else reject(Error("map_unavailable")); };
    script.onerror = () => reject(Error("map_unavailable"));
    document.head.appendChild(script);
  });
  return leafletPromise;
}
type Side = "from" | "to";
type Result = { km: number; feeEGP: number; pricingVersion: number };
const message: Record<string, string> = {
  not_configured: "الحساب لم يُفعّل بعد: يحتاج مفتاح OpenRouteService مجاني على السيرفر.",
  quota_exceeded: "وصلنا حد الاستخدام المجاني مؤقتًا. حاول لاحقًا.",
  invalid_point: "حدد نقطتين مختلفتين داخل مصر.",
  routing_unavailable: "تعذر حساب المسار الآن. راجع النقطتين وحاول مجددًا.",
};
export function RoadPreview() {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<MapInstance | null>(null);
  const markers = useRef<LayerGroup | null>(null);
  const active = useRef<Side>("from");
  const [side, setSide] = useState<Side>("from");
  const [from, setFrom] = useState<MapPoint | null>(null);
  const [to, setTo] = useState<MapPoint | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [coordinate, setCoordinate] = useState("");
  const [mapError, setMapError] = useState(false);

  function choose(point: MapPoint, which: Side) {
    setResult(null); setError(""); setLoading(false);
    if (which === "from") { setFrom(point); active.current = "to"; setSide("to"); }
    else { setTo(point); }
  }
  useEffect(() => {
    let disposed = false;
    void loadLeaflet().then(L => {
      if (disposed || !element.current) return;
      const instance = L.map(element.current, { scrollWheelZoom: false }).setView([31.0409, 31.3785], 13);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(instance);
      instance.on("click", e => choose({ lat: e.latlng.lat, lon: e.latlng.lng }, active.current));
      map.current = instance;
      markers.current = L.layerGroup().addTo(instance);
    }).catch(() => { if (!disposed) setMapError(true); });
    return () => { disposed = true; map.current?.remove(); map.current = null; markers.current = null; };
  }, []);
  useEffect(() => {
    let disposed = false;
    void loadLeaflet().then(L => {
      if (disposed || !markers.current) return;
      markers.current.clearLayers();
      if (from) L.circleMarker([from.lat, from.lon], { radius: 9, color: "#167047", fillOpacity: 0.8 }).bindTooltip("الاستلام").addTo(markers.current);
      if (to) L.circleMarker([to.lat, to.lon], { radius: 9, color: "#b33333", fillOpacity: 0.8 }).bindTooltip("التسليم").addTo(markers.current);
    }).catch(() => { if (!disposed) setMapError(true); });
    return () => { disposed = true; };
  }, [from, to]);
  useEffect(() => {
    if (!from || !to) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      void apiFetch("/api/wasl/admin/road-preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ from, to }), signal: controller.signal })
        .then(async r => {
          const data = await r.json();
          if (!r.ok || !data.ok) throw Error(data.error || "routing_unavailable");
          if (!controller.signal.aborted) setResult({ km: data.km, feeEGP: data.feeEGP, pricingVersion: data.pricingVersion });
        }).catch(e => { if (!controller.signal.aborted) setError(message[e instanceof Error ? e.message : ""] || message.routing_unavailable!); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 500);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [from, to]);
  function select(which: Side) { active.current = which; setSide(which); }
  function useCoordinate() {
    const parts = coordinate.trim().split(/[,،\s]+/).map(Number);
    if (parts.length !== 2 || parts.some(n => !Number.isFinite(n)) || parts[0]! < 21 || parts[0]! > 32.5 || parts[1]! < 24 || parts[1]! > 37) { setError("اكتب خط العرض ثم خط الطول لنقطة داخل مصر، مثل 31.04, 31.38."); return; }
    const point = { lat: parts[0]!, lon: parts[1]! };
    choose(point, side); map.current?.setView([point.lat, point.lon], 15); setCoordinate("");
  }
  return <section className={styles.card} aria-labelledby="road-preview-heading">
    <div className={styles.top}><div><div className={styles.kicker}>معاينة الأدمن</div><h2 id="road-preview-heading">مسافة الطريق وتكلفة التوصيل</h2><p>حدد نقطة الاستلام ثم التسليم على الخريطة؛ الحساب يبدأ تلقائيًا.</p></div><span>تجريبي</span></div>
    <div className={styles.buttons} role="group" aria-label="حدد النقطة المراد وضعها على الخريطة">
      <button type="button" aria-pressed={side === "from"} onClick={() => select("from")}>١. الاستلام {from ? "✓" : ""}</button>
      <button type="button" aria-pressed={side === "to"} onClick={() => select("to")}>٢. التسليم {to ? "✓" : ""}</button>
      <button type="button" onClick={() => { setFrom(null); setTo(null); setResult(null); setError(""); setLoading(false); select("from"); }}>مسح النقطتين</button>
    </div>
    <p className={styles.help}>الأخضر للاستلام والأحمر للتسليم. اضغط زر النقطة لتغييرها. لتسهيل الوصول أو لو الخريطة لا تعمل، أدخل الإحداثيات بالأسفل.</p>
    <div className={styles.map} ref={element} aria-label="خريطة لتحديد نقطتي الاستلام والتسليم" />
    {mapError && <p role="alert">تعذر تحميل الخريطة. تقدر تدخل الإحداثيات يدويًا.</p>}
    <div className={styles.coordinates}><label htmlFor="road-point">إحداثيات {side === "from" ? "الاستلام" : "التسليم"} (خط العرض، خط الطول)</label><div><input id="road-point" value={coordinate} onChange={e => setCoordinate(e.target.value)} placeholder="31.0409, 31.3785" dir="ltr" /><button type="button" onClick={useCoordinate}>تحديد النقطة</button></div></div>
    <div className={styles.result} aria-live="polite">{loading ? "جارٍ حساب مسافة الطريق…" : error ? error : result ? <><strong>{result.km.toFixed(2)} كم</strong><span>السعر الأساسي التقديري: <b>{result.feeEGP} جنيه</b></span><small>من إعدادات التسعير المحفوظة (الإصدار {result.pricingVersion})</small></> : "حدد نقطتي الاستلام والتسليم للمعاينة."}</div>
    <p className={styles.help}>المسافة حسب طريق السيارة وقد تختلف عن الواقع. التقدير يستخدم سعر البداية والكيلومتر والحد الأدنى العام والتقريب، دون الأسعار الثابتة أو الحد المحلي أو الذروة؛ ليس سعر طلب نهائيًا ولا يُحفظ أو يُطبّق على الطلبات.</p>
    <p className={styles.help}>عند اختيار النقطتين تُرسل إحداثياتهما لخدمة OpenRouteService لحساب المسار، وتُحمّل الخريطة من OpenStreetMap، وتُحمّل مكتبة الخريطة من unpkg. استخدم نقاط اختبار قبل مراجعة الخصوصية. الخدمة المجانية محدودة وقد تتوقف.</p>
    <p className={styles.help}>بيانات الخريطة © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">مساهمو OpenStreetMap</a> · المسار بواسطة <a href="https://openrouteservice.org/" target="_blank" rel="noreferrer">openrouteservice</a></p>
  </section>;
}
