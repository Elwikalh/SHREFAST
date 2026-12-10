package com.sharefast.courier;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

public class CourierMessagingService extends FirebaseMessagingService {
 @Override public void onNewToken(String token) { DeviceRegistration.register(token); }
 @Override public void onMessageReceived(RemoteMessage message) {
  if(!"courier_offer".equals(message.getData().get("kind"))) return;
  NotificationManager manager=(NotificationManager)getSystemService(NOTIFICATION_SERVICE);
  String channel="courier_offers";
  if(Build.VERSION.SDK_INT>=26) manager.createNotificationChannel(new NotificationChannel(channel,"طلبات التوصيل",NotificationManager.IMPORTANCE_HIGH));
  PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  android.app.Notification.Builder builder=Build.VERSION.SDK_INT>=26?new android.app.Notification.Builder(this,channel):new android.app.Notification.Builder(this);
  builder.setSmallIcon(R.drawable.ic_notification).setContentTitle("شير فاست").setContentText("في طلب توصيل جديد، افتح التطبيق للتفاصيل.").setContentIntent(open).setAutoCancel(true);
  try { manager.notify(1,builder.build()); } catch (SecurityException ignored) {}
 }
}
