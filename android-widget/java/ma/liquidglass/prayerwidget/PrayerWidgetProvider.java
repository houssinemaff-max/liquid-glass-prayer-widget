package ma.liquidglass.prayerwidget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

public class PrayerWidgetProvider extends AppWidgetProvider {

    public static final String PREFS_NAME = "PrayerWidgetPrefs";
    private static final String DEFAULT_TZ = "Africa/Casablanca";

    private static final String[] KEYS = {"Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"};
    private static final String[] DISPLAY_NAMES = {"الفَجْر", "الشُّرُوق", "الظُّهْر", "العَصْر", "المَغْرِب", "العِشَاء"};

    private static final int[] SLOT_IDS = {
            R.id.slot_fajr, R.id.slot_sunrise, R.id.slot_dhuhr,
            R.id.slot_asr, R.id.slot_maghrib, R.id.slot_isha
    };
    private static final int[] NAME_IDS = {
            R.id.name_fajr, R.id.name_sunrise, R.id.name_dhuhr,
            R.id.name_asr, R.id.name_maghrib, R.id.name_isha
    };
    private static final int[] TIME_IDS = {
            R.id.time_fajr, R.id.time_sunrise, R.id.time_dhuhr,
            R.id.time_asr, R.id.time_maghrib, R.id.time_isha
    };

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int widgetId : appWidgetIds) {
            renderWidget(context, manager, widgetId);
        }
        fetchLatestTimingsAsync(context);
    }

    public static void updateAllWidgets(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, PrayerWidgetProvider.class));
        for (int widgetId : ids) {
            renderWidget(context, manager, widgetId);
        }
    }

    private static void renderWidget(Context context, AppWidgetManager manager, int widgetId) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String cityName = prefs.getString("cityName", "الدار البيضاء");
        String tzId = prefs.getString("timezone", DEFAULT_TZ);
        int offsetMin = prefs.getInt("offsetMin", 0);

        String[] rawDefaults = {"05:57", "07:31", "12:34", "15:09", "17:32", "18:51"};
        String[] times = new String[6];
        for (int i = 0; i < 6; i++) {
            String base = prefs.getString(KEYS[i], rawDefaults[i]);
            times[i] = applyOffset(base, offsetMin);
        }

        // Compute current minutes since midnight in target timezone
        TimeZone tz = TimeZone.getTimeZone(tzId);
        Calendar cal = Calendar.getInstance(tz);
        int nowMin = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);

        int nextIdx = 0;
        boolean found = false;
        for (int i = 0; i < 6; i++) {
            if (toMinutes(times[i]) > nowMin) {
                nextIdx = i;
                found = true;
                break;
            }
        }
        if (!found) {
            nextIdx = 0; // After Isha -> Fajr
        }

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.prayer_widget);
        views.setTextViewText(R.id.widget_city, cityName);
        views.setTextViewText(R.id.widget_next_name, DISPLAY_NAMES[nextIdx]);
        views.setTextViewText(R.id.widget_next_time, times[nextIdx]);

        int activeColor = Color.WHITE;
        int dimColor = Color.parseColor("#78FFFFFF");

        for (int i = 0; i < 6; i++) {
            views.setTextViewText(TIME_IDS[i], times[i]);
            if (i == nextIdx) {
                views.setInt(SLOT_IDS[i], "setBackgroundResource", R.drawable.widget_active_pill);
                views.setTextColor(NAME_IDS[i], activeColor);
                views.setTextColor(TIME_IDS[i], activeColor);
            } else {
                views.setInt(SLOT_IDS[i], "setBackgroundResource", 0);
                views.setTextColor(NAME_IDS[i], dimColor);
                views.setTextColor(TIME_IDS[i], dimColor);
            }
        }

        // Tap anywhere on widget to launch MainActivity
        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
                context,
                0,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_root, pendingIntent);

        manager.updateAppWidget(widgetId, views);
    }

    private static void fetchLatestTimingsAsync(Context context) {
        final Context appCtx = context.getApplicationContext();
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                double lat = Double.parseDouble(prefs.getString("lat", "33.5731"));
                double lng = Double.parseDouble(prefs.getString("lng", "-7.5898"));
                String tzId = prefs.getString("timezone", DEFAULT_TZ);

                SimpleDateFormat df = new SimpleDateFormat("dd-MM-yyyy", Locale.US);
                df.setTimeZone(TimeZone.getTimeZone(tzId));
                String apiDate = df.format(new Date());

                String urlStr = "https://api.aladhan.com/v1/timings/" + apiDate
                        + "?latitude=" + lat
                        + "&longitude=" + lng
                        + "&method=21"
                        + "&timezonestring=" + URLEncoder.encode(tzId, "UTF-8");

                conn = (HttpURLConnection) new URL(urlStr).openConnection();
                conn.setConnectTimeout(7000);
                conn.setReadTimeout(7000);
                if (conn.getResponseCode() != 200) return;

                BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                StringBuilder sb = new StringBuilder();
                String line;
                while ((line = reader.readLine()) != null) {
                    sb.append(line);
                }
                reader.close();

                JSONObject json = new JSONObject(sb.toString());
                JSONObject timings = json.getJSONObject("data").getJSONObject("timings");

                SharedPreferences.Editor editor = prefs.edit();
                for (String key : KEYS) {
                    String raw = timings.optString(key, "00:00");
                    if (raw.length() >= 5) {
                        editor.putString(key, raw.substring(0, 5));
                    }
                }
                editor.apply();

                updateAllWidgets(appCtx);
            } catch (Exception ignored) {
                // Keep cached timings if offline
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    private static int toMinutes(String hhmm) {
        try {
            String[] parts = hhmm.split(":");
            return Integer.parseInt(parts[0]) * 60 + Integer.parseInt(parts[1]);
        } catch (Exception e) {
            return 0;
        }
    }

    private static String applyOffset(String hhmm, int offsetMin) {
        if (offsetMin == 0) return hhmm;
        int total = (toMinutes(hhmm) + offsetMin + 1440) % 1440;
        return String.format(Locale.US, "%02d:%02d", total / 60, total % 60);
    }
}
