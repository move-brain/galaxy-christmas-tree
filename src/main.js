import './style.css';
import { GIFT_CONFIG, daysTogetherCount } from './config/gift.js';
import { Experience } from './scene/Experience.js';
import { Controls } from './ui/Controls.js';
import { setupMobileLandscape } from './ui/MobileLandscape.js';
import { SoundEngine } from './audio/SoundEngine.js';

const canvas = document.getElementById('scene');
const errorOverlay = document.getElementById('webgl-error');
const errorText = document.getElementById('webgl-error-text');

function showFatalError(msg) {
  errorText.textContent = msg;
  errorOverlay.classList.remove('hidden');
}

function resolveGiftPhotos(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((entry, index) => {
      if (typeof entry === 'string') {
        const url = entry.trim();
        return url ? { id: `gift-photo-${index + 1}`, dataUrl: url } : null;
      }
      const url = String(entry?.url || entry?.dataUrl || '').trim();
      if (!url) return null;
      return {
        ...entry,
        id: entry.id || `gift-photo-${index + 1}`,
        dataUrl: url,
      };
    })
    .filter(Boolean);
}

function setupOpeningCurtain({ gift, sound, onIgnite }) {
  const curtain = document.getElementById('intro-curtain');
  const eyebrow = document.getElementById('curtain-eyebrow');
  const title = document.getElementById('curtain-title');
  const hint = document.getElementById('curtain-hint');
  const sinceBadge = document.getElementById('since-badge');

  const days = daysTogetherCount(gift.sinceDate);
  const dayText = days ? `DAY ${days}` : '';
  if (eyebrow) {
    const base = gift.curtain?.eyebrow || `SINCE ${gift.sinceDate || '2024.12.25'} · WINTER SPECIAL`;
    eyebrow.textContent = dayText ? `${base} · ${dayText}` : base;
  }
  if (title && gift.curtain?.title) {
    title.textContent = gift.curtain.title;
  }
  if (hint && gift.curtain?.hint) {
    hint.textContent = gift.curtain.hint;
  }
  if (sinceBadge && gift.sinceDate) {
    sinceBadge.textContent = dayText ? `SINCE ${gift.sinceDate} · ${dayText}` : `SINCE ${gift.sinceDate}`;
  }

  if (!curtain) {
    document.body.classList.remove('curtain-open');
    onIgnite();
    return;
  }

  let ignited = false;
  const ignite = () => {
    if (ignited) return;
    ignited = true;
    curtain.classList.add('is-ignited');
    document.body.classList.remove('curtain-open');
    // 在用户点击手势的同步调用栈里立即解锁音频，确保手机/微信首拍卡点响起
    sound.markSceneReady();
    sound.unlock({ fromGesture: true });
    sound.playSfx('theme');
    onIgnite();
    setTimeout(() => {
      curtain.classList.add('hidden');
    }, 900);
  };

  curtain.addEventListener('click', ignite);
  const onKey = (e) => {
    if (ignited) {
      window.removeEventListener('keydown', onKey);
      return;
    }
    if (e.key === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      window.removeEventListener('keydown', onKey);
      ignite();
    }
  };
  window.addEventListener('keydown', onKey);
}

function start() {
  if (GIFT_CONFIG.pageTitle) {
    document.title = GIFT_CONFIG.pageTitle;
  }
  const brandMark = document.getElementById('brand-mark');
  if (brandMark && GIFT_CONFIG.brandMark) {
    brandMark.textContent = GIFT_CONFIG.brandMark;
  }

  const sound = new SoundEngine({ deferStart: true });
  const tryUnlockAudio = (e) => {
    if (e.target?.closest?.('#btn-sound, #btn-music-next, #intro-curtain')) return;
    sound.unlock({ fromGesture: true });
  };
  for (const evt of ['touchend', 'click', 'keydown']) {
    window.addEventListener(evt, tryUnlockAudio, { capture: true, passive: true });
  }
  const unlockInWeChat = () => {
    if (!sound.readyToPlay) return;
    if (typeof window.WeixinJSBridge?.invoke === 'function') {
      window.WeixinJSBridge.invoke('getNetworkType', {}, () => sound.unlock({ fromGesture: true }));
    } else {
      sound.unlock({ fromGesture: true });
    }
  };
  if (typeof window.WeixinJSBridge?.invoke !== 'function') {
    document.addEventListener('WeixinJSBridgeReady', unlockInWeChat, { once: true });
  }
  document.addEventListener('visibilitychange', () => sound.setPageHidden(document.hidden));

  let controls = null;
  let landscape;
  const builtinPhotos = resolveGiftPhotos(GIFT_CONFIG.photos);
  let mountedPhotoCount = 0;
  let photoMountTimer = 0;

  const syncPlayback = () => landscape?.setPlaying(
    (experience.introStarted && !experience.introCompleted) ||
    Boolean(controls?.openingPlaying) ||
    experience.photoFireworks.playing
  );

  const mountPhotoBatch = (batchSize = 2) => {
    const end = Math.min(builtinPhotos.length, mountedPhotoCount + batchSize);
    while (mountedPhotoCount < end) {
      experience.photoWall.addPhoto(builtinPhotos[mountedPhotoCount++]);
    }
    if (mountedPhotoCount < builtinPhotos.length) {
      photoMountTimer = setTimeout(() => mountPhotoBatch(2), 110);
    } else {
      photoMountTimer = 0;
    }
  };

  const ensurePhotosLoaded = () => {
    if (photoMountTimer) {
      clearTimeout(photoMountTimer);
      photoMountTimer = 0;
    }
    while (mountedPhotoCount < builtinPhotos.length) {
      experience.photoWall.addPhoto(builtinPhotos[mountedPhotoCount++]);
    }
  };

  const experience = new Experience(canvas, {
    themeId: GIFT_CONFIG.defaultTheme,
    waitForIntroStart: true,
    onError: (msg) => showFatalError(msg),
    onSpark: () => sound.playSpark((experience._ndc?.x || 0) * 0.65),
    onFireworkSound: (type, detail) => sound.playFireworkEvent(type, detail),
    onDisneyArcApex: () => sound.playSfx('explode'),
    onMeteorShower: () => {
      sound.playSfx('explode');
      controls?.markStarEasterDiscovered();
      controls?.showToast(GIFT_CONFIG.easterEggToast, 4200);
    },
    onFirstFrame: () => {
      // 首帧星空就绪后分批错峰挂载 20 张回忆纹理（每 110ms 挂 2 张），开场满帧零掉帧
      mountPhotoBatch(2);
    },
    onIntroStart: () => {
      document.body.classList.add('intro-pending');
      controls?.stopAmbientFireworks?.({ disable: true });
      controls?.cancelIntroPoetry();
      controls?.showOpeningPrelude?.();
      syncPlayback();
    },
    onIntroGenesis: () => {
      controls?.dissolveOpeningPrelude?.();
      sound.playSfx('theme');
    },
    onIntroSalute: () => {
      controls?.playWelcomeSalute?.();
    },
    onIntroReveal: () => {
      document.body.classList.remove('intro-pending');
      controls?.hideOpeningPrelude?.();
      ensurePhotosLoaded();
      experience.prewarmPhotoFireworks();
    },
    onIntroComplete: () => {
      controls?.playIntroPoetry({ leadInMs: GIFT_CONFIG.choreography?.treeBreathMs ?? 1800 });
      syncPlayback();
    },
    onFocusChange: (photoId) => {
      controls?.syncModeUI();
      controls?.syncPhotoLightbox?.(photoId);
      if (photoId) {
        sound.playSfx('flip');
      }
    },
    onPhotoFlip: () => sound.playSfx('flip'),
    onCanvasTap: (clientX, clientY) => {
      if (controls?.tryLaunchInteractiveFirework(clientX, clientY)) {
        if (document.body.classList.contains('playback-controls-hidden')) {
          landscape?.toggleControls();
        }
        return true;
      }
      landscape?.toggleControls();
      return false;
    },
    onPhotoFireworksChange: (playing, failed, completion) => {
      controls?.syncPhotoFireworksUI(playing, failed, completion);
      syncPlayback();
    },
    playFireworksWithoutPhotos: (complete) => controls.playFireworksWithoutPhotos(complete),
  });

  controls = new Controls({
    experience,
    gift: GIFT_CONFIG,
    sound,
    ensurePhotosLoaded,
    onOpeningPlaybackChange: syncPlayback,
  });

  landscape = setupMobileLandscape(
    document.getElementById('btn-landscape'),
    document.getElementById('btn-toolbar-landscape'),
    experience.mobile,
    () => controls.setToolbarHidden(true)
  );

  setupOpeningCurtain({
    gift: GIFT_CONFIG,
    sound,
    onIgnite: () => {
      experience.beginIntro({ withDisneyArc: true });
      syncPlayback();
      setTimeout(() => {
        if (sound.isPendingUnlock) controls?.showAutoplayHint();
      }, 650);
    },
  });

  syncPlayback();
}

try {
  start();
} catch (err) {
  console.error(err);
  showFatalError(err?.message || '初始化 WebGL 渲染环境失败，请检查浏览器硬件加速设置。');
}
