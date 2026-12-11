import { PGlite } from "@electric-sql/pglite";
import { PgDialect } from "drizzle-orm/pg-core";
import { type SQL } from "drizzle-orm";
import { beforeAll,beforeEach,afterAll,expect,it,vi } from "vitest";
const f=vi.hoisted(()=>({execute:vi.fn(),offers:vi.fn()}));
vi.mock("@el7bboB/db",()=>({db:f}));
vi.mock("../lib/courier-device",()=>({ensureCourierDevices:vi.fn(async()=>{})}));
vi.mock("../lib/freelance-dispatch",()=>({ensureFreelanceDispatch:vi.fn(async()=>{}),freelanceOffers:f.offers}));
import { FcmError } from "../lib/fcm-sender";
import {ensurePushDeliveries,claimPushDelivery,runDatabasePushCycle} from "../lib/courier-push-worker";
const db=new PGlite(),dialect=new PgDialect();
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
 INSERT INTO sharefast_courier_devices(device_token,session_hash,account_id) VALUES('device','session','courier');
 INSERT INTO sharefast_freelance_availability VALUES('courier','CRX-1',true);
 INSERT INTO wasl_orders(ref) VALUES('SX-1');`);
 await ensurePushDeliveries();
},30000);
beforeEach(async()=>{vi.clearAllMocks();f.offers.mockResolvedValue({offers:[{ref:"SX-1"}]});await db.exec("DELETE FROM sharefast_push_deliveries;UPDATE sharefast_freelance_availability SET available=true;UPDATE wasl_sessions SET expires_at=now()+interval '1 day'; UPDATE wasl_courier_accounts SET status='active'")});
afterAll(()=>db.close());
it("claims an offer once even with concurrent workers",async()=>{
 const result=await Promise.all([claimPushDelivery('device','SX-1','11111111-1111-4111-8111-111111111111','courier'),claimPushDelivery('device','SX-1','22222222-2222-4222-8222-222222222222','courier')]);
 expect(result.filter(Boolean)).toHaveLength(1);
});
it("notifies each eligible device once, then suppresses repeats",async()=>{
 const send=vi.fn().mockResolvedValue(undefined);await runDatabasePushCycle({send});await runDatabasePushCycle({send});expect(send).toHaveBeenCalledTimes(1);
 const r=await db.query("SELECT state FROM sharefast_push_deliveries");expect(r.rows).toEqual([{state:"sent"}]);
});
it("does not send to offline or expired accounts",async()=>{
 const send=vi.fn();await db.exec("UPDATE sharefast_freelance_availability SET available=false");await runDatabasePushCycle({send});expect(send).not.toHaveBeenCalled();
 await db.exec("UPDATE sharefast_freelance_availability SET available=true;UPDATE wasl_sessions SET expires_at=now()-interval '1 second'");await runDatabasePushCycle({send});expect(send).not.toHaveBeenCalled();
});
it("backs off temporary failures and unregisters invalid devices",async()=>{
 const send=vi.fn().mockRejectedValueOnce(new FcmError("fcm_failed"));await runDatabasePushCycle({send});await runDatabasePushCycle({send});expect(send).toHaveBeenCalledTimes(1);
 expect((await db.query("SELECT state FROM sharefast_push_deliveries")).rows).toEqual([{state:"retry"}]);
 await db.exec("UPDATE sharefast_push_deliveries SET next_attempt=now()-interval '1 second'");send.mockRejectedValueOnce(new FcmError("fcm_unregistered"));await runDatabasePushCycle({send});
 expect((await db.query("SELECT * FROM sharefast_courier_devices")).rows).toHaveLength(0);
});
it("never claims for another account or an already accepted order",async()=>{
 expect(await claimPushDelivery('device','SX-1','33333333-3333-4333-8333-333333333333','wrong-account')).toBe(false);
 await db.exec("UPDATE wasl_orders SET status='accepted' WHERE ref='SX-1'");
 expect(await claimPushDelivery('device','SX-1','44444444-4444-4444-8444-444444444444','courier')).toBe(false);
 await db.exec("UPDATE wasl_orders SET status='searching' WHERE ref='SX-1'");
});
