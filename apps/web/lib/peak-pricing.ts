/** Pure, opt-in peak surcharge calculations. No pricing route uses these yet. */
export type PeakPricingRule = {
  enabled: boolean;
  start: string;
  end: string;
  percent: number;
};

const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const minuteOfDay = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export function validatePeakPricingRule(value: unknown): PeakPricingRule {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("invalid_peak_rule");
  const v = value as Record<string, unknown>;
  if (Object.keys(v).sort().join(",") !== "enabled,end,percent,start" ||
      typeof v.enabled !== "boolean" || typeof v.start !== "string" || typeof v.end !== "string" ||
      !TIME.test(v.start) || !TIME.test(v.end) || v.start === v.end ||
      !Number.isSafeInteger(v.percent) || (v.percent as number) < 1 || (v.percent as number) > 100)
    throw Error("invalid_peak_rule");
  return { enabled: v.enabled, start: v.start, end: v.end, percent: v.percent as number };
}

const cairoClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

/** Inclusive start, exclusive end; crossing midnight is supported. */
export function peakApplies(rule: PeakPricingRule, instant: Date): boolean {
  const clean = validatePeakPricingRule(rule);
  if (!(instant instanceof Date) || !Number.isFinite(instant.getTime())) throw Error("invalid_time");
  if (!clean.enabled) return false;
  const parts = cairoClock.formatToParts(instant);
  const h = Number(parts.find(part => part.type === "hour")?.value);
  const m = Number(parts.find(part => part.type === "minute")?.value);
  if (!Number.isInteger(h) || !Number.isInteger(m)) throw Error("invalid_time");
  const now = h * 60 + m, start = minuteOfDay(clean.start), end = minuteOfDay(clean.end);
  return start < end ? now >= start && now < end : now >= start || now < end;
}

/** Whole-pound base; when active round the total upward to the next pound. */
export function applyPeakPricing(baseEGP: number, rule: PeakPricingRule, instant: Date): number {
  if (!Number.isSafeInteger(baseEGP) || baseEGP < 0 || baseEGP > 1_000_000) throw Error("invalid_base_fee");
  if (!peakApplies(rule, instant)) return baseEGP;
  return Math.ceil(baseEGP * (100 + rule.percent) / 100);
}
