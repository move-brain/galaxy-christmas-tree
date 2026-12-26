import * as THREE from 'three';
import { THEMES, QUALITY_PRESETS } from '../config/themes.js';
import { TreeParticles } from './TreeParticles.js';
import { RibbonMesh } from './RibbonMesh.js';
import { SparkBurst } from './SparkBurst.js';
import { ShootingStar } from './ShootingStar.js';
import { DisneyArc, TwinHelixComets } from './DisneyArc.js';
import { PhotoWall } from './PhotoWall.js';
import { PhotoFireworks } from './PhotoFireworks.js';
import { canvasPoint, isLandscapeRotated } from '../ui/MobileLandscape.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** 临界阻尼弹簧（C1 连续零起跳顿挫、零过冲、随时可平滑打断） */
export function smoothDamp(current, velocity, target, omega, dt) {
  if (dt <= 0) return [current, velocity];
  const x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const diff = current - target;
  const temp = (velocity + omega * diff) * dt;
  const nextVel = (velocity - omega * temp) * exp;
  let nextVal = target + (diff + temp) * exp;
  if ((target - current > 0) === (nextVal > target) || Math.abs(target - nextVal) < 1e-4) {
    return [target, 0];
  }
  return [nextVal, nextVel];
}

const FIREWORK_COUNTDOWN_END = 3.46;
const LOW_FPS_THRESHOLD = 24;
const LOW_FPS_STREAK_LIMIT = 5;
const MIN_ADAPTIVE_SCALE = 0.72;
const STAR_EASTER_WINDOW_MS = 1800;

const QUAD_VS = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const EXTRACT_FS = /* glsl */ `
uniform sampler2D u_scene;
uniform float u_threshold;
varying vec2 vUv;

void main() {
  vec3 c = texture2D(u_scene, vUv).rgb;
  gl_FragColor = vec4(max(c - vec3(u_threshold), vec3(0.0)), 1.0);
}
`;

const BLUR_FS = /* glsl */ `
uniform sampler2D u_tex;
uniform vec2 u_step;
varying vec2 vUv;

void main() {
  vec3 c = texture2D(u_tex, vUv).rgb * 0.2270270;
  c += texture2D(u_tex, vUv + u_step * 1.3846154).rgb * 0.3162162;
  c += texture2D(u_tex, vUv - u_step * 1.3846154).rgb * 0.3162162;
  c += texture2D(u_tex, vUv + u_step * 3.2307692).rgb * 0.0702703;
  c += texture2D(u_tex, vUv - u_step * 3.2307692).rgb * 0.0702703;
  gl_FragColor = vec4(c, 1.0);
}
`;

const COMPOSITE_FS = /* glsl */ `
uniform sampler2D u_scene;
uniform sampler2D u_bloom;
uniform float u_bloomStrength;
uniform float u_exposure;
uniform float u_aspect;
uniform vec3 u_skyBase;
uniform vec3 u_skyGlow;
uniform vec3 u_floorHaze;
uniform vec3 u_auroraA;
uniform vec3 u_auroraB;
uniform float u_auroraReveal;
uniform float u_time;
varying vec2 vUv;

void main() {
  vec3 hdr = texture2D(u_scene, vUv).rgb
           + texture2D(u_bloom, vUv).rgb * u_bloomStrength;
  vec3 color = vec3(1.0) - exp(-max(hdr, vec3(0.0)) * u_exposure);
  color = pow(color, vec3(1.03));

  vec2 uv = (vUv - 0.5) * vec2(u_aspect, 1.0);
  vec2 skyCenter = uv - vec2(0.0, 0.02);
  vec3 sky = u_skyBase + u_skyGlow * exp(-dot(skyCenter, skyCenter) * 1.25) * 1.75;

  // 流动丝绸极光帷幕（零额外 Pass，非对称边缘衰减 + 电影软肩过渡，下缘清亮、上缘轻纱漫射）
  float ax = (vUv.x - 0.5) * max(u_aspect, 1.0);
  float yBand = smoothstep(-0.18, 0.16, uv.y) * (1.0 - smoothstep(0.42, 0.54, uv.y));
  float wave1 = sin(ax * 2.1 + u_time * 0.16 + sin(ax * 1.15 - u_time * 0.09) * 1.35);
  float wave2 = sin(ax * 3.2 - u_time * 0.13 + cos(ax * 1.55 + u_time * 0.08) * 1.25);
  float d1 = uv.y - (0.20 + wave1 * 0.088);
  float d2 = uv.y - (0.11 + wave2 * 0.095);
  float ribbon1 = exp(-pow(d1 * (d1 > 0.0 ? 3.1 : 9.2), 2.0)) * (0.62 + 0.38 * sin(ax * 1.8 - u_time * 0.11));
  float ribbon2 = exp(-pow(d2 * (d2 > 0.0 ? 3.5 : 8.6), 2.0)) * (0.62 + 0.38 * cos(ax * 2.2 + u_time * 0.14));
  float curtainRays = 0.76 + 0.24 * sin(ax * 15.0 + wave1 * 3.6 + u_time * 0.35);
  vec3 auroraRaw = (u_auroraA * ribbon1 + u_auroraB * ribbon2) * yBand * curtainRays * 3.85 * u_auroraReveal;
  vec3 aurora = vec3(1.0) - exp(-auroraRaw);

  // 斜向微光银河带
  float milkyDist = (uv.y - ax * 0.24 - 0.06);
  float milkyWay = exp(-milkyDist * milkyDist * 8.2) * (0.68 + 0.32 * sin(ax * 3.1 + 0.8)) * u_auroraReveal;
  sky += aurora + (u_auroraA * 0.48 + u_auroraB * 0.42) * milkyWay;

  // 树底星湖柔雾光晕
  vec2 floorCloud = uv - vec2(0.0, -0.34);
  float haze = exp(-((floorCloud.x * floorCloud.x) / 0.26 + (floorCloud.y * floorCloud.y) / 0.056));
  sky += u_floorHaze * haze * 1.45;

  float vig = 1.0 - 0.20 * smoothstep(0.35, 1.42, length(uv));
  vec3 finalCol = (color + sky) * vig;
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(u_time * 13.7) * 64.0, vec2(0.06711056, 0.00583715))));
  finalCol += (ign - 0.5) * (1.35 / 255.0);
  gl_FragColor = vec4(max(finalCol, vec3(0.0)), 1.0);
}
`;

export class Experience {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.onError = options.onError || (() => {});
    this.onSpark = options.onSpark || (() => {});
    this.onCanvasTap = options.onCanvasTap || (() => {});
    this.onIntroStart = options.onIntroStart || (() => {});
    this.onIntroGenesis = options.onIntroGenesis || (() => {});
    this.onIntroSalute = options.onIntroSalute || (() => {});
    this.onFirstFrame = options.onFirstFrame || (() => {});
    this._firstFrameRendered = false;
    this.onIntroReveal = options.onIntroReveal || (() => {});
    this.onIntroComplete = options.onIntroComplete || (() => {});
    this.onFocusChange = options.onFocusChange || (() => {});
    this.onPhotoFlip = options.onPhotoFlip || (() => {});
    this.onDisneyArcApex = options.onDisneyArcApex || (() => {});
    this.onMeteorShower = options.onMeteorShower || (() => {});
    this.onPhotoFireworksChange = options.onPhotoFireworksChange || (() => {});
    this.playFireworksWithoutPhotos = options.playFireworksWithoutPhotos || ((complete) => complete());
    this.onFireworkSound = options.onFireworkSound || (() => {});

    this.mobile =
      window.matchMedia('(pointer: coarse)').matches ||
      Math.min(window.innerWidth, window.innerHeight) < 650;

    this.quality = 'medium';
    this.adaptiveScale = 1.0;
    this._lowFpsStreak = 0;

    this.themeId = THEMES[options.themeId] ? options.themeId : Object.keys(THEMES)[0];
    this.targetTheme = THEMES[this.themeId];
    this._themeConverged = true;

    this.lerpState = {
      palette: this.targetTheme.palette.map((c) => new THREE.Vector3(...c)),
      starBody: new THREE.Vector3(...this.targetTheme.starBody),
      starCore: new THREE.Vector3(...this.targetTheme.starCore),
      skyBase: new THREE.Vector3(...this.targetTheme.skyBase),
      skyGlow: new THREE.Vector3(...this.targetTheme.skyGlow),
      floorHaze: new THREE.Vector3(...this.targetTheme.floorHaze),
      auroraA: new THREE.Vector3(...(this.targetTheme.auroraA || [0.05, 0.03, 0.04])),
      auroraB: new THREE.Vector3(...(this.targetTheme.auroraB || [0.025, 0.045, 0.06])),
      ribbonColor: new THREE.Vector3(...this.targetTheme.ribbonColor),
    };

    this.mode = 'TREE';
    this.modeBeforeFocus = 'TREE';
    this.focusedPhotoId = null;
    this.scatterFactor = 0;
    this.heartFactor = 0;
    this._scatterVel = 0;
    this._heartVel = 0;
    this._directHeartScatter = false;
    this.treeVisibility = 1;
    this._cameraGlide = 0;
    this.countdownElapsed = null;
    this.fireworkCountdown = false;
    this.autoRotate = true;

    this.introStarted = !options.waitForIntroStart;
    this.introDuration = 5.2;
    this.introElapsed = 0;
    this.introProgress = 0;
    this.treeIntroProgress = 0;
    this.introGenesisDone = false;
    this.introSaluteDone = false;
    this.introArcPending = false;
    this.introStarBurstDone = false;
    this.introUiRevealed = false;
    this.introCompleted = false;

    const baseDist = this._defaultDistance();
    this.yaw = -Math.PI * 0.94;
    this.pitch = -0.02;
    this.distance = baseDist * 0.84;
    this.targetYaw = -Math.PI * 0.94;
    this.targetPitch = -0.02;
    this.targetDistance = baseDist * 0.84;
    this.lastPortrait = this._isPortraitPhone();

    this.elapsed = 0;
    this.lastTs = 0;
    this.active = true;
    this.pausedByVisibility = false;
    this.rafId = 0;
    this.renderW = 0;
    this.renderH = 0;

    this.fpsFrames = 0;
    this.fpsWindowStart = performance.now();
    this.currentFps = 0;

    this.dragging = new Map();
    this.lastPinchDist = 0;
    this.pointerDownMeta = null;
    this._starTapCount = 0;
    this._starTapLastMs = 0;
    this._lastTrailMs = 0;

    this._tmpVec = new THREE.Vector3();
    this._baseVec = new THREE.Vector3(0, 0.55, 0);
    this._crownVec = new THREE.Vector3(0, 9.93, 0);
    this._heartCenterVec = new THREE.Vector3(0, 5.25, 0);
    this._raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._hitPlane = new THREE.Plane();
    this._hitPoint = new THREE.Vector3();
    this._camDir = new THREE.Vector3();

    this._initRenderer();
    this._initScene();
    this._initPostprocessing();
    this._bindEvents();
    this.setQuality(this.quality);
    this._resize();
    this._startLoop();
  }

  _isPortraitPhone() {
    return this.mobile && this.canvas.clientHeight > this.canvas.clientWidth * 1.1;
  }

  _defaultDistance() {
    return this._isPortraitPhone() ? 22.0 : 23.0;
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.autoClear = false;
    const gl = this.renderer.getContext();
    this.starPointLimit = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1];
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.photoScene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(47, 1, 0.1, 180);

    this.treeParticles = new TreeParticles(this.targetTheme);
    this.ribbonMesh = new RibbonMesh(this.targetTheme);
    this.sparkBurst = new SparkBurst();
    this.disneyArc = new DisneyArc();
    this.twinHelix = new TwinHelixComets();
    // 3 颗常驻背景流星 + 7 颗休眠彩蛋流星雨（未触发时零开销）
    this.shootingStars = [
      ...[1.5, 4, 6.5].map((delay) => new ShootingStar(delay, true)),
      ...Array.from({ length: 7 }, () => new ShootingStar(Infinity, false)),
    ];
    this.photoWall = new PhotoWall(this.renderer, this.mobile);
    this.photoWall.setThemeAccent(this.targetTheme.accent);
    this.photoFireworks = new PhotoFireworks((playing, failed, completion) => {
      if (completion) {
        // 照片烟花期间树体已隐藏，结束时从散开星尘柔和渐显，避免单帧爆闪
        if (completion.hadPhotos) {
          this.scatterFactor = 1;
          this._scatterVel = 0;
          this.treeVisibility = 0.005;
        }
        this.setMode('SCATTER');
      } else if (!playing && this.fireworkCountdown) {
        this.cancelCountdown();
      }
      this.onPhotoFireworksChange(playing, failed, completion);
    }, undefined, this.playFireworksWithoutPhotos, this.onFireworkSound);

    this.scene.add(this.treeParticles.group);
    this.scene.add(this.ribbonMesh.mesh);
    this.scene.add(this.sparkBurst.points);
    this.scene.add(this.disneyArc.group);
    this.scene.add(this.twinHelix.points);
    this.scene.add(...this.shootingStars.map((star) => star.mesh));
    this.photoScene.add(this.treeParticles.starDepthPoints);
    this.photoScene.add(this.photoWall.group);
  }

  _initPostprocessing() {
    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.extractMat = new THREE.ShaderMaterial({
      uniforms: {
        u_scene: { value: null },
        u_threshold: { value: 0.50 },
      },
      vertexShader: QUAD_VS,
      fragmentShader: EXTRACT_FS,
      depthTest: false,
      depthWrite: false,
    });

    this.blurMat = new THREE.ShaderMaterial({
      uniforms: {
        u_tex: { value: null },
        u_step: { value: new THREE.Vector2(0.002, 0) },
      },
      vertexShader: QUAD_VS,
      fragmentShader: BLUR_FS,
      depthTest: false,
      depthWrite: false,
    });

    this.compositeMat = new THREE.ShaderMaterial({
      uniforms: {
        u_scene: { value: null },
        u_bloom: { value: null },
        u_bloomStrength: { value: 0.52 },
        u_exposure: { value: 0.96 },
        u_aspect: { value: 1.0 },
        u_skyBase: { value: new THREE.Vector3(...this.targetTheme.skyBase) },
        u_skyGlow: { value: new THREE.Vector3(...this.targetTheme.skyGlow) },
        u_floorHaze: { value: new THREE.Vector3(...this.targetTheme.floorHaze) },
        u_auroraA: { value: new THREE.Vector3(...(this.targetTheme.auroraA || [0.05, 0.03, 0.04])) },
        u_auroraB: { value: new THREE.Vector3(...(this.targetTheme.auroraB || [0.025, 0.045, 0.06])) },
        u_auroraReveal: { value: 0.26 },
        u_time: { value: 0 },
      },
      vertexShader: QUAD_VS,
      fragmentShader: COMPOSITE_FS,
      depthTest: false,
      depthWrite: false,
    });

    this.quadMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.compositeMat);
    this.quadMesh.frustumCulled = false;
    this.postScene.add(this.quadMesh);

    this.mainTarget = null;
    this.bloomA = null;
    this.bloomB = null;
    this.bloomReady = false;
  }

  _makeRenderTarget(w, h, useHalf) {
    return new THREE.WebGLRenderTarget(w, h, {
      type: useHalf ? THREE.HalfFloatType : THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      stencilBuffer: false,
    });
  }

  _rebuildTargets(w, h) {
    this.mainTarget?.dispose();
    this.bloomA?.dispose();
    this.bloomB?.dispose();

    const gl = this.renderer.getContext();
    const supportsHalf =
      this.renderer.capabilities.isWebGL2 &&
      Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));

    this.mainTarget = this._makeRenderTarget(w, h, supportsHalf);
    this.bloomA = this._makeRenderTarget(Math.max(1, w >> 2), Math.max(1, h >> 2), supportsHalf);
    this.bloomB = this._makeRenderTarget(Math.max(1, w >> 2), Math.max(1, h >> 2), supportsHalf);
    this.bloomReady = true;
  }

  setQuality(qualityId) {
    const preset = QUALITY_PRESETS[qualityId] || QUALITY_PRESETS.medium;
    this.quality = preset.id;
    this.adaptiveScale = 1.0;
    this._lowFpsStreak = 0;
    const scale = this.mobile ? preset.scaleMobile : preset.scaleDesktop;
    this.treeParticles.rebuild(scale, preset.sizeBoost);
    this._resize();
  }

  setTheme(themeId) {
    if (!THEMES[themeId] || this.themeId === themeId) return;
    this.themeId = themeId;
    this.targetTheme = THEMES[themeId];
    this._themeConverged = false;
    this.photoWall.setThemeAccent(this.targetTheme.accent);
  }

  setMode(mode) {
    this.photoFireworks.stop();
    this.cancelCountdown();
    const prevMode = this.mode;
    if (mode !== 'FOCUS') {
      this.focusedPhotoId = null;
      this.mode = mode === 'SCATTER' ? 'SCATTER' : mode === 'HEART' ? 'HEART' : 'TREE';
      this.modeBeforeFocus = this.mode;
      if (this.mode !== 'TREE' && this.introStarted && !this.introCompleted) {
        this.introProgress = 1;
        this.treeIntroProgress = 1;
        this.introCompleted = true;
        this.introArcPending = false;
        this.introGenesisDone = true;
        this.introSaluteDone = true;
        this.disneyArc?.cancel?.();
        this.twinHelix?.cancel?.();
        if (this.compositeMat?.uniforms?.u_auroraReveal) {
          this.compositeMat.uniforms.u_auroraReveal.value = 1;
        }
        if (!this.introUiRevealed) {
          this.introUiRevealed = true;
          this.onIntroReveal?.();
        }
      }

      if (this.mode === 'SCATTER' && prevMode === 'HEART' && this.heartFactor > 0.5) {
        // 心 -> 星云直连形变：锁定 heartFactor=1，避免中途绕回树形或五角星弹跳
        this._directHeartScatter = true;
        this.heartFactor = 1;
        this._heartVel = 0;
      } else if (this.mode === 'HEART' && prevMode === 'SCATTER' && this.scatterFactor > 0.90) {
        // 星云 -> 心直连形变：在完全散开态静默就位 heartFactor=1，随后直接从星云旋聚成心
        this._directHeartScatter = false;
        this.heartFactor = 1;
        this._heartVel = 0;
      } else if (this.mode !== 'SCATTER') {
        this._directHeartScatter = false;
      }

      if (this.mode === 'HEART' && prevMode !== 'HEART') {
        const turns = Math.round((this.yaw + Math.PI / 2) / (Math.PI * 2));
        this.targetYaw = turns * Math.PI * 2 - Math.PI / 2;
        this.targetPitch = 0.22;
        this._cameraGlide = 1.65;
      } else if (prevMode === 'HEART' && this.mode !== 'HEART') {
        this.targetPitch = 0.34;
        this._cameraGlide = 1.35;
      } else if (prevMode !== this.mode) {
        this._cameraGlide = 1.15;
      }
    } else {
      this.mode = 'FOCUS';
    }
    this.onFocusChange(this.focusedPhotoId);
  }

  startCountdown() {
    if (this.mode !== 'TREE') return;
    this.treeParticles.prepareCountdown();
    this.countdownElapsed = 0;
    this.countdownReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  prewarmPhotoFireworks() {
    // 仅错峰预解码前 6 张（覆盖前两波次），其余波次随烟花放映流式解码，省电省内存
    const photos = this.photoWall.items.map((item) => item.dataUrl).filter(Boolean).slice(0, 6);
    if (photos.length) {
      this.photoFireworks.prewarm?.(photos, this.mobile);
    }
  }

  startPhotoFireworks({ escalating = true } = {}) {
    const photos = this.photoWall.items.map((item) => item.dataUrl).filter(Boolean);
    this.setMode('TREE');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const useEscalating = escalating && (!this.mobile || photos.length >= 10);
    const args = useEscalating
      ? [photos, reducedMotion, this.mobile, { escalating: true }]
      : [photos, reducedMotion, this.mobile];
    this.fireworkCountdown = this.photoFireworks.start(...args);
    return this.fireworkCountdown;
  }

  morphFromScatterToHeart() {
    this.scatterFactor = 1;
    this.heartFactor = 1;
    this._scatterVel = 0;
    this._heartVel = 0;
    this._directHeartScatter = false;
    this.treeVisibility = 0.005;
    this.setMode('HEART');
  }

  cancelCountdown() {
    this.countdownElapsed = null;
    this.fireworkCountdown = false;
  }

  _advanceCountdown(dt, treeReady) {
    if (!this.fireworkCountdown) return;
    if (this.countdownElapsed === null) {
      if (treeReady) this.startCountdown();
      return;
    }
    this.countdownElapsed += dt;
    const end = this.photoFireworks.hasPhotos ? 3 : FIREWORK_COUNTDOWN_END;
    if (this.countdownElapsed >= end) this.cancelCountdown();
  }

  _updateTree(dt, pixelScale) {
    const phase = this.countdownElapsed ?? -1;
    const restore = this.fireworkCountdown ? THREE.MathUtils.smoothstep(phase, 3, FIREWORK_COUNTDOWN_END) : 0;
    let countdown = Math.min(3, phase);
    if (countdown >= 0 && this.countdownReducedMotion) {
      countdown = Math.min(3, Math.floor(countdown) + 0.75);
    }
    const ornamentScatter = Math.max(this.scatterFactor, this.heartFactor, clamp(countdown / 0.65, 0, 1) * (1 - restore));
    this.treeParticles.update(
      dt,
      this.elapsed,
      pixelScale,
      this.scatterFactor,
      this.treeIntroProgress,
      countdown,
      restore,
      this.heartFactor
    );
    this.ribbonMesh.update(this.elapsed, ornamentScatter, this.lerpState.ribbonColor, this.treeIntroProgress);
  }

  resolvePhotoAtNDC(ndcX, ndcY, padding = 0) {
    const starDepth = this.treeParticles.starBodyDepthAtNDC(
      this.camera,
      ndcX,
      ndcY,
      this.renderW,
      this.renderH,
      this.starPointLimit
    );
    return this.photoWall.pickAtScreenPoint(this.camera, ndcX, ndcY, this.canvas.clientHeight, padding, starDepth);
  }

  focusPhoto(photoId) {
    if (
      !photoId ||
      !this.photoWall.hasVisiblePhotos() ||
      !this.photoWall.items.some((item) => item.id === photoId)
    ) return false;
    this.photoFireworks.stop();
    if (this.mode !== 'FOCUS') {
      this.modeBeforeFocus = this.mode;
    }
    this.focusedPhotoId = photoId;
    this.mode = 'FOCUS';
    this.targetYaw = this.yaw;
    this.targetPitch = this.pitch;
    this.targetDistance = this.distance;
    this.onFocusChange(photoId);
    return true;
  }

  grabNearestPhoto(ndcX = 0, ndcY = 0) {
    if (!this.photoWall.hasVisiblePhotos()) return false;
    const id = this.photoWall.pickNearestToScreenPoint(this.camera, ndcX, ndcY, this.focusedPhotoId);
    if (!id) return false;
    return this.focusPhoto(id);
  }

  exitFocus(nextMode) {
    if (this.mode !== 'FOCUS' && !this.focusedPhotoId) return;
    const target = nextMode || this.modeBeforeFocus || 'TREE';
    this.focusedPhotoId = null;
    this.mode = target === 'SCATTER' ? 'SCATTER' : target === 'HEART' ? 'HEART' : 'TREE';
    this.onFocusChange(null);
  }

  setAutoRotate(v) {
    this.autoRotate = Boolean(v);
  }

  resetView() {
    this.focusedPhotoId = null;
    this.targetYaw = -Math.PI / 2;
    this.targetPitch = 0.36;
    this.targetDistance = this._defaultDistance();
    this.setMode('TREE');
  }

  beginIntro({ withDisneyArc = true } = {}) {
    this.focusedPhotoId = null;
    this.treeVisibility = 1;
    this._scatterVel = 0;
    this._heartVel = 0;
    this._directHeartScatter = false;
    this._cameraGlide = 0;
    this.setMode('TREE');
    this.introStarted = true;
    this.introElapsed = 0;
    this.introProgress = 0;
    this.treeIntroProgress = 0;
    this.introGenesisDone = false;
    this.introSaluteDone = false;
    this.introArcPending = Boolean(withDisneyArc && this.disneyArc);
    this.introStarBurstDone = false;
    this.introUiRevealed = false;
    this.introCompleted = false;
    this.disneyArc?.cancel?.();
    this.twinHelix?.cancel?.();
    if (this.compositeMat?.uniforms?.u_auroraReveal) {
      this.compositeMat.uniforms.u_auroraReveal.value = 0.24;
    }
    const baseDist = this._defaultDistance();
    // 电影级低机位仰拍近景起势：幕布拉开时仰望深空片头，星环爆发后旋转抬升拉出全景
    this.yaw = -Math.PI * 0.94;
    this.pitch = -0.02;
    this.distance = baseDist * 0.84;
    this.targetYaw = -Math.PI * 0.94;
    this.targetPitch = -0.02;
    this.targetDistance = baseDist * 0.84;
    this._updateCamera();
    this.onIntroStart();
  }

  replayIntro() {
    this.beginIntro({ withDisneyArc: true });
  }

  triggerMeteorShower() {
    if (!this.shootingStars?.length) return;
    this.shootingStars.forEach((star, index) => {
      star.triggerNow(index * 0.22);
    });
    const anchor = this.mode === 'HEART' ? this._heartCenterVec : this._crownVec;
    this.sparkBurst.trigger(anchor, this.targetTheme.sparkColors);
    this.treeParticles.triggerPulse(anchor);
    this.onMeteorShower();
  }

  triggerGentleMeteors(count = 4) {
    if (!this.shootingStars?.length) return;
    const bonusStars = this.shootingStars.slice(3, 3 + Math.max(1, count));
    const list = bonusStars.length ? bonusStars : this.shootingStars.slice(0, count);
    list.forEach((star, index) => {
      star.triggerNow(0.25 + index * 0.42);
    });
    const anchor = this.mode === 'HEART' ? this._heartCenterVec : this._crownVec;
    this.sparkBurst.trigger(anchor, this.targetTheme.sparkColors);
    this.treeParticles.triggerPulse(anchor);
  }

  triggerSparkAtClient(clientX, clientY) {
    this._setPointerNDC(clientX, clientY);
    this.triggerSparkAtNDC(this._ndc.x, this._ndc.y);
  }

  _setPointerNDC(clientX, clientY) {
    const [x, y] = canvasPoint(this.canvas, clientX, clientY);
    this._ndc.x = (x / Math.max(1, this.canvas.clientWidth)) * 2 - 1;
    this._ndc.y = 1 - (y / Math.max(1, this.canvas.clientHeight)) * 2;
  }

  _projectNDCToScene(ndcX, ndcY) {
    this._ndc.set(clamp(ndcX, -0.95, 0.95), clamp(ndcY, -0.95, 0.95));
    this._raycaster.setFromCamera(this._ndc, this.camera);

    const centerY = this._isPortraitPhone() ? 5.15 : 4.35;
    this._tmpVec.set(0, centerY, 0);
    this.camera.getWorldDirection(this._camDir);
    this._hitPlane.setFromNormalAndCoplanarPoint(this._camDir.negate(), this._tmpVec);

    if (this._raycaster.ray.intersectPlane(this._hitPlane, this._hitPoint)) {
      this._hitPoint.x = clamp(this._hitPoint.x, -8, 8);
      this._hitPoint.y = clamp(this._hitPoint.y, 0.3, 10.6);
      this._hitPoint.z = clamp(this._hitPoint.z, -8, 8);
    } else {
      this._hitPoint.copy(this._tmpVec);
    }
    return this._hitPoint;
  }

  triggerSparkAtNDC(ndcX, ndcY) {
    const hit = this._projectNDCToScene(ndcX, ndcY);
    this.sparkBurst.trigger(hit, this.targetTheme.sparkColors);
    this.treeParticles.triggerPulse(hit);
    this.onSpark(hit);
  }

  _handleStarTap(nowMs) {
    if (nowMs - this._starTapLastMs > STAR_EASTER_WINDOW_MS) {
      this._starTapCount = 0;
    }
    this._starTapLastMs = nowMs;
    this._starTapCount += 1;

    const anchor = this.mode === 'HEART' ? this._heartCenterVec : this._crownVec;
    if (this._starTapCount >= 3) {
      this._starTapCount = 0;
      this.triggerMeteorShower();
      return true;
    }
    this.sparkBurst.trigger(anchor, this.targetTheme.sparkColors);
    this.treeParticles.triggerPulse(anchor);
    this.onSpark(anchor);
    return true;
  }

  _lerpTheme(dt) {
    if (this._themeConverged) return;
    const k = 1 - Math.exp(-dt * 5.2);
    const t = this.targetTheme;
    const tmp = this._tmpVec;
    let maxErrSq = 0;

    const stepVec = (vec, targetArr) => {
      tmp.set(targetArr[0], targetArr[1], targetArr[2]);
      vec.lerp(tmp, k);
      const errSq = vec.distanceToSquared(tmp);
      if (errSq > maxErrSq) maxErrSq = errSq;
    };

    for (let i = 0; i < 5; i++) {
      stepVec(this.lerpState.palette[i], t.palette[i]);
    }
    stepVec(this.lerpState.starBody, t.starBody);
    stepVec(this.lerpState.starCore, t.starCore);
    stepVec(this.lerpState.skyBase, t.skyBase);
    stepVec(this.lerpState.skyGlow, t.skyGlow);
    stepVec(this.lerpState.floorHaze, t.floorHaze);
    if (this.lerpState.auroraA && t.auroraA) stepVec(this.lerpState.auroraA, t.auroraA);
    if (this.lerpState.auroraB && t.auroraB) stepVec(this.lerpState.auroraB, t.auroraB);
    stepVec(this.lerpState.ribbonColor, t.ribbonColor);

    if (maxErrSq < 1e-6) {
      for (let i = 0; i < 5; i++) this.lerpState.palette[i].set(...t.palette[i]);
      this.lerpState.starBody.set(...t.starBody);
      this.lerpState.starCore.set(...t.starCore);
      this.lerpState.skyBase.set(...t.skyBase);
      this.lerpState.skyGlow.set(...t.skyGlow);
      this.lerpState.floorHaze.set(...t.floorHaze);
      if (this.lerpState.auroraA && t.auroraA) this.lerpState.auroraA.set(...t.auroraA);
      if (this.lerpState.auroraB && t.auroraB) this.lerpState.auroraB.set(...t.auroraB);
      this.lerpState.ribbonColor.set(...t.ribbonColor);
      this._themeConverged = true;
    }

    this.treeParticles.setLerpedTheme(
      this.lerpState.palette,
      this.lerpState.starBody,
      this.lerpState.starCore,
      this.lerpState.skyGlow
    );

    const cu = this.compositeMat.uniforms;
    cu.u_skyBase.value.copy(this.lerpState.skyBase);
    cu.u_skyGlow.value.copy(this.lerpState.skyGlow);
    cu.u_floorHaze.value.copy(this.lerpState.floorHaze);
    if (cu.u_auroraA && this.lerpState.auroraA) cu.u_auroraA.value.copy(this.lerpState.auroraA);
    if (cu.u_auroraB && this.lerpState.auroraB) cu.u_auroraB.value.copy(this.lerpState.auroraB);
  }

  _updateCamera(frameTree = true) {
    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);
    const cy = Math.cos(this.yaw);
    const sy = Math.sin(this.yaw);

    const targetY = this._isPortraitPhone() ? 5.15 : 4.25;
    const wide = frameTree && !this.mobile && window.innerWidth > 820
      ? clamp((this.camera.aspect - 1.1) / 0.45, 0, 1)
      : 0;
    const distance = this.distance / (1 + 0.12 * wide * (1 - this.scatterFactor));
    this.camera.position.set(
      distance * cp * cy,
      targetY + distance * sp,
      distance * cp * sy
    );
    this.camera.lookAt(0, targetY, 0);
  }

  _resize() {
    const cssW = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const cssH = Math.max(1, this.canvas.clientHeight || window.innerHeight);

    const preset = QUALITY_PRESETS[this.quality] || QUALITY_PRESETS.medium;
    const baseDpr = Math.min(window.devicePixelRatio || 1, this.mobile ? Math.min(1.2, preset.maxDpr) : preset.maxDpr);
    const dpr = baseDpr * this.adaptiveScale;
    const maxDim = Math.round((this.mobile ? 960 : preset.maxDim) * this.adaptiveScale);

    let w = Math.max(1, Math.round(cssW * dpr));
    let h = Math.max(1, Math.round(cssH * dpr));
    const capScale = Math.min(1, maxDim / Math.max(w, h));
    w = Math.max(1, Math.round(w * capScale));
    h = Math.max(1, Math.round(h * capScale));

    const portrait = this._isPortraitPhone();
    if (portrait !== this.lastPortrait) {
      this.lastPortrait = portrait;
      this.targetDistance = this._defaultDistance();
    }

    if (w === this.renderW && h === this.renderH) return;
    this.renderW = w;
    this.renderH = h;

    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this._rebuildTargets(w, h);

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.compositeMat.uniforms.u_aspect.value = w / h;
  }

  _renderFrame(drawPhotoFireworks = true) {
    const hasFade = typeof this.treeVisibility === 'number';
    const fade = drawPhotoFireworks && hasFade ? this.treeVisibility : 1;
    const hardHide = drawPhotoFireworks && this.photoFireworks.hasPhotos && !this.fireworkCountdown;
    const hideTree = hardHide && (!hasFade || fade <= 0.002);
    const effectiveFade = hideTree ? 0 : fade;
    this.treeParticles.setTreeVisible(!hideTree, effectiveFade);
    this.ribbonMesh.mesh.visible = !hideTree && effectiveFade > 0.002;
    if (this.ribbonMesh.uniforms?.u_treeFade) {
      this.ribbonMesh.uniforms.u_treeFade.value = effectiveFade;
    }

    // 1. 场景主渲染 -> mainTarget
    this.renderer.setRenderTarget(this.mainTarget);
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.clear(true, false, false);
    this.renderer.render(this.scene, this.camera);

    if (this.bloomReady) {
      // 2. 高亮提取 -> bloomA (1/4 分辨率)
      this.extractMat.uniforms.u_scene.value = this.mainTarget.texture;
      this.quadMesh.material = this.extractMat;
      this.renderer.setRenderTarget(this.bloomA);
      this.renderer.clear(true, false, false);
      this.renderer.render(this.postScene, this.postCamera);

      // 3. 水平 5-tap 高斯模糊 -> bloomB
      this.blurMat.uniforms.u_tex.value = this.bloomA.texture;
      this.blurMat.uniforms.u_step.value.set(1.0 / this.bloomA.width, 0);
      this.quadMesh.material = this.blurMat;
      this.renderer.setRenderTarget(this.bloomB);
      this.renderer.render(this.postScene, this.postCamera);

      // 4. 垂直 5-tap 高斯模糊 -> bloomA
      this.blurMat.uniforms.u_tex.value = this.bloomB.texture;
      this.blurMat.uniforms.u_step.value.set(0, 1.0 / this.bloomB.height);
      this.renderer.setRenderTarget(this.bloomA);
      this.renderer.render(this.postScene, this.postCamera);
    }

    // 5. 最终合成色调映射与宇宙薄雾 -> 屏幕
    this.compositeMat.uniforms.u_scene.value = this.mainTarget.texture;
    this.compositeMat.uniforms.u_bloom.value = this.bloomReady ? this.bloomA.texture : this.mainTarget.texture;
    this.quadMesh.material = this.compositeMat;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);

    // 6. 独立渲染 3D 照片挂件（绕过 Bloom 与色调映射，树/爱心形态下完全跳过零开销）
    if (!hideTree && this.photoWall.shouldRender()) {
      this.renderer.clearDepth();
      this.renderer.render(this.photoScene, this.camera);
    }
    if (drawPhotoFireworks && this.photoFireworks.scene.visible) {
      this.renderer.render(this.photoFireworks.scene, this.photoFireworks.camera);
    }
  }

  /** 零常驻性能损耗的一键截图辅助：同步绘制当前帧，确保立即导出无黑屏 */
  captureFrame() {
    this._renderFrame(true);
    return this.canvas;
  }

  _setVisibilityPaused(hidden) {
    this.pausedByVisibility = Boolean(hidden);
    if (this.pausedByVisibility) {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
      this.lastTs = 0;
      this.fpsFrames = 0;
      this._lowFpsStreak = 0;
      return;
    }
    if (this.active && !this.rafId) {
      this.lastTs = 0;
      this.fpsFrames = 0;
      this.fpsWindowStart = performance.now();
      this._startLoop();
    }
  }

  _bindEvents() {
    this._onResize = () => this._resize();
    window.addEventListener('resize', this._onResize);

    this._onVisibility = () => {
      this._setVisibilityPaused(document.hidden);
    };
    document.addEventListener('visibilitychange', this._onVisibility);

    this._onContextLost = (e) => {
      e.preventDefault();
      this.active = false;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
      this.onError('图形上下文丢失，请刷新页面重新加载星河。');
    };
    this.canvas.addEventListener('webglcontextlost', this._onContextLost);

    this._onPointerDown = (e) => {
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch (_) {}
      this.dragging.set(e.pointerId, [e.clientX, e.clientY]);
      if (this.dragging.size === 1) {
        this.pointerDownMeta = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
      } else {
        this.pointerDownMeta = null;
      }
      if (this.dragging.size === 2) {
        const pts = [...this.dragging.values()];
        this.lastPinchDist = Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]);
      }
    };

    this._onPointerMove = (e) => {
      if (!this.dragging.has(e.pointerId)) return;
      const prev = this.dragging.get(e.pointerId);
      const dx = e.clientX - prev[0];
      const dy = e.clientY - prev[1];
      this.dragging.set(e.pointerId, [e.clientX, e.clientY]);

      if (this.pointerDownMeta) {
        const distFromDown = Math.hypot(e.clientX - this.pointerDownMeta.x, e.clientY - this.pointerDownMeta.y);
        if (distFromDown > 7) this.pointerDownMeta.moved = true;
      }

      if (this.dragging.size === 1) {
        const yawDir = e.pointerType === 'touch' || this.mobile ? 1 : -1;
        const rotated = isLandscapeRotated();
        this.targetYaw += (rotated ? dy : dx) * 0.0065 * yawDir;
        this.targetPitch = clamp(this.targetPitch + (rotated ? -dx : dy) * 0.0048, -0.08, 1.12);

        if (this.introProgress >= 0.72 && this.mode !== 'FOCUS' && (dx * dx + dy * dy) > 4) {
          const nowMs = performance.now();
          if (nowMs - this._lastTrailMs >= 24) {
            this._lastTrailMs = nowMs;
            this._setPointerNDC(e.clientX, e.clientY);
            const hit = this._projectNDCToScene(this._ndc.x, this._ndc.y);
            this.sparkBurst.emitTrail(hit, this.targetTheme.sparkColors, this.mobile ? 3 : 4);
          }
        }
      } else if (this.dragging.size === 2) {
        const pts = [...this.dragging.values()];
        const d = Math.hypot(pts[0][0] - pts[1][0], pts[0][1] - pts[1][1]);
        if (this.lastPinchDist) {
          this.targetDistance = clamp(this.targetDistance + (this.lastPinchDist - d) * 0.045, 12, 36);
        }
        this.lastPinchDist = d;
      }
    };

    this._onPointerUp = (e) => {
      const meta = this.pointerDownMeta;
      const nowMs = performance.now();
      if (this.dragging.size === 1 && meta && !meta.moved && nowMs - meta.t < 320) {
        const tapConsumed = e.type === 'pointerup' && this.onCanvasTap(e.clientX, e.clientY) === true;
        let handled = tapConsumed;
        this._setPointerNDC(e.clientX, e.clientY);

        if (
          !handled &&
          this.photoWall.shouldRender() &&
          (this.mode === 'SCATTER' || this.mode === 'FOCUS') &&
          this.introProgress >= 0.72
        ) {
          const hitId = this.resolvePhotoAtNDC(this._ndc.x, this._ndc.y, this.mobile ? 10 : 5);
          if (this.mode === 'FOCUS') {
            if (hitId === this.focusedPhotoId && this.photoWall.hasBackNote(hitId)) {
              this.photoWall.togglePhotoFlip(hitId);
              this.onPhotoFlip(hitId);
            } else {
              this.exitFocus();
            }
            handled = true;
          } else if (hitId) {
            handled = this.focusPhoto(hitId);
          }
        } else if (!handled && (this.mode === 'TREE' || this.mode === 'HEART') && this.introProgress >= 0.92) {
          const starHit = this.treeParticles.starBodyDepthAtNDC(
            this.camera,
            this._ndc.x,
            this._ndc.y,
            this.renderW,
            this.renderH,
            this.starPointLimit,
            2.2
          );
          if (Number.isFinite(starHit)) {
            handled = this._handleStarTap(nowMs);
          }
        }

        if (!handled) {
          this.triggerSparkAtClient(e.clientX, e.clientY);
        }
      }
      this.dragging.delete(e.pointerId);
      if (this.dragging.size < 2) this.lastPinchDist = 0;
      if (this.dragging.size === 0) this.pointerDownMeta = null;
    };

    this._onWheel = (e) => {
      e.preventDefault();
      this.targetDistance = clamp(this.targetDistance + e.deltaY * 0.013, 12, 36);
    };

    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    this.canvas.addEventListener('pointermove', this._onPointerMove);
    this.canvas.addEventListener('pointerup', this._onPointerUp);
    this.canvas.addEventListener('pointercancel', this._onPointerUp);
    this.canvas.addEventListener('lostpointercapture', this._onPointerUp);
    this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
  }

  _updateAdaptiveGuard(now) {
    this.fpsFrames++;
    const fpsElapsed = now - this.fpsWindowStart;
    if (fpsElapsed < 500) return;
    this.currentFps = Math.round((this.fpsFrames * 1000) / fpsElapsed);
    this.fpsFrames = 0;
    this.fpsWindowStart = now;

    if (!this.introCompleted || this.adaptiveScale <= MIN_ADAPTIVE_SCALE) return;
    if (this.currentFps < LOW_FPS_THRESHOLD) {
      this._lowFpsStreak++;
      if (this._lowFpsStreak >= LOW_FPS_STREAK_LIMIT) {
        this._lowFpsStreak = 0;
        this.adaptiveScale = Math.max(MIN_ADAPTIVE_SCALE, Number((this.adaptiveScale - 0.14).toFixed(2)));
        this._resize();
      }
    } else if (this.currentFps >= 30) {
      this._lowFpsStreak = 0;
    }
  }

  _startLoop() {
    const tick = (now) => {
      if (!this.active || this.pausedByVisibility) {
        this.rafId = 0;
        return;
      }
      this.rafId = requestAnimationFrame(tick);

      const dt = this.lastTs ? Math.min((now - this.lastTs) / 1000, 0.08) : 0.016;
      this.lastTs = now;
      this.elapsed += dt;

      // 四重递进电影开场推进：
      // 0.00–1.45s 电影片头序幕 -> 1.45s 底座星环爆发 + 双螺旋彗星冲天 + 仰拍抬升拉远 + 极光骤亮
      // -> 2.85s 对称双迪士尼流星弧起飞 -> 3.12s 两侧迎宾垂柳火箭发射 -> 3.68s 四重同步点亮树顶星
      if (this.introStarted && this.introProgress < 1) {
        this.introElapsed += dt;
        const t = this.introElapsed;
        this.introProgress = Math.min(1, t / this.introDuration);

        if (t < 1.45) {
          this.treeIntroProgress = (t / 1.45) * 0.13;
        } else if (t < 3.68) {
          this.treeIntroProgress = 0.13 + ((t - 1.45) / 2.23) * 0.61;
        } else {
          this.treeIntroProgress = Math.min(1, 0.74 + ((t - 3.68) / 1.52) * 0.26);
        }

        const auroraP = clamp((t - 1.45) / 2.55, 0, 1);
        const auroraSmooth = auroraP * auroraP * (3 - 2 * auroraP);
        if (this.compositeMat?.uniforms?.u_auroraReveal) {
          this.compositeMat.uniforms.u_auroraReveal.value = 0.24 + 0.76 * auroraSmooth;
        }

        // 第二幕起势（1.45s）：字幕化雾 + 底座星环爆发 + 双螺旋星轨冲天 + 史诗仰拍拉升运镜
        if (!this.introGenesisDone && t >= 1.45) {
          this.introGenesisDone = true;
          const baseDist = this._defaultDistance();
          this.targetYaw = -Math.PI / 2;
          this.targetPitch = 0.36;
          this.targetDistance = baseDist;
          this.sparkBurst.trigger(this._baseVec, this.targetTheme.sparkColors);
          this.treeParticles.triggerPulse(this._baseVec);
          this.twinHelix?.trigger(this.targetTheme.sparkColors, 2.22);
          this.onIntroGenesis();
        }

        // 第三幕蓄力（2.85s）：左右对称香槟金 + 贝儿粉金双迪士尼流星弧起飞（0.83s 后于 3.68s 撞击树顶星）
        if (this.introArcPending && t >= 2.85) {
          this.introArcPending = false;
          this._updateCamera();
          this.disneyArc.trigger(this.camera, this.targetTheme.sparkColors, () => {
            this.introStarBurstDone = true;
            this.sparkBurst.trigger(this._crownVec, this.targetTheme.sparkColors);
            this.treeParticles.triggerPulse(this._crownVec);
            this.triggerGentleMeteors(5);
            this.onDisneyArcApex();
            if (!this.introUiRevealed) {
              this.introUiRevealed = true;
              this.onIntroReveal();
            }
          }, { dual: true });
        }

        // 两侧迎宾垂柳礼花提前 0.56s（3.12s）发射，于 3.68s 与双流星撞击树顶星分毫不差齐齐绽放
        if (!this.introSaluteDone && t >= 3.12) {
          this.introSaluteDone = true;
          this.onIntroSalute();
        }

        // 无流星弧时的兜底触发
        if (!this.introArcPending && !this.disneyArc?.active) {
          if (!this.introStarBurstDone && this.treeIntroProgress >= 0.74) {
            this.introStarBurstDone = true;
            this.sparkBurst.trigger(this._crownVec, this.targetTheme.sparkColors);
            this.treeParticles.triggerPulse(this._crownVec);
          }
          if (!this.introUiRevealed && this.treeIntroProgress >= 0.74) {
            this.introUiRevealed = true;
            this.onIntroReveal();
          }
        }
        if (this.introProgress >= 1 && !this.introCompleted) {
          this.treeIntroProgress = 1;
          this.introCompleted = true;
          if (this.compositeMat?.uniforms?.u_auroraReveal) {
            this.compositeMat.uniforms.u_auroraReveal.value = 1;
          }
          this.onIntroComplete();
        }
      }

      if (!this.dragging.size && this.autoRotate && this.mode !== 'FOCUS' && this.mode !== 'HEART') {
        const inPrelude = this.introStarted && !this.introGenesisDone && !this.introCompleted;
        const rotSpeed = inPrelude ? 0.022 : this.mode === 'SCATTER' ? 0.045 : 0.08;
        this.targetYaw += dt * rotSpeed;
      }

      if (this.dragging.size > 0) {
        this._cameraGlide = 0;
      } else if (this._cameraGlide > 0) {
        this._cameraGlide = Math.max(0, this._cameraGlide - dt);
      }

      const inEpicSweep = this.introStarted && this.introGenesisDone && !this.introCompleted;
      const camRate = this.dragging.size > 0
        ? 12.0
        : inEpicSweep
          ? 1.75
          : (this.introProgress < 0.9 || this._cameraGlide > 0)
            ? 2.9
            : 8.5;
      const camDamp = 1 - Math.exp(-dt * camRate);
      this.yaw += (this.targetYaw - this.yaw) * camDamp;
      this.pitch += (this.targetPitch - this.pitch) * camDamp;
      this.distance += (this.targetDistance - this.distance) * camDamp;

      const targetScatter =
        this.mode === 'SCATTER' || (this.mode === 'FOCUS' && this.modeBeforeFocus === 'SCATTER')
          ? 1.0
          : 0.0;
      const holdHeartForScatter = this._directHeartScatter && targetScatter > 0.5 && this.scatterFactor < 0.996;
      const targetHeart = this.mode === 'HEART' || holdHeartForScatter ? 1.0 : 0.0;
      [this.scatterFactor, this._scatterVel] = smoothDamp(this.scatterFactor, this._scatterVel, targetScatter, 4.2, dt);
      [this.heartFactor, this._heartVel] = smoothDamp(this.heartFactor, this._heartVel, targetHeart, 4.2, dt);
      if (this._directHeartScatter && this.scatterFactor >= 0.996) {
        this._directHeartScatter = false;
        this.heartFactor = 0;
        this._heartVel = 0;
      }

      const treeReady = this.introCompleted && this.scatterFactor < 0.03 && this.heartFactor < 0.03;
      this._advanceCountdown(dt, treeReady);
      const wantTreeHidden =
        this.photoFireworks.hasPhotos &&
        (!this.fireworkCountdown || (this.countdownElapsed !== null && this.countdownElapsed >= 2.52));
      if (wantTreeHidden) {
        this.treeVisibility = Math.max(0, this.treeVisibility - dt / 0.48);
      } else {
        this.treeVisibility = Math.min(1, this.treeVisibility + dt / 0.95);
      }
      const showReady = treeReady && !this.fireworkCountdown;
      this.photoFireworks.update(dt, showReady, this.renderW, this.renderH, this.targetTheme.accent);

      this._lerpTheme(dt);
      this._updateCamera();

      const pixelScale = (this.renderH * 0.5) / Math.tan((47 * Math.PI) / 360);
      this.compositeMat.uniforms.u_time.value = this.elapsed;
      this._updateTree(dt, pixelScale);
      this.sparkBurst.update(dt, pixelScale);
      this.twinHelix?.update(dt, this.elapsed, pixelScale);
      this.disneyArc.update(dt, pixelScale);
      for (const star of this.shootingStars) {
        star.update(dt, this.camera, this.introProgress, this.lerpState.ribbonColor);
      }
      this.photoWall.update(
        dt,
        this.elapsed,
        this.camera,
        this.mode,
        this.focusedPhotoId,
        this.scatterFactor,
        this.treeIntroProgress
      );
      this._renderFrame();
      if (!this._firstFrameRendered) {
        this._firstFrameRendered = true;
        this.onFirstFrame();
      }

      this._updateAdaptiveGuard(now);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  dispose() {
    this.active = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisibility);
    this.canvas.removeEventListener('webglcontextlost', this._onContextLost);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    this.canvas.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerup', this._onPointerUp);
    this.canvas.removeEventListener('pointercancel', this._onPointerUp);
    this.canvas.removeEventListener('lostpointercapture', this._onPointerUp);
    this.canvas.removeEventListener('wheel', this._onWheel);
    this.mainTarget?.dispose();
    this.bloomA?.dispose();
    this.bloomB?.dispose();
    this.extractMat.dispose();
    this.blurMat.dispose();
    this.compositeMat.dispose();
    this.quadMesh.geometry.dispose();
    this.treeParticles.dispose();
    this.ribbonMesh.dispose();
    this.sparkBurst.dispose();
    this.twinHelix?.dispose();
    this.disneyArc.dispose();
    for (const star of this.shootingStars) star.dispose();
    this.photoWall.dispose();
    this.photoFireworks.dispose();
    this.renderer.dispose();
  }
}
