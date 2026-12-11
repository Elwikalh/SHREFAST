import { describe, expect, it } from "vitest";
import { isAndroidWebView } from "../lib/android-webview";

describe("Android WebView capability detection", () => {
	it("recognizes the standard Android WebView user agent", () => {
		expect(isAndroidWebView("Mozilla/5.0 (Linux; Android 13; Pixel 7 Build/TQ3A; wv) AppleWebKit/537.36 Version/4.0 Chrome/125.0.0.0 Mobile Safari/537.36")).toBe(true);
	});
	it("does not treat Android Chrome or iOS Safari as an Android WebView", () => {
		expect(isAndroidWebView("Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Chrome/125.0.0.0 Mobile Safari/537.36")).toBe(false);
		expect(isAndroidWebView("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile Safari/604.1")).toBe(false);
	});
});