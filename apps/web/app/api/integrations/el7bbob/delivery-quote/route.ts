import { bridgeConfig, BridgeError } from "@/lib/el7bbob-bridge";
import { issueBridgeQuote, QuoteError } from "@/lib/el7bbob-quotes";
import { readLimitedBody, verifySignature } from "@/lib/sharefast-protocol";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const reply = (body: unknown, status = 200) =>
    Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
  try {
    const { secret, merchantRef } = bridgeConfig();
    const raw = await readLimitedBody(request);
    if (!verifySignature(secret, request, raw))
      return reply({ ok: false, error: "invalid_signature" }, 401);
    const v = JSON.parse(raw);
    if (
      !v ||
      typeof v !== "object" ||
      Array.isArray(v) ||
      !["branchCode,destZone", "branchCode,destZone,feeEGP"].includes(Object.keys(v).sort().join(",")) ||
      typeof v.branchCode !== "string" ||
      !v.branchCode.trim() ||
      v.branchCode.length > 80 ||
      typeof v.destZone !== "string" ||
      (v.feeEGP !== undefined && (!Number.isInteger(v.feeEGP) || v.feeEGP < 0 || v.feeEGP > 999000)) ||
      !v.destZone.trim() ||
      v.destZone.length > 100
    )
      throw Error("invalid_fields");
    return reply(
      {
        ok: true,
        quote: await issueBridgeQuote(
          v.branchCode,
          v.destZone,
          merchantRef,
          "standalone",
          ...(v.feeEGP === undefined ? [] : [v.feeEGP] as [number]),
        ),
      },
      201,
    );
  } catch (e) {
    if (e instanceof QuoteError || e instanceof BridgeError)
      return reply({ ok: false, error: e.code }, e.status);
    if (
      e instanceof SyntaxError ||
      (e instanceof Error &&
        ["invalid_fields", "body_too_large"].includes(e.message))
    )
      return reply({ ok: false, error: "invalid_fields" }, 400);
    return reply({ ok: false, error: "storage_unavailable" }, 503);
  }
}
