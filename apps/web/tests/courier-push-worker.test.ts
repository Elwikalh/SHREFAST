import { expect,it,vi } from "vitest";
import { FcmError } from "../lib/fcm-sender";
import { runPushCycle } from "../lib/courier-push-worker";
import type {Principal} from "../lib/wasl-auth";
const user={id:"account",ref:"CRX-1",role:"courier"} as Principal;
function setup(){return {list:vi.fn().mockResolvedValue([{token:"device",user}]),offers:vi.fn().mockResolvedValue({offers:[{ref:"SX-1"},{ref:"SX-2"}]}),
 claim:vi.fn().mockResolvedValue(true),sent:vi.fn().mockResolvedValue(undefined),retry:vi.fn().mockResolvedValue(undefined),
 unregister:vi.fn().mockResolvedValue(undefined),send:vi.fn().mockResolvedValue(undefined)};}
it("sends generic notification only after eligibility and an exclusive claim",async()=>{
 const o=setup();await runPushCycle(o);expect(o.offers).toHaveBeenCalledWith(user);expect(o.send).toHaveBeenCalledOnce();expect(o.send).toHaveBeenCalledWith("device");
 expect(o.claim.mock.calls[0]).toHaveLength(4);expect(o.sent.mock.calls[0]).toEqual(o.claim.mock.calls[0]!.slice(0,3));expect(o.retry).not.toHaveBeenCalled();
});
it("does not send for ineligible couriers or already-claimed offers",async()=>{
 const o=setup();o.offers.mockResolvedValueOnce({offers:[]});await runPushCycle(o);expect(o.send).not.toHaveBeenCalled();
 o.offers.mockResolvedValue({offers:[{ref:"SX-1"}]});o.claim.mockResolvedValue(false);await runPushCycle(o);expect(o.send).not.toHaveBeenCalled();
});
it("retries temporary failures without exposing customer data",async()=>{
 const o=setup();o.send.mockRejectedValueOnce(new FcmError("fcm_failed"));await runPushCycle(o);expect(o.retry).toHaveBeenCalledOnce();expect(o.sent).not.toHaveBeenCalled();
});
it("removes invalid device tokens but does not retry them",async()=>{
 const o=setup();o.send.mockRejectedValueOnce(new FcmError("fcm_unregistered"));await runPushCycle(o);expect(o.unregister).toHaveBeenCalledWith("device");expect(o.retry).not.toHaveBeenCalled();
});
it("continues after eligibility fails for one device",async()=>{
 const o=setup();o.list.mockResolvedValue([{token:"one",user},{token:"two",user}]);o.offers.mockRejectedValueOnce(Error("unavailable"));
 await runPushCycle(o);expect(o.send).toHaveBeenCalledWith("two");expect(o.send).not.toHaveBeenCalledWith("one");
});

it("selects ringtone capability only for the new app",async()=>{
 const o=setup();o.list.mockResolvedValue([{token:"new-device",user,notificationVersion:2}]);
 await runPushCycle(o);expect(o.send).toHaveBeenCalledWith("new-device","offer",2);
});

it("routes the system ringtone protocol without changing the legacy path",async()=>{
 const o=setup();o.list.mockResolvedValue([{token:"v3-device",user,notificationVersion:3}]);
 await runPushCycle(o);expect(o.send).toHaveBeenCalledWith("v3-device","offer",3);
});
it("v4 prepares an account-bound delivery before sending only safe offer details",async()=>{
 const o=setup();o.list.mockResolvedValue([{token:"v4",user,notificationVersion:4}]);
 o.offers.mockResolvedValue({offers:[{ref:"SX-1",merchantName:"Shop",pickupZone:"A",destinationZone:"B",feeEGP:20,customerPhone:"private"}]});
 const prepareActionable=vi.fn(),sendActionable=vi.fn();await runPushCycle({...o,prepareActionable,sendActionable});
 expect(prepareActionable).toHaveBeenCalledOnce();expect(sendActionable).toHaveBeenCalledOnce();expect(o.send).not.toHaveBeenCalled();
 expect(sendActionable.mock.calls[0]![1]).toEqual({ack:expect.any(String),account:"account",ref:"SX-1",merchant:"Shop",pickup:"A",destination:"B",fee:"20"});
 expect(prepareActionable.mock.invocationCallOrder[0]).toBeLessThan(sendActionable.mock.invocationCallOrder[0]!);
});
it("v4 falls back to the familiar generic push if preview details are incomplete",async()=>{
 const o=setup();o.list.mockResolvedValue([{token:"v4",user,notificationVersion:4}]);
 const prepareActionable=vi.fn(),sendActionable=vi.fn();await runPushCycle({...o,prepareActionable,sendActionable});
 expect(prepareActionable).not.toHaveBeenCalled();expect(sendActionable).not.toHaveBeenCalled();expect(o.send).toHaveBeenCalledWith("v4","offer",3);
});
