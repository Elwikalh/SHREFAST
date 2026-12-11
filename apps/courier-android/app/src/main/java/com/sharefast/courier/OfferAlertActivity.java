package com.sharefast.courier;

import android.app.Activity;
import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Typeface;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.webkit.CookieManager;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

/** Lock-screen offer preview and authenticated claim. Not exported or launched without a push. */
public final class OfferAlertActivity extends Activity {
 static final String ACTION_ACCEPT="com.sharefast.courier.ACCEPT_OFFER";
 private static final String ORIGIN="https://sharefastweb-production.up.railway.app";
 private static final AtomicBoolean CLAIMING=new AtomicBoolean(false);
 private static final java.util.concurrent.ExecutorService EXECUTOR=Executors.newSingleThreadExecutor();
 private TextView status; private Button accept, close; private String ref, account, tag;
 @Override public void onCreate(Bundle state) {
  super.onCreate(state);
  if (Build.VERSION.SDK_INT>=27) {setShowWhenLocked(true);setTurnScreenOn(true);}
  else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED|WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
  Intent intent=getIntent();ref=bounded(intent.getStringExtra("ref"),80);account=bounded(intent.getStringExtra("account"),128);tag=bounded(intent.getStringExtra("tag"),50);
  if(ACTION_ACCEPT.equals(intent.getAction()) || "com.sharefast.courier.OPEN_OFFER".equals(intent.getAction())) stopAlert();
  if(ref.isEmpty()||account.isEmpty()){finish();return;}
  LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setPadding(32,64,32,32);root.setGravity(Gravity.CENTER);
  TextView title=new TextView(this);title.setText("طلب توصيل جديد");title.setTextSize(25);title.setTypeface(null,Typeface.BOLD);title.setGravity(Gravity.CENTER);root.addView(title);
  TextView details=new TextView(this);details.setTextSize(20);details.setGravity(Gravity.CENTER);details.setPadding(0,32,0,32);
  String merchant=bounded(intent.getStringExtra("merchant"),80);
  details.setText(merchant.isEmpty()?"التحقق من الطلب: "+ref:"من: "+merchant+"\nمنطقة الاستلام: "+bounded(intent.getStringExtra("pickup"),80)+"\nمنطقة التوصيل: "+bounded(intent.getStringExtra("destination"),80)+"\nأجرة التوصيل: "+bounded(intent.getStringExtra("fee"),30)+" ج");root.addView(details);
  status=new TextView(this);status.setTextSize(17);status.setGravity(Gravity.CENTER);root.addView(status);
  accept=new Button(this);accept.setText("قبول العرض");accept.setOnClickListener(v->unlockAndClaim());root.addView(accept);
  close=new Button(this);close.setText("إغلاق التنبيه");close.setOnClickListener(v->{stopAlert();finish();});root.addView(close);setContentView(root);
  if(ACTION_ACCEPT.equals(intent.getAction()) && state==null)unlockAndClaim();
 }
 private static String bounded(String text,int max){if(text==null)return "";String s=text.replaceAll("[\\p{Cntrl}]", " ").trim();return s.length()>max?s.substring(0,max):s;}
 private void stopAlert(){if(!tag.isEmpty())((NotificationManager)getSystemService(NOTIFICATION_SERVICE)).cancel(tag,0);}
 private void unlockAndClaim(){
  stopAlert();
  KeyguardManager keyguard=(KeyguardManager)getSystemService(KEYGUARD_SERVICE);
  if(keyguard!=null && keyguard.isKeyguardLocked()){
   if(Build.VERSION.SDK_INT>=26){status.setText("افتح قفل الموبايل لتأكيد القبول");keyguard.requestDismissKeyguard(this,new KeyguardManager.KeyguardDismissCallback(){@Override public void onDismissSucceeded(){claim();}@Override public void onDismissError(){status.setText("افتح القفل وحاول مرة تانية");}});}
   else status.setText("افتح قفل الموبايل ثم اضغط قبول العرض");
  }else claim();
 }
 private void claim(){
  if(!CLAIMING.compareAndSet(false,true)){status.setText("جاري التأكد من قبول الطلب…");return;}
  SharedPreferences pending=getSharedPreferences("pending_claim",Context.MODE_PRIVATE);
  String pendingRef=pending.getString("ref","");String pendingAccount=pending.getString("account","");
  if(!pendingRef.isEmpty()&&(!pendingRef.equals(ref)||!pendingAccount.equals(account))){CLAIMING.set(false);status.setText("في طلب سابق قبوله غير مؤكد. راجعه قبل قبول طلب جديد.");return;}
  if(!pending.edit().putString("ref",ref).putString("account",account).commit()){CLAIMING.set(false);status.setText("تعذر حفظ حالة الطلب. حاول مرة تانية.");return;}
  accept.setEnabled(false);close.setEnabled(false);status.setText("بنتأكد من قبول الطلب…");
  EXECUTOR.execute(()->{
   HttpsURLConnection c=null;int code=0;boolean confirmed=false;
   try{
    String cookie=CookieManager.getInstance().getCookie(ORIGIN);if(cookie==null||cookie.isEmpty())throw new IllegalStateException();
    c=(HttpsURLConnection)new URL(ORIGIN+"/api/wasl/freelance/notification-claim").openConnection();
    c.setInstanceFollowRedirects(false);c.setConnectTimeout(10000);c.setReadTimeout(10000);c.setRequestMethod("POST");c.setDoOutput(true);
    c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("Origin",ORIGIN);c.setRequestProperty("Cookie",cookie);
    byte[] body=new JSONObject().put("accountId",account).put("orderRef",ref).toString().getBytes(StandardCharsets.UTF_8);
    try(java.io.OutputStream out=c.getOutputStream()){out.write(body);}code=c.getResponseCode();
    if(code==200)try(java.io.InputStream in=c.getInputStream()){java.io.ByteArrayOutputStream buf=new java.io.ByteArrayOutputStream(); byte[] chunk=new byte[1024]; int n; while((n=in.read(chunk))!=-1){if(buf.size()+n>8192)throw new IllegalStateException();buf.write(chunk,0,n);} confirmed=new JSONObject(new String(buf.toByteArray(),StandardCharsets.UTF_8)).optBoolean("ok",false);}
   }catch(Exception ignored){}finally{if(c!=null)c.disconnect();}
   final ClaimResult result=ClaimResult.fromResponse(code,confirmed);
   if(result!=ClaimResult.UNCERTAIN)pending.edit().clear().commit();
   CLAIMING.set(false);
   runOnUiThread(()->{
    if(isFinishing()||isDestroyed())return;
    if(result==ClaimResult.CONFIRMED){
     status.setText("تم قبول الطلب بنجاح، جاري فتح رحلتك…");
     try{
      Intent open=new Intent(this,MainActivity.class).putExtra(MainActivity.EXTRA_OPEN_CURRENT_TRIP,true)
       .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
      startActivity(open);finish();
     }catch(Exception ignored){
      status.setText("تم قبول الطلب، افتح التطبيق لمتابعة رحلتك");
      accept.setText("فتح التطبيق");accept.setEnabled(true);
      accept.setOnClickListener(v->{try{startActivity(new Intent(this,MainActivity.class).putExtra(MainActivity.EXTRA_OPEN_CURRENT_TRIP,true).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP));finish();}catch(Exception ignoredAgain){}});
      close.setEnabled(true);
     }
    }
    else if(result==ClaimResult.CONFLICT){status.setText("تعذّر قبول العرض؛ راجع حالة الطلب أو توافرك");accept.setEnabled(false);close.setEnabled(true);}
    else {status.setText("القبول غير مؤكد؛ تأكد من الاتصال وتسجيل الدخول بنفس الحساب، وحاول نفس العرض مرة تانية");accept.setEnabled(true);close.setEnabled(true);}
   });
  });
 }
}
