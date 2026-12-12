import { NextResponse } from "next/server";
import { authorizeWasl } from "@/lib/wasl-access";
import { readJsonRecord } from "@/lib/wasl-validation";
import { registrationSchema } from "@/lib/wasl-auth-schema";
import { registerAccount } from "@/lib/wasl-auth";
import { authFailure } from "@/lib/wasl-auth-response";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
 const actor = await authorizeWasl(request, "admin/control");
 if (actor instanceof Response) return actor;
 try {
  const body = await readJsonRecord(request);
  const allowed = new Set(["name","phone","password","governorate","zone","address","vehicle"]);
  if (Object.keys(body).some(k=>!allowed.has(k))) return NextResponse.json({ok:false,error:"invalid_fields"},{status:400});
  // This is an administrator-entered record, not a claim of the courier's consent.
  const parsed = registrationSchema.safeParse({...body,role:"courier",consent:true});
  if (!parsed.success) return NextResponse.json({ok:false,error:"invalid_fields"},{status:400});
  const account=await registerAccount(parsed.data,{adminActorId:actor.id});
  return NextResponse.json({ok:true,ref:account.courier_ref,pendingApproval:true},{status:201,headers:{"Cache-Control":"no-store"}});
 } catch(error) { return authFailure(error); }
}
