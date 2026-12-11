package com.sharefast.courier;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.media.RingtoneManager;
import android.os.Build;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

public class CourierMessagingService extends FirebaseMessagingService {
 @Override public void onNewToken(String token) { DeviceRegistration.register(token); }
 @Override public void onMessageReceived(RemoteMessage message) {
  if ("actionable-v1".equals(message.getData().get("protocol"))) { ActionableOffers.show(this,message.getData()); return; }
  String kind=message.getData().get("kind");
  boolean ready="courier_ready".equals(kind);
  if (!ready && !"courier_offer".equals(kind)) return;
  CourierNotifications.ensureChannel(this);
  NotificationManager manager=(NotificationManager)getSystemService(NOTIFICATION_SERVICE);
  PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  Notification.Builder builder=Build.VERSION.SDK_INT>=26?new Notification.Builder(this,CourierNotifications.CHANNEL):new Notification.Builder(this);
  builder.setSmallIcon(R.drawable.ic_notification)
   .setContentTitle(ready?"الطلب جاهز للاستلام":"طلب توصيل جديد")
   .setContentText(ready?"افتح شير فاست وراجع رحلتك.":"افتح شير فاست لمعرفة التفاصيل.")
   .setContentIntent(open).setAutoCancel(true).setPriority(Notification.PRIORITY_HIGH);
  if (Build.VERSION.SDK_INT<26) builder.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)).setDefaults(Notification.DEFAULT_VIBRATE);
  try {
   String tag=message.getData().get("tag");
   if(!ready && tag!=null && tag.matches("offer-[0-9a-fA-F-]{36}"))manager.notify(tag,0,builder.build());
   else manager.notify(ready?2:1,builder.build());
  } catch (SecurityException ignored) {}
 }
}
