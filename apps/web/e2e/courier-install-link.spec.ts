import { test, expect } from "@playwright/test";

const webview = "Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TQ3A; wv) AppleWebKit/537.36 Version/4.0 Chrome/125.0.0.0 Mobile Safari/537.36";
const chrome = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Chrome/125.0.0.0 Mobile Safari/537.36";

for (const example of [
	{ name: "courier embedded WebView", ua: webview, role: "courier", visible: false },
	{ name: "courier browser", ua: chrome, role: "courier", visible: true },
	{ name: "merchant embedded WebView", ua: webview, role: "merchant", visible: true },
] as const) {
	test(`account install link: ${example.name}`, async ({ browser }) => {
		const context = await browser.newContext({ userAgent: example.ua });
		const page = await context.newPage();
		await page.route("**/api/wasl/**", route => route.fulfill({
			contentType: "application/json",
			body: JSON.stringify({
				ok: true,
				user: { id: "test", ref: "CRX-test", role: example.role, name: "اختبار", phone: "01000000001", zone: "المنصورة", governorate: "الدقهلية", address: "", status: "active" },
				entities: [], orders: [], accounts: [], couriers: [], clients: [], partnerships: [], invites: [],
				settings: { courier: { enabled: false }, merchant: { enabled: false }, company: { enabled: false } },
				stats: { merchants: 0, companies: 0, couriers: 0, orders: 0 },
			}),
		}));
		await page.goto("/wasl");
		const link = page.locator(".account-session-bar .account-install-link");
		if (example.visible) {
			await expect(link).toBeVisible();
			if (example.role === "courier") await expect(link).toHaveAttribute("href", "/app?role=courier");
		} else {
			await expect(page.locator(".account-session-bar")).toBeVisible();
			await expect(link).toHaveCount(0);
		}
		await context.close();
	});
}