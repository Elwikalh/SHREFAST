import { NextResponse } from "next/server";
import { authorizeWasl } from "@/lib/wasl-access";
import { readJsonRecord } from "@/lib/wasl-validation";
import { claimFreelanceOffer, DispatchError } from "@/lib/freelance-dispatch";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store"};
/** The account in a push is a binding check, never a credential. The cookie identifies the user. */
export async function POST(request: Request) {
 const user=await authorizeWasl(request,"freelance");
 if(user instanceof Response)return user;
 if(user.role!=="courier")return NextResponse.json({ok:false,error:"forbidden"},{status:403,headers});
 if(new URL(request.url).search)return NextResponse.json({ok:false,error:"invalid_fields"},{status:400,headers});
 try {
  const body=await readJsonRecord(request);
  if(Object.keys(body).sort().join(",")!=="accountId,orderRef" || typeof body.accountId!=="string" || typeof body.orderRef!=="string")
   return NextResponse.json({ok:false,error:"invalid_fields"},{status:400,headers});
  if(body.accountId!==user.id)return NextResponse.json({ok:false,error:"session_changed"},{status:403,headers});
  const claim=await claimFreelanceOffer(user,{orderRef:body.orderRef});
  return NextResponse.json({ok:true,claim},{headers});
 } catch(error) {
  if(error instanceof SyntaxError || (error instanceof Error && error.message==="bad_json"))
   return NextResponse.json({ok:false,error:"invalid_fields"},{status:400,headers});
  const known=error instanceof DispatchError;
  return NextResponse.json({ok:false,error:known?error.code:"dispatch_unavailable"},{status:known?error.status:503,headers});
 }
}
