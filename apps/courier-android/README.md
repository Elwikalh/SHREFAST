# Courier Android — work in progress, not ready for deployment

Prototype showing the existing SHARE FAST courier site in an Android WebView.
This is NOT a release, and background delivery notifications do not work yet.

Prototype includes authenticated device token registration tied to a live session with logout cascade, but has NOT undergone device/end-to-end testing. Remaining: token cleanup/security hardening; server-side Firebase authorization and eligible-order dispatch; delivery retry and deduplication; privacy/security review; proper icons and accessibility; production signing-key custody; device tests; download page. Do not ship or expose this build as a working delivery app.

For local development only: provide the Firebase Android configuration file separately at `app/google-services.json`. Never commit service-account credentials or signing keys. Requires JDK 17, Android SDK 35, and Gradle 8.10.2.
