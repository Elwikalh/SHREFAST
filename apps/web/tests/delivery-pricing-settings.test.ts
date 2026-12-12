import type { SQL } from "drizzle-orm";
import {PGlite} from "@electric-sql/pglite";
import {PgDialect} from "drizzle-orm/pg-core";
import {beforeAll,beforeEach,afterAll,it,expect,vi} from "vitest";
const f=vi.hoisted(()=>({execute:vi.fn(),transaction:vi.fn()}));vi.mock("@el7bboB/db",()=>({db:f}));
import {ensureDeliveryPricing,loadDeliveryPricing,saveDeliveryPricing,previewDeliveryQuote,previewMansouraRoute,parseDeliveryPricing,DEFAULT_DELIVERY_PRICING,liveDeliveryFee} from "../lib/delivery-pricing-settings";
const db=new PGlite(),dialect=new PgDialect();
beforeAll(async()=>{f.execute.mockImplementation(async(q: SQL)=>{const s=dialect.sqlToQuery(q);return(await db.query(s.sql,s.params)).rows;});f.transaction.mockImplementation(cb=>db.transaction(tx=>cb({execute:async(q: SQL)=>{const s=dialect.sqlToQuery(q);return(await tx.query(s.sql,s.params)).rows;}})));await ensureDeliveryPricing();});
beforeEach(async()=>{await db.exec("DELETE FROM sharefast_delivery_pricing_history;DELETE FROM sharefast_delivery_pricing;");});afterAll(()=>db.close());
it("uses existing formula coefficients as provisional defaults",async()=>{const x=await loadDeliveryPricing();expect(x.version).toBe(0);expect(x.settings).toEqual(DEFAULT_DELIVERY_PRICING);expect(previewDeliveryQuote(x.settings,"المنصورة","المنصورة").feeEGP).toBe(25);});
it("unknown zones do not receive arbitrary eight-km quotes",()=>{expect(()=>previewDeliveryQuote(DEFAULT_DELIVERY_PRICING,"المنصورة","شارع غير مسجل")).toThrow("unsupported_zone");});
it("fixed price overrides only its specific pickup/destination pair, including zero",()=>{const settings=parseDeliveryPricing({...DEFAULT_DELIVERY_PRICING,zoneOverrides:{"المنصورة|طلخا":0}});expect(previewDeliveryQuote(settings,"المنصورة","طلخا").feeEGP).toBe(0);expect(previewDeliveryQuote(settings,"طلخا","طلخا").feeEGP).toBe(25);});
it("saved revisions are audited and stale browser updates cannot overwrite",async()=>{const a=await saveDeliveryPricing(DEFAULT_DELIVERY_PRICING,0,"admin1");expect(a.version).toBe(1);await expect(saveDeliveryPricing(DEFAULT_DELIVERY_PRICING,0,"admin2")).rejects.toThrow("settings_changed_reload");await saveDeliveryPricing({...DEFAULT_DELIVERY_PRICING,minimumEGP:30},1,"admin1");expect((await loadDeliveryPricing()).settings.minimumEGP).toBe(30);expect((await db.query("SELECT * FROM sharefast_delivery_pricing_history")).rows).toHaveLength(2);});
it("rejects non-finite, fractional-integer, malformed and unsupported settings",()=>{for(const settings of [{...DEFAULT_DELIVERY_PRICING,minimumEGP:2.5},{...DEFAULT_DELIVERY_PRICING,perKmEGP:NaN},{...DEFAULT_DELIVERY_PRICING,roundStepEGP:3},{...DEFAULT_DELIVERY_PRICING,zoneOverrides:{"unknown|طلخا":30}},{...DEFAULT_DELIVERY_PRICING,merchantRef:"fake"}])expect(()=>parseDeliveryPricing(settings)).toThrow("invalid_pricing");});

it("Mansoura provisional price bounds do not cap unrelated cities",()=>{const config=parseDeliveryPricing({...DEFAULT_DELIVERY_PRICING,baseEGP:100});const local=previewDeliveryQuote(config,"المنصورة","المنصورة");expect(local.feeEGP).toBe(30);expect(local.provisionalLocalRange).toBe(true);const remote=previewDeliveryQuote(config,"المنصورة","المعادي");expect(remote.feeEGP).toBeGreaterThan(30);expect(remote.provisionalLocalRange).toBe(false);});
it("older saved pricing gains provisional local range but null/inverted ranges fail",()=>{const old={...DEFAULT_DELIVERY_PRICING};delete (old as Partial<typeof old>).mansouraLocal;expect(parseDeliveryPricing(old).mansouraLocal).toEqual({minimumEGP:15,maximumEGP:30});expect(()=>parseDeliveryPricing({...DEFAULT_DELIVERY_PRICING,mansouraLocal:null})).toThrow("invalid_pricing");expect(()=>parseDeliveryPricing({...DEFAULT_DELIVERY_PRICING,mansouraLocal:{minimumEGP:35,maximumEGP:30}})).toThrow("invalid_pricing");});

it("registers the reviewed 84 neighborhoods without inventing unsupported destinations",async()=>{const {MANSOURA_AREA_DEFAULTS}=await import("../lib/mansoura-pricing-areas");const {pricingDestinations}=await import("../lib/delivery-pricing-settings");expect(Object.keys(MANSOURA_AREA_DEFAULTS)).toHaveLength(84);expect(pricingDestinations("المنصورة")).toContain("ميدان مشعل");expect(pricingDestinations("المعادي")).not.toContain("ميدان مشعل");for(const[name,area]of Object.entries(MANSOURA_AREA_DEFAULTS)){const q=previewDeliveryQuote(DEFAULT_DELIVERY_PRICING,"المنصورة",name);expect(q.feeEGP).toBe(area.feeEGP);if(area.local)expect(q.feeEGP).toBeLessThanOrEqual(30);else expect(q.feeEGP).toBeGreaterThan(30);}});
it("neighborhood overrides are editable but cannot be borrowed by unrelated cities",()=>{const settings=parseDeliveryPricing({...DEFAULT_DELIVERY_PRICING,zoneOverrides:{"المنصورة|ميدان مشعل":22}});expect(previewDeliveryQuote(settings,"المنصورة","ميدان مشعل")).toMatchObject({feeEGP:22,estimated:false});expect(()=>previewDeliveryQuote(settings,"المعادي","ميدان مشعل")).toThrow("unsupported_zone");expect(()=>parseDeliveryPricing({...settings,zoneOverrides:{"المعادي|ميدان مشعل":22}})).toThrow("invalid_pricing");});

it("old settings keep peak disabled; valid peak affects new tariff calculations",()=>{const old={...DEFAULT_DELIVERY_PRICING};delete (old as Partial<typeof old>).peakRule;expect(parseDeliveryPricing(old).peakRule).toBeNull();const settings=parseDeliveryPricing({...old,peakRule:{enabled:true,start:"18:00",end:"22:00",percent:5}});expect(liveDeliveryFee(settings,30,new Date("2026-12-12T17:00:00Z"))).toBe(32);expect(liveDeliveryFee(settings,30,new Date("2026-12-12T12:00:00Z"))).toBe(30);expect(()=>parseDeliveryPricing({...old,peakRule:{enabled:true,start:"18:00",end:"18:00",percent:5}})).toThrow("invalid_pricing");});

it("stores independent neighborhood routes without inventing unsaved prices", async()=>{
 const settings=parseDeliveryPricing({...DEFAULT_DELIVERY_PRICING,zoneOverrides:{"area:شارع بورسعيد|area:توريل":35,"area:توريل|area:شارع بورسعيد":40}});
 expect(previewMansouraRoute(settings,"شارع بورسعيد","توريل").feeEGP).toBe(35);
 expect(previewMansouraRoute(settings,"توريل","شارع بورسعيد").feeEGP).toBe(40);
 expect(previewMansouraRoute(settings,"شارع بورسعيد","شارع الترعة").feeEGP).toBeNull();
 await saveDeliveryPricing(settings,0,"admin1");
 expect(previewMansouraRoute((await loadDeliveryPricing()).settings,"شارع بورسعيد","توريل").feeEGP).toBe(35);
 expect(()=>previewMansouraRoute(settings,"شارع غير معروف","توريل")).toThrow("unsupported_zone");
});

it("offers an offline road estimate only when both representative points are mapped",()=>{
 const q=previewMansouraRoute(DEFAULT_DELIVERY_PRICING,"مساكن مشعل","شارع بورسعيد");
 expect(q.km).toBe(1.69);expect(q.feeEGP).toBe(20);expect(q.estimated).toBe(true);
 const manual=parseDeliveryPricing({...DEFAULT_DELIVERY_PRICING,zoneOverrides:{"area:مساكن مشعل|area:شارع بورسعيد":37}});
 expect(previewMansouraRoute(manual,"مساكن مشعل","شارع بورسعيد")).toMatchObject({km:1.69,feeEGP:37,estimated:false});
 expect(previewMansouraRoute(DEFAULT_DELIVERY_PRICING,"مساكن مشعل","شارع الترعة")).toMatchObject({km:null,feeEGP:null});
});
