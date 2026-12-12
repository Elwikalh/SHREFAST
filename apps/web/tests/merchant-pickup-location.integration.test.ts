import { PGlite } from "@electric-sql/pglite";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
const fake = vi.hoisted(() => ({ execute: vi.fn() }));
vi.mock("@el7bboB/db", () => ({db: fake}));
vi.mock("../lib/wasl-store", () => ({ensureTables: async () => {}}));
import { getMerchantPickup, saveMerchantPickup } from "../lib/merchant-pickup-location";
const db = new PGlite(), dialect = new PgDialect();
beforeAll(async () => {
  fake.execute.mockImplementation(async (query: SQL) => {const q=dialect.sqlToQuery(query);return (await db.query(q.sql,q.params)).rows;});
  await db.exec("CREATE TABLE wasl_entities(ref TEXT PRIMARY KEY,type TEXT NOT NULL,address TEXT NOT NULL,zone TEXT NOT NULL); INSERT INTO wasl_entities VALUES ('a','merchant','المطعم','المنصورة'),('b','merchant','مطعم ب','المنصورة'),('c','courier','بيت','المنصورة')");
});
afterAll(() => db.close());
it("stores a merchant-selected pickup without changing another merchant", async () => {
  expect(await getMerchantPickup("a")).toBeNull();
  await saveMerchantPickup("a",{latitude:31.03637,longitude:31.38069});
  await saveMerchantPickup("b",{latitude:31.05,longitude:31.4});
  await saveMerchantPickup("a",{latitude:31.04,longitude:31.39});
  expect(await getMerchantPickup("a")).toEqual({latitude:31.04,longitude:31.39});
  expect(await getMerchantPickup("b")).toEqual({latitude:31.05,longitude:31.4});
});
it("rejects invalid locations, unknown merchants and courier entities", async () => {
  await expect(saveMerchantPickup("a",{latitude:91,longitude:30})).rejects.toThrow("invalid_location");
  await expect(saveMerchantPickup("c",{latitude:31,longitude:31})).rejects.toThrow("merchant_not_found");
  await expect(saveMerchantPickup("unknown",{latitude:31,longitude:31})).rejects.toThrow("merchant_not_found");
});

it("invalidates the saved pin if the restaurant address changes", async () => {
  await db.exec("UPDATE wasl_entities SET address='عنوان جديد' WHERE ref='a'");
  expect(await getMerchantPickup("a")).toBeNull();
  expect(await getMerchantPickup("b")).not.toBeNull();
});
