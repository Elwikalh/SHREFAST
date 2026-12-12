/** UI grouping for the existing pricing keys only. This is not an Egyptian address database. */
import { MANSOURA_AREA_DEFAULTS } from "./mansoura-pricing-areas";
export type PricingPlace = { governorate: string; city: string };
const groups: Array<{governorate:string; city:string; names:string[]}> = [
  { governorate:"القاهرة", city:"القاهرة", names:["المعادي","مصر الجديدة","مدينة نصر","وسط البلد","المقطم","شبرا"] },
  { governorate:"القاهرة", city:"القاهرة الجديدة", names:["التجمع الخامس","الرحاب"] },
  { governorate:"الجيزة", city:"الجيزة", names:["الهرم","المهندسين","الدقي","الفيصل","إمبابة"] },
  { governorate:"الجيزة", city:"6 أكتوبر", names:["6 أكتوبر"] },
  { governorate:"الجيزة", city:"الشيخ زايد", names:["الشيخ زايد"] },
  { governorate:"الإسكندرية", city:"الإسكندرية", names:["سموحة","محرم بك","العجمي","سيدي بشر","منتزه"] },
  { governorate:"الإسكندرية", city:"برج العرب", names:["برج العرب"] },
  { governorate:"الدقهلية", city:"المنصورة", names:["المنصورة","ميدان مشعل"] },
  { governorate:"الدقهلية", city:"طلخا", names:["طلخا"] },
  { governorate:"الدقهلية", city:"ميت غمر", names:["ميت غمر"] },
  { governorate:"الدقهلية", city:"دكرنس", names:["دكرنس"] },
  { governorate:"الغربية", city:"طنطا", names:["طنطا"] },
  { governorate:"الغربية", city:"المحلة الكبرى", names:["المحلة الكبرى"] },
  { governorate:"الغربية", city:"كفر الزيات", names:["كفر الزيات"] },
  { governorate:"أسيوط", city:"أسيوط", names:["أسيوط"] },
  { governorate:"أسيوط", city:"ديروط", names:["ديروط"] },
  { governorate:"أسيوط", city:"أبنوب", names:["أبنوب"] },
  { governorate:"بورسعيد", city:"بورسعيد", names:["بورسعيد"] },
  { governorate:"بورسعيد", city:"بورفؤاد", names:["بورفؤاد"] },
  { governorate:"السويس", city:"السويس", names:["السويس","الأربعين"] },
];
const index = new Map<string, PricingPlace>();
for (const {governorate,city,names} of groups) for (const name of names) {
  if (index.has(name)) throw Error("duplicate_pricing_location");
  index.set(name,{governorate,city});
}
/** Seed list includes villages and surrounding places; don't label them all as Mansoura city. */
export function pricingPlace(name:string):PricingPlace {
  const existing=index.get(name);
  if(existing) return existing;
  if(Object.hasOwn(MANSOURA_AREA_DEFAULTS,name)) return {governorate:"الدقهلية",city:"مناطق المنصورة ومحيطها — تحتاج تصنيف"};
  return {governorate:"غير مصنفة",city:"تحتاج تصنيف"};
}
const uniqueSorted=(values:string[])=>[...new Set(values)].sort((a,b)=>a.localeCompare(b,"ar"));
export const availableGovernorates=(names:string[])=>uniqueSorted(names.map(name=>pricingPlace(name).governorate));
export const availableCities=(names:string[],gov:string)=>uniqueSorted(names.filter(name=>pricingPlace(name).governorate===gov).map(name=>pricingPlace(name).city));
export const locationsIn=(names:string[],gov:string,city:string)=>names.filter(name=>{const p=pricingPlace(name);return p.governorate===gov&&p.city===city;});
