#!/usr/bin/env python3
"""Injects the native Glassify-style Android AppWidgetProvider into Capacitor's android/ project."""
from pathlib import Path
import shutil

root = Path.cwd()
android_res = root / "android/app/src/main/res"
android_java = root / "android/app/src/main/java/ma/liquidglass/prayerwidget"

# 1. Copy widget resources and Java classes
shutil.copytree(root / "android-widget/res", android_res, dirs_exist_ok=True)
android_java.mkdir(parents=True, exist_ok=True)
for java_file in (root / "android-widget/java/ma/liquidglass/prayerwidget").glob("*.java"):
    shutil.copy2(java_file, android_java / java_file.name)

# 2. Add widget description string
strings_path = android_res / "values/strings.xml"
s = strings_path.read_text(encoding="utf-8")
if "widget_description" not in s:
    s = s.replace(
        "</resources>",
        '    <string name="widget_description">مواقيت الصلاة بستايل الزجاج السائل</string>\n</resources>',
    )
    strings_path.write_text(s, encoding="utf-8")

# 3. Add permissions and AppWidgetProvider receiver in AndroidManifest.xml
manifest_path = root / "android/app/src/main/AndroidManifest.xml"
m = manifest_path.read_text(encoding="utf-8")

perms = []
for perm in (
    "android.permission.ACCESS_COARSE_LOCATION",
    "android.permission.ACCESS_FINE_LOCATION",
    "android.permission.POST_NOTIFICATIONS",
):
    if perm not in m:
        perms.append(f'    <uses-permission android:name="{perm}" />')

if perms:
    anchor = '<uses-permission android:name="android.permission.INTERNET" />'
    m = m.replace(anchor, anchor + "\n" + "\n".join(perms))

if "PrayerWidgetProvider" not in m:
    receiver = """        <receiver
            android:name=".PrayerWidgetProvider"
            android:exported="true"
            android:label="@string/app_name">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/prayer_widget_info" />
        </receiver>
    </application>"""
    m = m.replace("</application>", receiver)

manifest_path.write_text(m, encoding="utf-8")
print("Native Android widget installed and registered successfully!")
