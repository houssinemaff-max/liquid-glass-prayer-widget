package ma.liquidglass.prayerwidget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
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

/**
 * Shared engine for all 5 distinct Glassify-style Android Home Screen Widgets.
 */
public abstract class BasePrayerWidgetProvider extends AppWidgetProvider {

    public static final String PREFS_NAME = "PrayerWidgetPrefs";
    public static final String DEFAULT_TZ = "Africa/Casablanca";

    protected static final String[] KEYS = {"Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"};
    protected static final String[] DISPLAY_NAMES = {"الفَجْر", "الشُّرُوق", "الظُّهْر", "العَصْر", "المَغْرِب", "العِشَاء"};

    protected static final int[] SLOT_IDS = {
            R.id.slot_fajr, R.id.slot_sunrise, R.id.slot_dhuhr,
            R.id.slot_asr, R.id.slot_maghrib, R.id.slot_isha
    };
    protected static final int[] SLOT_BG_IDS = {
            R.id.slot_bg_fajr, R.id.slot_bg_sunrise, R.id.slot_bg_dhuhr,
            R.id.slot_bg_asr, R.id.slot_bg_maghrib, R.id.slot_bg_isha
    };
    protected static final int[] NAME_IDS = {
            R.id.name_fajr, R.id.name_sunrise, R.id.name_dhuhr,
            R.id.name_asr, R.id.name_maghrib, R.id.name_isha
    };
    protected static final int[] TIME_IDS = {
            R.id.time_fajr, R.id.time_sunrise, R.id.time_dhuhr,
            R.id.time_asr, R.id.time_maghrib, R.id.time_isha
    };

    protected abstract String getWidgetKind();

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        for (int widgetId : appWidgetIds) {
            renderForKind(context, manager, widgetId, getWidgetKind());
        }
        fetchLatestTimingsAsync(context);
    }

    public static void updateAllWidgets(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        Class<?>[] providers = {
                PrayerWidgetClassicProvider.class,
                PrayerWidgetPillProvider.class,
                PrayerWidgetLensProvider.class,
                PrayerWidgetStripProvider.class,
                PrayerWidgetDualityProvider.class
        };
        String[] kinds = {"classic", "pill", "lens", "strip", "duality"};
        for (int p = 0; p < providers.length; p++) {
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, providers[p]));
            for (int id : ids) {
                renderForKind(context, manager, id, kinds[p]);
            }
        }
    }

    private static PendingIntent buildLaunchIntent(Context context) {
        Intent launchIntent = new Intent(context, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(
                context, 0, launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static void renderForKind(Context context, AppWidgetManager manager, int widgetId, String kind) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String cityName = prefs.getString("cityName", "الدار البيضاء");
        String tzId = prefs.getString("timezone", DEFAULT_TZ);
        int offsetMin = prefs.getInt("offsetMin", 0);

        String tintId = prefs.getString("glassTint", "navy");
        int opacityPct = prefs.getInt("glassOpacity", 42);
        int rimPct = prefs.getInt("glassRim", 78);
        int cornerDp = prefs.getInt("glassCorner", 28);
        String textMode = prefs.getString("glassTextMode", "white");

        WidgetGlassRenderer.Style style = new WidgetGlassRenderer.Style(tintId, opacityPct, rimPct, cornerDp, textMode);

        String[] rawDefaults = {"05:57", "07:31", "12:34", "15:09", "17:32", "18:51"};
        String[] times = new String[6];
        for (int i = 0; i < 6; i++) {
            times[i] = applyOffset(prefs.getString(KEYS[i], rawDefaults[i]), offsetMin);
        }

        Calendar cal = Calendar.getInstance(TimeZone.getTimeZone(tzId));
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
        if (!found) nextIdx = 0;
        int prevIdx = (nextIdx + 5) % 6;
        int prevMin = toMinutes(times[prevIdx]);
        int nextMin = toMinutes(times[nextIdx]);
        int span = (nextMin > prevMin) ? (nextMin - prevMin) : (1440 - prevMin + nextMin);
        int elapsed = (nowMin >= prevMin) ? (nowMin - prevMin) : (1440 - prevMin + nowMin);
        int progressPct = span > 0 ? Math.max(0, Math.min(100, (elapsed * 100) / span)) : 50;

        PendingIntent tap = buildLaunchIntent(context);
        RemoteViews views;

        if ("pill".equals(kind)) {
            views = new RemoteViews(context.getPackageName(), R.layout.widget_pill);
            Bitmap bg = WidgetGlassRenderer.renderGlassPanel(720, 170, new WidgetGlassRenderer.Style(tintId, opacityPct, rimPct, 44, textMode), false);
            views.setImageViewBitmap(R.id.widget_bg_img, bg);
            views.setTextViewText(R.id.widget_city, cityName);
            views.setTextViewText(R.id.widget_next_name, DISPLAY_NAMES[nextIdx]);
            views.setTextViewText(R.id.widget_next_time, times[nextIdx]);
            views.setTextColor(R.id.widget_next_name, style.textColor);
            views.setTextColor(R.id.widget_next_time, style.accentColor);
            views.setTextColor(R.id.widget_city, style.dimTextColor);
            views.setOnClickPendingIntent(R.id.widget_root, tap);
        } else if ("lens".equals(kind)) {
            views = new RemoteViews(context.getPackageName(), R.layout.widget_lens);
            Bitmap bg = WidgetGlassRenderer.renderLensWithProgress(420, style, progressPct);
            views.setImageViewBitmap(R.id.widget_bg_img, bg);
            views.setTextViewText(R.id.widget_city, cityName);
            views.setTextViewText(R.id.widget_next_name, DISPLAY_NAMES[nextIdx]);
            views.setTextViewText(R.id.widget_next_time, times[nextIdx]);
            views.setTextColor(R.id.widget_city, style.dimTextColor);
            views.setTextColor(R.id.widget_next_name, style.textColor);
            views.setTextColor(R.id.widget_next_time, style.accentColor);
            views.setOnClickPendingIntent(R.id.widget_root, tap);
        } else if ("strip".equals(kind)) {
            views = new RemoteViews(context.getPackageName(), R.layout.widget_strip);
            Bitmap bg = WidgetGlassRenderer.renderGlassPanel(760, 160, style, false);
            views.setImageViewBitmap(R.id.widget_bg_img, bg);
            bindSixPrayerSlots(views, times, nextIdx, style);
            views.setOnClickPendingIntent(R.id.widget_root, tap);
        } else if ("duality".equals(kind)) {
            views = new RemoteViews(context.getPackageName(), R.layout.widget_duality);
            Bitmap card = WidgetGlassRenderer.renderGlassPanel(350, 260, style, false);
            views.setImageViewBitmap(R.id.dual_bg_right, card);
            views.setImageViewBitmap(R.id.dual_bg_left, card);
            views.setTextViewText(R.id.widget_next_name, DISPLAY_NAMES[nextIdx]);
            views.setTextViewText(R.id.widget_next_time, times[nextIdx]);
            views.setTextViewText(R.id.widget_city, cityName);
            views.setTextViewText(R.id.widget_progress, progressPct + "%");
            views.setTextColor(R.id.widget_label, style.dimTextColor);
            views.setTextColor(R.id.widget_next_name, style.textColor);
            views.setTextColor(R.id.widget_next_time, style.accentColor);
            views.setTextColor(R.id.widget_city, style.textColor);
            views.setTextColor(R.id.widget_progress, style.dimTextColor);
            views.setOnClickPendingIntent(R.id.widget_root, tap);
        } else {
            // classic 4x2
            views = new RemoteViews(context.getPackageName(), R.layout.prayer_widget);
            Bitmap bg = WidgetGlassRenderer.renderGlassPanel(760, 320, style, false);
            views.setImageViewBitmap(R.id.widget_bg_img, bg);
            views.setTextViewText(R.id.widget_city, cityName);
            views.setTextViewText(R.id.widget_next_name, DISPLAY_NAMES[nextIdx]);
            views.setTextViewText(R.id.widget_next_time, times[nextIdx]);
            views.setTextColor(R.id.widget_label, style.dimTextColor);
            views.setTextColor(R.id.widget_next_name, style.textColor);
            views.setTextColor(R.id.widget_next_time, style.accentColor);
            views.setTextColor(R.id.widget_city, style.textColor);
            bindSixPrayerSlots(views, times, nextIdx, style);
            views.setOnClickPendingIntent(R.id.widget_root, tap);
        }

        manager.updateAppWidget(widgetId, views);
    }

    private static void bindSixPrayerSlots(RemoteViews views, String[] times, int nextIdx, WidgetGlassRenderer.Style style) {
        Bitmap pillBmp = WidgetGlassRenderer.renderActivePill(116, 86, style);
        for (int i = 0; i < 6; i++) {
            views.setTextViewText(TIME_IDS[i], times[i]);
            if (i == nextIdx) {
                views.setImageViewBitmap(SLOT_BG_IDS[i], pillBmp);
                views.setTextColor(NAME_IDS[i], style.textColor);
                views.setTextColor(TIME_IDS[i], style.textColor);
            } else {
                views.setImageViewResource(SLOT_BG_IDS[i], android.R.color.transparent);
                views.setTextColor(NAME_IDS[i], style.dimTextColor);
                views.setTextColor(TIME_IDS[i], style.dimTextColor);
            }
        }
    }

    public static void fetchLatestTimingsAsync(Context context) {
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
                while ((line = reader.readLine()) != null) sb.append(line);
                reader.close();

                JSONObject timings = new JSONObject(sb.toString()).getJSONObject("data").getJSONObject("timings");
                SharedPreferences.Editor editor = prefs.edit();
                for (String key : KEYS) {
                    String raw = timings.optString(key, "00:00");
                    if (raw.length() >= 5) editor.putString(key, raw.substring(0, 5));
                }
                editor.apply();
                updateAllWidgets(appCtx);
            } catch (Exception ignored) {
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    private static int toMinutes(String hhmm) {
        try {
            String[] p = hhmm.split(":");
            return Integer.parseInt(p[0]) * 60 + Integer.parseInt(p[1]);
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
