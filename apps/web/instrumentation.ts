// إنشاء جداول قاعدة البيانات تلقائيًا عند أول تشغيل.
// طبقة التوصيل (wasl) تعتمد على الجداول المشتركة في @el7bboB/db.
export async function register() {
	if (process.env.NEXT_RUNTIME !== "nodejs") return;
	// UI smoke tests mock every API request and intentionally do not provision PostgreSQL.
	// Never honor this test-only switch in a production server.
	if (
		process.env.NODE_ENV === "development" &&
		process.env.WASL_UI_TEST === "1"
	)
		return;
	const { bootstrapDatabase } = await import("@el7bboB/db");
	await bootstrapDatabase();
	// Push is explicitly opt-in; failures do not prevent the existing server boot.
	if (process.env.SHAREFAST_PUSH_ENABLED === "true") {
		try {
			const { startCourierPushWorker } = await import("./lib/courier-push-worker");
			startCourierPushWorker();
		} catch {
			console.error("[push] worker unavailable");
		}
	}
}
