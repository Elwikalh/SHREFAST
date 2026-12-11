package com.sharefast.courier;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;

/** Dedicated audible offer/ready channel. Existing user choices must not be reset. */
final class CourierNotifications {
 static final String CHANNEL = "courier_alerts_v3";
 static final String V2_CHANNEL = "courier_alerts_v2";
 static final String OLD_CHANNEL = "courier_offers";
 static void ensureChannel(Context context) {
  if (Build.VERSION.SDK_INT < 26) return;
  NotificationManager manager = context.getSystemService(NotificationManager.class);
  if (manager.getNotificationChannel(CHANNEL) != null) return;
  NotificationChannel previous = manager.getNotificationChannel(V2_CHANNEL);
  if (previous == null) previous = manager.getNotificationChannel(OLD_CHANNEL);
  int importance = previous != null ? previous.getImportance() : NotificationManager.IMPORTANCE_HIGH;
  NotificationChannel channel = new NotificationChannel(CHANNEL, "تنبيهات طلبات التوصيل", importance);
  channel.setDescription("نغمة رنين الجهاز للطلبات الجديدة والطلبات الجاهزة");
  channel.enableVibration(true);
  Uri sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
  if (previous != null && previous.getSound() == null) sound = null;
  channel.setSound(sound, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION)
    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
  manager.createNotificationChannel(channel);
 }
 private CourierNotifications() {}
}
