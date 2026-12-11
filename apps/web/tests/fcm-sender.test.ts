import { generateKeyPairSync,createVerify } from "node:crypto";
import { expect,it,vi } from "vitest";
import { createFcmSender,parseFcmConfig } from "../lib/fcm-sender";
const {privateKey,publicKey}=generateKeyPairSync("rsa",{modulusLength:2048,privateKeyEncoding:{type:"pkcs8",format:"pem"},publicKeyEncoding:{type:"spki",format:"pem"}});
const raw=JSON.stringify({type:"service_account",project_id:"sharefast-test",client_email:"sender@sharefast-test.iam.gserviceaccount.com",private_key:privateKey});
const config=parseFcmConfig(raw);
it("rejects malformed, mismatched and non-service credentials without leaking them",()=>{
 for(const v of [undefined,"not-json",JSON.stringify({type:"service_account",project_id:"sharefast-test",client_email:"x@other.iam.gserviceaccount.com",private_key:privateKey})]) {
  expect(()=>parseFcmConfig(v)).toThrow("not_configured");
 }
});
it("signs scoped OAuth assertions and sends generic high-priority messages without PII",async()=>{
 const fetcher=vi.fn().mockResolvedValueOnce(Response.json({access_token:"mock-access",expires_in:3600})).mockResolvedValueOnce(Response.json({name:"ok"}));
 const sender=createFcmSender(config,{fetch:fetcher as typeof fetch,now:()=>1700000000000});await sender.send("test-device-token");
 const [url,request]=fetcher.mock.calls[0] as [string,RequestInit];expect(url).toBe("https://oauth2.googleapis.com/token");
 const jwt=(request.body as URLSearchParams).get("assertion")!;const [header,payload,signature]=jwt.split(".");
 const verifier=createVerify("RSA-SHA256");verifier.update(header+"."+payload);verifier.end();expect(verifier.verify(publicKey,Buffer.from(signature!,"base64url"))).toBe(true);
 expect(JSON.parse(Buffer.from(payload!,"base64url").toString())).toMatchObject({scope:"https://www.googleapis.com/auth/firebase.messaging",iss:config.clientEmail});
 const [fcmUrl,fcmRequest]=fetcher.mock.calls[1] as [string,RequestInit];expect(fcmUrl).toContain("/projects/sharefast-test/messages:send");
 const body=JSON.parse(fcmRequest.body as string);expect(body.message).toEqual({token:"test-device-token",
  notification:{title:"طلب توصيل جديد",body:"افتح شير فاست لمعرفة التفاصيل."},
  android:{priority:"high",ttl:"60s",notification:{channel_id:"courier_offers",icon:"ic_notification",notification_priority:"PRIORITY_HIGH",default_sound:true,default_vibrate_timings:true}},
  data:{kind:"courier_offer"}});
 expect(JSON.stringify(body)).not.toMatch(/customer|phone|address|name/);
});
it("reuses authorization and classifies unregistered devices",async()=>{
 const fetcher=vi.fn().mockResolvedValueOnce(Response.json({access_token:"x",expires_in:3600}))
 .mockResolvedValueOnce(Response.json({ok:true})).mockResolvedValueOnce(Response.json({error:{details:[{errorCode:"UNREGISTERED"}]}},{status:404}));
 const sender=createFcmSender(config,{fetch:fetcher as typeof fetch});await sender.send("device-a");await expect(sender.send("device-b")).rejects.toMatchObject({code:"fcm_unregistered"});expect(fetcher).toHaveBeenCalledTimes(3);
});
it("does not leak response bodies or credentials when authentication fails",async()=>{
 const fetcher=vi.fn().mockRejectedValue(Error("secret-token"));const sender=createFcmSender(config,{fetch:fetcher as typeof fetch});
 await expect(sender.send("secret-device")).rejects.toThrow("oauth_failed");
});
it("sends a distinct generic kitchen-ready message without customer or order information",async()=>{
 const fetcher=vi.fn().mockResolvedValueOnce(Response.json({access_token:"mock",expires_in:3600})).mockResolvedValueOnce(Response.json({name:"ok"}));
 await createFcmSender(config,{fetch:fetcher as typeof fetch}).send("device","ready");
 const body=JSON.parse((fetcher.mock.calls[1]![1] as RequestInit).body as string);
 expect(body.message.notification).toEqual({title:"الطلب جاهز للاستلام",body:"افتح شير فاست وراجع رحلتك."});
 expect(body.message.data).toEqual({kind:"courier_ready"});expect(body.message.android.priority).toBe("high");
 expect(JSON.stringify(body)).not.toMatch(/customer|phone|address|order_ref/);
});

it("targets the ringtone channel only when the updated app registered support",async()=>{
 const fetcher=vi.fn().mockResolvedValueOnce(Response.json({access_token:"mock",expires_in:3600})).mockResolvedValueOnce(Response.json({name:"ok"}));
 await createFcmSender(config,{fetch:fetcher as typeof fetch}).send("device","ready",2);
 const body=JSON.parse((fetcher.mock.calls[1]![1] as RequestInit).body as string);
 expect(body.message.android.notification).toMatchObject({channel_id:"courier_alerts_v2",sound:"courier_ring"});
 expect(body.message.android.notification).not.toHaveProperty("default_sound");
 expect(body.message.data.kind).toBe("courier_ready");
});

it("uses the system ringtone channel only for the newest Android version",async()=>{
 const fetcher=vi.fn().mockResolvedValueOnce(Response.json({access_token:"mock",expires_in:3600})).mockResolvedValueOnce(Response.json({name:"ok"}));
 await createFcmSender(config,{fetch:fetcher as typeof fetch}).send("device","offer",3);
 const body=JSON.parse((fetcher.mock.calls[1]![1] as RequestInit).body as string);
 expect(body.message.android.notification).toMatchObject({channel_id:"courier_alerts_v3",default_sound:true});
 expect(body.message.android.notification).not.toHaveProperty("sound");
});
it("sends actionable data without private customer fields and a matching generic fallback tag",async()=>{
 const fetcher=vi.fn().mockResolvedValueOnce(Response.json({access_token:"mock",expires_in:3600})).mockResolvedValue(Response.json({name:"ok"}));
 const sender=createFcmSender(config,{fetch:fetcher as typeof fetch});
 const ack="c5bda3ca-ec2c-4db6-9e51-158b0445820a";
 await sender.sendActionable("device",{ack,account:"account",ref:"SX-1",merchant:"Shop",pickup:"A",destination:"B",fee:"20"});
 await sender.sendOfferFallback("device",ack);
 const action=JSON.parse((fetcher.mock.calls[1]![1] as RequestInit).body as string).message;
 const fallback=JSON.parse((fetcher.mock.calls[2]![1] as RequestInit).body as string).message;
 expect(action).not.toHaveProperty("notification");expect(action.android).toEqual({priority:"high",ttl:"60s"});
 expect(action.data).toEqual({protocol:"actionable-v1",ack,account:"account",ref:"SX-1",merchant:"Shop",pickup:"A",destination:"B",fee:"20"});
 expect(fallback.android.notification.tag).toBe("offer-"+ack);expect(fallback.notification.title).toBe("طلب توصيل جديد");
 expect(JSON.stringify(action)).not.toMatch(/customer|phone|address/);
});
