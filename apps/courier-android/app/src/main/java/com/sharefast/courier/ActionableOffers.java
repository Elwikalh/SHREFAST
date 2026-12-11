package com.sharefast.courier;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

/** Native offer notifications. This protocol is not enabled by the server until delivery fallback exists. */
final class ActionableOffers {
 private static final String ORIGIN="https://sharefastweb-production.up.railway.app";
 private static final ExecutorService EXECUTOR=Executors.newSingleThreadExecutor();
 private static String clean(Map<String,String> data,String key,int max){
  String value=data.get(key);if(value==null)return "";value=value.replaceAll("[\\p{Cntrl}]"," ").trim();return value.length()>max?value.substring(0,max):value;
 }
 private static PendingIntent activity(Context ctx, Map<String,String> data, String purpose, String nonce){
  Intent intent=new Intent(ctx,OfferAlertActivity.class).setAction(purpose).setData(Uri.parse("sharefast://offer/"+nonce+"/"+purpose));
  intent.putExtra("ref",clean(data,"ref",80));intent.putExtra("account",clean(data,"account",128));
  intent.putExtra("merchant",clean(data,"merchant",80));intent.putExtra("pickup",clean(data,"pickup",80));
  intent.putExtra("destination",clean(data,"destination",80));intent.putExtra("fee",clean(data,"fee",30));intent.putExtra("tag","offer-"+nonce);
  return PendingIntent.getActivity(ctx,0,intent,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
 }
 static boolean show(Context ctx,Map<String,String> data){
  String nonce=clean(data,"ack",36),ref=clean(data,"ref",80),account=clean(data,"account",128);
  if(!nonce.matches("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")||ref.isEmpty()||account.isEmpty())return false;
  NotificationManager manager=(NotificationManager)ctx.getSystemService(Context.NOTIFICATION_SERVICE);
  CourierNotifications.ensureChannel(ctx);
  if(Build.VERSION.SDK_INT>=24 && !manager.areNotificationsEnabled())return false;
  if(Build.VERSION.SDK_INT>=26){NotificationChannel channel=manager.getNotificationChannel(CourierNotifications.CHANNEL);if(channel==null||channel.getImportance()==NotificationManager.IMPORTANCE_NONE)return false;}
  PendingIntent open=activity(ctx,data,"com.sharefast.courier.OPEN_OFFER",nonce);
  PendingIntent full=activity(ctx,data,"com.sharefast.courier.PREVIEW_OFFER",nonce);
  PendingIntent accept=activity(ctx,data,OfferAlertActivity.ACTION_ACCEPT,nonce);
  Notification.Action.Builder action=new Notification.Action.Builder(0,"قبول العرض",accept);
  if(Build.VERSION.SDK_INT>=31)action.setAuthenticationRequired(true);
  String text="من "+clean(data,"merchant",80)+" • إلى "+clean(data,"destination",80)+" • "+clean(data,"fee",30)+" ج";
  Notification.Builder builder=Build.VERSION.SDK_INT>=26?new Notification.Builder(ctx,CourierNotifications.CHANNEL):new Notification.Builder(ctx);
  builder.setSmallIcon(R.drawable.ic_notification).setContentTitle("طلب توصيل جديد").setContentText(text)
   .setStyle(new Notification.BigTextStyle().bigText(text)).setContentIntent(open).addAction(action.build()).setAutoCancel(true)
   .setPriority(Notification.PRIORITY_HIGH).setVisibility(Notification.VISIBILITY_PUBLIC).setCategory(Notification.CATEGORY_RECOMMENDATION);
  if(Build.VERSION.SDK_INT>=26)builder.setTimeoutAfter(90000);
  if(Build.VERSION.SDK_INT<26)builder.setSound(android.media.RingtoneManager.getDefaultUri(android.media.RingtoneManager.TYPE_RINGTONE)).setDefaults(Notification.DEFAULT_VIBRATE);
  if(Build.VERSION.SDK_INT<34||manager.canUseFullScreenIntent())builder.setFullScreenIntent(full,true);
  Notification notification=builder.build();if(Build.VERSION.SDK_INT>=26)notification.flags|=Notification.FLAG_INSISTENT;
  try{manager.notify("offer-"+nonce,0,notification);}catch(SecurityException ignored){return false;}
  acknowledge(nonce);
  return true;
 }
 private static void acknowledge(String nonce){EXECUTOR.execute(()->{
  HttpsURLConnection c=null;try{
   String cookies=android.webkit.CookieManager.getInstance().getCookie(ORIGIN);if(cookies==null||cookies.isEmpty())return;
   c=(HttpsURLConnection)new URL(ORIGIN+"/api/wasl/courier-push-ack").openConnection();c.setInstanceFollowRedirects(false);
   c.setConnectTimeout(5000);c.setReadTimeout(5000);c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("Origin",ORIGIN);c.setRequestProperty("Cookie",cookies);
   byte[] bytes=new JSONObject().put("ack",nonce).toString().getBytes(StandardCharsets.UTF_8);try(java.io.OutputStream out=c.getOutputStream()){out.write(bytes);}c.getResponseCode();
  }catch(Exception ignored){}finally{if(c!=null)c.disconnect();}
 });}
 private ActionableOffers(){}
}
