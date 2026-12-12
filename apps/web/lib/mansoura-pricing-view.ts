import { MANSOURA_AREA_DEFAULTS } from "./mansoura-pricing-areas";

/** Shows the existing Mansoura reference-price list, including nearby areas. */
export function filterMansouraPricing<T extends { toZone: string }>(items: T[], query: string): T[] {
  const search = query.trim();
  return items.filter(item => Object.hasOwn(MANSOURA_AREA_DEFAULTS, item.toZone) && item.toZone.includes(search));
}
