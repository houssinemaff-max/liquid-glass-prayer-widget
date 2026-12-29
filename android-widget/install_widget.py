#!/usr/bin/env python3
"""Installs all 5 distinct Glassify-style Android Home Screen Widgets into Capacitor's android/ project."""
from pathlib import Path
import shutil

root = Path.cwd()
android_res = root / "android/app/src/main/res"
android_java = root / "android/app/src/main/java/ma/liquidglass/prayerwidget"

# 1. Remove old single provider if present & copy fresh widget resources + Java classes
shutil.copytree(root / "android-widget/res", android_res, dirs_exist_ok=True)
android_java.mkdir(parents=True, exist_ok=True)
old_single = android_java / "PrayerWidgetProvider.java"
if old_single.exists():
    old_single.unlink()
for java_file in (root / "android-widget/java/ma/liquidglass/prayerwidget").glob("*.java"):
    shutil.copy2(java_file, android_java / java_file.name)

# 2. Add Arabic labels & descriptions for all 5 distinct widgets
strings_path = android_res / "values/strings.xml"
s = strings_path.read_text(encoding="utf-8")
extra_strings = [
    ("widget_description", "لوح الكريستال الكامل (4×2)"),
    ("widget_classic_label", "مواقيت الصلاة — لوح الكريستال"),
    ("widget_pill_label", "مواقيت الصلاة — كبسولة الوقت"),
    ("widget_pill_desc", "كبسولة زجاجية مدمجة (4×1)"),
    ("widget_lens_label", "مواقيت الصلاة — العدسة الدائرية"),
    ("widget_lens_desc", "عدسة دائرية بحلقة التقدم (2×2)"),
    ("widget_strip_label", "مواقيت الصلاة — شريط الصلوات"),
    ("widget_strip_desc", "جميع الصلوات الست في صف واحد (4×1)"),
    ("widget_duality_label", "مواقيت الصلاة — البطاقة المزدوجة"),
    ("widget_duality_desc", "بطاقتان زجاجيتان منفصلتان (4×2)"),
]
insert_block = ""
for key, val in extra_strings:
    if f'name="{key}"' not in s:
        insert_block += f'    <string name="{key}">{val}</string>\n'
if insert_block:
    s = s.replace("</resources>", insert_block + "</resources>")
    strings_path.write_text(s, encoding="utf-8")

# 3. Register permissions & ALL 5 AppWidgetProvider receivers in AndroidManifest.xml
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

widgets = [
    (".PrayerWidgetClassicProvider", "@string/widget_classic_label", "@xml/prayer_widget_info"),
    (".PrayerWidgetPillProvider", "@string/widget_pill_label", "@xml/widget_pill_info"),
    (".PrayerWidgetLensProvider", "@string/widget_lens_label", "@xml/widget_lens_info"),
    (".PrayerWidgetStripProvider", "@string/widget_strip_label", "@xml/widget_strip_info"),
    (".PrayerWidgetDualityProvider", "@string/widget_duality_label", "@xml/widget_duality_info"),
]

receivers_xml = ""
for cls_name, label_ref, xml_ref in widgets:
    if cls_name not in m:
        receivers_xml += f"""        <receiver
            android:name="{cls_name}"
            android:exported="true"
            android:label="{label_ref}">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="{xml_ref}" />
        </receiver>
"""

if receivers_xml:
    m = m.replace("</application>", receivers_xml + "    </application>")

manifest_path.write_text(m, encoding="utf-8")
print("All 5 distinct Glassify-style Android widgets installed and registered!")
