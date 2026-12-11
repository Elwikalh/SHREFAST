import {PGlite} from "@electric-sql/pglite";
import {PgDialect} from "drizzle-orm/pg-core";
import {type SQL} from "drizzle-orm";
import {beforeAll,beforeEach,afterAll,it,expect,vi} from "vitest";
const f=vi.hoisted(()=>({execute:vi.fn(),offers:vi.fn()}));
vi.mock("@el7bboB/db",()=>({db:f}));
vi.mock("../lib/courier-device",()=>({ensureCourierDevices:vi.fn(async()=>{})}));
vi.mock("../lib/freelance-dispatch",()=>({ensureFreelanceDispatch:vi.fn(async()=>{}),freelanceOffers:f.offers}));
import {ensurePushDeliveries,runDatabasePushCycle} from "../lib/courier-push-worker";
import {acknowledgeActionable} from "../lib/courier-actionable-ack";
import {runDatabaseActionableFallback} from "../lib/courier-actionable-fallback";
const db=new PGlite(),dialect=new PgDialect();
const offer={ref:"SX-1",merchantName:"Shop",pickupZone:"A",destinationZone:"B",feeEGP:20};
beforeAll(async()=>{
 f.execute.mockImplementation(async(q:SQL)=>{const c=dialect.sqlToQuery(q);return (await db.query(c.sql,c.params)).rows});
 await db.exec(`CREATE TABLE wasl_accounts(id text PRIMARY KEY,role text,status text,courier_ref text);
 CREATE TABLE wasl_courier_accounts(ref text PRIMARY KEY,name text,phone text,zone text,governorate text,address text,status text);
 CREATE TABLE wasl_sessions(token_hash text PRIMARY KEY,account_id text,expires_at timestamptz);
 CREATE TABLE sharefast_courier_devices(device_token text PRIMARY KEY,session_hash text,account_id text,updated_at timestamptz DEFAULT now(),notification_version integer NOT NULL DEFAULT 1);
 CREATE TABLE sharefast_freelance_availability(account_id text,courier_ref text,available boolean);
 CREATE TABLE wasl_orders(ref text PRIMARY KEY,status text DEFAULT 'searching',courier_ref text,courier text,company_ref text);
 INSERT INTO wasl_accounts VALUES('courier','courier','active','CRX-1');
 INSERT INTO wasl_courier_accounts VALUES('CRX-1','name','phone','zone','gov','address','active');
 INSERT INTO wasl_sessions VALUES('session','courier',now()+interval '1 day');
 INSERT INTO sharefast_courier_devices(device_token,session_hash,account_id,notification_version) VALUES('device','session','courier',4);
 INSERT INTO sharefast_freelance_availability VALUES('courier','CRX-1',true);
 INSERT INTO wasl_orders(ref) VALUES('SX-1');`);
 await ensurePushDeliveries();
},30000);
beforeEach(async()=>{vi.clearAllMocks();f.offers.mockResolvedValue({offers:[offer]});await db.exec("DELETE FROM sharefast_push_deliveries;UPDATE sharefast_courier_devices SET account_id='courier';UPDATE wasl_sessions SET expires_at=now()+interval '1 day'")});
afterAll(()=>db.close());
it("records a native receipt and suppresses fallback even if receipt precedes FCM response",async()=>{
 const fallback=vi.fn();const send=vi.fn();const sendActionable=vi.fn(async(_t,p)=>{await acknowledgeActionable(p.ack,"courier")});
 await runDatabasePushCycle({send,sendActionable});expect(send).not.toHaveBeenCalled();expect(sendActionable).toHaveBeenCalledOnce();
 await db.exec("UPDATE sharefast_push_deliveries SET fallback_after=now()-interval '1 second'");
 await runDatabaseActionableFallback({sendOfferFallback:fallback});expect(fallback).not.toHaveBeenCalled();
 expect((await db.query("SELECT state,ack_at IS NOT NULL AS acknowledged FROM sharefast_push_deliveries")).rows).toEqual([{state:"sent",acknowledged:true}]);
});
it("sends one generic fallback only when a native receipt is missing",async()=>{
 const send=vi.fn(),sendActionable=vi.fn(),fallback=vi.fn();await runDatabasePushCycle({send,sendActionable});
 expect(sendActionable).toHaveBeenCalledOnce();expect(send).not.toHaveBeenCalled();
 await db.exec("UPDATE sharefast_push_deliveries SET fallback_after=now()-interval '1 second'");
 await runDatabaseActionableFallback({sendOfferFallback:fallback});await runDatabaseActionableFallback({sendOfferFallback:fallback});
 expect(fallback).toHaveBeenCalledTimes(1);expect(fallback.mock.calls[0]?.[1]).toBe(sendActionable.mock.calls[0]?.[1].ack);
});
it("does not fall back after account changes or offer is no longer eligible",async()=>{
 const send=vi.fn(),sendActionable=vi.fn(),fallback=vi.fn();await runDatabasePushCycle({send,sendActionable});
 await db.exec("UPDATE sharefast_push_deliveries SET fallback_after=now()-interval '1 second';UPDATE sharefast_courier_devices SET account_id='someone-else'");
 await runDatabaseActionableFallback({sendOfferFallback:fallback});expect(fallback).not.toHaveBeenCalled();
 await db.exec("UPDATE sharefast_courier_devices SET account_id='courier'");f.offers.mockResolvedValue({offers:[]});
 await runDatabaseActionableFallback({sendOfferFallback:fallback});expect(fallback).not.toHaveBeenCalled();
 expect((await db.query("SELECT fallback_done FROM sharefast_push_deliveries")).rows).toEqual([{fallback_done:true}]);
});

it("does not acknowledge a receipt for a different signed-in account",async()=>{
 const send=vi.fn(),sendActionable=vi.fn();await runDatabasePushCycle({send,sendActionable});
 const ack=sendActionable.mock.calls[0]![1].ack;await acknowledgeActionable(ack,"different-account");
 expect((await db.query("SELECT ack_at IS NOT NULL AS acknowledged FROM sharefast_push_deliveries")).rows).toEqual([{acknowledged:false}]);
 await acknowledgeActionable(ack,"courier");
 expect((await db.query("SELECT ack_at IS NOT NULL AS acknowledged FROM sharefast_push_deliveries")).rows).toEqual([{acknowledged:true}]);
});
