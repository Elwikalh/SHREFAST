"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, CheckCircle2, Info, MapPin, Search, SlidersHorizontal } from "lucide-react";
import { apiFetch } from "@/lib/wasl-api";
import type { DeliveryPricingSettings } from "@/lib/delivery-pricing-settings";
import styles from "./pricing.module.css";
import { RoadPreview } from "./road-preview";
import { pricingPlace, availableGovernorates, availableCities, locationsIn } from "@/lib/pricing-location-groups";
import { filterMansouraPricing } from "@/lib/mansoura-pricing-view";

type Data = {
  version: number;
  settings: DeliveryPricingSettings;
  fromZone: string;
  pickupZones: string[];
  mansouraAreas: string[];
  areaMode: boolean;
  previews: Array<{ toZone: string; feeEGP: number | null; estimated: boolean; km?: number | null }>;
};
type Field = keyof Omit<DeliveryPricingSettings, "zoneOverrides" | "mansouraLocal" | "peakRule">;
const fields: Array<{ key: Exclude<Field, "roundStepEGP">; label: string; hint: string; unit: string; step: number; min: number; max: number }> = [
  { key: "baseEGP", label: "سعر البداية", hint: "المبلغ الأساسي قبل حساب المسافة", unit: "جنيه", step: 0.5, min: 0, max: 1000 },
  { key: "perKmEGP", label: "سعر الكيلومتر", hint: "المبلغ المضاف لكل كيلومتر تقديري", unit: "جنيه / كم", step: 0.5, min: 0, max: 100 },
  { key: "minimumEGP", label: "الحد الأدنى", hint: "أقل قيمة للتوصيل خارج النطاق المحلي", unit: "جنيه", step: 1, min: 0, max: 1000 },
  { key: "roadFactor", label: "معامل الطريق", hint: "معامل لتقدير طول الطريق، وليس قياسًا مباشرًا", unit: "مرة", step: 0.1, min: 1, max: 3 },
];

export default function DeliveryPricingPage() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [query, setQuery] = useState("");
  const [pickupSelection, setPickupSelection] = useState<{governorate:string;city:string}|null>(null);
  const [destinationCity, setDestinationCity] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    apiFetch("/api/wasl/admin/delivery-pricing", { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw Error(response.status === 403 ? "تعديل التسعيرة يحتاج حساب أدمن شير. سجل الدخول بحساب الأدمن." : "تعذر تحميل إعدادات التسعير. حاول تحديث الصفحة.");
        const result = await response.json();
        if (!result.ok) throw Error("تعذر تحميل إعدادات التسعير.");
        setData(result);
      })
      .catch(reason => { if (!controller.signal.aborted) setError(reason.message); });
    return () => controller.abort();
  }, []);

  const pickup = pickupSelection ?? pricingPlace(data?.fromZone ?? "المنصورة");
  const pickupCities = availableCities(data?.pickupZones ?? [], pickup.governorate);
  const pickupNames = locationsIn(data?.pickupZones ?? [], pickup.governorate, pickup.city);
  const isMansouraArea = !!data && data.areaMode && data.mansouraAreas.includes(data.fromZone) && pickup.governorate === "الدقهلية" && pickup.city === "المنصورة";
  const selectedPickup = data && (pickupNames.includes(data.fromZone) || isMansouraArea) ? data.fromZone : "";
  const destinationNames = data?.previews.map(item => item.toZone) ?? [];
  const destinationCities = availableCities(destinationNames, pickup.governorate);
  const validDestinationCity = destinationCities.includes(destinationCity) ? destinationCity : destinationCities.includes(pickup.city) ? pickup.city : "";
  const mansouraView = selectedPickup === "المنصورة" || isMansouraArea;
  const previews = !data || !selectedPickup ? [] : mansouraView
    ? filterMansouraPricing(data.previews, query)
    : data.previews.filter(item => {
      const place = pricingPlace(item.toZone);
      return Boolean(pickup.governorate && validDestinationCity) && place.governorate === pickup.governorate && place.city === validDestinationCity && item.toZone.includes(query.trim());
    });
  function markDirty() { setSaved(false); setDirty(true); }
  function edit(field: Field, value: number) {
    markDirty();
    setData(current => current ? { ...current, settings: { ...current.settings, [field]: value } } : current);
  }
  async function changePickup(zone: string, areaMode = false) {
    if (busy || dirty) return;
    setBusy(true); setError("");
    try {
      const response = await apiFetch("/api/wasl/admin/delivery-pricing?fromZone=" + encodeURIComponent(zone) + (areaMode ? "&areas=1" : ""), { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.ok) throw Error("تعذر تحديث منطقة الاستلام.");
      setData(result); setSaved(false); setQuery("");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "تعذر التحميل."); }
    finally { setBusy(false); }
  }
  async function save() {
    if (!data || busy || !dirty) return;
    const peak = data.settings.peakRule;
    if (peak && (!/^([01]\d|2[0-3]):[0-5]\d$/.test(peak.start) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(peak.end) || peak.start === peak.end || !Number.isInteger(peak.percent) || peak.percent < 1 || peak.percent > 100)) { setError("حدد بداية ونهاية مختلفتين ونسبة زيادة من ١ إلى ١٠٠٪."); return; }
    setBusy(true); setError(""); setSaved(false);
    try {
      const response = await apiFetch("/api/wasl/admin/delivery-pricing", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedVersion: data.version, settings: data.settings }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw Error(response.status === 409 ? "الإعدادات اتغيرت من جلسة أخرى. أعد تحميل الصفحة قبل الحفظ." : "تعذر حفظ الإعدادات. راجع القيم والصلاحيات وحاول مرة أخرى.");
      setData({ ...data, version: result.version, settings: result.settings });
      setSaved(true); setDirty(false);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "تعذر الحفظ."); }
    finally { setBusy(false); }
  }

  return <main className={styles.page} dir="rtl">
    <div className={styles.shell}>
      <header className={styles.header}>
        <div><Link className={styles.back} href="/wasl"><ArrowRight size={18} aria-hidden="true" /> العودة للوحة شير</Link>
          <div className={styles.eyebrow}><SlidersHorizontal size={16} aria-hidden="true" /> إعدادات التشغيل</div>
          <h1>تسعيرة التوصيل</h1><p className={styles.intro}>راجع طريقة حساب السعر وحدد أسعارًا خاصة للمناطق عند الحاجة.</p>
        </div><span className={styles.draft}>التسعير غير موحّد بعد</span>
      </header>
      <div className={styles.notice} role="note"><Info size={20} aria-hidden="true" /><p><strong>تنبيه قبل الحفظ:</strong> الأسعار هنا قد تؤثر على عروض أسعار الحبوب الجديدة عبر الربط، لكن لا تطبق بعد على كل مطاعم شير. بعض طلبات الحبوب المستقلة تستخدم سعرًا يدويًا. الأسعار المعروضة تقديرية، ولا تتغير الطلبات القديمة.</p></div>
      {error && <div className={styles.error} role="alert"><AlertCircle size={20} aria-hidden="true" /><span>{error}</span></div>}
      {saved && <div className={styles.success} role="status"><CheckCircle2 size={20} aria-hidden="true" /><span>اتحفظت الإعدادات. قد تتأثر عروض أسعار الحبوب الجديدة. أعد تحميل الصفحة لتحديث المعاينة.</span></div>}
      {!data && !error && <div className={styles.loading} role="status">جارٍ تحميل إعدادات التسعير…</div>}
      {data && <>
        <RoadPreview />
        <section className={styles.card} aria-labelledby="formula-heading">
          <div className={styles.cardHeading}><div><div className={styles.kicker}>01 / الإعدادات الأساسية</div><h2 id="formula-heading">معادلة التسعير</h2><p>تُستخدم لحساب السعر التقديري للمناطق التي ليس لها سعر ثابت.</p></div></div>
          <fieldset className={styles.fieldset} disabled={busy}><legend className={styles.srOnly}>معادلة التسعير</legend>
            <div className={styles.fields}>
              {fields.map(field => <label className={styles.field} key={field.key}><span className={styles.label}>{field.label}</span><span className={styles.inputWrap}><input aria-label={field.label} type="number" min={field.min} max={field.max} step={field.step} value={data.settings[field.key]} onChange={event => edit(field.key, Number(event.target.value))} /><span>{field.unit}</span></span><small>{field.hint}</small></label>)}
              <label className={styles.field}><span className={styles.label}>تقريب السعر</span><select value={data.settings.roundStepEGP} onChange={event => edit("roundStepEGP", Number(event.target.value))}>{[1,5,10].map(n => <option key={n} value={n}>{n} جنيه</option>)}</select><small>تقريب السعر لأقرب قيمة مختارة</small></label>
            </div>
          </fieldset>
        </section>
        <section className={styles.card} aria-labelledby="peak-heading">
          <div className={styles.cardHeading}><div><div className={styles.kicker}>02 / أوقات الذروة</div><h2 id="peak-heading">زيادة وقت الذروة</h2><p>تُطبّق على سعر الحبوب المحسوب للطلبات الجديدة فقط، بتوقيت القاهرة. العروض اليدوية لا تتغير، ولا تتأثر الطلبات السابقة. باقي مطاعم شير لم تُربط بهذه القاعدة بعد.</p></div></div>
          <fieldset className={styles.fieldset} disabled={busy}><legend className={styles.srOnly}>إعداد زيادة الذروة</legend>
            <label className={styles.check}><input type="checkbox" checked={!!data.settings.peakRule?.enabled} onChange={e => { markDirty(); setData(current => current ? { ...current, settings: { ...current.settings, peakRule: e.target.checked ? { enabled: true, start: "", end: "", percent: 0 } : null } } : current); }} /><span>تفعيل زيادة الذروة</span></label>
            {data.settings.peakRule && <div className={styles.fields}>
              <label className={styles.field}><span className={styles.label}>من الساعة</span><input type="time" value={data.settings.peakRule.start} onChange={e => { const value=e.target.value; markDirty(); setData(current => current && current.settings.peakRule ? { ...current, settings: { ...current.settings, peakRule: { ...current.settings.peakRule, start:value } } } : current); }} /></label>
              <label className={styles.field}><span className={styles.label}>إلى الساعة</span><input type="time" value={data.settings.peakRule.end} onChange={e => { const value=e.target.value; markDirty(); setData(current => current && current.settings.peakRule ? { ...current, settings: { ...current.settings, peakRule: { ...current.settings.peakRule, end:value } } } : current); }} /></label>
              <label className={styles.field}><span className={styles.label}>نسبة الزيادة</span><span className={styles.inputWrap}><input type="number" min="1" max="100" step="1" value={data.settings.peakRule.percent || ""} onChange={e => { const value=Number(e.target.value); markDirty(); setData(current => current && current.settings.peakRule ? { ...current, settings: { ...current.settings, peakRule: { ...current.settings.peakRule, percent:value } } } : current); }} /><span>%</span></span></label>
              <p>تتكرر يوميًا، ويمكن أن تمتد لما بعد منتصف الليل. يُقرّب السعر النهائي لأعلى جنيه.</p>
            </div>}
          </fieldset>
        </section>
        <section className={styles.card} aria-labelledby="local-heading">
          <div className={styles.cardHeading}><div><div className={styles.kicker}>02 / نطاق محلي</div><h2 id="local-heading">المنصورة إلى المنصورة</h2><p>نطاق تقديري محلي؛ لا يُعد تعريفة معتمدة لكل الأحياء أو المناطق خارج المنصورة. السعر الثابت للمسار له الأولوية.</p></div><span className={styles.trial}>تجريبي</span></div>
          <fieldset className={styles.fieldset} disabled={busy}><legend className={styles.srOnly}>نطاق المنصورة المحلي</legend><div className={styles.localFields}>
            {(["minimumEGP", "maximumEGP"] as const).map(key => <label className={styles.field} key={key}><span className={styles.label}>{key === "minimumEGP" ? "أقل سعر محلي" : "أعلى سعر محلي"}</span><span className={styles.inputWrap}><input type="number" min="0" max="1000" step="1" value={data.settings.mansouraLocal[key]} onChange={event => { markDirty(); setData(current => current ? { ...current, settings: { ...current.settings, mansouraLocal: { ...current.settings.mansouraLocal, [key]: Number(event.target.value) } } } : current); }} /><span>جنيه</span></span></label>)}
          </div></fieldset>
        </section>
        <section className={styles.card} aria-labelledby="zones-heading">
          <div className={styles.cardHeading}><div><div className={styles.kicker}>03 / أسعار المناطق</div><h2 id="zones-heading">معاينة وأسعار خاصة</h2><p>فعّل سعرًا ثابتًا للمنطقة لو عايز تستثنيها من الحساب التقديري.</p></div></div>
          <p className={styles.caption}>{mansouraView ? "اختار منطقة الاستلام، واكتب سعر التوصيل لكل منطقة تسليم. تشمل القائمة المنصورة ومناطق قريبة منها." : "الأسعار المعروضة من نقطة تسعير عامة، وليست محسوبة من عنوان كل مطعم."}</p>
          <div className={styles.controls}>
            <label className={styles.field}><span className={styles.label}>المحافظة</span><select value={pickup.governorate} disabled={dirty || busy} onChange={event => { setPickupSelection({governorate:event.target.value,city:""}); setDestinationCity(""); setQuery(""); }}><option value="">اختر المحافظة</option>{availableGovernorates(data.pickupZones).map(g => <option key={g} value={g}>{g}</option>)}</select></label>
            <label className={styles.field}><span className={styles.label}>المدينة</span><select value={pickupCities.includes(pickup.city) ? pickup.city : ""} disabled={dirty || busy || !pickup.governorate} onChange={event => { const city=event.target.value; setPickupSelection({governorate:pickup.governorate,city}); setDestinationCity(""); setQuery(""); const names=locationsIn(data.pickupZones,pickup.governorate,city); if(names.length===1) void changePickup(names[0]!); }}><option value="">اختر المدينة</option>{pickupCities.map(city => <option key={city} value={city}>{city}</option>)}</select></label>
            {pickup.governorate === "الدقهلية" && pickup.city === "المنصورة" && <label className={styles.field}><span className={styles.label}>منطقة الاستلام</span><select value={isMansouraArea ? data.fromZone : ""} disabled={dirty || busy} onChange={event => { if(event.target.value) { setPickupSelection({governorate:"الدقهلية",city:"المنصورة"}); void changePickup(event.target.value, true); } }}><option value="">اختر منطقة الاستلام</option>{data.mansouraAreas.map(area => <option key={area} value={area}>{area}</option>)}</select></label>}
            {pickupNames.length > 1 && <label className={styles.field}><span className={styles.label}>نقطة التسعير المرجعية</span><span className={styles.selectWrap}><MapPin size={18} aria-hidden="true" /><select value={selectedPickup} disabled={dirty || busy || !pickup.city} onChange={event => { if(event.target.value) void changePickup(event.target.value); }}><option value="">اختر نقطة التسعير</option>{pickupNames.map(zone => <option key={zone} value={zone}>{zone}</option>)}</select></span></label>}
          </div>
          <p className={styles.caption}>المعروض هو المحافظات والمدن المسجلة حاليًا فقط، والقائمة ليست مكتملة. نقاط التسعير عامة وليست عناوين الاستلام التفصيلية.</p>
          {mansouraView ? <>
            <h3>مناطق التوصيل {isMansouraArea ? `من ${data.fromZone}` : "من المنصورة"}</h3>
            <div className={styles.controls}><label className={styles.field}><span className={styles.label}>ابحث عن منطقة</span><span className={styles.searchWrap}><Search size={18} aria-hidden="true" /><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="مثلاً شارع جيهان أو سندوب" /></span></label></div>
          </> : <>
            <h3>التسليم إلى</h3>
            <div className={styles.controls}>
              <label className={styles.field}><span className={styles.label}>مدينة التسليم داخل {pickup.governorate}</span><select value={validDestinationCity} disabled={busy || !selectedPickup || !pickup.governorate} onChange={event => { setDestinationCity(event.target.value); setQuery(""); }}><option value="">اختر المدينة</option>{destinationCities.map(city => <option key={city} value={city}>{city}</option>)}</select></label>
              <label className={styles.field}><span className={styles.label}>ابحث عن منطقة التسليم</span><span className={styles.searchWrap}><Search size={18} aria-hidden="true" /><input type="search" disabled={!validDestinationCity || !selectedPickup} value={query} onChange={event => setQuery(event.target.value)} placeholder="اكتب اسم المنطقة" /></span></label>
            </div>
          </>}
          <p className={styles.caption}>{dirty ? "لديك تعديلات غير محفوظة. احفظ أولًا لتغيير نقطة التسعير. المعاينة تعرض آخر إعدادات محفوظة." : !selectedPickup ? "اختر نقطة التسعير أولًا." : !mansouraView && !validDestinationCity ? "اختر مدينة التسليم لعرض المناطق المسجلة." : `المعاينة من ${data.fromZone} · ${previews.length} منطقة`}</p>
          {mansouraView && <p className={styles.disclaimer}>{isMansouraArea ? "المسافة تقديرية بين نقطتين تمثلان المنطقتين من بيانات OpenStreetMap المحفوظة، مش عنوان المطعم والعميل. المتاح حاليًا ٣٠ من ٨٤ منطقة؛ الباقي مسافته غير متاحة. أسعار المسارات دي لسه مش مربوطة بالطلبات." : "اختر منطقة الاستلام أعلاه لتحديد أسعار كل مسار. الأسعار العامة القديمة ليست أسعارًا لكل مطعم."}</p>}
          {isMansouraArea && <p className={styles.caption}>بيانات الطرق: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© مساهمو OpenStreetMap</a>، بتاريخ ١٢ ديسمبر ٢٠٢٦. تتغير الطرق وقد تختلف المسافة الفعلية.</p>}
          <fieldset className={styles.fieldset} disabled={busy}><legend className={styles.srOnly}>أسعار المناطق الخاصة</legend>
            <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>منطقة التسليم</th><th>المعاينة المحفوظة</th><th>{isMansouraArea ? "المسافة" : "سعر ثابت"}</th><th>القيمة بالجنيه</th></tr></thead><tbody>
              {previews.map(item => { const pair = isMansouraArea ? "area:" + data.fromZone + "|area:" + item.toZone : data.fromZone + "|" + item.toZone; const fixed = Object.hasOwn(data.settings.zoneOverrides, pair); return <tr key={item.toZone}>
                <td data-label="منطقة التسليم"><strong>{item.toZone}</strong></td>
                <td data-label="المعاينة المحفوظة">{item.feeEGP === null ? "غير متاح" : <><span className={styles.price}>{item.feeEGP} ج</span><span className={styles.priceType}>{item.estimated ? "تقديري" : "ثابت"}</span></>}</td>
                {isMansouraArea ? <><td data-label="المسافة">{item.km == null ? "غير متاحة" : `${item.km} كم تقريبًا`}</td><td data-label="القيمة بالجنيه"><input className={styles.priceInput} aria-label={"السعر من " + data.fromZone + " إلى " + item.toZone} type="number" min="0" max="1000" step="1" placeholder="حدد السعر" value={data.settings.zoneOverrides[pair] ?? ""} onChange={event => { const value=event.target.value; markDirty(); setData(current => { if (!current) return current; const overrides={...current.settings.zoneOverrides}; if(value === "") delete overrides[pair]; else overrides[pair]=Number(value); return {...current,settings:{...current.settings,zoneOverrides:overrides}}; }); }} /></td></> : <><td data-label="سعر ثابت"><label className={styles.check}><input aria-label={"تفعيل سعر ثابت لـ " + item.toZone} type="checkbox" checked={fixed} onChange={event => { const checked = event.target.checked; markDirty(); setData(current => { if (!current) return current; const overrides = { ...current.settings.zoneOverrides }; if (checked) overrides[pair] = item.feeEGP ?? 0; else delete overrides[pair]; return { ...current, settings: { ...current.settings, zoneOverrides: overrides } }; }); }} /><span>{fixed ? "مفعّل" : "غير مفعّل"}</span></label></td>
                <td data-label="القيمة بالجنيه"><input className={styles.priceInput} aria-label={"السعر الثابت لـ " + item.toZone} type="number" min="0" max="1000" step="1" disabled={!fixed} value={data.settings.zoneOverrides[pair] ?? item.feeEGP ?? ""} onChange={event => { markDirty(); const value = Number(event.target.value); setData(current => current ? { ...current, settings: { ...current.settings, zoneOverrides: { ...current.settings.zoneOverrides, [pair]: value } } } : current); }} /></td></>}
              </tr>; })}
            </tbody></table></div>
            {selectedPickup && (mansouraView || validDestinationCity) && previews.length === 0 && <p className={styles.empty}>لا توجد منطقة تطابق البحث.</p>}
          </fieldset>
        </section>
        <div className={styles.saveBar}><div><strong>{dirty ? "تعديلات غير محفوظة" : "إعدادات التسعير"}</strong><span>{dirty ? "الحفظ قد يغير عروض أسعار الحبوب الجديدة." : "الإعدادات لا تنطبق بعد على جميع المطاعم."}</span></div><button type="button" onClick={() => void save()} disabled={busy || !dirty}>{busy ? "جارٍ الحفظ…" : "حفظ الإعدادات"}</button></div>
      </>}
    </div>
  </main>;
}
