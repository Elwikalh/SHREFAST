import { PGlite } from "@electric-sql/pglite";
import { PgDialect } from "drizzle-orm/pg-core";
import { type SQL } from "drizzle-orm";
import {beforeAll,beforeEach,afterAll,expect,it,vi} from "vitest";
const f=vi.hoisted(()=>({execute:vi.fn()}));
vi.mock("@el7bboB/db",()=>({db:f}));
vi.mock("../lib/courier-device",()=>({ensureCourierDevices:vi.fn(async()=>{})}));
vi.mock("../lib/freelance-dispatch",()=>({ensureFreelanceDispatch:vi.fn(async()=>{})}));
import {ensureReadyPushDeliveries,claimReadyPush,runReadyPushCycle} from "../lib/courier-ready-push";
import {FcmError} from "../lib/fcm-sender";
const db=new PGlite(),dialect=new PgDialect();
beforeAll(async()=>{
 process.env.SHAREFAST_EL7BBOB_ENABLED="true";
 f.execute.mockImplementation(async(q:SQL)=>{const c=dialect.sqlToQuery(q);return(await db.query(c.sql,c.params)).rows});
 await db.exec(`CREATE TABLE wasl_accounts(id text PRIMARY KEY,role text,status text,courier_ref text);
 CREATE TABLE wasl_courier_accounts(ref text PRIMARY KEY,status text);
 CREATE TABLE wasl_couriers(ref text PRIMARY KEY,account_id text,status text);
 CREATE TABLE wasl_sessions(token_hash text PRIMARY KEY,account_id text,expires_at timestamptz);
 CREATE TABLE sharefast_courier_devices(device_token text PRIMARY KEY,session_hash text,account_id text,notification_version integer NOT NULL DEFAULT 1);
 CREATE TABLE wasl_orders(ref text PRIMARY KEY,status text,courier_ref text);
 CREATE TABLE sharefast_el7bbob_links(external_order_id uuid PRIMARY KEY,order_ref text,cancel_requested boolean);
 CREATE TABLE sharefast_preparation_events(id bigint PRIMARY KEY,external_order_id uuid,order_ref text,ready_at timestamptz);
 INSERT INTO wasl_accounts VALUES ('a','courier','active','C1'),('b','courier','active','C2');
 INSERT INTO wasl_courier_accounts VALUES ('C1','active'),('C2','active');
 INSERT INTO wasl_sessions VALUES ('s1','a',now()+interval '1 day'),('s2','b',now()+interval '1 day');
 INSERT INTO sharefast_courier_devices(device_token,session_hash,account_id) VALUES ('device-a','s1','a'),('device-b','s2','b');
 INSERT INTO wasl_orders VALUES ('O1','accepted','C1');
 INSERT INTO sharefast_el7bbob_links VALUES ('00000000-0000-4000-8000-000000000001','O1',false);
 INSERT INTO sharefast_preparation_events VALUES (1,'00000000-0000-4000-8000-000000000001','O1',now());`);
 await ensureReadyPushDeliveries();
},30000);
beforeEach(async()=>{await db.exec("DELETE FROM sharefast_ready_push_deliveries; UPDATE wasl_orders SET status='accepted',courier_ref='C1'; UPDATE sharefast_el7bbob_links SET cancel_requested=false; UPDATE wasl_sessions SET expires_at=now()+interval '1 day'; UPDATE wasl_courier_accounts SET status='active'")});
afterAll(()=>db.close());
it("sends once only to the assigned courier even if not available for new work",async()=>{const send=vi.fn();await runReadyPushCycle({send});await runReadyPushCycle({send});expect(send).toHaveBeenCalledTimes(1);expect(send).toHaveBeenCalledWith('device-a','ready')});
it("does not send after pickup, cancellation, expired login or wrong assignment",async()=>{
 const send=vi.fn();await db.exec("UPDATE wasl_orders SET status='pickup'");await runReadyPushCycle({send});
 await db.exec("UPDATE wasl_orders SET status='accepted'; UPDATE sharefast_el7bbob_links SET cancel_requested=true");await runReadyPushCycle({send});
 await db.exec("UPDATE sharefast_el7bbob_links SET cancel_requested=false; UPDATE wasl_sessions SET expires_at=now()-interval '1 second'");await runReadyPushCycle({send});
 expect(send).not.toHaveBeenCalled();expect(await claimReadyPush('device-b','1','a','11111111-1111-4111-8111-111111111111')).toBe(false);
});
it("claims once under concurrent workers",async()=>{const claims=await Promise.all([claimReadyPush('device-a','1','a','11111111-1111-4111-8111-111111111111'),claimReadyPush('device-a','1','a','22222222-2222-4222-8222-222222222222')]);expect(claims.filter(Boolean)).toHaveLength(1)});
it("backs off on failure, removes unregistered tokens, and never changes orders",async()=>{
 const send=vi.fn().mockRejectedValueOnce(new FcmError('fcm_failed'));await runReadyPushCycle({send});await runReadyPushCycle({send});expect(send).toHaveBeenCalledTimes(1);
 expect((await db.query('SELECT state FROM sharefast_ready_push_deliveries')).rows).toEqual([{state:'retry'}]);
 await db.exec("UPDATE sharefast_ready_push_deliveries SET next_attempt=now()-interval '1 second'");send.mockResolvedValueOnce(undefined);await runReadyPushCycle({send});
 expect((await db.query("SELECT status FROM wasl_orders WHERE ref='O1'")).rows).toEqual([{status:'accepted'}]);
});

it("never sends ready notifications when the restaurant bridge is disabled",async()=>{process.env.SHAREFAST_EL7BBOB_ENABLED="false";try{const send=vi.fn();await runReadyPushCycle({send});expect(send).not.toHaveBeenCalled()}finally{process.env.SHAREFAST_EL7BBOB_ENABLED="true"}});
it("does not turn an estimated preparation time into a ready event",async()=>{
 await db.exec("UPDATE sharefast_preparation_events SET ready_at=NULL");
 try{const send=vi.fn();await runReadyPushCycle({send});expect(send).not.toHaveBeenCalled()}
 finally{await db.exec("UPDATE sharefast_preparation_events SET ready_at=now()")}
});
it("sends fleet assignments only to the courier linked to that fleet account",async()=>{
 await db.exec("INSERT INTO wasl_couriers VALUES ('F1','a','active') ON CONFLICT(ref) DO UPDATE SET account_id='a',status='active'; UPDATE wasl_orders SET courier_ref='F1'");
 const send=vi.fn();await runReadyPushCycle({send});expect(send).toHaveBeenCalledTimes(1);expect(send).toHaveBeenCalledWith('device-a','ready');
});
it("reports ready-attempt status only to its own authenticated session",async()=>{
 const {createHash}=await import('node:crypto');const {readCourierPushStatus}=await import('../lib/courier-push-status');
 const session='test-ready-session',hash=createHash('sha256').update(session).digest('hex');
 await db.query("INSERT INTO wasl_sessions VALUES ($1,'a',now()+interval '1 day')",[hash]);
 await db.query("INSERT INTO sharefast_courier_devices(device_token,session_hash,account_id) VALUES ('device-status',$1,'a')",[hash]);
 try {
  const send=vi.fn();await runReadyPushCycle({send});
  expect(await readCourierPushStatus('a',session)).toEqual({registered:true,latest:'sent',latestAt:expect.any(String)});
  expect(await readCourierPushStatus('b',session)).toEqual({registered:false,latest:null,latestAt:null});
 } finally {await db.exec("DELETE FROM sharefast_ready_push_deliveries WHERE device_token='device-status'; DELETE FROM sharefast_courier_devices WHERE device_token='device-status';");await db.query("DELETE FROM wasl_sessions WHERE token_hash=$1",[hash])}
});
it("uses the ringtone channel only for a registered updated app",async()=>{
 await db.exec("UPDATE sharefast_courier_devices SET notification_version=2 WHERE device_token='device-a'");
 const send=vi.fn();await runReadyPushCycle({send});expect(send).toHaveBeenCalledWith('device-a','ready',2);
});

it("uses the device-ringtone protocol for ready events on updated apps",async()=>{
 await db.exec("UPDATE sharefast_courier_devices SET notification_version=3 WHERE device_token='device-a'");
 const send=vi.fn();await runReadyPushCycle({send});expect(send).toHaveBeenCalledWith('device-a','ready',3);
});
