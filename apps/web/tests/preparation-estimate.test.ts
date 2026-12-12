import { expect, it } from "vitest";
import { assignedPreparationMessage, bridgePreparationEstimate } from "../lib/preparation-estimate";
const old = { estimatedAt: "2026-12-11T00:00:00.000Z", estimatedReadyAt: "2026-12-11T00:30:00.000Z", needsReview: true };
it("uses the standard window for linked food, including historical long estimates", () => {
 for (const estimate of [null, old]) expect(bridgePreparationEstimate("food", estimate)).toEqual({suppliedMinutes:null,needsReview:false,defaultRange:true});
 expect(bridgePreparationEstimate("standalone", old)).toEqual({suppliedMinutes:30,needsReview:true,defaultRange:false});
 expect(bridgePreparationEstimate(null, null).defaultRange).toBe(false);
});
it("displays the window rather than an old 30 minute countdown or large-order warning", () => {
 const message=assignedPreparationMessage({requestKind:"food",readyAt:null,preparation:old},Date.parse("2026-12-11T00:03:00.000Z"));
 expect(message).toContain("١٠–١٥"); expect(message).not.toContain("27"); expect(message).not.toContain("طلب كبير");
 expect(message).toContain("الجاهزية يؤكدها المطبخ");
});
it("never turns an elapsed estimate into ready; actual readiness wins", () => {
 const order={requestKind:"food" as const,readyAt:null,preparation:old};
 expect(assignedPreparationMessage(order,Date.parse("2026-12-11T02:00:00Z"))).not.toBe("جاهز للاستلام");
 expect(assignedPreparationMessage({...order,readyAt:"2026-12-11T00:08:00Z"},null)).toBe("جاهز للاستلام");
});
it("keeps standalone estimates and review notices independent", () => {
 const order={requestKind:"standalone" as const,readyAt:null,preparation:old};
 expect(assignedPreparationMessage(order,Date.parse("2026-12-11T00:03:00Z"))).toContain("27 دقيقة");
 expect(assignedPreparationMessage(order,null)).toContain("مراجعة");
 expect(assignedPreparationMessage({...order,readyAt:"2026-12-11T00:08:00Z"},null)).toBe("جاهز للاستلام");
});
