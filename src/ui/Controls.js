import { THEMES, THEME_ORDER } from '../config/themes.js';
import { GIFT_CONFIG, daysTogetherCount } from '../config/gift.js';
import { BlessingFinale } from './BlessingFinale.js';
import { renderKeepsakePostcard, triggerPostcardDownload } from './PostcardSnapshot.js';
import {
  getFullscreenElement,
  isFullscreenSupported,
  enterFullscreen,
  exitFullscreen,
} from './MobileLandscape.js';

export class Controls {
  constructor({ experience, gift = GIFT_CONFIG, sound = null, ensurePhotosLoaded = null, onOpeningPlaybackChange }) {
    this.experience = experience;
    this.sound = sound;
    this.ensurePhotosLoaded = ensurePhotosLoaded;
    this.openingPlaying = false;
    this.onOpeningPlaybackChange = onOpeningPlaybackChange;

    this.greetingEl = document.getElementById('greeting');
    this.greetingWrap = document.getElementById('greeting-wrap') || this.greetingEl;
    this.greetingSubEl = document.getElementById('greeting-sub');
    this.btnRotate = document.getElementById('btn-rotate');
    this.btnReplay = document.getElementById('btn-replay');
    this.btnHeart = document.getElementById('btn-heart');
    this.btnMode = document.getElementById('btn-mode');
    this.btnPhotoFireworks = document.getElementById('btn-photo-fireworks');
    this.modeLabel = document.getElementById('mode-label');
    this.themeGroup = document.getElementById('theme-group');
    this.selectQuality = document.getElementById('select-quality');
    this.btnSnapshot = document.getElementById('btn-snapshot');
    this.btnReset = document.getElementById('btn-reset');
    this.btnFull = document.getElementById('btn-full');
    this.btnToolbarHide = document.getElementById('btn-toolbar-hide');
    this.btnToolbarShow = document.getElementById('btn-toolbar-show');
    this.btnSound = document.getElementById('btn-sound');
    this.btnMusicNext = document.getElementById('btn-music-next');
    this.quickDock = document.getElementById('quick-dock');
    this.dockTree = document.getElementById('dock-tree');
    this.dockHeart = document.getElementById('dock-heart');
    this.dockScatter = document.getElementById('dock-scatter');
    this.dockFireworks = document.getElementById('dock-fireworks');
    this.photoLightbox = document.getElementById('photo-lightbox');
    this.lightboxImg = document.getElementById('lightbox-img');
    this.lightboxCounter = document.getElementById('lightbox-counter');
    this.btnLightboxClose = document.getElementById('btn-lightbox-close');
    this.btnLightboxPrev = document.getElementById('btn-lightbox-prev');
    this.btnLightboxNext = document.getElementById('btn-lightbox-next');
    this.btnLightboxPrevMobile = document.getElementById('btn-lightbox-prev-mobile');
    this.btnLightboxNextMobile = document.getElementById('btn-lightbox-next-mobile');
    this._lightboxPhotoId = null;
    this._lightboxCloseTimer = 0;
    this._lightboxSwitchTimer = 0;
    this._lightboxTouchStart = null;
    this._lightboxPreloaded = new Set();
    if (this.photoLightbox && this.experience?.photoWall) {
      this.experience.photoWall.lightboxMode = true;
    }
    this.postcardModal = document.getElementById('postcard-modal');
    this.postcardImg = document.getElementById('postcard-img');
    this.btnPostcardDownload = document.getElementById('btn-postcard-download');
    this.btnPostcardClose = document.getElementById('btn-postcard-close');
    this._postcardDataUrl = '';
    this.toolbarHidden = false;
    this.hintEl = document.getElementById('hint');

    this.introPoetry = document.getElementById('intro-poetry');
    this.poetryToEl = document.getElementById('poetry-to');
    this.poetryLinesEl = document.getElementById('poetry-lines');
    this.openingPrelude = document.getElementById('opening-prelude');
    this.preludeEyebrowEl = document.getElementById('prelude-eyebrow');
    this.preludeLineEl = document.getElementById('prelude-line');
    this._preludeTimer = 0;
    this.poetryTimers = [];
    this.poetryRunId = 0;
    this.finale = new BlessingFinale(
      document.getElementById('blessing-finale'),
      () => this.experience.targetTheme,
      (type, detail) => this.sound?.playFireworkEvent(type, detail)
    );
    this.plainFireworksActive = false;
    this._finaleFireworksActive = false;
    this._awaitingChoreographyEpilogue = false;
    this._inChoreographyEpilogue = false;
    this._epilogueTimer = 0;
    this._epilogueRunId = 0;
    this._ambientEnabled = false;
    this._ambientTimer = 0;
    this._heartToastShown = false;
    this._fireworkTapHintShown = false;
    this._starEasterDiscovered = false;
    this._starHintTimer = 0;
    this._fontPreloadKey = '';
    this._fontPreloadPromise = null;

    this.gift = gift;
    this.blessing = gift.blessing || GIFT_CONFIG.blessing;
    this.choreography = { ...GIFT_CONFIG.choreography, ...(gift.choreography || {}) };
    this.autoPlayOpeningFinale = gift.autoPlayOpeningFinale ?? true;
    this.hasBuiltinPhotos = Array.isArray(gift.photos) && gift.photos.length > 0;
    this.greetingText = gift.greeting || GIFT_CONFIG.greeting;
    this.greetingSubText = gift.greetingSub ?? GIFT_CONFIG.greetingSub ?? '';
    this._preloadBlessingFonts(this.blessing);

    this.themeButtons = new Map();

    if (this.greetingEl) {
      this.greetingEl.textContent = this.greetingText;
    }
    if (this.greetingSubEl) {
      this.greetingSubEl.textContent = this.greetingSubText;
      this.greetingSubEl.hidden = !this.greetingSubText;
    }
    this._initThemeDots();
    this._initHintText();
    this._bindEvents();
    this.applyThemeUI(this.experience.themeId);
    this.syncRotateUI();
    this.syncModeUI();
    this.syncFullscreenUI();
    this.syncSoundUI();
    this.sound?.setOnChange?.(() => this.syncSoundUI());
    this.setToolbarHidden(true);
  }

  _getBlessingChars(blessing = this.blessing) {
    const preludeLine = this.gift?.prelude?.line || GIFT_CONFIG.prelude?.line || '';
    const text = [preludeLine, blessing?.to, ...(blessing?.lines || []), blessing?.sender, blessing?.fireworkText || '圣诞快乐']
      .join('').replace(/\s+/g, '');
    return Array.from(new Set(text));
  }

  _preloadBlessingFonts(blessing = this.blessing) {
    const chars = this._getBlessingChars(blessing);
    const key = chars.join('');
    if (!key || !document.fonts?.load) {
      return Promise.resolve(false);
    }
    if (this._fontPreloadKey === key && this._fontPreloadPromise) {
      return this._fontPreloadPromise;
    }

    const promise = Promise.all(chars.map((ch) => document.fonts.load('400 24px "Long Cang"', ch)))
      .then((results) => {
        const faces = new Set();
        for (const list of results) {
          for (const face of list || []) {
            faces.add(face);
          }
        }
        const allLoaded = faces.size > 0 && Array.from(faces).every((face) => face.status === 'loaded');
        if (!allLoaded && this._fontPreloadPromise === promise) {
          this._fontPreloadKey = '';
          this._fontPreloadPromise = null;
        }
        return allLoaded;
      })
      .catch(() => {
        if (this._fontPreloadPromise === promise) {
          this._fontPreloadKey = '';
          this._fontPreloadPromise = null;
        }
        return false;
      });

    this._fontPreloadKey = key;
    this._fontPreloadPromise = promise;
    return promise;
  }

  _waitForBlessingFonts(blessing, timeoutMs = 500) {
    const preload = this._preloadBlessingFonts(blessing);
    return new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(false);
        }
      }, timeoutMs);

      preload.then((ready) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(ready);
        }
      });
    });
  }

  _syncFireworksAudioDuck() {
    this.sound?.setFireworksActive(
      Boolean(this._finaleFireworksActive || this.experience.photoFireworks.playing)
    );
  }

  _getChoreography() {
    const c = this.choreography || this.gift?.choreography || GIFT_CONFIG.choreography || {};
    return {
      treeBreathMs: c.treeBreathMs ?? 1800,
      letterCharMs: c.letterCharMs ?? 52,
      letterLinePauseMs: c.letterLinePauseMs ?? 220,
      letterHoldMs: c.letterHoldMs ?? 2600,
      letterFadeMs: c.letterFadeMs ?? 2000,
      heartShowcaseMs: c.heartShowcaseMs ?? 6000,
      ambientMinMs: c.ambientMinMs ?? 18000,
      ambientMaxMs: c.ambientMaxMs ?? 25000,
    };
  }

  showOpeningPrelude() {
    if (!this.openingPrelude) return;
    clearTimeout(this._preludeTimer);
    this._preludeTimer = 0;
    const prelude = this.gift?.prelude || GIFT_CONFIG.prelude || {};
    const days = daysTogetherCount(this.gift?.sinceDate || GIFT_CONFIG.sinceDate);
    const eyebrowBase = prelude.eyebrow || `SINCE ${this.gift?.sinceDate || GIFT_CONFIG.sinceDate || '2024.12.25'}`;
    if (this.preludeEyebrowEl) {
      this.preludeEyebrowEl.textContent = days ? `${eyebrowBase} · 第 ${days} 天` : eyebrowBase;
    }
    if (this.preludeLineEl && prelude.line) {
      this.preludeLineEl.textContent = prelude.line;
    }
    this.openingPrelude.classList.remove('hidden', 'is-dissolving', 'is-visible');
    this._preludeTimer = setTimeout(() => {
      this._preludeTimer = 0;
      this.openingPrelude?.classList?.add('is-visible');
    }, 120);
  }

  dissolveOpeningPrelude() {
    if (!this.openingPrelude) return;
    clearTimeout(this._preludeTimer);
    this._preludeTimer = 0;
    this.openingPrelude.classList.remove('is-visible');
    this.openingPrelude.classList.add('is-dissolving');
    this._preludeTimer = setTimeout(() => {
      this._preludeTimer = 0;
      this.openingPrelude?.classList?.add('hidden');
      this.openingPrelude?.classList?.remove('is-dissolving');
    }, 680);
  }

  hideOpeningPrelude() {
    clearTimeout(this._preludeTimer);
    this._preludeTimer = 0;
    if (!this.openingPrelude) return;
    this.openingPrelude.classList.add('hidden');
    this.openingPrelude.classList.remove('is-visible', 'is-dissolving');
  }

  playWelcomeSalute() {
    this.finale?.playWelcomeSalute?.();
  }

  cancelIntroPoetry() {
    clearTimeout(this._epilogueTimer);
    this._epilogueTimer = 0;
    this._awaitingChoreographyEpilogue = false;
    this._inChoreographyEpilogue = false;
    this.hideOpeningPrelude();
    if (!this.plainFireworksActive) {
      this.finale?.cancel?.();
      this._finaleFireworksActive = false;
      this._syncFireworksAudioDuck();
    }
    if (!this.experience.fireworkCountdown) this.experience.cancelCountdown();
    this._clearIntroPoetry();
    this._setOpeningPlaying(false);
  }

  _interruptChoreography() {
    if (this.openingPlaying || this._inChoreographyEpilogue || this._awaitingChoreographyEpilogue) {
      this.cancelIntroPoetry();
    }
    this.startAmbientFireworks();
    this.scheduleStarEasterHint?.();
  }

  startAmbientFireworks() {
    this._ambientEnabled = true;
    this._scheduleNextAmbient();
  }

  stopAmbientFireworks({ disable = false } = {}) {
    clearTimeout(this._ambientTimer);
    this._ambientTimer = 0;
    if (disable) this._ambientEnabled = false;
    if (this.finale?.isAmbient) this.finale.cancel();
  }

  _canPlayAmbientFirework() {
    if (!this._ambientEnabled) return false;
    if (globalThis.document?.hidden) return false;
    if (globalThis.document?.body?.classList?.contains?.('curtain-open')) return false;
    if (this.openingPlaying || this._inChoreographyEpilogue || this._awaitingChoreographyEpilogue) return false;
    if (this.finale?.isPlaying || this.finale?.isAmbient) return false;
    if (this.experience?.photoFireworks?.playing) return false;
    if (this.experience?.mode === 'FOCUS') return false;
    if (this._isLightboxOpen()) return false;
    if (this.postcardModal && !this.postcardModal.classList.contains('hidden')) return false;
    return true;
  }

  _scheduleNextAmbient(delayOverrideMs = null) {
    clearTimeout(this._ambientTimer);
    this._ambientTimer = 0;
    if (!this._ambientEnabled) return;
    const cfg = this._getChoreography();
    const min = Math.max(4000, cfg.ambientMinMs);
    const max = Math.max(min, cfg.ambientMaxMs);
    const delay = delayOverrideMs ?? Math.round(min + Math.random() * (max - min));
    this._ambientTimer = setTimeout(() => {
      this._ambientTimer = 0;
      if (!this._ambientEnabled) return;
      if (!this._canPlayAmbientFirework()) {
        this._scheduleNextAmbient(8000);
        return;
      }
      const started = this.finale?.playAmbientBurst?.(() => {
        if (this._ambientEnabled) this._scheduleNextAmbient();
      });
      if (!started) {
        this._ambientEnabled = false;
      }
    }, delay);
  }

  _startChoreographyEpilogue(runId) {
    if (runId !== this.poetryRunId) return;
    this._inChoreographyEpilogue = true;
    this._setOpeningPlaying(true);
    if (typeof this.experience.morphFromScatterToHeart === 'function') {
      this.experience.morphFromScatterToHeart();
    } else {
      this.experience.setMode('HEART');
    }
    this.experience.triggerGentleMeteors?.(4);
    this.sound?.playSfx?.('theme');
    this.syncModeUI?.();
    this._maybeShowHeartToast?.(4800, { force: true });

    const cfg = this._getChoreography();
    clearTimeout(this._epilogueTimer);
    this._epilogueTimer = setTimeout(() => {
      this._epilogueTimer = 0;
      if (runId !== this.poetryRunId || !this._inChoreographyEpilogue) return;
      this._inChoreographyEpilogue = false;
      this.experience.setMode('SCATTER');
      this.sound?.playSfx?.('explode');
      this._setOpeningPlaying(false);
      this.syncModeUI?.();
      const handoff = this.gift?.scatterHandoffToast || GIFT_CONFIG.scatterHandoffToast;
      if (handoff) this._showToast?.(handoff, 5200);
      this.startAmbientFireworks();
      this.scheduleStarEasterHint?.();
    }, cfg.heartShowcaseMs);
  }

  _clearIntroPoetry() {
    this.poetryRunId += 1;
    for (const id of this.poetryTimers) {
      clearTimeout(id);
    }
    this.poetryTimers = [];
    if (!this.introPoetry) return;
    this.introPoetry.classList.add('hidden');
    this.introPoetry.classList.remove('is-visible', 'is-fading');
    this.poetryToEl.textContent = '';
    this.poetryLinesEl.innerHTML = '';
  }

  _setOpeningPlaying(playing) {
    if (Boolean(this.openingPlaying) === playing) return;
    this.openingPlaying = playing;
    this.onOpeningPlaybackChange?.();
  }

  async playIntroPoetry({ leadInMs = 0 } = {}) {
    if (!this.introPoetry || this.experience.mode !== 'TREE' || this.experience.photoFireworks.playing) {
      return;
    }
    this.stopAmbientFireworks({ disable: true });
    this.cancelIntroPoetry();
    this._setOpeningPlaying(true);
    const runId = this.poetryRunId;
    const cfg = this._getChoreography();

    const preloadPromise = this._preloadBlessingFonts(this.blessing);
    const fontReady = await this._waitForBlessingFonts(this.blessing, 500);
    if (runId !== this.poetryRunId || !this.introPoetry) return;

    this.introPoetry.classList.toggle('poetry-font-ready', fontReady);
    if (!fontReady) {
      preloadPromise.then((ready) => {
        if (
          ready &&
          runId === this.poetryRunId &&
          this.introPoetry &&
          !this.introPoetry.classList.contains('hidden') &&
          !this.introPoetry.classList.contains('is-fading')
        ) {
          this.introPoetry.classList.add('poetry-font-ready');
        }
      });
    }

    const schedule = (fn, delay) => {
      const id = setTimeout(fn, delay);
      this.poetryTimers.push(id);
      return id;
    };

    const revealPoetry = () => {
      if (runId !== this.poetryRunId || !this.introPoetry) return;
      this.introPoetry.classList.remove('hidden', 'is-fading');
      requestAnimationFrame(() => {
        if (runId === this.poetryRunId) this.introPoetry.classList.add('is-visible');
      });
    };

    const baseLead = Math.max(0, Number(leadInMs) || 0);
    if (baseLead > 0) {
      schedule(revealPoetry, baseLead);
    } else {
      revealPoetry();
    }

    // 右侧冬日情书从容逐字浮现
    const cursor = document.createElement('span');
    cursor.className = 'typing-cursor';
    const toCharMs = Math.max(24, cfg.letterCharMs - 4);
    const charMs = Math.max(24, cfg.letterCharMs);
    const linePauseMs = Math.max(90, cfg.letterLinePauseMs);

    let t = baseLead + 80;
    let lastCharacterAt = t;
    const toChars = Array.from(this.blessing.to || '');
    if (toChars.length) {
      toChars.forEach((_, i) => {
        schedule(() => {
          this.poetryToEl.textContent = toChars.slice(0, i + 1).join('');
          this.poetryToEl.appendChild(cursor);
        }, t);
        t += toCharMs;
      });
      lastCharacterAt = t - toCharMs;
      t += linePauseMs;
    }

    (this.blessing.lines || []).forEach((lineText) => {
      const lineDiv = document.createElement('div');
      lineDiv.className = 'poetry-line';
      this.poetryLinesEl.appendChild(lineDiv);

      const chars = Array.from(lineText);
      if (!chars.length) {
        t += Math.round(linePauseMs * 0.65);
        return;
      }
      chars.forEach((_, ci) => {
        schedule(() => {
          lineDiv.textContent = chars.slice(0, ci + 1).join('');
          lineDiv.appendChild(cursor);
        }, t);
        t += charMs;
      });
      lastCharacterAt = t - charMs;
      t += linePauseMs;
    });

    // 最后一字落下后留出从容阅读停顿，再柔和淡出并衔接第三幕烟花秀
    schedule(() => {
      cursor.remove();
    }, lastCharacterAt + 120);

    const fadeStartAt = lastCharacterAt + Math.max(0, cfg.letterHoldMs);
    schedule(() => {
      cursor.remove();
      this.introPoetry.classList.add('is-fading');
      this.introPoetry.classList.remove('is-visible');
      schedule(() => {
        this._clearIntroPoetry();
        const hasPhotos = this.experience.photoWall.items.some((photo) => photo.dataUrl);
        if (this.experience.mode !== 'TREE' || (!this.autoPlayOpeningFinale && !hasPhotos)) {
          this._setOpeningPlaying(false);
          this.startAmbientFireworks();
          this.scheduleStarEasterHint?.();
          return;
        }
        const finaleRunId = this.poetryRunId;
        this._finaleFireworksActive = true;
        this._syncFireworksAudioDuck();
        this._maybeShowFireworkTapHint?.();
        this.finale.play(this.blessing, () => {
          this._finaleFireworksActive = false;
          this._syncFireworksAudioDuck();
          if (this.experience.mode === 'TREE') {
            if (hasPhotos) {
              this._awaitingChoreographyEpilogue = true;
              this._epilogueRunId = finaleRunId;
            }
            const started = this.experience.startPhotoFireworks();
            if (!started || !hasPhotos) {
              this._awaitingChoreographyEpilogue = false;
              this._setOpeningPlaying(false);
              this.startAmbientFireworks();
              this.scheduleStarEasterHint?.();
            }
          } else {
            this._setOpeningPlaying(false);
            this.startAmbientFireworks();
            this.scheduleStarEasterHint?.();
          }
        });
      }, Math.max(400, cfg.letterFadeMs));
    }, fadeStartAt);
  }

  _initThemeDots() {
    this.themeGroup.innerHTML = '';
    for (const id of THEME_ORDER) {
      const theme = THEMES[id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-dot';
      btn.style.background = theme.swatch;
      btn.title = theme.name;
      btn.setAttribute('aria-label', `切换${theme.name}主题`);
      btn.dataset.themeId = id;
      btn.addEventListener('click', () => {
        this.experience.setTheme(id);
        this.applyThemeUI(id);
        this.sound?.playSfx('theme');
      });
      this.themeGroup.appendChild(btn);
      this.themeButtons.set(id, btn);
    }
  }

  _initHintText() {
    this._hintTipTimer = 0;
    this._autoplayHintActive = false;
    this._updateHintText = () => {
      this.viewportW = this.experience.canvas.clientWidth || window.innerWidth;
      this.viewportH = this.experience.canvas.clientHeight || window.innerHeight;
      if (!this.hintEl || this.hintEl.classList.contains('is-toast')) return;
      const compact = this.experience.mobile || this.viewportW <= 820;
      const photoTip = this.hasBuiltinPhotos || this.experience.photoWall.items.length > 0;
      if (compact) {
        this.hintEl.textContent = photoTip
          ? '单指旋转 · 双指缩放 · 点击撒星光/照片'
          : '单指旋转 · 双指缩放 · 点击撒星光';
      } else {
        this.hintEl.textContent = photoTip
          ? '拖拽旋转 · 滚轮缩放 · 点击撒星光/照片 · L 星河之心 · X 星云 · G 抓照片'
          : '拖拽旋转 · 滚轮缩放 · 点击撒星光 · L 星河之心 · X 星云 · Space 暂停';
      }
    };
    this._updateHintText();
    window.addEventListener('resize', this._updateHintText);
  }

  showToast(message, durationMs = 2600) {
    this._showToast(message, durationMs);
  }

  _showToast(message, durationMs = 2600) {
    if (!this.hintEl || !message) return;
    clearTimeout(this._hintTipTimer);
    this._autoplayHintActive = false;
    this.hintEl.textContent = message;
    this.hintEl.classList.add('is-toast');
    this._hintTipTimer = setTimeout(() => {
      this._autoplayHintActive = false;
      this.hintEl.classList.remove('is-toast');
      this._updateHintText?.();
    }, durationMs);
  }

  showAutoplayHint() {
    if (!this.sound?.isPendingUnlock) return;
    this._showToast('音乐已默认开启 · 点击任意处开始播放', 4200);
    this._autoplayHintActive = true;
  }

  _showFullscreenFallbackTip() {
    const ua = navigator?.userAgent || '';
    const message = /MicroMessenger/i.test(ua)
      ? '微信内不支持网页全屏，请点右上角「···」用浏览器打开'
      : /iPhone|iPod/i.test(ua)
        ? 'iPhone 浏览器不支持按钮全屏，可「添加到主屏幕」或隐藏工具栏'
        : '当前浏览器不支持网页全屏';
    this._showToast(message, 4500);
  }

  applyThemeUI(themeId) {
    const theme = THEMES[themeId];
    if (!theme) return;
    const root = document.documentElement.style;
    root.setProperty('--accent', theme.accent);
    root.setProperty('--accent-soft', theme.accentSoft);
    root.setProperty('--greeting-color', theme.textColor);
    root.setProperty('--greeting-shadow', theme.textShadow);

    for (const [id, btn] of this.themeButtons) {
      btn.classList.toggle('active', id === themeId);
    }
  }

  syncRotateUI() {
    const auto = this.experience.autoRotate;
    this.btnRotate.textContent = auto ? '❚❚' : '▶';
    this.btnRotate.setAttribute('aria-label', auto ? '暂停自动旋转' : '继续自动旋转');
  }

  syncModeUI() {
    const isScatter = this.experience.mode === 'SCATTER';
    const isFocus = this.experience.mode === 'FOCUS';
    const isHeart = this.experience.mode === 'HEART';
    const hideGreeting = isScatter || isFocus;
    const fwPlaying = Boolean(this.experience.photoFireworks?.playing);
    this._syncGreetingVisibility();
    if (
      (hideGreeting || isHeart) &&
      this.openingPlaying &&
      !this._inChoreographyEpilogue &&
      !this._awaitingChoreographyEpilogue
    ) {
      this.cancelIntroPoetry();
    }
    if (this.modeLabel) this.modeLabel.textContent = isScatter ? '聚合成树' : '星云散开';
    this.btnMode?.classList?.toggle?.('active', hideGreeting);
    if (this.btnHeart) {
      this.btnHeart.classList.toggle('active', isHeart);
      this.btnHeart.setAttribute('aria-pressed', String(isHeart));
      this.btnHeart.textContent = isHeart ? '回到圣诞树' : '星河之心';
    }
    const isTree = !fwPlaying && !isHeart && !hideGreeting;
    if (this.dockTree) {
      this.dockTree.classList.toggle('active', isTree);
      this.dockTree.setAttribute('aria-pressed', String(isTree));
    }
    if (this.dockHeart) {
      this.dockHeart.classList.toggle('active', isHeart);
      this.dockHeart.setAttribute('aria-pressed', String(isHeart));
    }
    if (this.dockScatter) {
      this.dockScatter.classList.toggle('active', hideGreeting);
      this.dockScatter.setAttribute('aria-pressed', String(hideGreeting));
    }
  }

  _syncGreetingVisibility() {
    const hidden =
      (this.experience.mode !== 'TREE' && this.experience.mode !== 'HEART') ||
      this.experience.photoFireworks.hasPhotos;
    const target = this.greetingWrap || this.greetingEl;
    if (target) {
      target.inert = hidden;
      target.classList.toggle('greeting-hidden', hidden);
    }
  }

  _maybeShowHeartToast(durationMs = 3600, { force = false } = {}) {
    if (this._heartToastShown && !force) return;
    this._heartToastShown = true;
    const tpl = this.gift?.heartToastTemplate || GIFT_CONFIG.heartToastTemplate;
    if (!tpl) return;
    const days = daysTogetherCount(this.gift?.sinceDate || GIFT_CONFIG.sinceDate);
    const msg = days ? tpl.replace('{days}', String(days)) : tpl.replace(/在一起的第\s*\{days\}\s*天[，,]?\s*/, '');
    this._showToast(msg, durationMs);
  }

  _maybeShowFireworkTapHint() {
    if (this._fireworkTapHintShown) return;
    this._fireworkTapHintShown = true;
    this._showToast('✦ 轻点夜空，放一朵属于你的烟花 ✦', 3200);
  }

  markStarEasterDiscovered() {
    this._starEasterDiscovered = true;
    clearTimeout(this._starHintTimer);
    this._starHintTimer = 0;
  }

  scheduleStarEasterHint() {
    if (this._starEasterDiscovered) return;
    clearTimeout(this._starHintTimer);
    this._starHintTimer = setTimeout(() => {
      if (
        this._starEasterDiscovered ||
        this.openingPlaying ||
        this.experience.photoFireworks.playing ||
        this.finale?.isPlaying
      ) {
        return;
      }
      if (this.experience.mode === 'TREE' || this.experience.mode === 'HEART') {
        this._showToast('✦ 小彩蛋：连点树顶星 3 次，有隐藏流星雨 ✦', 4400);
      }
    }, 28000);
  }

  capturePostcard() {
    try {
      const sceneCanvas = this.experience.captureFrame();
      const dataUrl = renderKeepsakePostcard({
        sceneCanvas,
        finaleCanvas: this.finale?.canvas || null,
        gift: this.gift || GIFT_CONFIG,
        themeAccent: this.experience.targetTheme?.accent || '#f3d5b5',
      });
      if (!dataUrl) {
        this._showToast('明信片生成失败，请稍后重试。', 2600);
        return;
      }
      this._postcardDataUrl = dataUrl;
      this.sound?.playSfx('flip');
      if (this.postcardModal && this.postcardImg) {
        this.postcardImg.src = dataUrl;
        this.postcardModal.classList.remove('hidden');
        this.setToolbarHidden(true);
      } else {
        triggerPostcardDownload(dataUrl);
        this._showToast('✦ 星河明信片已保存 ✦', 2600);
      }
    } catch {
      this._showToast('当前环境暂不支持导出截图。', 2600);
    }
  }

  closePostcard() {
    if (!this.postcardModal) return;
    this.postcardModal.classList.add('hidden');
  }

  _isLightboxOpen() {
    return Boolean(
      this.photoLightbox &&
      !this.photoLightbox.classList.contains('hidden') &&
      this._lightboxPhotoId
    );
  }

  _preloadLightboxUrl(url) {
    if (!url || this._lightboxPreloaded?.has(url) || typeof Image !== 'function') return;
    this._lightboxPreloaded.add(url);
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
  }

  syncPhotoLightbox(photoId) {
    if (photoId) {
      this.openPhotoLightbox(photoId);
    } else {
      this._hidePhotoLightboxDom();
    }
  }

  openPhotoLightbox(photoId) {
    if (!this.photoLightbox || !this.lightboxImg) return;
    const items = this.experience?.photoWall?.items || [];
    const idx = items.findIndex((it) => it.id === photoId);
    if (idx === -1) return;
    const item = items[idx];

    clearTimeout(this._lightboxCloseTimer);
    this._lightboxCloseTimer = 0;
    clearTimeout(this._lightboxSwitchTimer);
    this._lightboxSwitchTimer = 0;

    const wasOpen = !this.photoLightbox.classList.contains('hidden') && this._lightboxPhotoId && this._lightboxPhotoId !== photoId;
    this._lightboxPhotoId = photoId;

    if (this.lightboxCounter) {
      const cur = String(idx + 1).padStart(2, '0');
      const total = String(items.length).padStart(2, '0');
      this.lightboxCounter.textContent = `${cur} / ${total}`;
    }

    const showNav = items.length > 1;
    for (const btn of [this.btnLightboxPrev, this.btnLightboxNext, this.btnLightboxPrevMobile, this.btnLightboxNextMobile]) {
      if (btn) btn.hidden = !showNav;
    }

    const imgEl = this.lightboxImg;
    if (wasOpen) {
      imgEl.classList.add('is-switching');
      const finishSwitch = () => {
        clearTimeout(this._lightboxSwitchTimer);
        this._lightboxSwitchTimer = 0;
        imgEl.classList.remove('is-switching');
      };
      imgEl.onload = finishSwitch;
      imgEl.onerror = finishSwitch;
      this._lightboxSwitchTimer = setTimeout(finishSwitch, 140);
    } else {
      imgEl.classList.remove('is-switching');
    }
    if (item.dataUrl && imgEl.getAttribute('src') !== item.dataUrl) {
      imgEl.src = item.dataUrl;
    }

    // 静默预加载前后相邻 1 张原图，左右切图丝滑零白闪
    if (items.length > 1) {
      this._preloadLightboxUrl(items[(idx + 1) % items.length]?.dataUrl);
      this._preloadLightboxUrl(items[(idx - 1 + items.length) % items.length]?.dataUrl);
    }

    this.photoLightbox.classList.remove('hidden');
    document.body.classList.add('lightbox-open');
    requestAnimationFrame(() => {
      if (this._lightboxPhotoId === photoId) {
        this.photoLightbox?.classList?.add('is-open');
      }
    });
  }

  _hidePhotoLightboxDom() {
    this._lightboxPhotoId = null;
    clearTimeout(this._lightboxSwitchTimer);
    this._lightboxSwitchTimer = 0;
    document.body?.classList?.remove('lightbox-open');
    if (!this.photoLightbox || this.photoLightbox.classList.contains('hidden')) return;
    this.photoLightbox.classList.remove('is-open');
    clearTimeout(this._lightboxCloseTimer);
    this._lightboxCloseTimer = setTimeout(() => {
      this._lightboxCloseTimer = 0;
      if (!this._lightboxPhotoId) {
        this.photoLightbox?.classList?.add('hidden');
      }
    }, 280);
  }

  closePhotoLightbox() {
    if (this.experience?.mode === 'FOCUS') {
      this.experience.exitFocus();
    }
    this._hidePhotoLightboxDom();
  }

  stepPhotoLightbox(delta) {
    const items = this.experience?.photoWall?.items || [];
    if (items.length < 2) return;
    const currentId = this._lightboxPhotoId || this.experience.focusedPhotoId;
    const idx = items.findIndex((it) => it.id === currentId);
    const base = idx === -1 ? 0 : idx;
    const next = items[(base + delta + items.length) % items.length];
    if (next) {
      this.experience.focusPhoto(next.id);
    }
  }

  tryLaunchInteractiveFirework(clientX, clientY) {
    if (!this.finale?.isPlaying) return false;
    const canvas = this.experience?.canvas;
    const rect = canvas?.getBoundingClientRect?.();
    const w = rect?.width || window.innerWidth || 1;
    const h = rect?.height || window.innerHeight || 1;
    const left = rect?.left || 0;
    const top = rect?.top || 0;
    const normX = Math.max(0.08, Math.min(0.92, (clientX - left) / w));
    const normY = Math.max(0.14, Math.min(0.76, (clientY - top) / h));
    return this.finale.launchInteractive(normX, normY);
  }

  syncPhotoFireworksUI(playing, failed, completion) {
    this.btnPhotoFireworks?.classList?.toggle?.('active', playing);
    this.btnPhotoFireworks?.setAttribute?.('aria-pressed', String(playing));
    if (this.btnPhotoFireworks) this.btnPhotoFireworks.textContent = playing ? '停止烟花' : '烟花秀';
    if (this.dockFireworks) {
      this.dockFireworks.classList.toggle('active', playing);
      this.dockFireworks.setAttribute('aria-pressed', String(playing));
      this.dockFireworks.textContent = playing ? '停烟花' : '烟花秀';
    }
    if (this.dockTree) {
      const isTree = !playing && this.experience.mode === 'TREE';
      this.dockTree.classList.toggle('active', isTree);
      this.dockTree.setAttribute('aria-pressed', String(isTree));
    }
    this._syncGreetingVisibility?.();
    if (!playing && this.plainFireworksActive) {
      this.plainFireworksActive = false;
      this.finale?.cancel?.();
    }
    this._syncFireworksAudioDuck?.();
    if (failed) {
      this._showToast?.('照片暂时无法读取，烟花秀已跳过。', 3200);
    }

    if (playing) {
      this.stopAmbientFireworks();
      return;
    }

    if (completion && !failed && this._awaitingChoreographyEpilogue) {
      const runId = this._epilogueRunId;
      this._awaitingChoreographyEpilogue = false;
      this._startChoreographyEpilogue(runId);
      return;
    }

    if (this._awaitingChoreographyEpilogue) {
      this._awaitingChoreographyEpilogue = false;
      this._setOpeningPlaying(false);
    }

    if (!this.openingPlaying && !this._inChoreographyEpilogue) {
      this.startAmbientFireworks();
      this.scheduleStarEasterHint?.();
    }
  }

  playFireworksWithoutPhotos(complete) {
    this.plainFireworksActive = true;
    this._maybeShowFireworkTapHint?.();
    this.finale.play(this.blessing, complete, { standalone: true });
  }

  syncFullscreenUI() {
    if (!this.btnFull) return;
    const active = Boolean(getFullscreenElement());
    this.btnFull.classList.toggle('active', active);
    this.btnFull.textContent = active ? '退出全屏' : '全屏';
    this.btnFull.setAttribute('aria-label', active ? '退出全屏' : '切换全屏');
  }

  syncSoundUI() {
    const playing = Boolean(this.sound?.isPlaying);
    const pending = Boolean(this.sound?.isPendingUnlock);
    const on = playing || pending;
    const trackName = this.sound?.currentTrack?.name || '';
    if (this.btnSound) {
      this.btnSound.classList.toggle('active', playing);
      this.btnSound.classList.toggle('pending', pending);
      this.btnSound.setAttribute('aria-pressed', String(on));
      this.btnSound.setAttribute(
        'aria-label',
        playing ? '关闭音乐与音效' : pending ? '音乐已默认开启，点击开始播放' : '开启音乐与音效'
      );
      this.btnSound.title = pending
        ? `音乐已默认开启，点击开始播放${trackName ? ` · ${trackName}` : ''} (M)`
        : `${playing ? '关闭' : '开启'}音乐与音效${trackName ? ` · ${trackName}` : ''} (M)`;
    }
    if (playing && this._autoplayHintActive && this.hintEl?.classList.contains('is-toast')) {
      this._autoplayHintActive = false;
      clearTimeout(this._hintTipTimer);
      this.hintEl.classList.remove('is-toast');
      this._updateHintText?.();
    }
    if (this.btnMusicNext) {
      this.btnMusicNext.title = `切换内置曲目${trackName ? `：${trackName}` : ''} (N)`;
    }
  }

  async _switchTrack() {
    const track = await this.sound?.nextTrack();
    if (track?.name) this._showToast(`正在播放：${track.name}`);
  }

  _toggleFullscreen() {
    if (getFullscreenElement()) {
      exitFullscreen();
      return;
    }
    if (!isFullscreenSupported()) {
      this._showFullscreenFallbackTip();
      return;
    }
    enterFullscreen().then((ok) => {
      if (!ok) this._showFullscreenFallbackTip();
    });
  }

  setToolbarHidden(hidden) {
    const toolbar = this.btnToolbarHide.closest('.toolbar');
    const moveFocus = hidden ? toolbar.contains(document.activeElement) : document.activeElement === this.btnToolbarShow;
    this.toolbarHidden = Boolean(hidden);
    toolbar.inert = this.toolbarHidden;
    if (this.quickDock) this.quickDock.inert = !this.toolbarHidden;
    document.body.classList.toggle('toolbar-hidden', this.toolbarHidden);
    this.btnToolbarShow.classList.toggle('hidden', !this.toolbarHidden);
    if (moveFocus) (hidden ? this.btnToolbarShow : this.btnRotate).focus({ preventScroll: true });
  }

  startFireworks() {
    this.ensurePhotosLoaded?.();
    if (this.experience.photoFireworks.playing || !this.experience.startPhotoFireworks()) return;
    this.stopAmbientFireworks();
    this.cancelIntroPoetry();
    if (this.experience.mobile || this.viewportW <= 820) this.setToolbarHidden(true);
  }

  _toggleHeartMode() {
    this._interruptChoreography();
    const nextMode = this.experience.mode === 'HEART' ? 'TREE' : 'HEART';
    this.experience.setMode(nextMode);
    this.syncModeUI();
    this.sound?.playSfx(nextMode === 'HEART' ? 'theme' : 'gather');
    if (nextMode === 'HEART') this._maybeShowHeartToast();
  }

  _bindEvents() {
    this.btnRotate.addEventListener('click', () => {
      this.experience.setAutoRotate(!this.experience.autoRotate);
      this.syncRotateUI();
    });

    this.btnReplay?.addEventListener('click', () => {
      this.experience.replayIntro();
      this.syncModeUI();
    });

    this.btnHeart?.addEventListener('click', () => {
      this._toggleHeartMode();
    });

    this.btnMode.addEventListener('click', () => {
      this._interruptChoreography();
      const nextMode = this.experience.mode === 'SCATTER' ? 'TREE' : 'SCATTER';
      if (nextMode === 'SCATTER') this.ensurePhotosLoaded?.();
      this.experience.setMode(nextMode);
      this.syncModeUI();
      this.sound?.playSfx(nextMode === 'SCATTER' ? 'explode' : 'gather');
    });

    this.btnPhotoFireworks.addEventListener('click', () => {
      if (this.experience.photoFireworks.playing) {
        this._interruptChoreography();
        this.experience.photoFireworks.stop();
        return;
      }
      this.startFireworks();
    });

    this.selectQuality.addEventListener('change', (e) => {
      this.experience.setQuality(e.target.value);
    });

    this.btnSnapshot?.addEventListener('click', () => this.capturePostcard());

    this.btnLightboxClose?.addEventListener('click', () => this.closePhotoLightbox());
    this.btnLightboxPrev?.addEventListener('click', () => this.stepPhotoLightbox(-1));
    this.btnLightboxNext?.addEventListener('click', () => this.stepPhotoLightbox(1));
    this.btnLightboxPrevMobile?.addEventListener('click', () => this.stepPhotoLightbox(-1));
    this.btnLightboxNextMobile?.addEventListener('click', () => this.stepPhotoLightbox(1));
    this.photoLightbox?.addEventListener('click', (e) => {
      if (e.target === this.photoLightbox || e.target.classList?.contains('lightbox-stage')) {
        this.closePhotoLightbox();
      }
    });
    this.photoLightbox?.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        this._lightboxTouchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      } else {
        this._lightboxTouchStart = null;
      }
    }, { passive: true });
    this.photoLightbox?.addEventListener('touchend', (e) => {
      const start = this._lightboxTouchStart;
      this._lightboxTouchStart = null;
      if (!start || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;
      if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        this.stepPhotoLightbox(dx < 0 ? 1 : -1);
      }
    }, { passive: true });

    this.btnPostcardDownload?.addEventListener('click', () => {
      if (this._postcardDataUrl) {
        triggerPostcardDownload(this._postcardDataUrl);
        this._showToast('✦ 星河明信片已保存 ✦', 2400);
      }
    });

    this.btnPostcardClose?.addEventListener('click', () => this.closePostcard());
    this.postcardModal?.addEventListener('click', (e) => {
      if (e.target === this.postcardModal) this.closePostcard();
    });

    this.btnReset.addEventListener('click', () => {
      this._interruptChoreography();
      const prevMode = this.experience.mode;
      this.experience.resetView();
      this.syncModeUI();
      if (prevMode !== 'TREE') this.sound?.playSfx('gather');
    });

    this.btnFull.addEventListener('click', () => this._toggleFullscreen());
    document.addEventListener('fullscreenchange', () => this.syncFullscreenUI());
    document.addEventListener('webkitfullscreenchange', () => this.syncFullscreenUI());
    this.btnToolbarHide?.addEventListener('click', () => this.setToolbarHidden(true));
    this.btnToolbarShow?.addEventListener('click', () => this.setToolbarHidden(false));
    this.btnSound?.addEventListener('click', () => this.sound?.toggle());
    this.btnMusicNext?.addEventListener('click', () => this._switchTrack());

    this.dockTree?.addEventListener('click', () => {
      this._interruptChoreography();
      const prevMode = this.experience.mode;
      const wasFireworks = this.experience.photoFireworks.playing;
      this.experience.setMode('TREE');
      this.syncModeUI();
      if (prevMode !== 'TREE' || wasFireworks) this.sound?.playSfx('gather');
    });

    this.dockHeart?.addEventListener('click', () => {
      this._interruptChoreography();
      if (this.experience.mode === 'HEART') {
        this.experience.triggerSparkAtNDC(0, 0.08);
        return;
      }
      this.experience.setMode('HEART');
      this.syncModeUI();
      this.sound?.playSfx('theme');
      this._maybeShowHeartToast();
    });

    this.dockScatter?.addEventListener('click', () => {
      this._interruptChoreography();
      if (this.experience.mode === 'SCATTER') return;
      this.ensurePhotosLoaded?.();
      this.experience.setMode('SCATTER');
      this.syncModeUI();
      this.sound?.playSfx('explode');
    });

    this.dockFireworks?.addEventListener('click', () => {
      if (this.experience.photoFireworks.playing) {
        this._interruptChoreography();
        this.experience.photoFireworks.stop();
        return;
      }
      this.startFireworks();
    });

    document.addEventListener('keydown', (e) => {
      if (document.body.classList.contains('curtain-open')) return;
      if (this._isLightboxOpen()) {
        if (e.key === 'Escape') {
          this.closePhotoLightbox();
          return;
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          this.stepPhotoLightbox(-1);
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          this.stepPhotoLightbox(1);
          return;
        }
      }
      if (e.key === 'Escape') {
        if (this.postcardModal && !this.postcardModal.classList.contains('hidden')) {
          this.closePostcard();
          return;
        }
        if (this.openingPlaying || this._inChoreographyEpilogue || this._awaitingChoreographyEpilogue) {
          this._interruptChoreography();
          if (this.experience.photoFireworks.playing) this.experience.photoFireworks.stop();
          return;
        }
        if (this.experience.photoFireworks.playing) {
          this.experience.photoFireworks.stop();
          return;
        }
        if (this.experience.mode === 'FOCUS') {
          this.experience.exitFocus();
          this.syncModeUI();
        }
        return;
      }
      const tag = document.activeElement?.tagName;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;

      const k = e.key.toLowerCase();
      if (e.code === 'Space') {
        if (tag === 'BUTTON' && document.activeElement.matches(':focus-visible')) return;
        e.preventDefault();
        this.experience.setAutoRotate(!this.experience.autoRotate);
        this.syncRotateUI();
      } else if (k === 'x' || k === '2') {
        this._interruptChoreography();
        const nextMode = this.experience.mode === 'SCATTER' ? 'TREE' : 'SCATTER';
        if (nextMode === 'SCATTER') this.ensurePhotosLoaded?.();
        this.experience.setMode(nextMode);
        this.syncModeUI();
        this.sound?.playSfx(nextMode === 'SCATTER' ? 'explode' : 'gather');
      } else if (k === 'l' || k === '3') {
        this._toggleHeartMode();
      } else if (k === 't' || k === '1') {
        this._interruptChoreography();
        const prevMode = this.experience.mode;
        this.experience.setMode('TREE');
        this.syncModeUI();
        if (prevMode !== 'TREE') this.sound?.playSfx('gather');
      } else if (k === 's') {
        this.capturePostcard();
      } else if (k === 'r') {
        this._interruptChoreography();
        const prevMode = this.experience.mode;
        this.experience.resetView();
        this.syncModeUI();
        if (prevMode !== 'TREE') this.sound?.playSfx('gather');
      } else if (k === 'i') {
        this.experience.replayIntro();
        this.syncModeUI();
      } else if (k === 'g') {
        this._interruptChoreography();
        this.ensurePhotosLoaded?.();
        if (this.experience.photoWall.hasVisiblePhotos()) {
          this.experience.grabNearestPhoto(0, 0);
          this.syncModeUI();
        }
      } else if (k === 'f') {
        this._toggleFullscreen();
      } else if (k === 'h') {
        this.setToolbarHidden(!this.toolbarHidden);
      } else if (k === 'm') {
        this.sound?.toggle();
      } else if (k === 'n') {
        this._switchTrack();
      }
    });
  }
}
