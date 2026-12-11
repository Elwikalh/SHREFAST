import AuthForm from "@/components/site/auth-form";
import type { Principal } from "@/lib/wasl-auth";
import { isCourierSession } from "@/lib/courier-login-session";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
export const metadata = { title: "تسجيل الدخول — SHARE FAST" };
export default async function Login({
	searchParams,
}: {
	searchParams: Promise<{ role?: string; intent?: string }>;
}) {
	const { role, intent } = await searchParams;
	if (role === "courier") {
		const cookie = (await headers()).get("cookie") || "";
		if (await isCourierSession(cookie)) redirect("/wasl");
	}
	return (
		<AuthForm
			mode="login"
            requestIntent={intent === "request"}
			initialRole={
				["merchant", "company", "courier", "admin"].includes(role || "")
					? (role as Principal["role"])
					: "merchant"
			}
		/>
	);
}
