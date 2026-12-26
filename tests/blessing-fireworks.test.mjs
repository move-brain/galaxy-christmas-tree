import assert from 'node:assert/strict';
import test from 'node:test';
import { BlessingFinale } from '../src/ui/BlessingFinale.js';
import { Controls } from '../src/ui/Controls.js';
import { GIFT_CONFIG } from '../src/config/gift.js';

test('the show without photos mixes single and consecutive bursts half a second apart', (t) => {
  t.mock.method(Math, 'random', () => 0.5);
  const noop = () => {};
  let frame;
  globalThis.requestAnimationFrame = (render) => { frame = render; return 1; };
  globalThis.cancelAnimationFrame = () => { frame = null; };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });

  for (const [width, height, count, minRadius] of [[390, 844, 8, 90], [1280, 720, 10, 155]]) {
    let now = 0;
    let radius = 0;
    const flashes = new Map();
    const ctx = {
      createRadialGradient: () => ({ addColorStop: noop }),
      measureText: () => ({ width: 30 }),
      getImageData: () => ({ data: [] }),
      setTransform: noop, clearRect: noop, fillRect: noop, fillText: noop, strokeText: noop,
      beginPath: noop, moveTo: noop, lineTo: noop, stroke: noop,
      drawImage(_sprite, left, top, diameter) {
        const x = Math.round(left + diameter / 2);
        const y = Math.round(top + diameter / 2);
        if (diameter >= 40 && !flashes.has(`${x},${y}`)) flashes.set(`${x},${y}`, { x, y, now });
        if (now === 1080 && this.strokeStyle === '#ffc877') {
          const first = flashes.values().next().value;
          radius = Math.max(radius, Math.hypot(x - first.x, y - first.y));
        }
      },
    };
    const canvas = { getContext: () => ctx, setAttribute: noop };
    globalThis.window = { innerWidth: width, innerHeight: height, matchMedia: () => ({ matches: false }) };
    globalThis.document = { createElement: () => canvas };
    const finale = new BlessingFinale(canvas, () => ({ accent: '#ffd082', textColor: '#fff7e2' }));
    const complete = t.mock.fn();
    Controls.prototype.playFireworksWithoutPhotos.call({ finale, blessing: {} }, complete);

    for (; frame && now <= 15000; now += 40) frame(now);

    const sideBursts = [...flashes.values()].filter((flash) => flash.x !== width / 2);
    assert.equal(sideBursts.length, count);
    assert.ok(radius > minRadius, `Burst radius ${radius} should exceed ${minRadius}`);
    for (let index = 1; index < sideBursts.length; index++) {
      const gap = sideBursts[index].now - sideBursts[index - 1].now;
      assert.ok(gap >= 460 && gap <= 540, `Unexpected gap of ${gap} ms`);
    }
    const sides = sideBursts.map(({ x }) => x < width / 2 ? 'L' : 'R').join('');
    for (const pattern of ['LL', 'RR', 'LRL', 'RLR']) {
      assert.ok(sides.includes(pattern), `Missing ${pattern} in ${sides}`);
    }
    assert.equal(complete.mock.callCount(), 1);
  }
});

function mockOpening(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const element = () => ({
    children: [],
    textContent: '',
    classList: { add: t.mock.fn(), remove() {}, toggle() {}, contains: () => true },
    appendChild(child) { this.children.push(child); },
    remove() {},
  });
  globalThis.document = { createElement: element };
  globalThis.requestAnimationFrame = () => {};
  t.after(() => {
    delete globalThis.document;
    delete globalThis.requestAnimationFrame;
  });

  return Object.assign(Object.create(Controls.prototype), {
    blessing: { to: '雪', lines: ['祝福', ''] },
    autoPlayOpeningFinale: true,
    introPoetry: element(),
    poetryToEl: element(),
    poetryLinesEl: element(),
    poetryRunId: 0,
    poetryTimers: [],
    experience: {
      mode: 'TREE', photoFireworks: { playing: false }, cancelCountdown() {},
      photoWall: { items: [] },
      startCountdown: t.mock.fn(), startPhotoFireworks: t.mock.fn(),
    },
    finale: { cancel() {}, play: t.mock.fn() },
    _preloadBlessingFonts: async () => true,
    _waitForBlessingFonts: async () => true,
  });
}

test('holds the blessing for comfortable reading then fades softly before starting fireworks', async (t) => {
  const controls = mockOpening(t);
  await controls.playIntroPoetry();

  // to='雪' at 80ms (+48ms), line pause +220ms -> '祝' at 348ms, '福' at 400ms
  const line = controls.poetryLinesEl.children[0];
  const startedFading = () => controls.introPoetry.classList.add.mock.calls
    .some((call) => call.arguments[0] === 'is-fading');
  t.mock.timers.tick(399);
  assert.equal(line.textContent, '祝');
  assert.equal(startedFading(), false);
  t.mock.timers.tick(1);
  assert.equal(line.textContent, '祝福');
  assert.equal(startedFading(), false);

  // Reading hold: 2600ms before fading begins
  t.mock.timers.tick(2599);
  assert.equal(startedFading(), false);
  t.mock.timers.tick(1);
  assert.equal(startedFading(), true);

  // Soft fade: 2000ms before BlessingFinale begins
  t.mock.timers.tick(1999);
  assert.equal(controls.finale.play.mock.callCount(), 0);
  t.mock.timers.tick(1);
  assert.equal(controls.finale.play.mock.callCount(), 1);
  const completeOpening = controls.finale.play.mock.calls[0].arguments[1];
  assert.equal(controls.experience.startPhotoFireworks.mock.callCount(), 0);
  completeOpening();
  assert.equal(controls.experience.startPhotoFireworks.mock.callCount(), 1);
  assert.equal(controls.experience.startCountdown.mock.callCount(), 0);
});

test('respects autoPlayOpeningFinale flag and still auto-plays when built-in photos exist', async (t) => {
  const controls = mockOpening(t);
  controls.blessing = GIFT_CONFIG.blessing;
  controls.autoPlayOpeningFinale = false;
  const playback = [];
  controls.onOpeningPlaybackChange = () => playback.push(controls.openingPlaying);
  await controls.playIntroPoetry();
  t.mock.timers.tick(10500);
  assert.ok(controls.poetryLinesEl.children[0].textContent.length > 0);
  t.mock.timers.tick(2000);
  assert.equal(controls.finale.play.mock.callCount(), 0);
  assert.deepEqual(playback, [true, false]);

  controls.experience.photoWall.items.push({ dataUrl: './photos/01.webp' });
  await controls.playIntroPoetry();
  t.mock.timers.tick(10500);
  t.mock.timers.tick(2000);
  assert.equal(controls.finale.play.mock.callCount(), 1);
});

test('cancelling the opening stops its playback and pending fireworks', async (t) => {
  const controls = mockOpening(t);
  const playback = [];
  controls.onOpeningPlaybackChange = () => playback.push(controls.openingPlaying);
  await controls.playIntroPoetry();
  controls.cancelIntroPoetry();
  t.mock.timers.tick(10500);
  t.mock.timers.tick(2000);
  assert.deepEqual(playback, [true, false]);
  assert.equal(controls.finale.play.mock.callCount(), 0);
});

test('5-act choreography transitions from photo fireworks into Act 4 Heart + meteors (6s) then Act 5 Nebula Ring + ambient fireworks', async (t) => {
  const controls = mockOpening(t);
  const modes = [];
  const toasts = [];
  let gentleMeteors = 0;
  let ambientCalls = 0;
  controls.experience.photoWall.items.push({ dataUrl: './photos/01.webp' });
  controls.experience.startPhotoFireworks = t.mock.fn(() => true);
  controls.experience.morphFromScatterToHeart = t.mock.fn(() => {
    controls.experience.mode = 'HEART';
    modes.push('HEART');
  });
  controls.experience.setMode = t.mock.fn((m) => {
    controls.experience.mode = m;
    modes.push(m);
  });
  controls.experience.triggerGentleMeteors = () => { gentleMeteors++; };
  controls._showToast = (msg) => { toasts.push(msg); };
  controls.finale.playAmbientBurst = t.mock.fn(() => { ambientCalls++; return true; });

  await controls.playIntroPoetry({ leadInMs: 1800 });
  // During the 1.8s Act 1 tree breath, letter has not started typing yet
  t.mock.timers.tick(1700);
  assert.equal(controls.poetryToEl.textContent, '');
  // Advance past Act 1 breath + Act 2 typing + reading hold, then the 2000ms soft fade
  t.mock.timers.tick(3500);
  t.mock.timers.tick(2000);
  assert.equal(controls.finale.play.mock.callCount(), 1);

  // Act 3: BlessingFinale finishes -> PhotoFireworks starts -> keeps openingPlaying true
  const completeFinale = controls.finale.play.mock.calls[0].arguments[1];
  completeFinale();
  assert.equal(controls.experience.startPhotoFireworks.mock.callCount(), 1);
  assert.equal(controls.openingPlaying, true);

  // Act 3 ends naturally -> Act 4 Heart + 4 gentle meteors + Heart toast
  controls.syncPhotoFireworksUI(false, false, { hadPhotos: true });
  assert.deepEqual(modes, ['HEART']);
  assert.equal(gentleMeteors, 1);
  assert.equal(controls.openingPlaying, true);
  assert.ok(toasts.some((msg) => msg.includes(GIFT_CONFIG.recipientName)));

  // Hold Heart for 6 seconds -> Act 5 blooms into SCATTER Nebula Ring + handoff toast + opens controls
  t.mock.timers.tick(5999);
  assert.deepEqual(modes, ['HEART']);
  t.mock.timers.tick(1);
  assert.deepEqual(modes, ['HEART', 'SCATTER']);
  assert.equal(controls.openingPlaying, false);
  assert.ok(toasts.some((msg) => msg.includes('放大')));

  // After Act 5, ambient distant fireworks fire organically in free exploration
  t.mock.timers.tick(26000);
  assert.equal(ambientCalls, 1);
});

test('interactive tap-to-launch fireworks and distant ambient bursts fire expected sound events cleanly', (t) => {
  const noop = () => {};
  let frame;
  globalThis.requestAnimationFrame = (render) => { frame = render; return 1; };
  globalThis.cancelAnimationFrame = () => { frame = null; };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });

  const ctx = {
    createRadialGradient: () => ({ addColorStop: noop }),
    measureText: () => ({ width: 30 }),
    getImageData: () => ({ data: [] }),
    setTransform: noop, clearRect: noop, fillRect: noop, fillText: noop, strokeText: noop,
    beginPath: noop, moveTo: noop, lineTo: noop, stroke: noop, drawImage: noop,
  };
  const canvas = { getContext: () => ctx, setAttribute: noop, hidden: true };
  globalThis.window = { innerWidth: 1280, innerHeight: 800, matchMedia: () => ({ matches: false }) };
  globalThis.document = { createElement: () => canvas };

  const soundEvents = [];
  const finale = new BlessingFinale(
    canvas,
    () => ({ accent: '#f3d5b5', textColor: '#faf0f4' }),
    (type, detail) => soundEvents.push({ type, ...detail })
  );

  assert.equal(finale.launchInteractive(0.3, 0.35), false);

  finale.play(GIFT_CONFIG.blessing, noop);
  frame(0);
  assert.equal(finale.launchInteractive(0.25, 0.32), true);
  // Ambient burst cannot interrupt an active main show
  assert.equal(finale.playAmbientBurst(noop), false);
  for (let now = 50; frame && now <= 8000; now += 50) frame(now);

  // 7 choreographed shells + 1 interactive shell = 8 launch & 8 burst events
  assert.equal(soundEvents.filter((e) => e.type === 'launch').length, 8);
  assert.equal(soundEvents.filter((e) => e.type === 'burst').length, 8);
  assert.equal(soundEvents.filter((e) => e.type === 'chime').length, 1);

  // Once idle, playAmbientBurst runs a whisper-quiet corner firework and auto-hides canvas
  const ambientDone = t.mock.fn();
  soundEvents.length = 0;
  assert.equal(finale.playAmbientBurst(ambientDone), true);
  assert.equal(finale.isAmbient, true);
  assert.equal(canvas.hidden, false);
  for (let now = 0; frame && now <= 6000; now += 50) frame(now);
  assert.equal(ambientDone.mock.callCount(), 1);
  assert.equal(finale.isAmbient, false);
  assert.equal(canvas.hidden, true);
  assert.ok(soundEvents.some((e) => e.type === 'burst' && e.ambient === true));

  // Welcome salute fires 2 symmetrical flanking willow bursts with stereo sound and auto-hides
  const saluteDone = t.mock.fn();
  soundEvents.length = 0;
  assert.equal(finale.playWelcomeSalute(saluteDone), true);
  assert.equal(canvas.hidden, false);
  for (let now = 0; frame && now <= 6000; now += 50) frame(now);
  assert.equal(saluteDone.mock.callCount(), 1);
  assert.equal(canvas.hidden, true);
  assert.equal(soundEvents.filter((e) => e.type === 'launch').length, 2);
  assert.equal(soundEvents.filter((e) => e.type === 'burst').length, 2);

  const name = GIFT_CONFIG.recipientName;
  assert.ok(name && name.length > 0);
  assert.ok(GIFT_CONFIG.curtain.title.includes(name));
  assert.ok(GIFT_CONFIG.prelude.line.includes(name));
  assert.ok(GIFT_CONFIG.greetingSub.includes(name));
  assert.ok(GIFT_CONFIG.blessing.fireworkText.includes(name));
});
