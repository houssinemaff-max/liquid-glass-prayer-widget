package ma.liquidglass.prayerwidget;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        attachWidgetBridge();
    }

    @Override
    public void onResume() {
        super.onResume();
        attachWidgetBridge();
        BasePrayerWidgetProvider.updateAllWidgets(this);
    }

    private void attachWidgetBridge() {
        try {
            WebView webView = getBridge() != null ? getBridge().getWebView() : null;
            if (webView != null) {
                webView.addJavascriptInterface(new WidgetJsBridge(this), "PrayerWidgetBridge");
            }
        } catch (Exception ignored) {
        }
    }

    public static class WidgetJsBridge {
        private final Context context;

        public WidgetJsBridge(Context context) {
            this.context = context.getApplicationContext();
        }

        @JavascriptInterface
        public void sync(String jsonPayload) {
            try {
                JSONObject obj = new JSONObject(jsonPayload);
                SharedPreferences.Editor editor = context
                        .getSharedPreferences(BasePrayerWidgetProvider.PREFS_NAME, Context.MODE_PRIVATE)
                        .edit();

                if (obj.has("cityName")) editor.putString("cityName", obj.getString("cityName"));
                if (obj.has("timezone")) editor.putString("timezone", obj.getString("timezone"));
                if (obj.has("lat")) editor.putString("lat", String.valueOf(obj.get("lat")));
                if (obj.has("lng")) editor.putString("lng", String.valueOf(obj.get("lng")));
                if (obj.has("offsetMin")) editor.putInt("offsetMin", obj.getInt("offsetMin"));

                // Glassify-style live widget customization settings
                if (obj.has("glassTint")) editor.putString("glassTint", obj.getString("glassTint"));
                if (obj.has("glassOpacity")) editor.putInt("glassOpacity", obj.getInt("glassOpacity"));
                if (obj.has("glassRim")) editor.putInt("glassRim", obj.getInt("glassRim"));
                if (obj.has("glassCorner")) editor.putInt("glassCorner", obj.getInt("glassCorner"));
                if (obj.has("glassTextMode")) editor.putString("glassTextMode", obj.getString("glassTextMode"));

                JSONObject timings = obj.optJSONObject("timings");
                if (timings != null) {
                    String[] keys = {"Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"};
                    for (String k : keys) {
                        if (timings.has(k)) {
                            editor.putString(k, timings.getString(k));
                        }
                    }
                }

                editor.apply();
                BasePrayerWidgetProvider.updateAllWidgets(context);
            } catch (Exception ignored) {
            }
        }
    }
}
