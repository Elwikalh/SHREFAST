/**
 * Android WebView does not support the browser's PWA install prompt. This is
 * deliberately a capability heuristic, not proof that our APK is installed:
 * other Android applications may also embed this site in a WebView.
 */
export function isAndroidWebView(userAgent: string): boolean {
	return /\bAndroid\b[^)]*;\s*wv\)/i.test(userAgent);
}