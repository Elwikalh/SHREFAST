import { NextResponse } from "next/server";
import { authorizeWasl } from "@/lib/wasl-access";
import { sessionToken } from "@/lib/wasl-auth";
import { readJsonRecord } from "@/lib/wasl-validation";
import { parseDeviceRegistration, registerCourierDevice } from "@/lib/courier-device";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store"};
export async function POST(request: Request) {
 const user=await authorizeWasl(request,"courier-device");
 if(user instanceof Response) return user;
 if(user.role!=="courier") return NextResponse.json({ok:false,error:"forbidden"},{status:403,headers});
 const session=sessionToken(request);
 if(!session) return NextResponse.json({ok:false,error:"authentication_required"},{status:401,headers});
 if(new URL(request.url).search) return NextResponse.json({ok:false,error:"invalid_fields"},{status:400,headers});
 let device: {token:string; notificationVersion:1|2|3|4};
 try {device=parseDeviceRegistration(await readJsonRecord(request));}
 catch {return NextResponse.json({ok:false,error:"invalid_fields"},{status:400,headers});}
 try {if(device.notificationVersion===1) await registerCourierDevice(user.id,session,device.token);
  else await registerCourierDevice(user.id,session,device.token,device.notificationVersion);return NextResponse.json({ok:true},{headers});}
 catch {return NextResponse.json({ok:false,error:"device_registration_unavailable"},{status:503,headers});}
}
