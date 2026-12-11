import { beforeEach, expect, it, vi } from "vitest";
const mocks=vi.hoisted(()=>({authorize:vi.fn(),session:vi.fn(),register:vi.fn()}));
vi.mock("@/lib/wasl-access",()=>({authorizeWasl:mocks.authorize}));
vi.mock("@/lib/wasl-auth",()=>({sessionToken:mocks.session,ensureAuthTables:vi.fn()}));
vi.mock("@/lib/courier-device",async original=>{const real=await original<Record<string,unknown>>();return {...real,registerCourierDevice:mocks.register}});
import { POST } from "../app/api/wasl/courier-device/route";
const device="f".repeat(64);
const request=(body:unknown,query="")=>new Request("https://example.test/api/wasl/courier-device"+query,{method:"POST",headers:{"Content-Type":"application/json",Origin:"https://example.test"},body:JSON.stringify(body)});
beforeEach(()=>{vi.clearAllMocks();mocks.authorize.mockResolvedValue({id:"server-id",role:"courier"});mocks.session.mockReturnValue("a".repeat(64));mocks.register.mockResolvedValue(undefined)});
it("requires origin/auth and a courier role",async()=>{
 mocks.authorize.mockResolvedValueOnce(Response.json({ok:false},{status:401}));expect((await POST(request({token:device}))).status).toBe(401);
 mocks.authorize.mockResolvedValueOnce({id:"x",role:"admin"});expect((await POST(request({token:device}))).status).toBe(403);
 expect(mocks.register).not.toHaveBeenCalled();
});
it("rejects identity overrides and malformed tokens",async()=>{
 for(const body of [{token:device,accountId:"other"},{token:"short"},{token:"a".repeat(31)+" "}]) expect((await POST(request(body))).status).toBe(400);
 expect((await POST(request({token:device},"?accountId=x"))).status).toBe(400);
 expect(mocks.register).not.toHaveBeenCalled();
});
it("binds a token to the authenticated session, without returning it",async()=>{
 const r=await POST(request({token:device}));expect(r.status).toBe(200);expect(r.headers.get("cache-control")).toBe("no-store");
 expect(mocks.register).toHaveBeenCalledWith("server-id","a".repeat(64),device);expect(await r.text()).not.toContain(device);
});
it("never leaks token or server errors",async()=>{
 mocks.register.mockRejectedValueOnce(Error(device));const r=await POST(request({token:device}));expect(r.status).toBe(503);expect(await r.text()).not.toContain(device);
});

it("registers the updated notification capability and rejects unrecognised versions",async()=>{
 const response=await POST(request({token:device,notificationVersion:2}));
 expect(response.status).toBe(200);expect(mocks.register).toHaveBeenCalledWith("server-id","a".repeat(64),device,2);
 for(const version of [0,5,"2",null]) expect((await POST(request({token:device,notificationVersion:version}))).status).toBe(400);
});

it("registers the system-ringtone protocol",async()=>{
 const r=await POST(request({token:device,notificationVersion:3}));expect(r.status).toBe(200);
 expect(mocks.register).toHaveBeenCalledWith("server-id","a".repeat(64),device,3);
});

it("registers the actionable offer protocol",async()=>{
 const r=await POST(request({token:device,notificationVersion:4}));expect(r.status).toBe(200);
 expect(mocks.register).toHaveBeenCalledWith("server-id","a".repeat(64),device,4);
});
