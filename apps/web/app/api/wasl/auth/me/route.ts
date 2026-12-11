import { NextResponse } from "next/server";
import { COURIER_SESSION_SECONDS, getPrincipal, renewCourierSession, setSessionCookie } from "@/lib/wasl-auth";
import { authFailure } from "@/lib/wasl-auth-response";
export async function GET(request: Request) {
	try {
		const user = await getPrincipal(request);
		const response = NextResponse.json(
			{ ok: !!user, user },
			{ status: user ? 200 : 401, headers: { "Cache-Control": "no-store" } },
		);
		if (user?.role === "courier") {
			const token = await renewCourierSession(request, user.id);
			if (token) setSessionCookie(response, token, COURIER_SESSION_SECONDS);
		}
		return response;
	} catch (error) {
		return authFailure(error);
	}
}
