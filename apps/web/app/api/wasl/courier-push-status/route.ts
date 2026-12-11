import { NextResponse } from "next/server";
import { authorizeWasl } from "@/lib/wasl-access";
import { sessionToken } from "@/lib/wasl-auth";
import { readCourierPushStatus } from "@/lib/courier-push-status";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store"};
export async function GET(request: Request) {
 const user=await authorizeWasl(request,"courier-device");
 if(user instanceof Response)return user;
 if(user.role!=="courier")return NextResponse.json({ok:false,error:"forbidden"},{status:403,headers});
 if(new URL(request.url).search)return NextResponse.json({ok:false,error:"invalid_fields"},{status:400,headers});
 const session=sessionToken(request);
 if(!session)return NextResponse.json({ok:false,error:"authentication_required"},{status:401,headers});
 try{return NextResponse.json({ok:true,...await readCourierPushStatus(user.id,session)},{headers});}
 catch{return NextResponse.json({ok:false,error:"unavailable"},{status:503,headers});}
}
