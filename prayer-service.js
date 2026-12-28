/**
 * Prayer Times Service — Morocco Ministry of Habous (Aladhan method=21)
 * Uses official Africa/Casablanca timezone, daily localStorage cache,
 * offline astronomical fallback, and IP geolocation backup.
 */
(function (global) {
  'use strict';

  const MOROCCO_TZ = 'Africa/Casablanca';

  const MOROCCO_CITIES = [
    { id: 'casablanca', name: 'الدار البيضاء', lat: 33.5731, lng: -7.5898 },
    { id: 'rabat', name: 'الرباط', lat: 34.0209, lng: -6.8416 },
    { id: 'marrakech', name: 'مراكش', lat: 31.6295, lng: -7.9811 },
    { id: 'fes', name: 'فاس', lat: 34.0181, lng: -5.0078 },
    { id: 'tangier', name: 'طنجة', lat: 35.7595, lng: -5.8340 },
    { id: 'agadir', name: 'أكادير', lat: 30.4278, lng: -9.5981 },
    { id: 'meknes', name: 'مكناس', lat: 33.8935, lng: -5.5473 },
    { id: 'oujda', name: 'وجدة', lat: 34.6814, lng: -1.9086 },
    { id: 'tetouan', name: 'تطوان', lat: 35.5889, lng: -5.3626 },
    { id: 'kenitra', name: 'القنيطرة', lat: 34.2610, lng: -6.5802 },
    { id: 'safi', name: 'آسفي', lat: 32.2994, lng: -9.2372 },
    { id: 'eljadida', name: 'الجديدة', lat: 33.2316, lng: -8.5007 },
    { id: 'laayoune', name: 'العيون', lat: 27.1536, lng: -13.2033 },
    { id: 'dakhla', name: 'الداخلة', lat: 23.6848, lng: -15.9570 }
  ];

  const PRAYER_META = [
    { key: 'Fajr', label: 'الفَجْر' },
    { key: 'Sunrise', label: 'الشُّرُوق' },
    { key: 'Dhuhr', label: 'الظُّهْر' },
    { key: 'Asr', label: 'العَصْر' },
    { key: 'Maghrib', label: 'المَغْرِب' },
    { key: 'Isha', label: 'العِشَاء' }
  ];

  const CACHE_PREFIX = 'liquid_prayer_cache_v2_';

  function getDatePartsInTz(date, timeZone) {
    try {
      const fmt = new Intl.DateTimeFormat('en-CA', {
        timeZone: timeZone || MOROCCO_TZ,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      });
      const parts = {};
      for (const p of fmt.formatToParts(date)) {
        parts[p.type] = p.value;
      }
      const hour = parts.hour === '24' ? '00' : parts.hour;
      return {
        year: Number(parts.year),
        month: Number(parts.month),
        day: Number(parts.day),
        hour: Number(hour),
        minute: Number(parts.minute),
        second: Number(parts.second),
        dateKey: `${parts.year}-${parts.month}-${parts.day}`,
        apiDate: `${parts.day}-${parts.month}-${parts.year}`
      };
    } catch {
      const y = date.getFullYear();
      const m = String(date.getMonth() + 1).padStart(2, '0');
      const d = String(date.getDate()).padStart(2, '0');
      return {
        year: y,
        month: Number(m),
        day: Number(d),
        hour: date.getHours(),
        minute: date.getMinutes(),
        second: date.getSeconds(),
        dateKey: `${y}-${m}-${d}`,
        apiDate: `${d}-${m}-${y}`
      };
    }
  }

  function cleanTimeString(raw) {
    if (!raw || typeof raw !== 'string') return '00:00';
    const match = raw.match(/(\d{1,2}):(\d{2})/);
    if (!match) return '00:00';
    return `${String(Number(match[1])).padStart(2, '0')}:${match[2]}`;
  }

  function applyMinuteOffset(hhmm, offsetMinutes) {
    const delta = Number(offsetMinutes) || 0;
    if (!delta) return hhmm;
    const [h, m] = hhmm.split(':').map(Number);
    const total = (h * 60 + m + delta + 1440) % 1440;
    const nh = String(Math.floor(total / 60)).padStart(2, '0');
    const nm = String(total % 60).padStart(2, '0');
    return `${nh}:${nm}`;
  }

  function getCacheKey(lat, lng, dateKey) {
    return `${CACHE_PREFIX}${dateKey}_${lat.toFixed(2)}_${lng.toFixed(2)}`;
  }

  function readCache(lat, lng, dateKey) {
    try {
      const raw = localStorage.getItem(getCacheKey(lat, lng, dateKey));
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function writeCache(lat, lng, dateKey, payload) {
    try {
      localStorage.setItem(getCacheKey(lat, lng, dateKey), JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }

  function haversineKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function findNearestCity(lat, lng) {
    let best = MOROCCO_CITIES[0];
    let bestDist = Infinity;
    for (const city of MOROCCO_CITIES) {
      const dist = haversineKm(lat, lng, city.lat, city.lng);
      if (dist < bestDist) {
        bestDist = dist;
        best = city;
      }
    }
    return { city: best, distanceKm: bestDist };
  }

  /* --------------------------------------------------------------------------
   * IP Geolocation Fallback (works when browser GPS is denied or non-HTTPS)
   * -------------------------------------------------------------------------- */
  async function detectLocationByIP() {
    // Primary: geojs.io (fast, free, CORS-enabled, no API key)
    try {
      const c = new AbortController();
      const t = setTimeout(() => c.abort(), 5000);
      const res = await fetch('https://get.geojs.io/v1/ip/geo.json', { signal: c.signal });
      clearTimeout(t);
      if (res.ok) {
        const d = await res.json();
        const lat = parseFloat(d.latitude);
        const lng = parseFloat(d.longitude);
        if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
          return {
            lat,
            lng,
            city: d.city || '',
            country: d.country_code || '',
            timezone: d.timezone || MOROCCO_TZ
          };
        }
      }
    } catch {
      // Try secondary provider
    }

    // Secondary: ipwho.is
    const c2 = new AbortController();
    const t2 = setTimeout(() => c2.abort(), 5000);
    const res2 = await fetch('https://ipwho.is/', { signal: c2.signal });
    clearTimeout(t2);
    if (!res2.ok) throw new Error('IP lookup failed');
    const d2 = await res2.json();
    if (!d2.success) throw new Error('IP lookup unsuccessful');
    return {
      lat: Number(d2.latitude),
      lng: Number(d2.longitude),
      city: d2.city || '',
      country: d2.country_code || '',
      timezone: (d2.timezone && d2.timezone.id) || MOROCCO_TZ
    };
  }

  /* --------------------------------------------------------------------------
   * Lightweight Offline Astronomical Fallback (Fajr 19°, Isha 17° - Morocco)
   * -------------------------------------------------------------------------- */
  function dtr(d) { return (d * Math.PI) / 180; }
  function rtd(r) { return (r * 180) / Math.PI; }
  function fixAngle(a) { return a - 360 * Math.floor(a / 360); }
  function fixHour(h) { return h - 24 * Math.floor(h / 24); }

  function julianDate(year, month, day) {
    let y = year;
    let m = month;
    if (m <= 2) { y -= 1; m += 12; }
    const A = Math.floor(y / 100);
    const B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + B - 1524.5;
  }

  function sunPosition(jd) {
    const D = jd - 2451545.0;
    const g = fixAngle(357.529 + 0.98560028 * D);
    const q = fixAngle(280.459 + 0.98564736 * D);
    const L = fixAngle(q + 1.915 * Math.sin(dtr(g)) + 0.020 * Math.sin(dtr(2 * g)));
    const e = 23.439 - 0.00000036 * D;
    const ra = rtd(Math.atan2(Math.cos(dtr(e)) * Math.sin(dtr(L)), Math.cos(dtr(L)))) / 15;
    const decl = rtd(Math.asin(Math.sin(dtr(e)) * Math.sin(dtr(L))));
    const eqTime = q / 15 - fixHour(ra);
    return { decl, eqTime };
  }

  function hourAngleOffset(lat, decl, angleDeg) {
    const cosH =
      (-Math.sin(dtr(angleDeg)) - Math.sin(dtr(lat)) * Math.sin(dtr(decl))) /
      (Math.cos(dtr(lat)) * Math.cos(dtr(decl)));
    const clamped = Math.max(-1, Math.min(1, cosH));
    return rtd(Math.acos(clamped)) / 15;
  }

  function asrOffset(lat, decl, shadowFactor) {
    const angle = -rtd(Math.atan(1 / (shadowFactor + Math.tan(Math.abs(dtr(lat - decl))))));
    return hourAngleOffset(lat, decl, angle);
  }

  function formatFloatHour(hours) {
    const totalMinutes = Math.round(fixHour(hours) * 60);
    const hh = String(Math.floor(totalMinutes / 60) % 24).padStart(2, '0');
    const mm = String(totalMinutes % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function calculateOfflineTimings(lat, lng, date, timeZone) {
    const tz = timeZone || MOROCCO_TZ;
    const parts = getDatePartsInTz(date, tz);
    // Approximate Morocco UTC+1 offset if Casablanca, else device offset
    const tzOffsetHours = tz === MOROCCO_TZ ? 1 : -date.getTimezoneOffset() / 60;
    const jd = julianDate(parts.year, parts.month, parts.day) - lng / (15 * 24);
    const { decl, eqTime } = sunPosition(jd + 0.5);
    const midday = fixHour(12 + tzOffsetHours - lng / 15 - eqTime);

    const fajr = midday - hourAngleOffset(lat, decl, 19);
    const sunrise = midday - hourAngleOffset(lat, decl, 0.833);
    const dhuhr = midday + 5 / 60;
    const asr = midday + asrOffset(lat, decl, 1);
    const maghrib = midday + hourAngleOffset(lat, decl, 0.833) + 5 / 60;
    const isha = midday + hourAngleOffset(lat, decl, 17);

    let hijriLabel = '';
    try {
      hijriLabel = new Intl.DateTimeFormat('ar-MA-u-ca-islamic', {
        timeZone: tz,
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      }).format(date);
    } catch {
      hijriLabel = 'التقويم الهجري';
    }

    return {
      timings: {
        Fajr: formatFloatHour(fajr),
        Sunrise: formatFloatHour(sunrise),
        Dhuhr: formatFloatHour(dhuhr),
        Asr: formatFloatHour(asr),
        Maghrib: formatFloatHour(maghrib),
        Isha: formatFloatHour(isha)
      },
      hijri: hijriLabel,
      timezone: tz,
      methodName: 'وزارة الأوقاف والشؤون الإسلامية',
      source: 'offline',
      fetchedAt: Date.now()
    };
  }

  async function fetchPrayerTimes(lat, lng, date, timeZone) {
    const targetDate = date || new Date();
    const tz = timeZone || MOROCCO_TZ;
    const parts = getDatePartsInTz(targetDate, tz);
    const cached = readCache(lat, lng, parts.dateKey);

    // Aladhan API method=21 (Morocco Ministry of Habous and Islamic Affairs) + explicit timezone
    const url =
      `https://api.aladhan.com/v1/timings/${parts.apiDate}` +
      `?latitude=${lat}&longitude=${lng}&method=21&timezonestring=${encodeURIComponent(tz)}`;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (!json || !json.data || !json.data.timings) throw new Error('Invalid API response');

      const rawT = json.data.timings;
      const hijri = json.data.date && json.data.date.hijri;
      const hijriText = hijri ? `${hijri.day} ${hijri.month.ar} ${hijri.year} هـ` : '';
      const resolvedTz = (json.data.meta && json.data.meta.timezone) || tz;

      const payload = {
        timings: {
          Fajr: cleanTimeString(rawT.Fajr),
          Sunrise: cleanTimeString(rawT.Sunrise),
          Dhuhr: cleanTimeString(rawT.Dhuhr),
          Asr: cleanTimeString(rawT.Asr),
          Maghrib: cleanTimeString(rawT.Maghrib),
          Isha: cleanTimeString(rawT.Isha)
        },
        hijri: hijriText,
        timezone: resolvedTz,
        methodName: 'وزارة الأوقاف والشؤون الإسلامية',
        source: 'live',
        fetchedAt: Date.now()
      };

      writeCache(lat, lng, parts.dateKey, payload);
      return payload;
    } catch {
      if (cached) return { ...cached, source: 'cache' };
      return calculateOfflineTimings(lat, lng, targetDate, tz);
    }
  }

  global.PrayerService = {
    MOROCCO_TZ,
    MOROCCO_CITIES,
    PRAYER_META,
    getDatePartsInTz,
    applyMinuteOffset,
    findNearestCity,
    detectLocationByIP,
    fetchPrayerTimes,
    calculateOfflineTimings
  };
})(window);
