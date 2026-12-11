import {it,expect,vi} from "vitest";
import {runActionableFallbackCycle} from "../lib/courier-actionable-fallback";
import {FcmError} from "../lib/fcm-sender";
import type {Principal} from "../lib/wasl-auth";
const c={token:"device",ref:"SX-1",ack:"receipt",user:{id:"a",role:"courier"} as Principal};
const setup=()=>({list:vi.fn().mockResolvedValue([c]),claim:vi.fn().mockResolvedValue(true),eligible:vi.fn().mockResolvedValue(true),pending:vi.fn().mockResolvedValue(true),send:vi.fn().mockResolvedValue(undefined),done:vi.fn().mockResolvedValue(undefined),retry:vi.fn().mockResolvedValue(undefined),unregister:vi.fn().mockResolvedValue(undefined)});
it("sends a generic fallback only after exclusive claim, eligibility and no receipt",async()=>{const o=setup();await runActionableFallbackCycle(o);expect(o.send).toHaveBeenCalledWith("device","receipt");expect(o.done).toHaveBeenCalledOnce();expect(o.retry).not.toHaveBeenCalled()});
it("stops if another worker claims, if the offer expired, or if a receipt arrived",async()=>{
 let o=setup();o.claim.mockResolvedValue(false);await runActionableFallbackCycle(o);expect(o.send).not.toHaveBeenCalled();
 o=setup();o.eligible.mockResolvedValue(false);await runActionableFallbackCycle(o);expect(o.send).not.toHaveBeenCalled();expect(o.done).toHaveBeenCalledOnce();
 o=setup();o.pending.mockResolvedValue(false);await runActionableFallbackCycle(o);expect(o.send).not.toHaveBeenCalled();
});
it("retries temporary errors and removes unregistered devices",async()=>{
 let o=setup();o.send.mockRejectedValue(new FcmError("fcm_failed"));await runActionableFallbackCycle(o);expect(o.retry).toHaveBeenCalledOnce();
 o=setup();o.send.mockRejectedValue(new FcmError("fcm_unregistered"));await runActionableFallbackCycle(o);expect(o.unregister).toHaveBeenCalledWith("device");expect(o.retry).not.toHaveBeenCalled();
});
