/**
 * Adhan Audio Service — Verified HTTPS MP3 recordings via jsDelivr / Kiwifu/adhan-mp3
 */
(function (global) {
  'use strict';

  const CDN_BASE = 'https://cdn.jsdelivr.net/gh/Kiwifu/adhan-mp3@main/';

  const MUEZZINS = [
    {
      id: 'kazabri',
      name: 'عمر القزابري (المغرب)',
      file: 'Omar_Al_Kazabri_(عمر_القزابري).mp3'
    },
    {
      id: 'marush',
      name: 'كمال محمد المرعوش (المغرب)',
      file: 'Kamal_Muhammad_Al_Marush_2_-_Morocco_(كمال_محمد_المرعوش_-_المغرب).mp3'
    },
    {
      id: 'dosari',
      name: 'ياسر الدوسري',
      file: 'Yasser_Al-Dosari_-_Saudi_Arabia_(ياسر_الدوسري_-_المملكة_العربية_السعودية).mp3'
    },
    {
      id: 'qatami',
      name: 'ناصر القطامي',
      file: 'Nasser_Al_Qatami_-_HQ_(ناصر_القطامي).mp3'
    },
    {
      id: 'minshawi',
      name: 'محمد صديق المنشاوي',
      file: 'Mohamed_Siddiq_El-Minshawi_-_Egypt_1_(محمد_صديق_المنشاوي_-_مصر).mp3'
    },
    {
      id: 'afasy',
      name: 'مشاري راشد العفاسي',
      file: 'Mishary_Al_Afasy_-_HQ_(مشاري_العفاسي).mp3'
    },
    {
      id: 'abdulbasit',
      name: 'عبد الباسط عبد الصمد',
      file: 'Abdulbasit_Abdusamad_1_-_Egypt_(عبد_الباسط_عبد_الصمد_-_مصر).mp3'
    },
    {
      id: 'madinah',
      name: 'أذان الحرم النبوي (المدينة)',
      file: 'Adhan_Al_Haram_Al_Madani_-_Al_Madinah_1_(أذان_الحرم_المدني_-_المدينة_المنورة).mp3'
    }
  ];

  let audio = null;
  let playing = false;
  let stateListener = null;

  function getMuezzinById(id) {
    return MUEZZINS.find((m) => m.id === id) || MUEZZINS[0];
  }

  function getMuezzinUrl(id) {
    const m = getMuezzinById(id);
    return CDN_BASE + encodeURIComponent(m.file);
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
    if (a.src !== url) {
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
