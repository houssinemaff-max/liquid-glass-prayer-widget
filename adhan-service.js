/**
 * Adhan Audio Service — Featuring Sheikh Muhammad Marwan Qassas (bundled offline MP3!)
 * plus the most famous, moving (khushoo) Adhan recordings verified from Internet Archive & jsDelivr.
 */
(function (global) {
  'use strict';

  const ARCHIVE_151 = 'https://archive.org/download/Islamic_Tape-34_uP_bY_mUSLEm/';
  const CDN_BASE = 'https://cdn.jsdelivr.net/gh/Kiwifu/adhan-mp3@main/';

  const MUEZZINS = [
    {
      id: 'marwan',
      name: 'محمد مروان قصاص — المسجد النبوي (مدمج)',
      url: './audio/muhammad-marwan-qassas.mp3'
    },
    {
      id: 'dosari',
      name: 'ياسر الدوسري (الأذان الشهير الخاشع)',
      url: ARCHIVE_151 + '082_uP_bY_mUSLEm.Ettounssi.mp3'
    },
    {
      id: 'qatami',
      name: 'ناصر القطامي (الأذان الخاشع)',
      url: ARCHIVE_151 + '074_uP_bY_mUSLEm.Ettounssi.mp3'
    },
    {
      id: 'afasy_fajr',
      name: 'مشاري راشد العفاسي — أذان الفجر الخاشع',
      url: ARCHIVE_151 + '051_uP_bY_mUSLEm.Ettounssi.mp3'
    },
    {
      id: 'minshawi',
      name: 'محمد صديق المنشاوي (الأذان الكلاسيكي الخاشع)',
      url: ARCHIVE_151 + '140_uP_bY_mUSLEm.Ettounssi.mp3'
    },
    {
      id: 'abdulbasit',
      name: 'عبد الباسط عبد الصمد — أذان القاهرة الشهير',
      url: ARCHIVE_151 + '025_uP_bY_mUSLEm.Ettounssi.mp3'
    },
    {
      id: 'kazabri',
      name: 'عمر القزابري (المغرب)',
      url: CDN_BASE + encodeURIComponent('Omar_Al_Kazabri_(عمر_القزابري).mp3')
    },
    {
      id: 'makkah',
      name: 'أذان الحرم المكي الشريف',
      url: ARCHIVE_151 + '101_uP_bY_mUSLEm.Ettounssi.mp3'
    },
    {
      id: 'madinah',
      name: 'أذان الحرم النبوي — المدينة المنورة',
      url: ARCHIVE_151 + '113_uP_bY_mUSLEm.Ettounssi.mp3'
    }
  ];

  let audio = null;
  let playing = false;
  let stateListener = null;

  function getMuezzinById(id) {
    return MUEZZINS.find((m) => m.id === id) || MUEZZINS[0];
  }

  function getMuezzinUrl(id) {
    return getMuezzinById(id).url;
  }

  function notify() {
    if (typeof stateListener === 'function') stateListener(playing);
  }

  function ensureAudio() {
    if (!audio) {
      audio = new Audio();
      audio.preload = 'none';
      audio.addEventListener('ended', () => {
        playing = false;
        notify();
      });
      audio.addEventListener('pause', () => {
        playing = false;
        notify();
      });
      audio.addEventListener('error', () => {
        playing = false;
        notify();
      });
    }
    return audio;
  }

  async function play(muezzinId) {
    const a = ensureAudio();
    const url = getMuezzinUrl(muezzinId);
    if (a.src !== new URL(url, window.location.href).href) {
      a.src = url;
    }
    a.currentTime = 0;
    await a.play();
    playing = true;
    notify();
  }

  function stop() {
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    playing = false;
    notify();
  }

  function isPlaying() {
    return playing;
  }

  function onStateChange(fn) {
    stateListener = fn;
  }

  global.AdhanService = {
    MUEZZINS,
    getMuezzinById,
    getMuezzinUrl,
    play,
    stop,
    isPlaying,
    onStateChange
  };
})(window);
