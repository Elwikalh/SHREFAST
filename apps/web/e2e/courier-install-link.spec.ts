import { test, expect } from "@playwright/test";

const webview = "Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TQ3A; wv) AppleWebKit/537.36 Version/4.0 Chrome/125.0.0.0 Mobile Safari/537.36";
const chrome = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Chrome/125.0.0.0 Mobile Safari/537.36";

for (const example of [
	{ name: "courier embedded WebView", ua: webview, role: "courier", visible: false },
	{ name: "courier browser", ua: chrome, role: "courier", visible: false },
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
		} else {
			await expect(page.locator(".account-session-bar")).toHaveCount(0);
			await expect(link).toHaveCount(0);
		}
		await context.close();
	});
}
test("courier has availability on home and logout only in account", async ({ page }) => {
 const courier = { id: "test", ref: "CRX-test", role: "courier", name: "مندوب تجربة", phone: "01000000001", zone: "المنصورة", governorate: "الدقهلية", address: "", status: "active" };
 await page.route("**/api/wasl/**", route => route.fulfill({ contentType: "application/json", body: JSON.stringify({ ok: true, user: courier, account: courier, canWork: true, subRequired: false, online: true, canToggle: true, entities: [], orders: [], offers: [], accounts: [], couriers: [], clients: [], partnerships: [], invites: [], settings: {courier: {enabled: false}, merchant: {enabled: false}, company: {enabled: false}}, stats: {} }) }));
 await page.goto("/wasl");
 // Next.js dev tools overlay sits over the bottom navigation, unlike production.
 await page.addStyleTag({content:"nextjs-portal { display: none !important; }"});
 await expect(page.locator(".account-session-bar")).toHaveCount(0);
 await expect(page.getByRole("switch", {name:"متاح للعمل"})).toBeVisible();
 await expect(page.getByRole("button", {name:"خروج من الحساب"})).toHaveCount(0);
 await page.getByRole("button", {name:"حسابي"}).click();
 await expect(page.getByRole("button", {name:"خروج من الحساب"})).toBeVisible();
 await expect(page.getByText("العمل مجاني حاليًا")).toHaveCount(0);
});

for (const height of [560, 800, 980]) {
 test(`courier navigation reaches bottom of ${height}px mobile viewport`, async ({ page }) => {
  await page.setViewportSize({width: 360, height});
  const courier = { id:"test", ref:"CRX-test", role:"courier", name:"مندوب تجربة", phone:"01000000001", zone:"المنصورة", governorate:"الدقهلية", address:"", status:"active" };
  await page.route("**/api/wasl/**", route => route.fulfill({contentType:"application/json", body:JSON.stringify({ok:true,user:courier,account:courier,canWork:true,subRequired:false,online:true,canToggle:true,entities:[],orders:[],offers:[],accounts:[],couriers:[],clients:[],partnerships:[],invites:[],settings:{courier:{enabled:false},merchant:{enabled:false},company:{enabled:false}},stats:{}})}));
  await page.goto("/wasl");
  await page.addStyleTag({content:"nextjs-portal { display: none !important; }"});
  const bar = page.locator(".app-tabbar");
  await expect(bar).toBeVisible();
  const edge = await bar.evaluate(el => ({bottom: el.getBoundingClientRect().bottom, viewport: window.innerHeight}));
  expect(Math.abs(edge.viewport - edge.bottom)).toBeLessThanOrEqual(2);
  await page.getByRole("button",{name:"حسابي"}).click();
  await expect(page.getByRole("button",{name:"خروج من الحساب"})).toBeAttached();
 });
}
