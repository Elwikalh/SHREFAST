package com.sharefast.courier;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
 private static final String HOST = "sharefastweb-production.up.railway.app";
 private WebView web;
 private final Handler handler=new Handler(Looper.getMainLooper());
 private final Runnable registrationTick=new Runnable() { public void run() { DeviceRegistration.refresh(); handler.postDelayed(this,30000); } };
 @Override public void onCreate(Bundle state) {
  super.onCreate(state);
  CourierNotifications.ensureChannel(this);
  if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 100);
  web = new WebView(this);
  web.getSettings().setJavaScriptEnabled(true);
  web.getSettings().setDomStorageEnabled(true);
  web.getSettings().setAllowFileAccess(false);
  web.getSettings().setAllowContentAccess(false);
  CookieManager.getInstance().setAcceptCookie(true);
  web.setWebViewClient(new WebViewClient() {
   @Override public void onPageFinished(WebView view, String url) {
    Uri uri=Uri.parse(url);
    if ("https".equals(uri.getScheme()) && HOST.equals(uri.getHost())) DeviceRegistration.refresh();
   }
   @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
    Uri uri=request.getUrl();
    if ("https".equals(uri.getScheme()) && HOST.equals(uri.getHost())) return false;
    if (request.isForMainFrame() && ("https".equals(uri.getScheme()) || "tel".equals(uri.getScheme()))) {
     try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); } catch (Exception ignored) {}
    }
    return true;
   }
  });
  setContentView(web);
  if(state==null) web.loadUrl("https://"+HOST+"/login?role=courier"); else web.restoreState(state);
 }
 @Override protected void onResume() { super.onResume(); handler.removeCallbacks(registrationTick); handler.post(registrationTick); }
 @Override protected void onPause() { handler.removeCallbacks(registrationTick); super.onPause(); }
 @Override protected void onSaveInstanceState(Bundle state) { super.onSaveInstanceState(state); web.saveState(state); }
 @Override public void onBackPressed() { if(web.canGoBack()) web.goBack(); else super.onBackPressed(); }
}
