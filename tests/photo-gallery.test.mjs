import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { Experience, smoothDamp } from '../src/scene/Experience.js';
import { PhotoWall } from '../src/scene/PhotoWall.js';
import { SparkBurst } from '../src/scene/SparkBurst.js';
import { DisneyArc, TwinHelixComets } from '../src/scene/DisneyArc.js';
import { ShootingStar } from '../src/scene/ShootingStar.js';
import { PhotoFireworks, sampleFireworkImage } from '../src/scene/PhotoFireworks.js';
import { TreeParticles } from '../src/scene/TreeParticles.js';
import { THEMES } from '../src/config/themes.js';
import { GIFT_CONFIG, daysTogetherCount } from '../src/config/gift.js';
import { renderKeepsakePostcard } from '../src/ui/PostcardSnapshot.js';

function gallery() {
  const wall = new PhotoWall(null);
  const camera = new THREE.PerspectiveCamera(47, 16 / 9, 0.1, 100);
  camera.position.set(0, 4.25, 23);
  camera.lookAt(0, 4.25, 0);
  camera.updateMatrixWorld();
  wall.addPhoto({ id: 'left', dataUrl: '' });
  wall.addPhoto({ id: 'right', dataUrl: '' });
  return { wall, camera };
}

const gradient = { addColorStop() {} };
const ctx = new Proxy({}, {
  get(target, key) {
    if (key in target) return target[key];
    if (key === 'measureText') return (text) => ({ width: String(text || '').length * 24 });
    return key.startsWith('create') ? () => gradient : () => {};
  },
});
globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
globalThis.Image = class {};

test('a completed fireworks show scatters the scene while a cancelled or failed show keeps its mode', async (t) => {
  let finishPlain;
  const events = [];
  const experience = Object.assign(Object.create(Experience.prototype), {
    mode: 'TREE',
    scatterFactor: 0,
    targetTheme: THEMES.linabellRose,
    onPhotoFireworksChange(playing, failed) { events.push([playing, failed]); },
    playFireworksWithoutPhotos(complete) { finishPlain = complete; },
    onFocusChange() {},
  });
  experience._initScene();
  const show = experience.photoFireworks;
  t.after(() => {
    for (const resource of [
      show, experience.photoWall, experience.treeParticles, experience.ribbonMesh,
      experience.sparkBurst, experience.disneyArc, ...experience.shootingStars,
    ]) resource.dispose();
  });

  show.start([]);
  show.update(0.1, true, 390, 844);
  finishPlain();
  assert.equal(experience.mode, 'SCATTER');

  experience.setMode('TREE');
  show.start([]);
  show.update(0.1, true, 390, 844);
  show.stop();
  finishPlain();
  assert.equal(experience.mode, 'TREE');

  show.decode = async (photo) => {
    if (photo === 'bad') throw new Error('Unreadable photo');
    return sampleFireworkImage(new Uint8ClampedArray([180, 120, 90, 255]), 1, 1);
  };
  show.start(['valid', 'bad']);
  await new Promise((resolve) => setImmediate(resolve));
  show.update(5, true, 390, 844);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(experience.mode, 'SCATTER');
  assert.equal(experience.scatterFactor, 1);
  assert.deepEqual(events.at(-1), [false, false]);

  experience.setMode('TREE');
  show.start(['bad']);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(experience.mode, 'TREE');
  assert.deepEqual(events.at(-1), [false, true]);
});

test('the star masks photos behind its body and keeps photos in front selectable', () => {
  const { wall, camera } = gallery();
  const tree = new TreeParticles(Object.values(THEMES)[0]);
  camera.position.y = 5.1;
  camera.lookAt(0, 5.1, 0);
  camera.updateMatrixWorld();
  tree.update(0, 0, 360 / Math.tan(47 * Math.PI / 360), 1, 1);
  wall.anyOpacityVisible = true;
  wall.items.forEach((item, index) => {
    item.cardGroup.position.set(0, 5.1, index ? 2 : -2);
    item.cardGroup.scale.setScalar(1);
    item.cardGroup.visible = true;
    item.currentOpacity = 1;
  });
  const experience = Object.assign(Object.create(Experience.prototype), {
    photoWall: wall, treeParticles: tree, camera, canvas: { clientHeight: 720 },
    renderW: 1280, renderH: 720, starPointLimit: 224,
  });
  assert.equal(tree.starDepthPoints.material.colorWrite, false);
  assert.equal(tree.starDepthPoints.material.depthWrite, true);
  assert.equal(wall.items[0].photoMat.depthTest, true);
  assert.equal(experience.resolvePhotoAtNDC(0, 0), 'right');
  wall.items[1].cardGroup.visible = false;
  assert.equal(experience.resolvePhotoAtNDC(0, 0), null);
  assert.equal(tree.starBodyDepthAtNDC(camera, 0.15, 0, 1280, 720, 224), Infinity);
  tree.update(0, 0, 360 / Math.tan(47 * Math.PI / 360), 1, 0.3);
  assert.equal(experience.resolvePhotoAtNDC(0, 0), 'left');
  tree.dispose();
  wall.dispose();
});

test('the medallion back shows the same photo mirrored horizontally when no note is configured', () => {
  const { wall } = gallery();
  const { photoMesh, back } = wall.items[0];
  assert.equal(back.material, photoMesh.material);
  const frontUv = photoMesh.geometry.getAttribute('uv');
  const backUv = back.geometry.getAttribute('uv');
  for (let i = 0; i < frontUv.count; i++) {
    assert.ok(Math.abs(frontUv.getX(i) + backUv.getX(i) - 1) < 1e-7);
    assert.equal(frontUv.getY(i), backUv.getY(i));
  }
  wall.dispose();
});

test('a photo with a secret note builds a readable gold-foil backside and flips 180 degrees on tap', () => {
  const { wall, camera } = gallery();
  wall.addPhoto({
    id: 'memory-1',
    url: './photos/01.webp',
    date: '2024.12.25',
    note: '那天晚风很温柔，星光落在眼里',
  });
  const item = wall.items.find((p) => p.id === 'memory-1');
  assert.equal(wall.hasBackNote('memory-1'), true);
  assert.equal(wall.hasBackNote('left'), false);
  assert.notEqual(item.back.material, item.photoMesh.material);
  assert.equal(item.back.geometry, wall.sharedPhotoGeom);

  // Enter focus and settle face-forward
  for (let i = 0; i < 90; i++) {
    wall.update(1 / 60, 4 + i / 60, camera, 'FOCUS', 'memory-1', 1, 1);
  }
  assert.ok(Math.abs(Math.cos(item.coin.rotation.y) - 1) < 1e-6);

  // Toggle flip -> smoothly settles facing backside (cos(rotY) === -1)
  assert.equal(wall.togglePhotoFlip('memory-1'), true);
  assert.equal(wall.togglePhotoFlip('left'), false);
  for (let i = 0; i < 60; i++) {
    wall.update(1 / 60, 6 + i / 60, camera, 'FOCUS', 'memory-1', 1, 1);
  }
  assert.ok(Math.abs(Math.cos(item.coin.rotation.y) + 1) < 1e-6);
  wall.dispose();
});

test('the visible foreground circle owns overlaps and empty space does not snap to one', () => {
  const { wall, camera } = gallery();
  for (let i = 0; i < wall.items.length; i++) {
    const item = wall.items[i];
    item.cardGroup.position.set(0, 4.25, i * 2);
    item.cardGroup.scale.setScalar(1);
    item.cardGroup.visible = true;
    item.currentOpacity = 1;
  }
  wall.anyOpacityVisible = true;
  assert.equal(wall.pickAtScreenPoint(camera, 0, 0, 720, 5), 'right');
  assert.equal(wall.pickAtScreenPoint(camera, 0.09, 0, 720, 5), null);
  wall.items[1].cardGroup.visible = false;
  assert.equal(wall.pickAtScreenPoint(camera, 0, 0, 720), 'left');
  wall.dispose();
});

test('the selected medallion completes two turns and settles face-forward', () => {
  const { wall, camera } = gallery();
  const angles = [];
  for (let i = 0; i < 90; i++) {
    wall.update(1 / 60, 4 + i / 60, camera, 'FOCUS', 'left', 1, 1);
    angles.push(wall.items[0].coin.rotation.y);
  }
  assert.ok(angles.some((angle) => Math.cos(angle) < -0.99));
  assert.ok(Math.max(...angles) >= 3.9 * Math.PI);
  assert.ok(Math.abs(Math.cos(angles.at(-1)) - 1) < 1e-8);
  assert.equal(wall.items[1].coin.rotation.y, 0);
  wall.dispose();
});

test('a circular edge has a small tolerance but two nearby edges never snap', () => {
  const { wall, camera } = gallery();
  wall.anyOpacityVisible = true;
  wall.items.forEach((item, index) => {
    item.cardGroup.position.set(index ? 0.49 : -0.49, 4.25, 0);
    item.cardGroup.scale.setScalar(1);
    item.cardGroup.visible = true;
    item.currentOpacity = 1;
  });
  assert.equal(wall.pickAtScreenPoint(camera, 0, 0, 720, 5), null);
  wall.items[1].cardGroup.visible = false;
  assert.equal(wall.pickAtScreenPoint(camera, 0, 0, 720), null);
  assert.equal(wall.pickAtScreenPoint(camera, 0, 0, 720, 5), 'left');
  wall.dispose();
});

test('portrait gallery fits the orbit and separates visible photo centers', () => {
  const { wall, camera } = gallery();
  camera.aspect = 390 / 844;
  camera.updateProjectionMatrix();
  for (let i = 0; i < 10; i++) wall.addPhoto({ id: 'photo-' + i, dataUrl: '' });
  for (let i = 0; i < 80; i++) wall.update(1 / 60, 5 + i / 60, camera, 'SCATTER', null, 1, 1);
  for (const item of wall.items) {
    const point = item.cardGroup.position.clone().project(camera);
    assert.ok(Math.abs(point.x) < 1 && Math.abs(point.y) < 1);
    assert.equal(wall.pickAtScreenPoint(camera, point.x, point.y, 844, 5), item.id);
  }
  wall.dispose();
});

test('PhotoWall early-exits in TREE and HEART modes while hidden without running layout work', () => {
  const { wall, camera } = gallery();
  wall.anyOpacityVisible = false;
  wall.group.visible = true;
  let spaced = 0;
  wall._spaceCards = () => spaced++;
  wall.update(1 / 60, 5, camera, 'TREE', null, 0, 1);
  wall.update(1 / 60, 5, camera, 'HEART', null, 0, 1);
  assert.equal(wall.group.visible, false);
  assert.equal(spaced, 0);
  wall.dispose();
});

test('TreeParticles generates finite 3D heart coordinates and syncs u_heart uniform', () => {
  const tree = new TreeParticles(THEMES.linabellRose);
  tree.rebuild(0.05, 1.14);
  const pos = tree.geometry.getAttribute('position');
  const heart = tree.geometry.getAttribute('aHeartPos');
  assert.equal(heart.count, pos.count);
  for (let i = 0; i < heart.array.length; i++) {
    assert.ok(Number.isFinite(heart.array[i]));
  }
  tree.update(0.016, 1.0, 500, 0, 1, -1, 0, 0.85);
  assert.equal(tree.uniforms.u_heart.value, 0.85);
  assert.equal(tree.starUniforms.u_heart.value, 0.85);
  tree.dispose();
});

test('DisneyArc fires apex once along its sweep and hides itself cleanly after fading out', () => {
  const arc = new DisneyArc();
  const camera = new THREE.PerspectiveCamera(47, 16 / 9, 0.1, 100);
  camera.position.set(0, 4.25, -23);
  camera.lookAt(0, 4.25, 0);
  camera.updateMatrixWorld();

  let apexCount = 0;
  arc.trigger(camera, THEMES.linabellRose.sparkColors, () => apexCount++, { dual: true });
  assert.equal(arc.active, true);
  assert.equal(arc.group.visible, true);
  assert.equal(arc.ribbonMesh2.visible, true);
  const apexPt = arc._evalArc(0.5, new THREE.Vector3());
  const apexPt2 = arc._evalArcSecondary(0.5, new THREE.Vector3());
  assert.ok(apexPt.y >= 10.0 && apexPt.y <= 10.6, `Expected apex near star crown, got y=${apexPt.y}`);
  assert.ok(apexPt2.y >= 10.0 && apexPt2.y <= 10.6, `Expected secondary apex near star crown, got y=${apexPt2.y}`);

  for (let i = 0; i < 240 && arc.active; i++) {
    arc.update(0.02, 500);
  }
  assert.equal(apexCount, 1);
  assert.equal(arc.active, false);
  assert.equal(arc.group.visible, false);

  arc.trigger(camera, THEMES.linabellRose.sparkColors, () => apexCount++);
  arc.cancel();
  assert.equal(arc.active, false);
  assert.equal(arc.group.visible, false);
  arc.dispose();
});

test('TwinHelixComets climbs along the tree silhouette and hides itself cleanly after fading out', () => {
  const helix = new TwinHelixComets();
  assert.equal(helix.active, false);
  assert.equal(helix.points.visible, false);
  helix.trigger(THEMES.linabellRose.sparkColors, 1.0);
  assert.equal(helix.active, true);
  assert.equal(helix.points.visible, true);
  helix.update(0.25, 0.25, 500);
  const yEarly = helix.positions[1];
  helix.update(0.50, 0.75, 500);
  const yLate = helix.positions[1];
  assert.ok(yLate > yEarly + 3, `Expected twin comets to climb steeply (${yEarly} -> ${yLate})`);
  for (let i = 0; i < 160 && helix.active; i++) {
    helix.update(0.03, 1 + i * 0.03, 500);
  }
  assert.equal(helix.active, false);
  assert.equal(helix.points.visible, false);
  helix.dispose();
});

test('dormant shower ShootingStar stays idle until triggered and 3 star taps unleash meteor shower', () => {
  const camera = new THREE.PerspectiveCamera(47, 16 / 9, 0.1, 100);
  camera.position.set(0, 5, 27);
  const dormant = new ShootingStar(Infinity, false);
  dormant.update(10, camera, 1);
  assert.equal(dormant.mesh.visible, false);
  dormant.triggerNow(0);
  dormant.update(0.1, camera, 1);
  assert.equal(dormant.mesh.visible, true);
  dormant.dispose();

  let showers = 0;
  let sparks = 0;
  const experience = Object.assign(Object.create(Experience.prototype), {
    mode: 'TREE',
    targetTheme: THEMES.linabellRose,
    _starTapCount: 0,
    _starTapLastMs: 0,
    _crownVec: new THREE.Vector3(0, 9.93, 0),
    _heartCenterVec: new THREE.Vector3(0, 5.25, 0),
    sparkBurst: { trigger() {} },
    treeParticles: { triggerPulse() {} },
    shootingStars: [new ShootingStar(Infinity, false)],
    onSpark() { sparks++; },
    onMeteorShower() { showers++; },
  });
  experience._handleStarTap(1000);
  experience._handleStarTap(1300);
  assert.equal(sparks, 2);
  assert.equal(showers, 0);
  experience._handleStarTap(1600);
  assert.equal(showers, 1);
  assert.equal(experience.shootingStars[0].pendingTrigger, true);
  experience.shootingStars[0].dispose();
});

test('daysTogetherCount calculates exact inclusive days from anniversary date', () => {
  assert.equal(daysTogetherCount('2024.12.25', new Date(2024, 11, 25)), 1);
  assert.equal(daysTogetherCount('2024.12.25', new Date(2025, 11, 25)), 366);
  assert.equal(daysTogetherCount('invalid'), null);
});

test('SparkBurst stays invisible while idle and deactivates once bursts and drag trails expire', () => {
  const burst = new SparkBurst();
  assert.equal(burst.hasActive, false);
  assert.equal(burst.points.visible, false);

  burst.trigger(new THREE.Vector3(0, 4, 0), THEMES.linabellRose.sparkColors);
  assert.equal(burst.hasActive, true);
  assert.equal(burst.points.visible, true);

  burst.update(0.2, 500);
  assert.equal(burst.hasActive, true);
  assert.equal(burst.points.visible, true);

  burst.update(2.5, 500);
  assert.equal(burst.hasActive, false);
  assert.equal(burst.points.visible, false);

  burst.emitTrail(new THREE.Vector3(1, 5, 0), THEMES.linabellRose.sparkColors, 4);
  assert.equal(burst.hasActive, true);
  assert.equal(burst.points.visible, true);
  burst.update(1.6, 500);
  assert.equal(burst.hasActive, false);
  assert.equal(burst.points.visible, false);
  burst.dispose();
});

test('Experience pauses RAF when hidden and converges theme lerps including aurora uniforms cleanly', (t) => {
  let nextRaf = 1;
  const cancelled = [];
  const started = [];
  globalThis.requestAnimationFrame = (fn) => { started.push(fn); return nextRaf++; };
  globalThis.cancelAnimationFrame = (id) => { cancelled.push(id); };
  t.after(() => {
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });

  const theme = THEMES.linabellRose;
  let themeUpdates = 0;
  const experience = Object.assign(Object.create(Experience.prototype), {
    active: true,
    pausedByVisibility: false,
    rafId: 7,
    lastTs: 100,
    fpsFrames: 10,
    _lowFpsStreak: 2,
    themeId: 'linabellRose',
    targetTheme: theme,
    _themeConverged: true,
    _tmpVec: new THREE.Vector3(),
    lerpState: {
      palette: theme.palette.map((c) => new THREE.Vector3(...c)),
      starBody: new THREE.Vector3(...theme.starBody),
      starCore: new THREE.Vector3(...theme.starCore),
      skyBase: new THREE.Vector3(...theme.skyBase),
      skyGlow: new THREE.Vector3(...theme.skyGlow),
      floorHaze: new THREE.Vector3(...theme.floorHaze),
      auroraA: new THREE.Vector3(...theme.auroraA),
      auroraB: new THREE.Vector3(...theme.auroraB),
      ribbonColor: new THREE.Vector3(...theme.ribbonColor),
    },
    treeParticles: { setLerpedTheme: () => themeUpdates++ },
    compositeMat: {
      uniforms: {
        u_skyBase: { value: new THREE.Vector3() },
        u_skyGlow: { value: new THREE.Vector3() },
        u_floorHaze: { value: new THREE.Vector3() },
        u_auroraA: { value: new THREE.Vector3() },
        u_auroraB: { value: new THREE.Vector3() },
      },
    },
    photoWall: { setThemeAccent() {} },
  });

  experience._setVisibilityPaused(true);
  assert.deepEqual(cancelled, [7]);
  assert.equal(experience.rafId, 0);
  experience._setVisibilityPaused(false);
  assert.equal(started.length, 1);

  experience._lerpTheme(1 / 60);
  assert.equal(themeUpdates, 0);

  experience.setTheme('stellalouMist');
  assert.equal(experience._themeConverged, false);
  for (let i = 0; i < 300 && !experience._themeConverged; i++) {
    experience._lerpTheme(1 / 60);
  }
  assert.equal(experience._themeConverged, true);
  assert.deepEqual(
    experience.compositeMat.uniforms.u_auroraA.value.toArray(),
    THEMES.stellalouMist.auroraA
  );
  assert.deepEqual(
    experience.compositeMat.uniforms.u_auroraB.value.toArray(),
    THEMES.stellalouMist.auroraB
  );
  const countAtConverge = themeUpdates;
  experience._lerpTheme(1 / 60);
  assert.equal(themeUpdates, countAtConverge);
});

test('GIFT_CONFIG bundles all 20 text-free couple photos with crop framing and keeps Act 2 love letter', () => {
  assert.equal(GIFT_CONFIG.photos.length, 20);
  const urls = new Set();
  for (const photo of GIFT_CONFIG.photos) {
    assert.match(photo.url, /^\.\/photos\/(0[1-9]|1[0-9]|20)\.webp$/);
    assert.equal(urls.has(photo.url), false, `Duplicate photo url: ${photo.url}`);
    urls.add(photo.url);
    assert.equal(Boolean(photo.note), false);
    assert.equal(Boolean(photo.date), false);
    assert.ok((photo.cropX ?? 0.5) >= 0 && (photo.cropX ?? 0.5) <= 1);
    assert.ok((photo.cropY ?? 0.5) >= 0 && (photo.cropY ?? 0.5) <= 1);
  }
  assert.ok(Array.isArray(GIFT_CONFIG.blessing?.lines) && GIFT_CONFIG.blessing.lines.length >= 6);
  const origDoc = globalThis.document;
  globalThis.document = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ctx,
      toDataURL: (type) => `data:${type};base64,MOCK`,
    }),
  };
  try {
    const url = renderKeepsakePostcard({
      sceneCanvas: { width: 1280, height: 800 },
      gift: GIFT_CONFIG,
    });
    assert.equal(url, 'data:image/png;base64,MOCK');
  } finally {
    globalThis.document = origDoc;
  }
});

test('PhotoWall arranges 20 photos into a 3-tier tilted Saturn galaxy and dims medallions cleanly in lightboxMode', () => {
  const wall = new PhotoWall(null, true);
  const camera = new THREE.PerspectiveCamera(47, 16 / 9, 0.1, 100);
  camera.position.set(0, 4.25, 23);
  camera.lookAt(0, 4.25, 0);
  camera.updateMatrixWorld();

  for (let i = 0; i < 20; i++) {
    wall.addPhoto({ id: `p-${i + 1}`, dataUrl: '' });
  }
  const radii = new Set(wall.items.map((it) => Math.round(Math.hypot(it.scatterBase.x, it.scatterBase.z) * 10) / 10));
  assert.deepEqual([...radii].sort((a, b) => a - b), [5.6, 7.6, 9.6]);
  for (const item of wall.items) {
    assert.ok(Number.isFinite(item.scatterBase.x) && Number.isFinite(item.scatterBase.y) && Number.isFinite(item.scatterBase.z));
    assert.equal(item.hasBackNote, false);
    assert.equal(item.backTex, null);
  }

  wall.lightboxMode = true;
  for (let i = 0; i < 60; i++) {
    wall.update(1 / 60, 4 + i / 60, camera, 'FOCUS', 'p-1', 1, 1);
  }
  // In lightboxMode, focused medallion dims softly in orbit instead of flying in front of camera
  assert.ok(wall.items[0].currentOpacity <= 0.22);
  assert.equal(wall.items[0].isFocused, false);
  wall.dispose();
});

test('smoothDamp starts gently with zero overshoot and direct Heart-Scatter transitions avoid tree ghosting', () => {
  let val = 0;
  let vel = 0;
  const firstStep = smoothDamp(val, vel, 1, 4.2, 1 / 60);
  // C1 smooth acceleration: first 16ms step is much softer than abrupt exponential lerp (1 - exp(-3.4/60) ≈ 0.055)
  assert.ok(firstStep[0] > 0 && firstStep[0] < 0.01);
  assert.ok(firstStep[1] > 0);
  for (let i = 0; i < 180; i++) {
    [val, vel] = smoothDamp(val, vel, 1, 4.2, 1 / 60);
    assert.ok(val >= 0 && val <= 1);
  }
  assert.equal(val, 1);
  assert.equal(vel, 0);

  // Direct HEART -> SCATTER latches heartFactor = 1 so particles never detour through TREE
  const exp = Object.assign(Object.create(Experience.prototype), {
    mode: 'HEART',
    modeBeforeFocus: 'HEART',
    focusedPhotoId: null,
    scatterFactor: 0,
    heartFactor: 1,
    _scatterVel: 0,
    _heartVel: 0,
    _directHeartScatter: false,
    _cameraGlide: 0,
    yaw: -Math.PI / 2,
    targetYaw: -Math.PI / 2,
    targetPitch: 0.22,
    photoFireworks: { stop() {} },
    cancelCountdown() {},
    onFocusChange() {},
  });
  exp.setMode('SCATTER');
  assert.equal(exp._directHeartScatter, true);
  assert.equal(exp.heartFactor, 1);
  assert.ok(exp._cameraGlide > 1);

  // Direct SCATTER -> HEART latches heartFactor = 1 at full scatter so embers swirl straight into Heart
  exp.scatterFactor = 1;
  exp.heartFactor = 0;
  exp._directHeartScatter = false;
  exp.setMode('HEART');
  assert.equal(exp.heartFactor, 1);
  assert.equal(exp._directHeartScatter, false);
  assert.ok(exp._cameraGlide > 1.2);

  // Smooth u_treeFade syncs both main particles and 5-pointed star without hard snap
  const tree = new TreeParticles(THEMES.linabellRose);
  tree.setTreeVisible(true, 0.42);
  assert.equal(tree.uniforms.u_treeVisible.value, true);
  assert.equal(tree.uniforms.u_treeFade.value, 0.42);
  assert.equal(tree.starUniforms.u_treeFade.value, 0.42);
  assert.equal(tree.starPoints.visible, true);
  tree.setTreeVisible(true, 0);
  assert.equal(tree.uniforms.u_treeVisible.value, false);
  assert.equal(tree.starPoints.visible, false);
  tree.dispose();
});

test('PhotoFireworks.prewarm decodes photos staggered in idle slices and cancels cleanly on dispose', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const decoded = [];
  const show = new PhotoFireworks(() => {}, async (url, isMobile) => {
    decoded.push([url, isMobile]);
    return sampleFireworkImage(new Uint8ClampedArray([200, 150, 120, 255]), 1, 1);
  });
  show.prewarm(['p1', 'p2', 'p3'], false);
  t.mock.timers.tick(599);
  assert.equal(decoded.length, 0);
  t.mock.timers.tick(1);
  assert.deepEqual(decoded, [['p1', false]]);
  t.mock.timers.tick(450);
  assert.deepEqual(decoded, [['p1', false], ['p2', false]]);
  show.dispose();
  t.mock.timers.tick(2000);
  assert.equal(decoded.length, 2);
});

