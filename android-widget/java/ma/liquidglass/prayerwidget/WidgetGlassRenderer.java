package ma.liquidglass.prayerwidget;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.SweepGradient;

/**
 * Glassify-style dynamic Liquid Glass bitmap renderer for Android AppWidgets.
 * Generates crisp anti-aliased rounded glass panels, circular refractive lenses,
 * and prismatic caustic rim highlights using user-customized settings.
 */
public final class WidgetGlassRenderer {

    private WidgetGlassRenderer() {}

    public static class Style {
        public final int baseColorRgb;   // 0xRRGGBB
        public final int opacityPct;     // 15..90
        public final int rimPct;         // 20..100
        public final int cornerDp;       // 10..42
        public final int textColor;      // ARGB
        public final int dimTextColor;   // ARGB
        public final int accentColor;    // ARGB

        public Style(String tintId, int opacityPct, int rimPct, int cornerDp, String textMode) {
            this.opacityPct = clamp(opacityPct, 10, 92);
            this.rimPct = clamp(rimPct, 15, 100);
            this.cornerDp = clamp(cornerDp, 8, 44);
            this.baseColorRgb = resolveTintRgb(tintId);

            if ("dark".equals(textMode)) {
                this.textColor = Color.argb(242, 12, 26, 42);
                this.dimTextColor = Color.argb(145, 22, 42, 66);
                this.accentColor = Color.rgb(20, 104, 190);
            } else if ("gold".equals(textMode)) {
                this.textColor = Color.rgb(255, 232, 178);
                this.dimTextColor = Color.argb(145, 255, 226, 168);
                this.accentColor = Color.rgb(255, 210, 122);
            } else {
                this.textColor = Color.WHITE;
                this.dimTextColor = Color.argb(140, 255, 255, 255);
                this.accentColor = resolveAccentForTint(tintId);
            }
        }
    }

    private static int clamp(int v, int min, int max) {
        return Math.max(min, Math.min(max, v));
    }

    private static int resolveTintRgb(String tintId) {
        if (tintId == null) return 0x0E2238;
        switch (tintId) {
            case "clear": return 0xE8F2FF;
            case "sky": return 0x4CA2E0;
            case "amber": return 0x5C2C1D;
            case "emerald": return 0x0E3A34;
            case "obsidian": return 0x090C12;
            case "navy":
            default: return 0x0E2238;
        }
    }

    private static int resolveAccentForTint(String tintId) {
        if (tintId == null) return Color.rgb(152, 218, 255);
        switch (tintId) {
            case "amber": return Color.rgb(255, 206, 148);
            case "emerald": return Color.rgb(138, 238, 206);
            case "sky": return Color.rgb(218, 244, 255);
            case "obsidian": return Color.rgb(210, 226, 244);
            case "clear": return Color.rgb(190, 230, 255);
            case "navy":
            default: return Color.rgb(152, 218, 255);
        }
    }

    private static int withAlpha(int rgb, int alpha) {
        return Color.argb(clamp(alpha, 0, 255), Color.red(rgb), Color.green(rgb), Color.blue(rgb));
    }

    public static Bitmap renderGlassPanel(int widthPx, int heightPx, Style style, boolean isCircle) {
        Bitmap bmp = Bitmap.createBitmap(widthPx, heightPx, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        float pad = 4f;
        RectF rect = new RectF(pad, pad, widthPx - pad, heightPx - pad);
        float radius = isCircle
                ? Math.min(rect.width(), rect.height()) / 2f
                : Math.min(style.cornerDp * 2.4f, Math.min(rect.width(), rect.height()) / 2f);

        int baseAlpha = Math.round(style.opacityPct * 2.25f);
        int rimAlpha = Math.round(style.rimPct * 2.35f);

        // 1. Translucent optical glass body gradient
        Paint fillPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        fillPaint.setShader(new LinearGradient(
                0, 0, widthPx, heightPx,
                new int[]{
                        withAlpha(style.baseColorRgb, clamp(baseAlpha + 18, 18, 235)),
                        withAlpha(style.baseColorRgb, clamp(baseAlpha - 14, 12, 225)),
                        withAlpha(style.baseColorRgb, clamp(baseAlpha + 10, 16, 230))
                },
                new float[]{0f, 0.52f, 1f},
                Shader.TileMode.CLAMP
        ));
        canvas.drawRoundRect(rect, radius, radius, fillPaint);

        // 2. Top diagonal specular glass sheen (gives liquid depth!)
        Paint sheenPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        int sheenTop = Math.round(style.rimPct * 0.72f);
        sheenPaint.setShader(new LinearGradient(
                0, 0, widthPx * 0.35f, heightPx * 0.62f,
                new int[]{
                        Color.argb(clamp(sheenTop, 14, 95), 255, 255, 255),
                        Color.argb(clamp(sheenTop / 5, 4, 24), 255, 255, 255),
                        Color.TRANSPARENT
                },
                new float[]{0f, 0.42f, 1f},
                Shader.TileMode.CLAMP
        ));
        canvas.drawRoundRect(rect, radius, radius, sheenPaint);

        // 3. Soft inner chromatic caustic glow (cyan bottom-left / warm peach top-right)
        Paint causticPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        causticPaint.setStyle(Paint.Style.STROKE);
        causticPaint.setStrokeWidth(6f);
        causticPaint.setShader(new SweepGradient(
                widthPx / 2f, heightPx / 2f,
                new int[]{
                        Color.argb(clamp(rimAlpha / 3, 12, 70), 255, 210, 155),
                        Color.argb(clamp(rimAlpha / 4, 8, 45), 255, 255, 255),
                        Color.argb(clamp(rimAlpha / 3, 12, 75), 120, 220, 255),
                        Color.argb(clamp(rimAlpha / 5, 6, 40), 255, 255, 255),
                        Color.argb(clamp(rimAlpha / 3, 12, 70), 255, 210, 155)
                },
                null
        ));
        RectF innerRect = new RectF(rect.left + 2f, rect.top + 2f, rect.right - 2f, rect.bottom - 2f);
        canvas.drawRoundRect(innerRect, Math.max(4f, radius - 2f), Math.max(4f, radius - 2f), causticPaint);

        // 4. Crisp outer Fresnel prismatic rim border
        Paint rimPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
        rimPaint.setStyle(Paint.Style.STROKE);
        rimPaint.setStrokeWidth(3.0f);
        rimPaint.setShader(new LinearGradient(
                0, 0, widthPx, heightPx,
                new int[]{
                        Color.argb(clamp(rimAlpha, 45, 245), 255, 255, 255),
                        Color.argb(clamp(rimAlpha * 2 / 3, 30, 175), 150, 225, 255),
                        Color.argb(clamp(rimAlpha / 4, 18, 90), 255, 255, 255),
                        Color.argb(clamp(rimAlpha * 2 / 3, 30, 185), 255, 214, 166),
                        Color.argb(clamp(rimAlpha * 4 / 5, 35, 220), 255, 255, 255)
                },
                new float[]{0f, 0.28f, 0.52f, 0.78f, 1f},
                Shader.TileMode.CLAMP
        ));
        canvas.drawRoundRect(rect, radius, radius, rimPaint);

        return bmp;
    }

    public static Bitmap renderLensWithProgress(int sizePx, Style style, int progressPct) {
        Bitmap bmp = renderGlassPanel(sizePx, sizePx, style, true);
        Canvas canvas = new Canvas(bmp);
        float stroke = 11f;
        float inset = 22f;
        RectF oval = new RectF(inset, inset, sizePx - inset, sizePx - inset);

        Paint track = new Paint(Paint.ANTI_ALIAS_FLAG);
        track.setStyle(Paint.Style.STROKE);
        track.setStrokeWidth(stroke);
        track.setColor(Color.argb(54, 255, 255, 255));
        canvas.drawArc(oval, 0, 360, false, track);

        Paint prog = new Paint(Paint.ANTI_ALIAS_FLAG);
        prog.setStyle(Paint.Style.STROKE);
        prog.setStrokeWidth(stroke);
        prog.setStrokeCap(Paint.Cap.ROUND);
        prog.setColor(style.accentColor);
        float sweep = Math.max(8f, (clamp(progressPct, 0, 100) / 100f) * 360f);
        canvas.drawArc(oval, -90f, sweep, false, prog);

        return bmp;
    }

    public static Bitmap renderActivePill(int widthPx, int heightPx, Style style) {
        Bitmap bmp = Bitmap.createBitmap(widthPx, heightPx, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        RectF rect = new RectF(2f, 2f, widthPx - 2f, heightPx - 2f);
        float r = Math.min(28f, heightPx / 2.2f);

        Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        fill.setShader(new LinearGradient(
                0, 0, 0, heightPx,
                new int[]{
                        Color.argb(clamp(style.rimPct + 20, 48, 120), 255, 255, 255),
                        Color.argb(clamp(style.rimPct / 2, 24, 65), 255, 255, 255)
                },
                null,
                Shader.TileMode.CLAMP
        ));
        canvas.drawRoundRect(rect, r, r, fill);

        Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
        stroke.setStyle(Paint.Style.STROKE);
        stroke.setStrokeWidth(2.4f);
        stroke.setShader(new LinearGradient(
                0, 0, widthPx, heightPx,
                new int[]{
                        Color.argb(235, 255, 255, 255),
                        Color.argb(170, 165, 226, 255),
                        Color.argb(200, 255, 218, 174)
                },
                null,
                Shader.TileMode.CLAMP
        ));
        canvas.drawRoundRect(rect, r, r, stroke);
        return bmp;
    }
}
