import {it,expect,vi,beforeEach} from "vitest";
const mocks=vi.hoisted(()=>({ack:vi.fn(),authorize:vi.fn()}));vi.mock("@/lib/wasl-access",()=>({authorizeWasl:mocks.authorize}));vi.mock("@/lib/courier-actionable-ack",()=>({acknowledgeActionable:mocks.ack}));
import {POST} from "../app/api/wasl/courier-push-ack/route";
const id="c5bda3ca-ec2c-4db6-9e51-158b0445820a";
const req=(body:unknown,q="")=>new Request("https://example.test/api/wasl/courier-push-ack"+q,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
beforeEach(()=>{mocks.ack.mockReset();mocks.ack.mockResolvedValue(undefined);mocks.authorize.mockResolvedValue({id:"account",role:"courier"})});
it("accepts only a random receipt with no other fields and reveals no status",async()=>{
 expect((await POST(req({ack:id}))).status).toBe(204);expect(mocks.ack).toHaveBeenCalledWith(id,"account");
 for(const v of [{ack:"bad"},{ack:id,ref:"SX-1"},{}])expect((await POST(req(v))).status).toBe(400);
 expect((await POST(req({ack:id},"?x=1"))).status).toBe(400);expect(mocks.ack).toHaveBeenCalledTimes(1);
});
it("reports a retryable failure without leaking server errors",async()=>{mocks.ack.mockRejectedValue(Error("secret"));const r=await POST(req({ack:id}));expect(r.status).toBe(503);expect(await r.text()).not.toContain("secret")});

it("rejects unauthenticated users and other roles",async()=>{
 mocks.authorize.mockResolvedValueOnce(new Response(null,{status:401}));expect((await POST(req({ack:id}))).status).toBe(401);
 mocks.authorize.mockResolvedValueOnce({id:"other",role:"merchant"});expect((await POST(req({ack:id}))).status).toBe(403);expect(mocks.ack).not.toHaveBeenCalled();
});
