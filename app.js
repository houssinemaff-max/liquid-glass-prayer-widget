/**
 * Liquid Glass Prayer Times Widget — Main Application Logic
 * Features:
 * - Official Morocco (Africa/Casablanca) wall-clock time & Habous method=21
 * - Compact 6-prayer mini strip inside the Hero Card (active highlighted, others dimmed)
 * - Adhan alert with 8 verified muezzin recordings, preview/stop, and notification
 * - Per-city Habous minute offset tuning & GPS + IP auto-location fallback
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'liquid_prayer_prefs_v2';
  const ADHAN_PRAYERS = new Set(['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']);

  const THEME_COLORS = {
    fajr: '#1f4b6e',
    day: '#6fb7e9',
    maghrib: '#7c3230',
    night: '#0b2440'
  };

  const PRAYER_ICONS = {
    Fajr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v2M5.6 6.6l1.4 1.4M18.4 6.6 17 8M4 17h16M8 17a4 4 0 0 1 8 0"/><path d="M9 21h6" stroke-opacity="0.5"/></svg>',
    Sunrise: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v5m0-5-2.5 2.5M12 2l2.5 2.5M4.9 10.9l1.4 1.4M19.1 10.9l-1.4 1.4M3 18h18M7 18a5 5 0 0 1 10 0"/></svg>',
    Dhuhr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>',
    Asr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="11" r="3.6"/><path d="M12 3v2M5 11H3M21 11h-2M6.3 5.3l1.4 1.4M17.7 5.3l-1.4 1.4M4 18h16"/></svg>',
    Maghrib: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 10V5m0 5-2.5-2.5M12 10l2.5-2.5M3 18h18M7 18a5 5 0 0 1 10 0"/><path d="M7 21h10" stroke-opacity="0.5"/></svg>',
    Isha: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20.2 14.7A8 8 0 0 1 9.3 3.8a8.5 8.5 0 1 0 10.9 10.9Z"/><path d="M17.5 6.5h.01M19.5 9.5h.01" stroke-width="2.4"/></svg>'
  };

  // DOM References
  const el = {
    html: document.documentElement,
    metaTheme: document.getElementById('meta-theme-color'),
    cityLabel: document.getElementById('current-city-label'),
    hijriDate: document.getElementById('hijri-date'),
    gregorianDate: document.getElementById('gregorian-date'),
    nextPrayerName: document.getElementById('next-prayer-name'),
    nextPrayerTime: document.getElementById('next-prayer-time'),
    countdownTimer: document.getElementById('countdown-timer'),
    progressBar: document.getElementById('progress-bar'),
    progressFill: document.getElementById('progress-fill'),
    prevPrayerLabel: document.getElementById('prev-prayer-label'),
    progressPercent: document.getElementById('progress-percent'),
    heroPrayersStrip: document.getElementById('hero-prayers-strip'),
    heroCardClassic: document.getElementById('hero-card-classic'),
    altWidgetHost: document.getElementById('alt-widget-host'),
    styleChips: Array.from(document.querySelectorAll('.style-chip')),
    methodLabel: document.getElementById('method-label'),
    dataSourceLabel: document.getElementById('data-source-label'),
    prayersList: document.getElementById('prayers-list'),
    citiesGrid: document.getElementById('cities-grid'),
    citiesCount: document.getElementById('cities-count'),
    citySearchInput: document.getElementById('city-search-input'),
    btnOpenCities: document.getElementById('btn-open-cities'),
    btnOpenSettings: document.getElementById('btn-open-settings'),
    btnCloseSettings: document.getElementById('btn-close-settings'),
    btnRefreshGps: document.getElementById('btn-refresh-gps'),
    btnUseGps: document.getElementById('btn-use-gps'),
    btnOffsetMinus: document.getElementById('btn-offset-minus'),
    btnOffsetPlus: document.getElementById('btn-offset-plus'),
    offsetValue: document.getElementById('offset-value'),
    offsetHint: document.getElementById('offset-hint'),
    btnToggleAdhan: document.getElementById('btn-toggle-adhan'),
    selectMuezzin: document.getElementById('select-muezzin'),
    btnPreviewAdhan: document.getElementById('btn-preview-adhan'),
    previewBtnText: document.getElementById('preview-btn-text'),
    adhanAlert: document.getElementById('adhan-alert'),
    adhanAlertPrayer: document.getElementById('adhan-alert-prayer'),
    adhanAlertMuezzin: document.getElementById('adhan-alert-muezzin'),
    btnStopAdhan: document.getElementById('btn-stop-adhan'),
    btnInstallApp: document.getElementById('btn-install-app'),
    installBtnLabel: document.getElementById('install-btn-label'),
    btnCloseInstall: document.getElementById('btn-close-install'),
    sheetBackdrop: document.getElementById('sheet-backdrop'),
    settingsSheet: document.getElementById('settings-sheet'),
    installSheet: document.getElementById('install-sheet'),
    toast: document.getElementById('toast'),
    themeChips: Array.from(document.querySelectorAll('.theme-chip')),
    formatButtons: Array.from(document.querySelectorAll('[data-format]'))
  };

  // App State
  let prefs = loadPrefs();
  let currentData = null;
  let deferredInstallPrompt = null;
  let toastTimeout = null;
  let lastLoadedDayKey = '';
  let lastTriggeredAdhanKey = '';
  let isLocating = false;

  function loadPrefs() {
    const defaults = {
      cityId: 'casablanca',
      cityName: 'الدار البيضاء',
      lat: 33.5731,
      lng: -7.5898,
      timezone: window.PrayerService.MOROCCO_TZ,
      isAutoLoc: false,
      timeFormat: '24',
      themeMode: 'auto',
      widgetStyle: 'classic',
      cityOffsets: {},
      adhanEnabled: true,
      muezzinId: 'marwan',
      glassTint: 'navy',
      glassOpacity: 42,
      glassRim: 78,
      glassCorner: 28,
      glassTextMode: 'white'
    };
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (!saved) return defaults;
      return {
        ...defaults,
        ...saved,
        cityOffsets: saved.cityOffsets && typeof saved.cityOffsets === 'object' ? saved.cityOffsets : {}
      };
    } catch {
      return defaults;
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage errors
    }
  }

  function getActiveOffset() {
    const key = prefs.cityId || 'custom';
    return Number(prefs.cityOffsets[key] || 0);
  }

  function getAdjustedTimings() {
    if (!currentData) return null;
    const offset = getActiveOffset();
    if (!offset) return currentData.timings;
    const adjusted = {};
    for (const key of Object.keys(currentData.timings)) {
      adjusted[key] = window.PrayerService.applyMinuteOffset(currentData.timings[key], offset);
    }
    return adjusted;
  }

  function updateOffsetUI() {
    const val = getActiveOffset();
    const label = val > 0 ? `+${val}` : String(val);
    if (el.offsetValue) el.offsetValue.textContent = label;
    if (el.offsetHint) {
      el.offsetHint.textContent =
        val === 0
          ? 'ضبط مطابق لوزارة الأوقاف (0 د)'
          : `تصحيح مخصّص للمدينة (${label} دقيقة)`;
    }
  }

  function updateAdhanUI() {
    const on = Boolean(prefs.adhanEnabled);
    el.btnToggleAdhan.classList.toggle('is-on', on);
    el.btnToggleAdhan.setAttribute('aria-checked', String(on));
    if (el.selectMuezzin.value !== prefs.muezzinId) {
      el.selectMuezzin.value = prefs.muezzinId;
    }
  }

  function populateMuezzins() {
    if (!window.AdhanService) return;
    el.selectMuezzin.innerHTML = window.AdhanService.MUEZZINS
      .map((m) => `<option value="${m.id}">${m.name}</option>`)
      .join('');
    el.selectMuezzin.value = prefs.muezzinId;

    window.AdhanService.onStateChange((playing) => {
      el.btnPreviewAdhan.classList.toggle('is-playing', playing);
      el.previewBtnText.textContent = playing ? 'إيقاف' : 'استماع';
    });
  }

  function showToast(message) {
    el.toast.textContent = message;
    el.toast.classList.add('is-visible');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      el.toast.classList.remove('is-visible');
    }, 3200);
  }

  function setLocatingState(active) {
    isLocating = active;
    el.btnRefreshGps.classList.toggle('is-locating', active);
    el.btnUseGps.classList.toggle('is-locating', active);
    el.btnRefreshGps.disabled = active;
    el.btnUseGps.disabled = active;
  }

  function toMinutes(hhmm) {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
  }

  function formatDisplayTime(hhmm) {
    const [h, m] = hhmm.split(':').map(Number);
    const mm = String(m).padStart(2, '0');
    if (prefs.timeFormat === '12') {
      const period = h >= 12 ? 'م' : 'ص';
      const h12 = h % 12 === 0 ? 12 : h % 12;
      return `${h12}:${mm} ${period}`;
    }
    return `${String(h).padStart(2, '0')}:${mm}`;
  }

  function formatShortTime(hhmm) {
    if (prefs.timeFormat === '12') {
      const [h, m] = hhmm.split(':').map(Number);
      const h12 = h % 12 === 0 ? 12 : h % 12;
      return `${h12}:${String(m).padStart(2, '0')}`;
    }
    return hhmm;
  }

  function formatCountdownSeconds(totalSec) {
    const s = Math.max(0, Math.floor(totalSec));
    const hours = String(Math.floor(s / 3600)).padStart(2, '0');
    const minutes = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    const seconds = String(s % 60).padStart(2, '0');
    return `${hours}:${minutes}:${seconds}`;
  }

  function getNowSecondsInTz(now, tz) {
    const parts = window.PrayerService.getDatePartsInTz(now, tz);
    return {
      parts,
      nowSec: parts.hour * 3600 + parts.minute * 60 + parts.second
    };
  }

  function detectAutoTheme(timings, nowSec) {
    const fajr = toMinutes(timings.Fajr) * 60;
    const sunrise = toMinutes(timings.Sunrise) * 60;
    const maghrib = toMinutes(timings.Maghrib) * 60;
    const isha = toMinutes(timings.Isha) * 60;

    if (nowSec >= fajr && nowSec < sunrise) return 'fajr';
    if (nowSec >= sunrise && nowSec < maghrib) return 'day';
    if (nowSec >= maghrib && nowSec < isha) return 'maghrib';
    return 'night';
  }

  function applyTheme(themeName) {
    el.html.setAttribute('data-theme', themeName);
    if (el.metaTheme && THEME_COLORS[themeName]) {
      el.metaTheme.setAttribute('content', THEME_COLORS[themeName]);
    }
  }

  function updateThemeStripUI() {
    el.themeChips.forEach((chip) => {
      chip.classList.toggle('is-active', chip.dataset.themeMode === prefs.themeMode);
    });
  }

  function updateFormatUI() {
    el.formatButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.format === prefs.timeFormat);
    });
  }

  function renderGregorianDate(now, tz) {
    try {
      el.gregorianDate.textContent = new Intl.DateTimeFormat('ar-MA', {
        timeZone: tz,
        weekday: 'long',
        day: 'numeric',
        month: 'long'
      }).format(now);
    } catch {
      el.gregorianDate.textContent = now.toLocaleDateString('ar');
    }
  }

  function getScheduleState(timings, nowSec) {
    const items = window.PrayerService.PRAYER_META.map((p) => {
      const hhmm = timings[p.key];
      return {
        ...p,
        hhmm,
        secOfDay: toMinutes(hhmm) * 60
      };
    });

    let nextIdx = items.findIndex((item) => item.secOfDay > nowSec);
    let prevItem;
    let nextItem;
    let prevSec;
    let nextSec;

    if (nextIdx === -1) {
      nextIdx = 0;
      prevItem = items[items.length - 1];
      nextItem = items[0];
      prevSec = prevItem.secOfDay;
      nextSec = nextItem.secOfDay + 86400;
    } else if (nextIdx === 0) {
      prevItem = items[items.length - 1];
      nextItem = items[0];
      prevSec = prevItem.secOfDay - 86400;
      nextSec = nextItem.secOfDay;
    } else {
      prevItem = items[nextIdx - 1];
      nextItem = items[nextIdx];
      prevSec = prevItem.secOfDay;
      nextSec = nextItem.secOfDay;
    }

    const totalSpan = Math.max(1, nextSec - prevSec);
    const elapsed = Math.max(0, Math.min(totalSpan, nowSec - prevSec));
    const progress = Math.round((elapsed / totalSpan) * 100);
    const remainingSec = Math.max(0, nextSec - nowSec);

    return { items, nextIdx, prevItem, nextItem, progress, remainingSec, nowSec };
  }

  function renderHeroPrayersStrip(state) {
    if (!el.heroPrayersStrip) return;
    el.heroPrayersStrip.innerHTML = state.items
      .map((item, idx) => {
        const isActive = idx === state.nextIdx;
        return `
          <div class="mini-prayer ${isActive ? 'is-active' : ''}" data-mini-prayer="${item.key}">
            <span class="mini-prayer-name">${item.label}</span>
            <span class="mini-prayer-time tabular">${formatShortTime(item.hhmm)}</span>
          </div>
        `;
      })
      .join('');
  }

  function renderPrayerRows(state) {
    el.prayersList.innerHTML = state.items
      .map((item, idx) => {
        const isNext = idx === state.nextIdx;
        const isPassed = item.secOfDay <= state.nowSec;
        const classes = ['prayer-row'];
        if (isNext) classes.push('is-next');
        else if (isPassed) classes.push('is-passed');

        return `
          <div class="${classes.join(' ')}" data-prayer="${item.key}">
            <div class="prayer-icon" aria-hidden="true">${PRAYER_ICONS[item.key] || ''}</div>
            <div class="prayer-name-wrap">
              <span class="prayer-name">${item.label}</span>
              ${isNext ? '<span class="prayer-badge">القادمة</span>' : ''}
            </div>
            <span class="prayer-time tabular">${formatDisplayTime(item.hhmm)}</span>
          </div>
        `;
      })
      .join('');
    renderHeroPrayersStrip(state);
  }

  /* --------------------------------------------------------------------------
   * Automatic Adhan Alert Trigger
   * -------------------------------------------------------------------------- */
  function triggerAdhanAlert(item) {
    const muezzin = window.AdhanService.getMuezzinById(prefs.muezzinId);
    el.adhanAlertPrayer.textContent = item.label;
    el.adhanAlertMuezzin.textContent = `بصوت: ${muezzin.name}`;
    el.adhanAlert.classList.add('is-open');
    el.adhanAlert.setAttribute('aria-hidden', 'false');

    // Play selected muezzin MP3 (may require prior user gesture on mobile browsers)
    window.AdhanService.play(prefs.muezzinId).catch(() => {
      showToast('اضغط «استماع» داخل الإعدادات لتفعيل الصوت على هذا المتصفح');
    });

    // Optional browser notification
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(`حان الآن وقت صلاة ${item.label}`, {
          body: `${prefs.cityName} — بصوت ${muezzin.name}`,
          icon: './icons/icon-192.png'
        });
      } catch {
        // Ignore notification errors
      }
    }
  }

  function closeAdhanAlert() {
    el.adhanAlert.classList.remove('is-open');
    el.adhanAlert.setAttribute('aria-hidden', 'true');
    if (window.AdhanService) window.AdhanService.stop();
  }

  function checkAdhanTrigger(state, parts) {
    if (!prefs.adhanEnabled || !window.AdhanService) return;
    const nowMin = Math.floor(state.nowSec / 60);
    for (const item of state.items) {
      if (!ADHAN_PRAYERS.has(item.key)) continue;
      const itemMin = Math.floor(item.secOfDay / 60);
      if (nowMin === itemMin && state.nowSec - item.secOfDay >= 0 && state.nowSec - item.secOfDay < 5) {
        const triggerKey = `${parts.dateKey}_${item.key}`;
        if (lastTriggeredAdhanKey !== triggerKey) {
          lastTriggeredAdhanKey = triggerKey;
          triggerAdhanAlert(item);
        }
        break;
      }
    }
  }

  function updateLiveUI() {
    if (!currentData) return;
    const tz = currentData.timezone || prefs.timezone || window.PrayerService.MOROCCO_TZ;
    const now = new Date();
    const { parts, nowSec } = getNowSecondsInTz(now, tz);

    if (lastLoadedDayKey && parts.dateKey !== lastLoadedDayKey) {
      loadTimesForCurrentLocation();
      return;
    }

    const timings = getAdjustedTimings();
    renderGregorianDate(now, tz);
    const state = getScheduleState(timings, nowSec);

    el.nextPrayerName.textContent = state.nextItem.label;
    el.nextPrayerTime.textContent = formatDisplayTime(state.nextItem.hhmm);
    el.countdownTimer.textContent = formatCountdownSeconds(state.remainingSec);
    el.prevPrayerLabel.textContent = `السابقة: ${state.prevItem.label}`;
    el.progressPercent.textContent = `${state.progress}%`;
    el.progressFill.style.width = `${state.progress}%`;
    el.progressBar.setAttribute('aria-valuenow', String(state.progress));

    const activeTheme =
      prefs.themeMode === 'auto' ? detectAutoTheme(timings, nowSec) : prefs.themeMode;
    applyTheme(activeTheme);

    const currentNextRow = el.prayersList.querySelector('.is-next');
    if (!currentNextRow || currentNextRow.dataset.prayer !== state.nextItem.key) {
      renderPrayerRows(state);
    }

    renderActiveWidgetStyle(state, formatCountdownSeconds(state.remainingSec));
    checkAdhanTrigger(state, parts);
  }

  function updateStyleStripUI() {
    el.styleChips.forEach((chip) => {
      chip.classList.toggle('is-active', chip.dataset.widgetStyle === prefs.widgetStyle);
    });
  }

  function renderActiveWidgetStyle(state, countdownText) {
    const style = prefs.widgetStyle || 'classic';
    if (style === 'classic') {
      el.heroCardClassic.hidden = false;
      el.altWidgetHost.hidden = true;
      return;
    }

    el.heroCardClassic.hidden = true;
    el.altWidgetHost.hidden = false;

    const nextTime = formatDisplayTime(state.nextItem.hhmm);

    if (style === 'pill') {
      el.altWidgetHost.innerHTML = `
        <div class="refract-glass w-pill">
          <div class="w-pill-right">
            <div class="w-pill-orb" aria-hidden="true">${PRAYER_ICONS[state.nextItem.key] || ''}</div>
            <div>
              <div class="w-pill-name">${state.nextItem.label}</div>
              <div class="w-pill-sub">${prefs.cityName} • متبقي</div>
            </div>
          </div>
          <div class="w-pill-left">
            <span class="w-pill-time tabular">${nextTime}</span>
            <span class="w-pill-cd tabular">${countdownText}</span>
          </div>
        </div>
      `;
    } else if (style === 'lens') {
      const r = 108;
      const circ = 2 * Math.PI * r;
      const dashOffset = circ * (1 - state.progress / 100);
      el.altWidgetHost.innerHTML = `
        <div class="refract-glass w-lens">
          <svg class="w-lens-ring" viewBox="0 0 240 240" aria-hidden="true">
            <circle cx="120" cy="120" r="${r}" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="5"/>
            <circle cx="120" cy="120" r="${r}" fill="none" stroke="var(--accent)" stroke-width="5.5"
              stroke-linecap="round" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${dashOffset.toFixed(1)}"/>
          </svg>
          <div class="w-lens-inner">
            <span class="w-lens-city">${prefs.cityName}</span>
            <span class="w-lens-name">${state.nextItem.label}</span>
            <span class="w-lens-time tabular">${nextTime}</span>
            <span class="w-lens-cd tabular">${countdownText}</span>
          </div>
        </div>
      `;
    } else if (style === 'strip') {
      const miniHtml = state.items
        .map((item, idx) => `
          <div class="mini-prayer ${idx === state.nextIdx ? 'is-active' : ''}">
            <span class="mini-prayer-name">${item.label}</span>
            <span class="mini-prayer-time tabular">${formatShortTime(item.hhmm)}</span>
          </div>
        `)
        .join('');
      el.altWidgetHost.innerHTML = `
        <div class="refract-glass w-strip">
          <div class="w-strip-head">
            <span><strong>${prefs.cityName}</strong> • القادمة: ${state.nextItem.label}</span>
            <span class="tabular">${countdownText}</span>
          </div>
          <div class="w-strip-grid">${miniHtml}</div>
        </div>
      `;
    } else if (style === 'duality') {
      const hijri = el.hijriDate.textContent || '';
      el.altWidgetHost.innerHTML = `
        <div class="w-duality">
          <div class="refract-glass w-dual-card">
            <span class="w-dual-label">الصلاة القادمة</span>
            <span class="w-dual-name">${state.nextItem.label}</span>
            <span class="w-dual-label tabular">${nextTime}</span>
          </div>
          <div class="refract-glass w-dual-card">
            <span class="w-dual-label">${prefs.cityName}</span>
            <span class="w-dual-cd tabular">${countdownText}</span>
            <span class="w-dual-hijri">${hijri}</span>
          </div>
        </div>
      `;
    }
  }

  function normalizeArabic(str) {
    return (str || '')
      .toLowerCase()
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/[\u064B-\u0652]/g, '')
      .trim();
  }

  function renderCitiesGrid(filterQuery = '') {
    const all = window.PrayerService.MOROCCO_CITIES;
    const q = normalizeArabic(filterQuery);
    const filtered = q ? all.filter((c) => normalizeArabic(c.name).includes(q)) : all;

    if (el.citiesCount) {
      el.citiesCount.textContent = q ? `(${filtered.length} من ${all.length})` : `(${all.length} مدينة)`;
    }

    if (!filtered.length) {
      el.citiesGrid.innerHTML = '<div class="city-empty">لم يتم العثور على مدينة بهذا الاسم</div>';
      return;
    }

    el.citiesGrid.innerHTML = filtered
      .map((city) => {
        const selected = !prefs.isAutoLoc && prefs.cityId === city.id;
        return `
          <button type="button" class="city-option ${selected ? 'is-selected' : ''}" data-city-id="${city.id}">
            ${city.name}
          </button>
        `;
      })
      .join('');

    el.citiesGrid.querySelectorAll('.city-option').forEach((btn) => {
      btn.addEventListener('click', () => {
        const city = all.find((c) => c.id === btn.dataset.cityId);
        if (!city) return;
        prefs.cityId = city.id;
        prefs.cityName = city.name;
        prefs.lat = city.lat;
        prefs.lng = city.lng;
        prefs.timezone = window.PrayerService.MOROCCO_TZ;
        prefs.isAutoLoc = false;
        savePrefs();
        updateOffsetUI();
        renderCitiesGrid(el.citySearchInput ? el.citySearchInput.value : '');
        closeSheets();
        loadTimesForCurrentLocation();
        showToast(`تم اختيار مدينة ${city.name}`);
      });
    });
  }

  function syncNativeWidget() {
    if (!currentData || !window.PrayerWidgetBridge || typeof window.PrayerWidgetBridge.sync !== 'function') {
      return;
    }
    try {
      window.PrayerWidgetBridge.sync(JSON.stringify({
        cityName: prefs.cityName,
        timezone: currentData.timezone || prefs.timezone || window.PrayerService.MOROCCO_TZ,
        lat: prefs.lat,
        lng: prefs.lng,
        offsetMin: getActiveOffset(),
        glassTint: prefs.glassTint,
        glassOpacity: Number(prefs.glassOpacity),
        glassRim: Number(prefs.glassRim),
        glassCorner: Number(prefs.glassCorner),
        glassTextMode: prefs.glassTextMode,
        timings: currentData.timings
      }));
    } catch {
      // Ignore bridge errors in browser mode
    }
  }

  async function loadTimesForCurrentLocation() {
    const tz = prefs.timezone || window.PrayerService.MOROCCO_TZ;
    const now = new Date();
    const parts = window.PrayerService.getDatePartsInTz(now, tz);
    lastLoadedDayKey = parts.dateKey;

    el.cityLabel.textContent = prefs.cityName;
    el.dataSourceLabel.textContent = 'جاري التحديث...';

    const data = await window.PrayerService.fetchPrayerTimes(prefs.lat, prefs.lng, now, tz);
    currentData = data;

    el.hijriDate.textContent = data.hijri || '—';
    el.methodLabel.textContent = data.methodName || 'وزارة الأوقاف والشؤون الإسلامية';

    if (data.source === 'live') {
      const isMorocco = (data.timezone || tz) === window.PrayerService.MOROCCO_TZ;
      el.dataSourceLabel.textContent = isMorocco ? 'مباشر • توقيت المغرب' : 'مباشر • التوقيت المحلي';
    } else if (data.source === 'cache') {
      el.dataSourceLabel.textContent = 'محفوظ محلياً';
    } else {
      el.dataSourceLabel.textContent = 'حساب دون إنترنت';
    }

    const timings = getAdjustedTimings();
    const { nowSec } = getNowSecondsInTz(new Date(), data.timezone || tz);
    const state = getScheduleState(timings, nowSec);
    renderPrayerRows(state);
    updateLiveUI();
    syncNativeWidget();
  }

  function applyDetectedCoordinates(lat, lng, fallbackCityName, fallbackTz, methodLabel) {
    const { city: nearest, distanceKm } = window.PrayerService.findNearestCity(lat, lng);
    if (distanceKm <= 250) {
      prefs.cityId = nearest.id;
      prefs.cityName = nearest.name;
      prefs.lat = lat;
      prefs.lng = lng;
      prefs.timezone = window.PrayerService.MOROCCO_TZ;
      prefs.isAutoLoc = true;
      savePrefs();
      updateOffsetUI();
      renderCitiesGrid();
      closeSheets();
      loadTimesForCurrentLocation();
      showToast(`تم تحديد موقعك (${methodLabel}): ${nearest.name}`);
    } else {
      prefs.cityId = 'custom';
      prefs.cityName = fallbackCityName || 'موقعي الحالي';
      prefs.lat = lat;
      prefs.lng = lng;
      prefs.timezone = fallbackTz || window.PrayerService.MOROCCO_TZ;
      prefs.isAutoLoc = true;
      savePrefs();
      updateOffsetUI();
      renderCitiesGrid();
      closeSheets();
      loadTimesForCurrentLocation();
      showToast(`تم تحديد موقعك (${methodLabel}): ${prefs.cityName}`);
    }
  }

  function getBrowserGPS() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('UNSUPPORTED'));
        return;
      }
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: false,
        timeout: 6000,
        maximumAge: 300000
      });
    });
  }

  async function requestAutoLocation() {
    if (isLocating) return;
    setLocatingState(true);
    el.dataSourceLabel.textContent = 'جاري تحديد الموقع...';

    try {
      const pos = await getBrowserGPS();
      setLocatingState(false);
      applyDetectedCoordinates(
        pos.coords.latitude,
        pos.coords.longitude,
        'موقعي الحالي',
        window.PrayerService.MOROCCO_TZ,
        'GPS'
      );
      return;
    } catch {
      // Fallback to IP geolocation
    }

    try {
      const ipLoc = await window.PrayerService.detectLocationByIP();
      setLocatingState(false);
      applyDetectedCoordinates(
        ipLoc.lat,
        ipLoc.lng,
        ipLoc.city || 'موقعي الحالي',
        ipLoc.timezone,
        'الشبكة'
      );
    } catch {
      setLocatingState(false);
      showToast('تعذّر تحديد الموقع تلقائياً — يرجى اختيار مدينتك من القائمة');
      updateLiveUI();
    }
  }

  function adjustCityOffset(delta) {
    const key = prefs.cityId || 'custom';
    const nextVal = Math.max(-15, Math.min(15, getActiveOffset() + delta));
    prefs.cityOffsets[key] = nextVal;
    savePrefs();
    updateOffsetUI();
    if (currentData) {
      const tz = currentData.timezone || prefs.timezone || window.PrayerService.MOROCCO_TZ;
      const { nowSec } = getNowSecondsInTz(new Date(), tz);
      const state = getScheduleState(getAdjustedTimings(), nowSec);
      renderPrayerRows(state);
      updateLiveUI();
      syncNativeWidget();
    }
  }

  function openSheet(sheetEl) {
    closeSheets();
    el.sheetBackdrop.classList.add('is-open');
    el.sheetBackdrop.setAttribute('aria-hidden', 'false');
    sheetEl.classList.add('is-open');
    sheetEl.setAttribute('aria-hidden', 'false');
  }

  function closeSheets() {
    el.sheetBackdrop.classList.remove('is-open');
    el.sheetBackdrop.setAttribute('aria-hidden', 'true');
    [el.settingsSheet, el.installSheet].forEach((s) => {
      s.classList.remove('is-open');
      s.setAttribute('aria-hidden', 'true');
    });
  }

  function bindEvents() {
    el.btnOpenCities.addEventListener('click', () => openSheet(el.settingsSheet));
    el.btnOpenSettings.addEventListener('click', () => openSheet(el.settingsSheet));
    el.btnCloseSettings.addEventListener('click', closeSheets);
    el.btnCloseInstall.addEventListener('click', closeSheets);
    el.sheetBackdrop.addEventListener('click', closeSheets);

    el.btnRefreshGps.addEventListener('click', requestAutoLocation);
    el.btnUseGps.addEventListener('click', requestAutoLocation);

    el.btnOffsetMinus.addEventListener('click', () => adjustCityOffset(-1));
    el.btnOffsetPlus.addEventListener('click', () => adjustCityOffset(1));

    el.btnToggleAdhan.addEventListener('click', () => {
      prefs.adhanEnabled = !prefs.adhanEnabled;
      savePrefs();
      updateAdhanUI();
      if (prefs.adhanEnabled && 'Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
      showToast(prefs.adhanEnabled ? 'تم تفعيل تنبيه الأذان' : 'تم إيقاف تنبيه الأذان');
    });

    el.selectMuezzin.addEventListener('change', () => {
      prefs.muezzinId = el.selectMuezzin.value;
      savePrefs();
      if (window.AdhanService && window.AdhanService.isPlaying()) {
        window.AdhanService.play(prefs.muezzinId).catch(() => {});
      }
      const m = window.AdhanService.getMuezzinById(prefs.muezzinId);
      showToast(`تم اختيار المؤذن: ${m.name}`);
    });

    el.btnPreviewAdhan.addEventListener('click', () => {
      if (!window.AdhanService) return;
      if (window.AdhanService.isPlaying()) {
        window.AdhanService.stop();
      } else {
        window.AdhanService.play(prefs.muezzinId).catch(() => {
          showToast('تعذّر تشغيل الصوت — تأكد من اتصال الإنترنت');
        });
      }
    });

    el.btnStopAdhan.addEventListener('click', closeAdhanAlert);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeSheets();
        closeAdhanAlert();
      }
    });

    el.themeChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        prefs.themeMode = chip.dataset.themeMode;
        savePrefs();
        updateThemeStripUI();
        updateLiveUI();
      });
    });

    el.styleChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        prefs.widgetStyle = chip.dataset.widgetStyle;
        savePrefs();
        updateStyleStripUI();
        updateLiveUI();
      });
    });

    if (el.citySearchInput) {
      el.citySearchInput.addEventListener('input', () => {
        renderCitiesGrid(el.citySearchInput.value);
      });
    }

    el.formatButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        prefs.timeFormat = btn.dataset.format;
        savePrefs();
        updateFormatUI();
        if (currentData) {
          const tz = currentData.timezone || prefs.timezone || window.PrayerService.MOROCCO_TZ;
          const { nowSec } = getNowSecondsInTz(new Date(), tz);
          const state = getScheduleState(getAdjustedTimings(), nowSec);
          renderPrayerRows(state);
          updateLiveUI();
        }
      });
    });

    el.btnInstallApp.addEventListener('click', async () => {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          showToast('تمت إضافة التطبيق إلى شاشتك الرئيسية');
          el.btnInstallApp.hidden = true;
        }
        deferredInstallPrompt = null;
      } else {
        openSheet(el.installSheet);
      }
    });

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      el.btnInstallApp.hidden = false;
      el.installBtnLabel.textContent = 'تثبيت الآن على شاشة أندرويد';
    });

    window.addEventListener('appinstalled', () => {
      el.btnInstallApp.hidden = true;
      showToast('تم تثبيت الودجيت بنجاح!');
    });

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
    if (isStandalone) {
      el.btnInstallApp.hidden = true;
    }
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }
  }

  function initWidgetStudio() {
    const preview = document.getElementById('studio-preview');
    const pCity = document.getElementById('studio-preview-city');
    const pName = document.getElementById('studio-preview-name');
    const pTime = document.getElementById('studio-preview-time');
    const swatches = Array.from(document.querySelectorAll('.tint-swatch'));
    const textBtns = Array.from(document.querySelectorAll('[data-text-mode]'));
    const rOpacity = document.getElementById('range-opacity');
    const rRim = document.getElementById('range-rim');
    const rCorner = document.getElementById('range-corner');
    const vOpacity = document.getElementById('val-opacity');
    const vRim = document.getElementById('val-rim');
    const vCorner = document.getElementById('val-corner');

    if (!preview || !rOpacity || !rRim || !rCorner) return;

    const TINT_RGB = {
      clear: '232,242,255',
      navy: '14,34,56',
      sky: '76,162,224',
      amber: '92,44,29',
      emerald: '14,58,52',
      obsidian: '9,12,18'
    };

    function applyPreview() {
      const rgb = TINT_RGB[prefs.glassTint] || TINT_RGB.navy;
      const op = Math.max(0.12, Math.min(0.92, Number(prefs.glassOpacity) / 100));
      const rim = Math.max(0.15, Math.min(1, Number(prefs.glassRim) / 100));
      const corner = Number(prefs.glassCorner);

      preview.style.background = `linear-gradient(135deg, rgba(${rgb},${Math.min(0.96, op + 0.1)}), rgba(${rgb},${Math.max(0.08, op - 0.1)}))`;
      preview.style.borderRadius = `${corner}px`;
      preview.style.borderColor = `rgba(255,255,255,${(rim * 0.85).toFixed(2)})`;
      preview.style.boxShadow = `inset 0 1.5px 1px rgba(255,255,255,${(rim * 0.9).toFixed(2)}), inset 1.5px 0 2px rgba(152,218,255,${(rim * 0.55).toFixed(2)}), inset -1.5px 0 2px rgba(255,214,166,${(rim * 0.45).toFixed(2)})`;

      if (prefs.glassTextMode === 'dark') {
        preview.style.color = 'rgba(12,26,42,0.95)';
      } else if (prefs.glassTextMode === 'gold') {
        preview.style.color = '#ffe8b2';
      } else {
        preview.style.color = '#ffffff';
      }

      if (pCity) pCity.textContent = prefs.cityName;
      if (pName) pName.textContent = el.nextPrayerName.textContent || 'الفَجْر';
      if (pTime) pTime.textContent = el.nextPrayerTime.textContent || '--:--';

      vOpacity.textContent = `${prefs.glassOpacity}%`;
      vRim.textContent = `${prefs.glassRim}%`;
      vCorner.textContent = `${prefs.glassCorner}px`;
      rOpacity.value = String(prefs.glassOpacity);
      rRim.value = String(prefs.glassRim);
      rCorner.value = String(prefs.glassCorner);

      swatches.forEach((s) => s.classList.toggle('is-active', s.dataset.tint === prefs.glassTint));
      textBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.textMode === prefs.glassTextMode));
    }

    function commit() {
      savePrefs();
      applyPreview();
      syncNativeWidget();
    }

    swatches.forEach((btn) => {
      btn.addEventListener('click', () => {
        prefs.glassTint = btn.dataset.tint;
        commit();
      });
    });

    textBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        prefs.glassTextMode = btn.dataset.textMode;
        commit();
      });
    });

    rOpacity.addEventListener('input', () => {
      prefs.glassOpacity = Number(rOpacity.value);
      commit();
    });

    rRim.addEventListener('input', () => {
      prefs.glassRim = Number(rRim.value);
      commit();
    });

    rCorner.addEventListener('input', () => {
      prefs.glassCorner = Number(rCorner.value);
      commit();
    });

    applyPreview();
  }

  function init() {
    populateMuezzins();
    updateAdhanUI();
    updateThemeStripUI();
    updateStyleStripUI();
    updateFormatUI();
    updateOffsetUI();
    renderCitiesGrid();
    bindEvents();
    initWidgetStudio();
    registerServiceWorker();
    loadTimesForCurrentLocation();
    setInterval(updateLiveUI, 1000);
  }

  init();
})();
