const BURST_SECONDS = 2.25;
const WILLOW_SECONDS = 2.85;
const CENTER_SECONDS = 3.15;
const TEXT_SECONDS = 4.0;
const CENTER_BURST_START = 2.36;
const LAUNCH_SECONDS = 0.56;
const GOLD = '#ffd082';
const IVORY = '#fff7e2';

const unit = (value) => Math.max(0, Math.min(1, value));
const easeOut = (value) => 1 - (1 - unit(value)) ** 3;
const easeOutQuart = (value) => 1 - (1 - unit(value)) ** 4;
const clean = (value, max) => Array.from((value || '').trim().replace(/\s+/g, ' ')).slice(0, max).join('');

function sparkSprite(color) {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 48;
  const ctx = sprite.getContext('2d');
  const glow = ctx.createRadialGradient(24, 24, 0, 24, 24, 24);
  glow.addColorStop(0, '#fff');
  glow.addColorStop(0.11, IVORY);
  glow.addColorStop(0.24, color);
  glow.addColorStop(0.46, color + '3d');
  glow.addColorStop(1, color + '00');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 48, 48);
  // 精致微弱十字星芒，让每颗高光火星都像碎钻闪烁
  ctx.fillStyle = IVORY + '99';
  ctx.fillRect(23.2, 13, 1.6, 22);
  ctx.fillRect(13, 23.2, 22, 1.6);
  return sprite;
}

/** 离屏缓存的夜空柔光漫射贴图（炸开瞬间温柔照亮周围深空） */
function washSprite(color) {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 128;
  const ctx = sprite.getContext('2d');
  const glow = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  glow.addColorStop(0, color + '3a');
  glow.addColorStop(0.32, color + '1e');
  glow.addColorStop(0.66, color + '09');
  glow.addColorStop(1, color + '00');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);
  return sprite;
}

/** 离屏缓存的极细香槟金冲击光环贴图（纯径向渐变实现零锯齿柔光环） */
function ringSprite(color) {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 128;
  const ctx = sprite.getContext('2d');
  const ring = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  ring.addColorStop(0, color + '00');
  ring.addColorStop(0.76, color + '00');
  ring.addColorStop(0.84, color + '55');
  ring.addColorStop(0.89, IVORY + 'aa');
  ring.addColorStop(0.94, color + '3a');
  ring.addColorStop(1, color + '00');
  ctx.fillStyle = ring;
  ctx.fillRect(0, 0, 128, 128);
  return sprite;
}

/** 离屏缓存的极淡暗丝绒衬底贴图（烟花粒子字浮现时柔和压暗树心强光，显著提升清晰度） */
function scrimSprite() {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 128;
  const ctx = sprite.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, 'rgba(8, 5, 14, 0.72)');
  grad.addColorStop(0.55, 'rgba(8, 5, 14, 0.36)');
  grad.addColorStop(1, 'rgba(8, 5, 14, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return sprite;
}

function paintSpark(ctx, sprite, x, y, radius) {
  ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
}

const textFont = (size) => '400 ' + size
  + 'px "Long Cang", "STKaiti", "Kaiti SC", "KaiTi", "Songti SC", "Noto Serif SC", Georgia, serif';

function wrapText(text, maxWidth, size, widthOf) {
  if (widthOf(text) <= maxWidth * 1.18) return [text];
  const chars = Array.from(text);
  let lines = [text];
  let best = Infinity;
  for (let i = 1; i < chars.length; i++) {
    const left = chars.slice(0, i).join('').trim();
    const right = chars.slice(i).join('').trim();
    if (!left || !right) continue;
    const penalty = /^[，、。！？；：,.!?;:]/.test(right)
      || (/[a-z0-9]$/i.test(chars[i - 1]) && /^[a-z0-9]/i.test(chars[i]));
    const score = Math.max(widthOf(left), widthOf(right)) + (penalty ? size * 1.35 : 0);
    if (score < best) {
      best = score;
      lines = [left, right];
    }
  }
  return lines;
}

// 先将文字绘制到小画布，再从字形内部采样火星的位置。
function sampleText(mask, ctx, lines, size, width) {
  const lineHeight = size * 1.18;
  const height = lineHeight * lines.length;
  mask.width = Math.ceil(width + 16);
  mask.height = Math.ceil(height + size * 0.36 + 16);
  ctx.font = textFont(size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // 只加厚用于采样的字形，让较细的笔锋也能留下火星。
  ctx.lineWidth = Math.max(0.65, size * 0.009);
  ctx.lineJoin = 'round';
  lines.forEach((line, i) => {
    const y = mask.height / 2 + (i - (lines.length - 1) / 2) * lineHeight;
    ctx.fillText(line, mask.width / 2, y);
    ctx.strokeText(line, mask.width / 2, y);
  });
  const pixels = ctx.getImageData(0, 0, mask.width, mask.height).data;
  const points = [];
  const step = Math.max(1, Math.sqrt(mask.width * mask.height / 36000));
  for (let y = 0; y < mask.height; y += step) {
    for (let x = 0; x < mask.width; x += step) {
      if (pixels[(Math.floor(y) * mask.width + Math.floor(x)) * 4 + 3] > 120) {
        points.push([
          x - mask.width / 2 + (Math.random() - 0.5) * step,
          y - mask.height / 2 + (Math.random() - 0.5) * step,
          Math.random(),
        ]);
      }
    }
  }
  return { points, height, width };
}

function layoutText(sender, message, width, height) {
  const mask = document.createElement('canvas');
  const ctx = mask.getContext('2d', { willReadFrequently: true });
  const widthOf = (text) => ctx.measureText(text).width;
  const preferred = Math.min(width * (width >= 820 ? 0.076 : 0.125), height * 0.132, 118);
  const maxWidth = width * 0.86;
  ctx.font = textFont(preferred);
  const groups = [sender, message].filter(Boolean).map((text) => wrapText(text, maxWidth, preferred, widthOf));
  const widest = Math.max(...groups.flat().map(widthOf));
  const rowCount = groups.reduce((sum, lines) => sum + lines.length, 0);
  const size = Math.min(preferred, preferred * maxWidth / widest, height * 0.65 / (1.18 * rowCount + 0.30));
  ctx.font = textFont(size);
  const widths = groups.map((lines) => Math.max(...lines.map(widthOf)));
  const labels = groups.map((lines, i) => sampleText(mask, ctx, lines, size, widths[i]));
  const gap = labels.length > 1 ? size * 0.30 : 0;
  const totalHeight = rowCount * size * 1.18 + gap;
  const centerY = height * 0.49;
  let top = centerY - totalHeight / 2;
  for (const label of labels) {
    label.y = top + label.height / 2;
    top += label.height + gap;
  }
  return labels;
}

/**
 * 构建多款迪士尼城堡级高定礼花弹型：
 * - willow: 流金锦冠垂柳（超长弧线滞空拖尾、大重力金色瀑布）
 * - double: 双层同心芯（外圈主题花球 + 反差香槟金内芯）
 * - heart:  夜空粉金心形礼花（饱满立体心形轮廓 + 内芯璀璨星屑）
 * - crackle: 碎钻闪光冠（尾端高频二次闪烁碎钻星尘）
 * - grand:  压轴三重花冠（漫天垂柳金雨 + 巨型双层星环 + 碎钻尾闪）
 */
function makeBurst(x, y, start, color, sprite, scale, outer = 104, options = {}) {
  const {
    type = 'double',
    innerColor = GOLD,
    innerSprite = sprite,
    wash = null,
    ring = null,
    glitterSprite = innerSprite,
  } = options;

  const duration = type === 'grand' ? CENTER_SECONDS : type === 'willow' ? WILLOW_SECONDS : BURST_SECONDS;
  const sparks = [];

  if (type === 'heart') {
    const rimCount = Math.max(48, Math.round(outer * 0.92));
    const coreCount = Math.round(outer * 0.42);
    for (let i = 0; i < rimCount; i++) {
      const t = (i / rimCount) * Math.PI * 2;
      const s = Math.sin(t);
      const hx = (16 * s * s * s) / 16;
      const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16;
      const seed = Math.random();
      const spread = 0.88 + seed * 0.16;
      sparks.push({
        vx: hx * spread * 0.96,
        vy: hy * spread * 0.96,
        life: 1.15 + seed * (duration - 1.25),
        size: 4.3 + seed * 3.1,
        seed,
        core: false,
        willow: false,
        strobe: seed > 0.58,
      });
    }
    for (let i = 0; i < coreCount; i++) {
      const angle = (i + Math.random()) * (2 * Math.PI / coreCount);
      const seed = Math.random();
      const speed = 0.16 + seed * 0.42;
      sparks.push({
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.90 + seed * 0.95,
        size: 2.7 + seed * 2.4,
        seed,
        core: true,
        willow: false,
        strobe: seed > 0.45,
      });
    }
  } else if (type === 'willow') {
    const strands = Math.max(52, Math.round(outer * 1.05));
    const inner = Math.round(outer * 0.36);
    for (let i = 0; i < strands; i++) {
      const angle = (i + Math.random() * 0.7) * (2 * Math.PI / strands);
      const seed = Math.random();
      const speed = 0.62 + seed * 0.46;
      sparks.push({
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * 0.92 - 0.08,
        life: 1.55 + seed * (duration - 1.65),
        size: 3.8 + seed * 3.0,
        seed,
        core: false,
        willow: true,
        strobe: seed > 0.50,
      });
    }
    for (let i = 0; i < inner; i++) {
      const angle = (i + Math.random()) * (2 * Math.PI / inner);
      const seed = Math.random();
      const speed = 0.22 + seed * 0.36;
      sparks.push({
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.95 + seed * 0.85,
        size: 2.6 + seed * 2.2,
        seed,
        core: true,
        willow: false,
        strobe: seed > 0.55,
      });
    }
  } else if (type === 'grand') {
    // 压轴巨型三重花冠：1. 外圈长拖尾流金垂柳瀑布 2. 主题色璀璨星环 3. 闪烁碎钻内芯
    const willowCount = Math.round(outer * 0.52);
    const ringCount = Math.round(outer * 0.48);
    const coreCount = Math.round(outer * 0.36);
    for (let i = 0; i < willowCount; i++) {
      const angle = (i + Math.random() * 0.6) * (2 * Math.PI / willowCount);
      const seed = Math.random();
      const speed = 0.72 + seed * 0.42;
      sparks.push({
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * 0.94 - 0.06,
        life: 1.95 + seed * (duration - 2.05),
        size: 4.1 + seed * 3.2,
        seed,
        core: true,
        willow: true,
        strobe: seed > 0.44,
      });
    }
    for (let i = 0; i < ringCount; i++) {
      const angle = (i + Math.random() * 0.5) * (2 * Math.PI / ringCount);
      const seed = Math.random();
      const speed = 0.78 + seed * 0.28;
      sparks.push({
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1.25 + seed * 0.95,
        size: 4.4 + seed * 3.4,
        seed,
        core: false,
        willow: false,
        strobe: seed > 0.52,
      });
    }
    for (let i = 0; i < coreCount; i++) {
      const angle = (i + Math.random()) * (2 * Math.PI / coreCount);
      const seed = Math.random();
      const speed = 0.24 + seed * 0.42;
      sparks.push({
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1.0 + seed * 0.95,
        size: 2.8 + seed * 2.5,
        seed,
        core: true,
        willow: false,
        strobe: true,
      });
    }
  } else {
    // double / crackle 双层同心芯与碎钻星冠
    const inner = Math.round(outer * 0.54);
    for (let i = 0; i < outer + inner; i++) {
      const core = i >= outer;
      const count = core ? inner : outer;
      const angle = ((i % outer) + Math.random()) * (2 * Math.PI / count);
      const seed = Math.random();
      const speed = core ? 0.27 + seed * 0.42 : 0.75 + seed * 0.35;
      sparks.push({
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: (core ? 0.92 : 1.05) + Math.random() * (duration - 1.15),
        size: core ? 2.7 + seed * 2.5 : 4.2 + seed * 3.5,
        seed,
        core,
        willow: false,
        strobe: type === 'crackle' ? seed > 0.36 : seed > 0.64,
      });
    }
  }

  return {
    x,
    y,
    start,
    duration,
    type,
    color,
    innerColor,
    sprite,
    innerSprite,
    glitterSprite,
    wash,
    ring,
    scale,
    sparks,
  };
}

function makeSideBursts(palette, compact, assets) {
  const sides = ['left', 'left', 'right', 'left', 'right', 'right', 'right', 'left', 'right', 'left'];
  const types = ['willow', 'double', 'heart', 'crackle', 'willow', 'heart', 'double', 'crackle', 'willow', 'double'];
  return sides.slice(0, compact ? 8 : sides.length).map((direction, index) => {
    const offset = (index * 29 % 53) / 53;
    const tier = (index * 19 % 47) / 47;
    const side = compact ? 0.24 + 0.10 * offset : 0.18 + 0.16 * offset;
    const x = direction === 'left' ? side : 1 - side;
    const y = 0.19 + 0.37 * tier;
    const start = 0.48 + 0.5 * index;
    const entry = palette[(index * 3 + Math.floor(index / 4)) % palette.length];
    const alt = palette[(index + 1) % palette.length];
    const radius = (compact ? 0.74 : 0.88) + 0.31 * tier;
    return makeBurst(x, y, start, entry.color, entry.sprite, radius, compact ? 44 : 66, {
      type: types[index % types.length],
      innerColor: alt.color,
      innerSprite: alt.sprite,
      glitterSprite: assets.gold.sprite,
      wash: entry.wash,
      ring: entry.ring,
    });
  });
}

const burstRadius = (burst, width, height) => Math.min(width * 0.47, height * 0.35, 345) * burst.scale;
const burstTravel = (radius, age, drag = 3.0) => (1 - Math.exp(-Math.max(0, age) * drag)) * radius;

/** 优雅弧线升空 + 金色彗尾火星 */
function drawLaunch(ctx, age, x, y, width, height, color, sprite, goldSprite, alphaScale = 1) {
  const progress = unit(1 + age / LAUNCH_SECONDS);
  const travel = easeOutQuart(progress);
  const rise = Math.min(height * 0.58, Math.max(260, height - y + 32));
  const curveSign = x < width * 0.5 ? -1 : 1;
  const pointAt = (p) => {
    const tr = easeOutQuart(p);
    const inv = 1 - tr;
    const px = x + curveSign * 26 * inv * inv + Math.sin(tr * Math.PI * 2.4) * 3.2 * inv;
    const py = y + inv * rise;
    return [px, py];
  };

  const [hx, hy] = pointAt(progress);
  const [tx, ty] = pointAt(Math.max(0, progress - 0.18));
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.65;
  ctx.globalAlpha = alphaScale * 0.85 * Math.min(1, progress * 2.2) * (1 - 0.25 * Math.max(0, progress - 0.85) / 0.15);
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.lineTo(hx, hy);
  ctx.stroke();

  // 升空彗头 + 一路飘散的碎金火星尾迹
  for (let i = 7; i >= 0; i--) {
    const sampleP = Math.max(0, progress - i * 0.026);
    const [sx, sy] = pointAt(sampleP);
    const wobble = i === 0 ? 0 : Math.sin(i * 4.7 + progress * 19) * (1.2 + i * 0.45);
    ctx.globalAlpha = alphaScale * (1 - i * 0.12) * Math.min(1, progress * 2.4);
    paintSpark(ctx, i < 2 ? sprite : goldSprite, sx + wobble, sy + i * 1.8, (i === 0 ? 8.2 : 6.2 - i * 0.55));
  }
}

function drawBurst(ctx, burst, time, width, height, radius = burstRadius(burst, width, height), alphaScale = 1) {
  const age = time - burst.start;
  if (age < -LAUNCH_SECONDS || age >= burst.duration) return;
  const x = burst.x * width;
  const y = burst.y * height;
  ctx.strokeStyle = burst.color;
  ctx.lineWidth = 1.35;
  if (age < 0) {
    drawLaunch(ctx, age, x, y, width, height, burst.color, burst.sprite, burst.glitterSprite || burst.sprite, alphaScale);
    return;
  }

  // 1. 爆心夜空柔雾天光漫射（照亮深空层次，中心与爆心完全对齐）
  if (burst.wash && age < 0.48) {
    const washAlpha = (1 - unit(age / 0.48)) ** 1.7;
    const washR = Math.min(radius * (0.95 + 0.55 * easeOut(age / 0.42)), 250);
    ctx.globalAlpha = alphaScale * washAlpha * (burst.type === 'grand' ? 0.92 : 0.72);
    paintSpark(ctx, burst.wash, x, y, washR);
  }

  // 2. 极细香槟金光学冲击光环（转瞬即逝的电影感绽放呼吸）
  if (burst.ring && age < 0.36) {
    const rp = easeOut(age / 0.36);
    const ringAlpha = (1 - unit(age / 0.36)) ** 1.45;
    const ringR = Math.max(24, radius * (0.20 + 0.58 * rp));
    ctx.globalAlpha = alphaScale * ringAlpha * (burst.type === 'grand' ? 0.68 : 0.48);
    paintSpark(ctx, burst.ring, x, y, ringR);
  }

  // 3. 初始高亮星核闪光
  const bloom = 1 - unit(age / 0.24);
  if (bloom > 0) {
    ctx.globalAlpha = alphaScale * bloom * 0.95;
    paintSpark(ctx, burst.sprite, x, y, 22 + 48 * (1 - bloom));
  }

  const baseTravel = burstTravel(radius, age, 3.05);
  const baseTail = burstTravel(radius, age - 0.12, 3.05);
  const willowTravel = burstTravel(radius * 1.12, age, 2.15);
  const willowTail = burstTravel(radius * 1.12, age - 0.22, 2.15);
  const baseFall = age * age * 44;
  const willowFall = age * age * 82;

  for (const spark of burst.sparks) {
    if (age >= spark.life) continue;
    const isWillow = spark.willow;
    const travel = isWillow ? willowTravel : baseTravel;
    const tail = isWillow ? willowTail : baseTail;
    const fall = isWillow ? willowFall : baseFall;
    const tailFall = isWillow ? Math.max(0, (age - 0.22) * (age - 0.22) * 82) : Math.max(0, fall - age * 9.5);

    const px = x + spark.vx * travel;
    const py = y + spark.vy * travel + fall;
    const tx = x + spark.vx * tail;
    const ty = y + spark.vy * tail + tailFall;

    const fadeWin = isWillow ? 0.82 : 0.56;
    const shimmer = 0.72 + 0.28 * Math.cos(spark.seed * 34 + age * (isWillow ? 18 : 25));
    const brightness = unit((spark.life - age) / fadeWin) * shimmer;

    const lineColor = spark.core ? (isWillow ? GOLD : burst.innerColor) : burst.color;
    const sparkImg = spark.core ? (isWillow ? burst.glitterSprite : burst.innerSprite) : burst.sprite;

    ctx.strokeStyle = lineColor;
    ctx.lineWidth = isWillow ? 1.55 : 1.35;
    ctx.globalAlpha = alphaScale * brightness * (isWillow ? 0.68 : 0.54);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(px, py);
    ctx.stroke();

    ctx.globalAlpha = alphaScale * brightness;
    paintSpark(ctx, sparkImg, px, py, spark.size * (isWillow ? 0.94 : 1));

    // 4. 尾端碎钻二次闪烁（与真实烟花延迟噼啪音效视觉呼应）
    if (spark.strobe && age > 0.34) {
      const flashGate = Math.sin(spark.seed * 91 + age * 44);
      if (flashGate > 0.32) {
        const glitterAlpha = brightness * (0.45 + 0.55 * flashGate);
        ctx.globalAlpha = alphaScale * glitterAlpha;
        paintSpark(
          ctx,
          burst.glitterSprite || sparkImg,
          px + spark.vx * 8 + Math.cos(spark.seed * 19 + age * 11) * 4,
          py + 7 + age * (isWillow ? 14 : 10),
          2.6 + flashGate * 1.4
        );
      }
    }
  }
  ctx.strokeStyle = burst.color;
}

/** 书法粒子文字浮现 + 从左至右的香槟金星芒扫光 */
function drawBlessing(ctx, labels, width, age, alpha, reduced, theme, sprite, goldSprite) {
  const release = reduced ? 0 : unit((age - TEXT_SECONDS + 1.05) / 1.05);
  const flash = reduced ? 0 : Math.exp(-age * 5);
  const expansion = 1 - 0.16 * flash;
  const centerY = (labels[0].y - labels[0].height / 2
    + labels.at(-1).y + labels.at(-1).height / 2) / 2;
  const maxHalfW = Math.max(120, ...labels.map((l) => (l.width || width * 0.4) * 0.55));
  const sweepX = -maxHalfW * 1.25 + (age / 2.2) * (maxHalfW * 2.5);

  ctx.fillStyle = theme.textColor;
  for (const label of labels) {
    for (const [x, y, seed] of label.points) {
      const angle = seed * Math.PI * 2;
      const px = width / 2 + x * expansion + Math.cos(angle) * release * 42;
      const py = centerY + (label.y + y - centerY) * expansion + (18 + Math.sin(angle) * 32) * release;
      const size = 0.94 + seed * 0.86;
      const twinkle = reduced ? 0.94 : 0.70 + 0.30 * Math.cos(age * 5.8 + seed * 31);
      const sweepDx = (x - sweepX) / 38;
      const sweepBoost = reduced ? 0 : Math.exp(-(sweepDx * sweepDx));
      ctx.globalAlpha = Math.min(1, alpha * twinkle * (1 + 0.28 * flash + 0.42 * sweepBoost));
      ctx.fillRect(px - size * 0.5, py - size * 0.5, size, size);
      if (seed > 0.91 || (sweepBoost > 0.55 && seed > 0.72)) {
        paintSpark(ctx, sweepBoost > 0.45 ? goldSprite : sprite, px, py, 3.9 + flash * 2.2 + sweepBoost * 2.6);
      }
    }
  }
}

function emitBurstSound(burst, elapsed, isCenter, onSound, ambient = false) {
  const age = elapsed - burst.start;
  if (age < -LAUNCH_SECONDS || age >= burst.duration) return;
  const pan = Math.max(-0.75, Math.min(0.75, (burst.x - 0.5) * 1.5));
  if (!burst.launched) {
    burst.launched = true;
    onSound('launch', ambient ? { pan, big: false, ambient: true } : { pan, big: isCenter });
  }
  if (age >= 0 && !burst.bursted) {
    burst.bursted = true;
    onSound('burst', ambient ? { pan, big: false, ambient: true } : { pan, big: isCenter });
  }
}

export class BlessingFinale {
  constructor(canvas, getTheme, onSound = () => {}) {
    this.canvas = canvas;
    this.getTheme = getTheme;
    this.onSound = onSound;
    this.frame = 0;
    this.isPlaying = false;
    this.isAmbient = false;
    this._interactiveBursts = [];
    this._interactiveCount = 0;
    this._ambientCount = 0;
    this._elapsed = 0;
    this._palette = null;
    this._assets = null;
    this._textScrim = null;
    this._reduced = false;
  }

  _ensurePaletteAssets() {
    if (this._palette && this._assets && this._textScrim) {
      return { palette: this._palette, assets: this._assets, textScrim: this._textScrim };
    }
    // 预构建并缓存所有高定低饱和礼花贴图（香槟金 / 贝儿樱花粉 / 冰晶蓝 / 星黛暮紫）
    const makeAsset = (lineColor, spriteColor) => ({
      color: lineColor,
      sprite: sparkSprite(spriteColor),
      wash: washSprite(spriteColor),
      ring: ringSprite(spriteColor),
    });
    const gold = makeAsset('#ffc877', '#ffd07a');
    const rose = makeAsset('#ffb7ce', '#ff9ec0');
    const blue = makeAsset('#b7e4ff', '#9ad8ff');
    const lilac = makeAsset('#dec6ff', '#cfaeff');
    this._palette = [gold, rose, blue, lilac];
    this._assets = { gold, rose, blue, lilac };
    this._textScrim = scrimSprite();
    return { palette: this._palette, assets: this._assets, textScrim: this._textScrim };
  }

  cancel() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.isPlaying = false;
    this.isAmbient = false;
    this._interactiveBursts = [];
    this.canvas.hidden = true;
  }

  /** 烟花秀进行中点哪炸哪：在指尖坐标发射一颗定制礼花弹并同步立体声音效 */
  launchInteractive(normX, normY) {
    if (!this.isPlaying || this._reduced || !this._palette?.length) return false;
    if (this._interactiveBursts.length >= 10) {
      this._interactiveBursts.shift();
    }
    const idx = this._interactiveCount++;
    const entry = this._palette[idx % this._palette.length];
    const alt = this._palette[(idx + 1) % this._palette.length];
    const types = ['heart', 'willow', 'double', 'crackle'];
    const shellType = types[idx % types.length];
    const burst = makeBurst(
      normX,
      normY,
      this._elapsed + 0.42,
      entry.color,
      entry.sprite,
      0.84 + (idx % 3) * 0.08,
      62,
      {
        type: shellType,
        innerColor: alt.color,
        innerSprite: alt.sprite,
        glitterSprite: this._assets.gold.sprite,
        wash: entry.wash,
        ring: entry.ring,
      }
    );
    this._interactiveBursts.push(burst);
    return true;
  }

  /** 自由探索期的远空偶发柔光氛围烟花（1–2 朵，角落绽放不抢戏，播完自动隐藏零开销） */
  playAmbientBurst(complete = () => {}) {
    if (this.isPlaying || this.isAmbient) return false;
    const reduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    if (reduced) return false;
    const ctx = this.canvas?.getContext?.('2d');
    if (!ctx) return false;

    const { palette, assets } = this._ensurePaletteAssets();
    const seed = this._ambientCount++;
    const pair = seed % 2 === 1;
    const leftFirst = seed % 4 < 2;
    const types = ['willow', 'heart', 'double', 'crackle'];

    const makeCornerBurst = (onLeft, delay, offsetIdx) => {
      const entry = palette[(seed + offsetIdx) % palette.length];
      const alt = palette[(seed + offsetIdx + 1) % palette.length];
      const x = onLeft ? 0.12 + Math.random() * 0.14 : 0.74 + Math.random() * 0.14;
      const y = 0.16 + Math.random() * 0.16;
      const scale = 0.48 + Math.random() * 0.12;
      return makeBurst(x, y, LAUNCH_SECONDS + delay, entry.color, entry.sprite, scale, 48, {
        type: types[(seed + offsetIdx) % types.length],
        innerColor: alt.color,
        innerSprite: alt.sprite,
        glitterSprite: assets.gold.sprite,
        wash: entry.wash,
        ring: entry.ring,
      });
    };

    const bursts = pair
      ? [makeCornerBurst(leftFirst, 0, 0), makeCornerBurst(!leftFirst, 0.68, 2)]
      : [makeCornerBurst(leftFirst, 0, 0)];
    const totalDuration = Math.max(...bursts.map((b) => b.start + b.duration)) + 0.12;

    this.canvas.hidden = false;
    this.isAmbient = true;
    let width = 0;
    let height = 0;
    let previous;
    let elapsed = 0;

    const render = (now) => {
      if (!this.isAmbient) return;
      if (previous !== undefined) elapsed += Math.min(0.12, (now - previous) / 1000);
      previous = now;
      if (elapsed >= totalDuration) {
        this.cancel();
        complete();
        return;
      }
      const w = this.canvas.clientWidth || window.innerWidth;
      const h = this.canvas.clientHeight || window.innerHeight;
      if (w !== width || h !== height) {
        width = w;
        height = h;
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        this.canvas.width = Math.round(w * dpr);
        this.canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';
      for (const burst of bursts) {
        emitBurstSound(burst, elapsed, false, this.onSound, true);
        drawBurst(ctx, burst, elapsed, width, height, burstRadius(burst, width, height), 0.64);
      }
      this.frame = requestAnimationFrame(render);
    };
    this.frame = requestAnimationFrame(render);
    return true;
  }

  /** 开场迪士尼双弧点星同步迎宾礼花：左右留白对称绽放 2 朵流金垂柳 + 樱花粉礼花，不挡树冠、播完零驻留 */
  playWelcomeSalute(complete = () => {}) {
    if (this.isPlaying) return false;
    if (this.isAmbient) this.cancel();
    const reduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    if (reduced) return false;
    const ctx = this.canvas?.getContext?.('2d');
    if (!ctx) return false;

    const { assets } = this._ensurePaletteAssets();
    const { gold, rose, blue } = assets;
    const initW = this.canvas.clientWidth || window.innerWidth || 1280;
    const compact = initW <= 820;
    const leftX = compact ? 0.18 : 0.16;
    const rightX = compact ? 0.82 : 0.84;
    const leftY = compact ? 0.21 : 0.25;
    const rightY = compact ? 0.23 : 0.24;
    const scale = compact ? 0.72 : 0.94;
    const outer = compact ? 64 : 88;

    // start = LAUNCH_SECONDS，使得火箭在触发后精确 0.56s 于树顶星撞击瞬间齐齐绽放
    const bursts = [
      makeBurst(leftX, leftY, LAUNCH_SECONDS, gold.color, gold.sprite, scale, outer, {
        type: 'willow',
        innerColor: rose.color,
        innerSprite: rose.sprite,
        glitterSprite: gold.sprite,
        wash: gold.wash,
        ring: gold.ring,
      }),
      makeBurst(rightX, rightY, LAUNCH_SECONDS + 0.04, rose.color, rose.sprite, scale * 0.98, outer, {
        type: 'willow',
        innerColor: blue.color,
        innerSprite: blue.sprite,
        glitterSprite: gold.sprite,
        wash: rose.wash,
        ring: rose.ring,
      }),
    ];
    const totalDuration = Math.max(...bursts.map((b) => b.start + b.duration)) + 0.12;

    this.canvas.hidden = false;
    this.isAmbient = true;
    let width = 0;
    let height = 0;
    let previous;
    let elapsed = 0;

    const render = (now) => {
      if (!this.isAmbient) return;
      if (previous !== undefined) elapsed += Math.min(0.12, (now - previous) / 1000);
      previous = now;
      if (elapsed >= totalDuration) {
        this.cancel();
        complete();
        return;
      }
      const w = this.canvas.clientWidth || window.innerWidth;
      const h = this.canvas.clientHeight || window.innerHeight;
      if (w !== width || h !== height) {
        width = w;
        height = h;
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        this.canvas.width = Math.round(w * dpr);
        this.canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';
      for (const burst of bursts) {
        emitBurstSound(burst, elapsed, false, this.onSound, false);
        drawBurst(ctx, burst, elapsed, width, height, burstRadius(burst, width, height), 0.92);
      }
      this.frame = requestAnimationFrame(render);
    };
    this.frame = requestAnimationFrame(render);
    return true;
  }

  play(blessing, complete, { standalone = false } = {}) {
    this.cancel();
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      complete();
      return;
    }
    const sender = clean(blessing.sender, 16);
    const message = clean(blessing.fireworkText, 24) || '圣诞快乐';
    this.canvas.setAttribute('aria-label', [sender, message].filter(Boolean).join(' · '));
    this.canvas.hidden = false;
    this.isPlaying = true;
    this._interactiveBursts = [];
    this._interactiveCount = 0;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this._reduced = reduced;

    const { palette, assets, textScrim } = this._ensurePaletteAssets();
    const { gold, rose, blue, lilac } = assets;

    const bursts = reduced ? [] : standalone ? makeSideBursts(
      palette,
      (this.canvas.clientWidth || window.innerWidth) <= 820,
      assets
    ) : [
      makeBurst(0.17, 0.25, 0.54, gold.color, gold.sprite, 1.06, 98, {
        type: 'willow', innerColor: rose.color, innerSprite: rose.sprite, glitterSprite: gold.sprite, wash: gold.wash, ring: gold.ring,
      }),
      makeBurst(0.80, 0.21, 0.72, blue.color, blue.sprite, 0.98, 96, {
        type: 'double', innerColor: gold.color, innerSprite: gold.sprite, glitterSprite: gold.sprite, wash: blue.wash, ring: blue.ring,
      }),
      makeBurst(0.30, 0.38, 0.94, rose.color, rose.sprite, 0.94, 92, {
        type: 'heart', innerColor: gold.color, innerSprite: gold.sprite, glitterSprite: gold.sprite, wash: rose.wash, ring: rose.ring,
      }),
      makeBurst(0.71, 0.42, 1.14, GOLD, gold.sprite, 1.08, 102, {
        type: 'crackle', innerColor: rose.color, innerSprite: rose.sprite, glitterSprite: gold.sprite, wash: gold.wash, ring: gold.ring,
      }),
      makeBurst(0.11, 0.49, 1.47, blue.color, blue.sprite, 0.78, 80, {
        type: 'willow', innerColor: gold.color, innerSprite: gold.sprite, glitterSprite: gold.sprite, wash: blue.wash, ring: blue.ring,
      }),
      makeBurst(0.88, 0.52, 1.67, lilac.color, lilac.sprite, 0.90, 88, {
        type: 'heart', innerColor: rose.color, innerSprite: rose.sprite, glitterSprite: gold.sprite, wash: lilac.wash, ring: lilac.ring,
      }),
    ];
    const centerBurst = reduced ? null : makeBurst(
      0.5,
      0.49,
      standalone ? bursts.at(-1).start + 0.95 : CENTER_BURST_START,
      GOLD,
      gold.sprite,
      1.04,
      276,
      {
        type: 'grand',
        innerColor: GOLD,
        innerSprite: gold.sprite,
        glitterSprite: gold.sprite,
        wash: rose.wash,
        ring: gold.ring,
      }
    );
    const textStart = centerBurst ? centerBurst.start + 0.30 : 0;
    let width = 0;
    let height = 0;
    let labels, previous, theme, letterSpark;
    let elapsed = 0;
    let textChimed = false;
    this._elapsed = 0;

    const render = (now) => {
      if (previous !== undefined) elapsed += Math.min(0.12, (now - previous) / 1000);
      previous = now;
      this._elapsed = elapsed;
      if (elapsed >= textStart + TEXT_SECONDS) {
        this.cancel();
        complete();
        return;
      }
      const w = this.canvas.clientWidth || window.innerWidth;
      const h = this.canvas.clientHeight || window.innerHeight;
      if (w !== width || h !== height) {
        width = w;
        height = h;
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        this.canvas.width = Math.round(w * dpr);
        this.canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        labels = layoutText(sender, message, w, h);
      }
      const selected = this.getTheme();
      if (selected !== theme) {
        theme = selected;
        letterSpark = sparkSprite(theme.accent);
        if (centerBurst) {
          centerBurst.color = theme.accent;
          centerBurst.sprite = letterSpark;
          centerBurst.wash = washSprite(theme.accent);
        }
      }
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, width, height);
      const age = elapsed - textStart;
      ctx.globalCompositeOperation = reduced ? 'source-over' : 'lighter';
      if (centerBurst) {
        for (const burst of bursts) {
          emitBurstSound(burst, elapsed, false, this.onSound);
          drawBurst(ctx, burst, elapsed, width, height);
        }
        const radius = Math.min(width * 0.48, height * 0.59, 470);
        emitBurstSound(centerBurst, elapsed, true, this.onSound);
        drawBurst(ctx, centerBurst, elapsed, width, height, radius);

        for (let i = this._interactiveBursts.length - 1; i >= 0; i--) {
          const userBurst = this._interactiveBursts[i];
          if (elapsed - userBurst.start >= userBurst.duration) {
            this._interactiveBursts.splice(i, 1);
            continue;
          }
          emitBurstSound(userBurst, elapsed, false, this.onSound);
          drawBurst(ctx, userBurst, elapsed, width, height);
        }
      }
      if (age >= 0) {
        if (!textChimed) {
          textChimed = true;
          this.onSound('chime');
        }
        const ignition = reduced ? 1 : 0.48 + 0.52 * unit(age / 0.22);
        const alpha = ignition * unit((TEXT_SECONDS - age) / 1.05);
        if (labels?.length) {
          const textCenterY = (labels[0].y - labels[0].height / 2
            + labels.at(-1).y + labels.at(-1).height / 2) / 2;
          const textSpanW = Math.max(width * 0.56, ...labels.map((l) => (l.width || 0) * 1.42));
          const textSpanH = Math.max(height * 0.34, (labels.at(-1).y - labels[0].y + labels[0].height + labels.at(-1).height) * 1.35);
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = alpha * 0.86;
          ctx.drawImage(textScrim, width / 2 - textSpanW / 2, textCenterY - textSpanH / 2, textSpanW, textSpanH);
          ctx.globalCompositeOperation = reduced ? 'source-over' : 'lighter';
        }
        drawBlessing(ctx, labels, width, age, alpha, reduced, theme, letterSpark, gold.sprite);
      }
      this.frame = requestAnimationFrame(render);
    };
    this.frame = requestAnimationFrame(render);
  }
}
