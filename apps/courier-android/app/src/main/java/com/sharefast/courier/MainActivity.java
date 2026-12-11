package com.sharefast.courier;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.provider.Settings;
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
 static final String EXTRA_OPEN_CURRENT_TRIP="com.sharefast.courier.OPEN_CURRENT_TRIP";
 private WebView web;
 private boolean foreground=false,permissionDialogOpen=false,recoveryShown=false;
 private final Handler handler=new Handler(Looper.getMainLooper());
 private final Runnable registrationTick=new Runnable() { public void run() { DeviceRegistration.refresh(); handler.postDelayed(this,30000); } };
 @Override public void onCreate(Bundle state) {
  super.onCreate(state);
  CourierNotifications.ensureChannel(this);
  if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 100);
  else askFullScreenPermission();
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
  if(consumeTripIntent(getIntent()))web.loadUrl("https://"+HOST+"/wasl");
  else if(state==null)web.loadUrl("https://"+HOST+"/login?role=courier");else web.restoreState(state);
 }
 private boolean consumeTripIntent(Intent intent){
  if(intent==null || !intent.getBooleanExtra(EXTRA_OPEN_CURRENT_TRIP,false))return false;
  intent.removeExtra(EXTRA_OPEN_CURRENT_TRIP);return true;
 }
 @Override protected void onNewIntent(Intent intent){
  super.onNewIntent(intent);setIntent(intent);
  if(consumeTripIntent(intent) && web!=null)web.loadUrl("https://"+HOST+"/wasl");
 }
 @Override public void onRequestPermissionsResult(int requestCode,String[] permissions,int[] grantResults) {
  super.onRequestPermissionsResult(requestCode,permissions,grantResults);if(requestCode==100)askFullScreenPermission();
 }
 private void askFullScreenPermission(){
  if(Build.VERSION.SDK_INT<34 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)return;
  NotificationManager manager=getSystemService(NotificationManager.class);
  if(manager.canUseFullScreenIntent() || getPreferences(MODE_PRIVATE).getBoolean("full_screen_explained",false))return;
  getPreferences(MODE_PRIVATE).edit().putBoolean("full_screen_explained",true).apply();
  permissionDialogOpen=true;
  AlertDialog prompt=new AlertDialog.Builder(this).setTitle("ظهور عروض التوصيل")
   .setMessage("عشان عرض التوصيل يظهر على الشاشة المقفولة، اسمح لشير فاست بعرض التنبيهات بملء الشاشة من إعدادات الجهاز. لو ما سمحتش، هيظهر الإشعار العادي فقط.")
   .setPositiveButton("فتح الإعدادات",(dialog,which)->{try{startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,Uri.parse("package:"+getPackageName())));}catch(Exception ignored){}})
   .setNegativeButton("مش دلوقتي",null).create();
  prompt.setOnDismissListener(d->{permissionDialogOpen=false;handler.postDelayed(this::showPendingClaim,500);});prompt.show();
 }
 private void showPendingClaim(){
  if(!foreground || isFinishing() || recoveryShown)return;
  if(permissionDialogOpen){handler.postDelayed(this::showPendingClaim,1500);return;}
  android.content.SharedPreferences pending=getSharedPreferences("pending_claim",MODE_PRIVATE);
  String ref=pending.getString("ref","");String account=pending.getString("account","");
  if(ref.isEmpty()||account.isEmpty())return;
  recoveryShown=true;
  new AlertDialog.Builder(this).setTitle("قبول طلب غير مؤكد")
   .setMessage("طلب سابق لسه قبوله غير مؤكد. تقدر تعيد التحقق وتحاول قبول نفس الطلب بعد ما تسجل الدخول بنفس الحساب.")
   .setPositiveButton("التحقق من الطلب",(d,w)->startActivity(new Intent(this,OfferAlertActivity.class).setAction(OfferAlertActivity.ACTION_ACCEPT).putExtra("ref",ref).putExtra("account",account)))
   .setNegativeButton("لاحقًا",null).show();
 }
 @Override protected void onResume() { super.onResume(); foreground=true; handler.removeCallbacks(registrationTick); handler.post(registrationTick);handler.postDelayed(this::showPendingClaim,2500); }
 @Override protected void onPause() { foreground=false;handler.removeCallbacks(registrationTick); super.onPause(); }
 @Override protected void onSaveInstanceState(Bundle state) { super.onSaveInstanceState(state); web.saveState(state); }
 @Override public void onBackPressed() { if(web.canGoBack()) web.goBack(); else super.onBackPressed(); }
}
