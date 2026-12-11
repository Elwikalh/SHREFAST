import { beforeEach, expect, it, vi } from "vitest";
const mocks=vi.hoisted(()=>({authorize:vi.fn(),claim:vi.fn()}));
vi.mock("@/lib/wasl-access",()=>({authorizeWasl:mocks.authorize}));
vi.mock("@/lib/freelance-dispatch",()=>({claimFreelanceOffer:mocks.claim,DispatchError:class extends Error{constructor(public code:string,public status:number){super(code)}}}));
import { POST } from "../app/api/wasl/freelance/notification-claim/route";
import { DispatchError } from "../lib/freelance-dispatch";
const request=(body:unknown,query="")=>new Request("https://example.test/api/wasl/freelance/notification-claim"+query,{method:"POST",headers:{"Content-Type":"application/json",Origin:"https://example.test"},body:JSON.stringify(body)});
beforeEach(()=>{vi.clearAllMocks();mocks.authorize.mockResolvedValue({id:"account-a",role:"courier"});mocks.claim.mockResolvedValue({ref:"SX-1",status:"accepted",replayed:false});});
it("requires an authenticated courier",async()=>{
 mocks.authorize.mockResolvedValueOnce(Response.json({ok:false},{status:401}));expect((await POST(request({accountId:"account-a",orderRef:"SX-1"}))).status).toBe(401);
 mocks.authorize.mockResolvedValueOnce({id:"account-a",role:"merchant"});expect((await POST(request({accountId:"account-a",orderRef:"SX-1"}))).status).toBe(403);
 expect(mocks.claim).not.toHaveBeenCalled();
});
it("rejects a stale notification from another signed-in account",async()=>{
 const r=await POST(request({accountId:"account-b",orderRef:"SX-1"}));expect(r.status).toBe(403);expect((await r.json()).error).toBe("session_changed");expect(mocks.claim).not.toHaveBeenCalled();
});
it("rejects extra fields and query parameters",async()=>{
 for(const b of [{accountId:"account-a",orderRef:"SX-1",role:"admin"},{accountId:"account-a"},{accountId:1,orderRef:"SX-1"}])expect((await POST(request(b))).status).toBe(400);
 expect((await POST(request({accountId:"account-a",orderRef:"SX-1"},"?accountId=x"))).status).toBe(400);expect(mocks.claim).not.toHaveBeenCalled();
});
it("uses the existing atomic claim, never the account ID as authentication",async()=>{
 const r=await POST(request({accountId:"account-a",orderRef:"SX-1"}));expect(r.status).toBe(200);expect(r.headers.get("cache-control")).toBe("no-store");
 expect(mocks.claim).toHaveBeenCalledWith({id:"account-a",role:"courier"},{orderRef:"SX-1"});
});
it("reports the server's real offer conflict and hides unexpected errors",async()=>{
 mocks.claim.mockRejectedValueOnce(new DispatchError("offer_unavailable",409));let r=await POST(request({accountId:"account-a",orderRef:"SX-1"}));expect(r.status).toBe(409);expect((await r.json()).error).toBe("offer_unavailable");
 mocks.claim.mockRejectedValueOnce(Error("private"));r=await POST(request({accountId:"account-a",orderRef:"SX-1"}));expect(r.status).toBe(503);expect(await r.text()).not.toContain("private");
});
