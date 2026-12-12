import {beforeEach,expect,it,vi} from "vitest";
const f=vi.hoisted(()=>({auth:vi.fn(),quote:vi.fn(),order:vi.fn()}));
vi.mock("@/lib/wasl-access",()=>({authorizeWasl:f.auth}));
vi.mock("@/lib/merchant-distance-orders",()=>({createMerchantDistanceQuote:f.quote,createMerchantDistanceOrder:f.order}));
vi.mock("@/lib/wasl-store",()=>({waslOrderToClient:(x:unknown)=>x}));
import {POST as quote} from "../app/api/wasl/merchant/distance-quotes/route";
import {POST as order} from "../app/api/wasl/merchant/distance-orders/route";
const request=(body:unknown)=>new Request("https://example.test/api",{method:"POST",body:JSON.stringify(body)});
const q={latitude:31.05,longitude:31.37,destinationZone:"المشاية",destinationAddress:"شارع المشاية"};
const o={quoteId:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",destinationZone:"المشاية",destinationAddress:"شارع المشاية",fee:7};
beforeEach(()=>{vi.clearAllMocks();f.auth.mockResolvedValue({role:"merchant",ref:"server-owner"});f.quote.mockResolvedValue({quoteId:o.quoteId,suggestedFeeEGP:25});f.order.mockResolvedValue({ref:"SX-1",fee:7});});
it("calculates for the authenticated merchant and rejects supplied identity",async()=>{
 const res=await quote(request(q));expect(res.status).toBe(200);expect(res.headers.get("cache-control")).toContain("no-store");
 expect(f.quote).toHaveBeenCalledWith("server-owner",{latitude:q.latitude,longitude:q.longitude},q.destinationZone,q.destinationAddress);
 expect((await quote(request({...q,merchantRef:"someone-else"}))).status).toBe(400);
 expect((await quote(request({...q,latitude:91}))).status).toBe(400);
});
it("keeps restaurant offer exact and does not allow owner or destination overrides",async()=>{
 expect((await order(request(o))).status).toBe(201);expect(f.order).toHaveBeenCalledWith("server-owner",expect.objectContaining({fee:7,quoteId:o.quoteId}));
 expect((await order(request({...o,merchantRef:"other"}))).status).toBe(400);
 expect((await order(request({...o,fee:1.5}))).status).toBe(400);
 f.order.mockRejectedValueOnce(Error("quote_unavailable"));expect((await order(request(o))).status).toBe(409);
});
it("does not expose endpoints to a courier",async()=>{
 f.auth.mockResolvedValue({role:"courier",ref:"courier"});expect((await quote(request(q))).status).toBe(403);expect((await order(request(o))).status).toBe(403);
 expect(f.quote).not.toHaveBeenCalled();expect(f.order).not.toHaveBeenCalled();
});
