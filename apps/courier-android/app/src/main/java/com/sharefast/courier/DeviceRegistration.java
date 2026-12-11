package com.sharefast.courier;

import android.webkit.CookieManager;
import com.google.firebase.messaging.FirebaseMessaging;
import org.json.JSONObject;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import javax.net.ssl.HttpsURLConnection;

/** Associate the current app device with the logged-in courier session, not a user-supplied identity. */
final class DeviceRegistration {
 private static final String ORIGIN="https://sharefastweb-production.up.railway.app";
 private static final ExecutorService EXECUTOR=Executors.newSingleThreadExecutor();
 static void refresh() { FirebaseMessaging.getInstance().getToken().addOnSuccessListener(DeviceRegistration::register); }
 static void register(String token) {
  if(token==null || token.isEmpty()) return;
  EXECUTOR.execute(()->{
   HttpsURLConnection connection=null;
   try {
    String cookies=CookieManager.getInstance().getCookie(ORIGIN);
    if(cookies==null || cookies.isEmpty()) return;
    connection=(HttpsURLConnection)new URL(ORIGIN+"/api/wasl/courier-device").openConnection();
    connection.setInstanceFollowRedirects(false);connection.setConnectTimeout(10000);connection.setReadTimeout(10000);
    connection.setRequestMethod("POST");connection.setDoOutput(true);
    connection.setRequestProperty("Content-Type","application/json");connection.setRequestProperty("Origin",ORIGIN);
    connection.setRequestProperty("Cookie",cookies);
    byte[] bytes=new JSONObject().put("token",token).put("notificationVersion",4).toString().getBytes(StandardCharsets.UTF_8);
    try(java.io.OutputStream out=connection.getOutputStream()){out.write(bytes);}
    connection.getResponseCode();
   } catch(Exception ignored) {
    // A later foreground page load or token refresh retries; never log credentials or device token.
   } finally {if(connection!=null)connection.disconnect();}
  });
 }
}
