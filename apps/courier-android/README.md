# Courier Android — work in progress, not ready for deployment

Prototype showing the existing SHARE FAST courier site in an Android WebView.
This is NOT a release, and background delivery notifications do not work yet.

The work-in-progress includes session-bound device registration, a generic FCM sender, opt-in worker, eligible-offer checks, retries and deduplication. None has undergone real-device, real-FCM or end-to-end tests, and the worker defaults to disabled. Remaining: privacy/security review; production signing-key custody; operational monitoring; real-device tests; and download page. Do not ship or expose this build as a working delivery app.

The worker starts only when SHAREFAST_PUSH_ENABLED=true and a valid FIREBASE_SERVICE_ACCOUNT_JSON is present. Never commit these credentials. Do not enable in production before review and a targeted real-device test.

For local development only: provide the Firebase Android configuration file separately at `app/google-services.json`. Never commit service-account credentials or signing keys. Requires JDK 17, Android SDK 35, and Gradle 8.10.2.
