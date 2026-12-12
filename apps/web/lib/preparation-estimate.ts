/** Trusted bridge estimates are durations, never readiness events. */
export type BridgePreparation = { estimatedAt?: string; estimatedReadyAt?: string | null; needsReview?: boolean } | null;
export function bridgePreparationEstimate(kind: string | null, preparation: BridgePreparation) {
 // Only signed El7bbob food orders use the restaurant's standard window.
 // Old stored estimates are left intact; the window is informational, not readiness.
 if (kind === "food") return { suppliedMinutes: null, needsReview: false, defaultRange: true };
 const needsReview = preparation?.needsReview === true;
 const start = preparation?.estimatedAt ? Date.parse(preparation.estimatedAt) : NaN;
 const end = preparation?.estimatedReadyAt ? Date.parse(preparation.estimatedReadyAt) : NaN;
 const difference = (end - start) / 60000;
 const suppliedMinutes = Number.isFinite(difference) && difference >= 0 && difference <= 180 ? Math.ceil(difference) : null;
 return { suppliedMinutes, needsReview, defaultRange: false };
}

/** Actual readiness always takes precedence over an estimate. */
export function assignedPreparationMessage(order: { requestKind?: "food" | "standalone"; readyAt: string | null; preparation: BridgePreparation }, now: number | null): string {
 if (order.readyAt) return "جاهز للاستلام";
 if (order.requestKind === "food") return "تجهيز وتعبئة الحبوب عادةً ١٠–١٥ دقيقة من وقت الطلب تقريبًا؛ الجاهزية يؤكدها المطبخ";
 const readyAt = order.preparation?.estimatedReadyAt ? Date.parse(order.preparation.estimatedReadyAt) : NaN;
 const remaining = Number.isFinite(readyAt) && now !== null ? Math.ceil((readyAt - now) / 60000) : null;
 const base = remaining === null ? "جارٍ التجهيز — الوقت لم يُحدد" : remaining > 0 ? `متبقي تقريبًا ${remaining} دقيقة` : "انتهى التقدير — ننتظر تأكيد المطبخ";
 return base + (order.preparation?.needsReview ? " · تقدير يحتاج مراجعة؛ راجع المطبخ" : "");
}
