import * as THREE from 'three';
import { helixPoint } from './TreeParticles.js';

const TRAIL_PARTICLES = 420;
const ARC_DURATION = 1.66;
const HELIX_TRAIL_PARTICLES = 360;

const DUST_VS = /* glsl */ `
uniform float u_pixelScale;

attribute vec3 aColor;
attribute float aSize;
attribute float aLife;
attribute float aKind; // 0 = 飘落星尘, 1 = 彗头主星芒

out vec3 v_color;
out float v_life;
out float v_kind;

void main() {
  v_color = aColor;
  v_life = aLife;
  v_kind = aKind;
  if (aLife <= 0.001) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vec4 clip = projectionMatrix * mvPos;
  gl_Position = clip;
  float pulse = aKind > 0.5 ? 1.0 : (0.55 + 0.45 * sin(aLife * 12.0));
  float sz = aSize * u_pixelScale * pulse / max(clip.w, 0.1);
  gl_PointSize = clamp(sz, 1.5, aKind > 0.5 ? 132.0 : 38.0);
}
`;

const DUST_FS = /* glsl */ `
in vec3 v_color;
in float v_life;
in float v_kind;

out vec4 fragColor;

void main() {
  if (v_life <= 0.001) discard;
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float rr = dot(p, p);
  if (rr > 1.0) discard;

  vec2 q = vec2(p.x + p.y, p.y - p.x) * 0.70710678;
  float rays = exp(-abs(p.x) * (v_kind > 0.5 ? 13.0 : 21.0)) * exp(-abs(p.y) * 2.0)
             + exp(-abs(p.y) * (v_kind > 0.5 ? 13.0 : 21.0)) * exp(-abs(p.x) * 2.0);
  float diag = (exp(-abs(q.x) * (v_kind > 0.5 ? 18.0 : 26.0)) * exp(-abs(q.y) * 3.1)
             + exp(-abs(q.y) * (v_kind > 0.5 ? 18.0 : 26.0)) * exp(-abs(q.x) * 3.1)) * (v_kind > 0.5 ? 0.62 : 0.40);
  float core = exp(-rr * (v_kind > 0.5 ? 10.5 : 19.0));
  float halo = exp(-rr * 3.2) * (v_kind > 0.5 ? 0.42 : 0.12);
  float glow = core * 1.18 + (rays + diag) * (v_kind > 0.5 ? 0.58 : 0.25) + halo;
  float fade = v_kind > 0.5 ? v_life : pow(v_life, 0.85);
  fragColor = vec4(v_color * glow * fade, 1.0);
}
`;

const ARC_RIBBON_VS = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const ARC_RIBBON_FS = /* glsl */ `
uniform float u_head;
uniform float u_fade;
uniform vec3 u_color;
in vec2 vUv;
out vec4 fragColor;

void main() {
  float t = vUv.x;
  float distBehind = u_head - t;
  if (distBehind < 0.0 || distBehind > 0.48) discard;
  float along = 1.0 - distBehind / 0.48;
  float side = (vUv.y - 0.5) * 2.0;
  float width = mix(0.28, 1.0, pow(along, 0.7));
  float core = exp(-pow(side / max(width, 0.05), 2.0) * 6.5);
  float headBoost = exp(-pow(distBehind * 28.0, 2.0));
  float trail = pow(along, 2.2) * smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.92, 1.0, t));
  vec3 col = u_color * (trail * core * 0.95)
           + vec3(4.5, 4.1, 3.4) * (headBoost * core * 0.85 + pow(along, 5.0) * core * 0.45);
  fragColor = vec4(col * u_fade, 1.0);
}
`;

function createRibbonUnit(ribbonSegs, initialColor) {
  const positions = new Float32Array((ribbonSegs + 1) * 2 * 3);
  const uvs = new Float32Array((ribbonSegs + 1) * 2 * 2);
  const indices = [];
  for (let i = 0; i <= ribbonSegs; i++) {
    const u = i / ribbonSegs;
    uvs[i * 4] = u;
    uvs[i * 4 + 1] = 0;
    uvs[i * 4 + 2] = u;
    uvs[i * 4 + 3] = 1;
    if (i < ribbonSegs) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const geom = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geom.setAttribute('position', posAttr);
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);

  const uniforms = {
    u_head: { value: 0 },
    u_fade: { value: 0 },
    u_color: { value: new THREE.Vector3(...initialColor) },
  };
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms,
    vertexShader: ARC_RIBBON_VS,
    fragmentShader: ARC_RIBBON_FS,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.frustumCulled = false;
  return { geom, mat, mesh, positions, posAttr, uniforms };
}

function evalCubicBezier(p0, p1, p2, p3, t, out) {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  out.set(
    uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
    uuu * p0.z + 3 * uu * t * p1.z + 3 * u * tt * p2.z + ttt * p3.z
  );
  return out;
}

/**
 * 迪士尼电影片头致敬：左右对称香槟金 + 贝儿粉金双弧形流星交汇掠过圣诞树冠，
 * 拖出液态星尘光带并在最高点精准撞击点亮树顶星。静止时完全隐藏零开销。
 */
export class DisneyArc {
  constructor() {
    this.group = new THREE.Group();
    this.group.visible = false;

    this.active = false;
    this.dual = true;
    this.elapsed = 0;
    this.apexFired = false;
    this.onApex = null;

    // 主弧（左 -> 右 香槟金）
    this.p0 = new THREE.Vector3();
    this.p1 = new THREE.Vector3();
    this.p2 = new THREE.Vector3();
    this.p3 = new THREE.Vector3();
    // 副弧（右 -> 左 贝儿粉金，对称交汇于树顶星）
    this.q0 = new THREE.Vector3();
    this.q1 = new THREE.Vector3();
    this.q2 = new THREE.Vector3();
    this.q3 = new THREE.Vector3();

    this._cur = new THREE.Vector3();
    this._next = new THREE.Vector3();
    this._tangent = new THREE.Vector3();
    this._side = new THREE.Vector3();
    this._viewDir = new THREE.Vector3();
    this._forwardXZ = new THREE.Vector3();
    this._rightXZ = new THREE.Vector3();

    this.ribbonSegs = 64;
    this.primaryRibbon = createRibbonUnit(this.ribbonSegs, [3.4, 2.55, 1.85]);
    this.secondaryRibbon = createRibbonUnit(this.ribbonSegs, [3.5, 2.25, 2.85]);
    this.ribbonGeom = this.primaryRibbon.geom;
    this.ribbonMat = this.primaryRibbon.mat;
    this.ribbonMesh = this.primaryRibbon.mesh;
    this.ribbonUniforms = this.primaryRibbon.uniforms;
    this.ribbonMesh2 = this.secondaryRibbon.mesh;

    // 2 颗彗头主星芒（slot 0 & slot 1） + 飘落星尘粒子池（slot 2..TRAIL_PARTICLES+1）
    const total = TRAIL_PARTICLES + 2;
    this.positions = new Float32Array(total * 3);
    this.velocities = new Float32Array(total * 3);
    this.colors = new Float32Array(total * 3);
    this.sizes = new Float32Array(total);
    this.lives = new Float32Array(total);
    this.ages = new Float32Array(total);
    this.maxAges = new Float32Array(total);
    this.kinds = new Float32Array(total);
    this.kinds[0] = 1;
    this.kinds[1] = 1;
    this.cursor = 2;
    this.spawnAcc = 0;

    this.dustGeom = new THREE.BufferGeometry();
    this.dustGeom.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.dustGeom.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));
    this.dustGeom.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    this.dustGeom.setAttribute('aLife', new THREE.BufferAttribute(this.lives, 1));
    this.dustGeom.setAttribute('aKind', new THREE.BufferAttribute(this.kinds, 1));

    this.dustUniforms = { u_pixelScale: { value: 500 } };
    this.dustMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.dustUniforms,
      vertexShader: DUST_VS,
      fragmentShader: DUST_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(this.dustGeom, this.dustMat);
    this.dustPoints.frustumCulled = false;

    this.group.add(this.ribbonMesh, this.ribbonMesh2, this.dustPoints);
  }

  _evalArc(t, out) {
    return evalCubicBezier(this.p0, this.p1, this.p2, this.p3, t, out);
  }

  _evalArcSecondary(t, out) {
    return evalCubicBezier(this.q0, this.q1, this.q2, this.q3, t, out);
  }

  _bakeRibbon(unit, p0, p1, p2, p3, camera, halfWidth) {
    for (let i = 0; i <= this.ribbonSegs; i++) {
      const t = i / this.ribbonSegs;
      evalCubicBezier(p0, p1, p2, p3, t, this._cur);
      evalCubicBezier(p0, p1, p2, p3, Math.min(1, t + 0.015), this._next);
      this._tangent.subVectors(this._next, this._cur);
      if (this._tangent.lengthSq() < 1e-6) this._tangent.copy(this._rightXZ);
      else this._tangent.normalize();
      this._viewDir.subVectors(camera.position, this._cur).normalize();
      this._side.crossVectors(this._tangent, this._viewDir);
      if (this._side.lengthSq() < 1e-6) this._side.set(0, 1, 0);
      else this._side.normalize();
      this._side.multiplyScalar(halfWidth);

      const idx = i * 6;
      unit.positions[idx] = this._cur.x - this._side.x;
      unit.positions[idx + 1] = this._cur.y - this._side.y;
      unit.positions[idx + 2] = this._cur.z - this._side.z;
      unit.positions[idx + 3] = this._cur.x + this._side.x;
      unit.positions[idx + 4] = this._cur.y + this._side.y;
      unit.positions[idx + 5] = this._cur.z + this._side.z;
    }
    unit.posAttr.needsUpdate = true;
  }

  trigger(camera, sparkColors, onApex = null, { dual = true } = {}) {
    // 基于当前相机朝向构造水平左右基底，确保任意视角与横竖屏下双弧均对称划过树顶
    this._forwardXZ.set(-camera.position.x, 0, -camera.position.z);
    if (this._forwardXZ.lengthSq() < 1e-4) this._forwardXZ.set(0, 0, 1);
    else this._forwardXZ.normalize();
    this._rightXZ.set(-this._forwardXZ.z, 0, this._forwardXZ.x);

    const compact = camera.aspect < 0.85;
    const span = compact ? 5.6 : 7.8;
    const crownY = 9.93;

    // 左 -> 右 香槟金主弧
    this.p0.set(0, crownY - 4.2, 0).addScaledVector(this._rightXZ, -span).addScaledVector(this._forwardXZ, -1.1);
    this.p1.set(0, crownY + 1.68, 0).addScaledVector(this._rightXZ, -span * 0.52).addScaledVector(this._forwardXZ, -0.45);
    this.p2.set(0, crownY + 1.58, 0).addScaledVector(this._rightXZ, span * 0.48).addScaledVector(this._forwardXZ, 0.35);
    this.p3.set(0, crownY - 2.6, 0).addScaledVector(this._rightXZ, span * 0.96).addScaledVector(this._forwardXZ, 0.95);

    // 右 -> 左 贝儿粉金对称副弧（于 t=0.5 与主弧在树顶星尖交汇碰撞）
    this.q0.set(0, crownY - 4.1, 0).addScaledVector(this._rightXZ, span).addScaledVector(this._forwardXZ, -0.95);
    this.q1.set(0, crownY + 1.62, 0).addScaledVector(this._rightXZ, span * 0.52).addScaledVector(this._forwardXZ, -0.35);
    this.q2.set(0, crownY + 1.64, 0).addScaledVector(this._rightXZ, -span * 0.48).addScaledVector(this._forwardXZ, 0.42);
    this.q3.set(0, crownY - 2.7, 0).addScaledVector(this._rightXZ, -span * 0.96).addScaledVector(this._forwardXZ, 1.0);

    const halfWidth = compact ? 0.25 : 0.32;
    this._bakeRibbon(this.primaryRibbon, this.p0, this.p1, this.p2, this.p3, camera, halfWidth);
    this.dual = Boolean(dual);
    if (this.dual) {
      this._bakeRibbon(this.secondaryRibbon, this.q0, this.q1, this.q2, this.q3, camera, halfWidth * 0.92);
    }

    this.lives.fill(0);
    this.ages.fill(0);
    this.cursor = 2;
    this.spawnAcc = 0;
    this.elapsed = 0;
    this.apexFired = false;
    this.onApex = onApex;
    this.sparkColors = sparkColors || [[3.8, 3.0, 2.0], [3.5, 2.4, 2.9], [4.1, 3.8, 3.2]];

    const primary = this.sparkColors[0];
    const secondary = this.sparkColors[1] || [3.5, 2.35, 2.85];
    this.primaryRibbon.uniforms.u_color.value.set(primary[0], primary[1], primary[2]);
    this.secondaryRibbon.uniforms.u_color.value.set(secondary[0], secondary[1], secondary[2]);
    this.ribbonMesh2.visible = this.dual;
    this.active = true;
    this.group.visible = true;
  }

  cancel() {
    this.active = false;
    this.apexFired = false;
    this.onApex = null;
    this.group.visible = false;
    this.lives.fill(0);
  }

  _spawnDust(pos, color) {
    const idx = this.cursor;
    this.cursor = this.cursor >= TRAIL_PARTICLES + 1 ? 2 : this.cursor + 1;
    const i3 = idx * 3;
    this.positions[i3] = pos.x + (Math.random() - 0.5) * 0.30;
    this.positions[i3 + 1] = pos.y + (Math.random() - 0.5) * 0.30;
    this.positions[i3 + 2] = pos.z + (Math.random() - 0.5) * 0.30;
    this.velocities[i3] = (Math.random() - 0.5) * 0.80;
    this.velocities[i3 + 1] = -0.52 - Math.random() * 0.95;
    this.velocities[i3 + 2] = (Math.random() - 0.5) * 0.80;
    this.colors[i3] = color[0];
    this.colors[i3 + 1] = color[1];
    this.colors[i3 + 2] = color[2];
    this.sizes[idx] = 0.17 + Math.random() * 0.32;
    this.ages[idx] = 0;
    this.maxAges[idx] = 0.72 + Math.random() * 0.80;
    this.lives[idx] = 1.0;
  }

  update(dt, pixelScale) {
    if (!this.active) return;
    this.elapsed += dt;
    this.dustUniforms.u_pixelScale.value = pixelScale;

    const rawT = Math.min(1, this.elapsed / ARC_DURATION);
    const headT = rawT < 0.5
      ? 2 * rawT * rawT
      : 1 - Math.pow(-2 * rawT + 2, 2) / 2;

    if (!this.apexFired && headT >= 0.50) {
      this.apexFired = true;
      this.onApex?.();
    }

    const ribbonTailDone = this.elapsed > ARC_DURATION + 0.65;
    const ribbonHead = this.elapsed <= ARC_DURATION
      ? headT
      : 1 + (this.elapsed - ARC_DURATION) * 0.85;
    const ribbonFade = this.elapsed <= ARC_DURATION
      ? Math.min(1, rawT / 0.10) * (1 - Math.max(0, (rawT - 0.86) / 0.14))
      : Math.max(0, 1 - (this.elapsed - ARC_DURATION) / 0.55);

    this.primaryRibbon.uniforms.u_head.value = ribbonHead;
    this.primaryRibbon.uniforms.u_fade.value = ribbonFade;
    this.ribbonMesh.visible = !ribbonTailDone && ribbonFade > 0.005;

    this.secondaryRibbon.uniforms.u_head.value = ribbonHead;
    this.secondaryRibbon.uniforms.u_fade.value = ribbonFade * 0.92;
    this.ribbonMesh2.visible = this.dual && !ribbonTailDone && ribbonFade > 0.005;

    if (this.elapsed <= ARC_DURATION) {
      const headLife = Math.min(1, rawT / 0.08) * (1 - Math.max(0, (rawT - 0.84) / 0.16));

      // 主彗头（香槟金）
      this._evalArc(headT, this._cur);
      this.positions[0] = this._cur.x;
      this.positions[1] = this._cur.y;
      this.positions[2] = this._cur.z;
      this.colors[0] = 4.9;
      this.colors[1] = 4.2;
      this.colors[2] = 3.4;
      this.sizes[0] = 1.12;
      this.lives[0] = headLife;

      // 副彗头（柔雾贝儿粉金）
      if (this.dual) {
        this._evalArcSecondary(headT, this._next);
        this.positions[3] = this._next.x;
        this.positions[4] = this._next.y;
        this.positions[5] = this._next.z;
        this.colors[3] = 4.7;
        this.colors[4] = 3.35;
        this.colors[5] = 4.0;
        this.sizes[1] = 1.04;
        this.lives[1] = headLife;
      } else {
        this.lives[1] = 0;
      }

      this.spawnAcc += dt * (this.dual ? 240 : 195);
      while (this.spawnAcc >= 1) {
        this.spawnAcc -= 1;
        const c = this.sparkColors[this.cursor % this.sparkColors.length];
        this._spawnDust(this._cur, c);
        if (this.dual && this.cursor % 2 === 0) {
          const c2 = this.sparkColors[(this.cursor + 1) % this.sparkColors.length];
          this._spawnDust(this._next, c2);
        }
      }
    } else {
      this.lives[0] = 0;
      this.lives[1] = 0;
    }

    let anyAlive = this.lives[0] > 0 || this.lives[1] > 0 || this.ribbonMesh.visible || this.ribbonMesh2.visible;
    const drag = Math.exp(-dt * 1.4);
    for (let i = 2; i < TRAIL_PARTICLES + 2; i++) {
      if (this.lives[i] <= 0) continue;
      this.ages[i] += dt;
      const p = this.ages[i] / this.maxAges[i];
      if (p >= 1) {
        this.lives[i] = 0;
        continue;
      }
      anyAlive = true;
      this.lives[i] = 1 - p;
      const i3 = i * 3;
      this.velocities[i3] *= drag;
      this.velocities[i3 + 1] = this.velocities[i3 + 1] * drag - 0.25 * dt;
      this.velocities[i3 + 2] *= drag;
      this.positions[i3] += this.velocities[i3] * dt;
      this.positions[i3 + 1] += this.velocities[i3 + 1] * dt;
      this.positions[i3 + 2] += this.velocities[i3 + 2] * dt;
    }

    this.dustGeom.attributes.position.needsUpdate = true;
    this.dustGeom.attributes.aColor.needsUpdate = true;
    this.dustGeom.attributes.aSize.needsUpdate = true;
    this.dustGeom.attributes.aLife.needsUpdate = true;

    if (!anyAlive) {
      this.active = false;
      this.group.visible = false;
    }
  }

  dispose() {
    this.primaryRibbon.geom.dispose();
    this.primaryRibbon.mat.dispose();
    this.secondaryRibbon.geom.dispose();
    this.secondaryRibbon.mat.dispose();
    this.dustGeom.dispose();
    this.dustMat.dispose();
  }
}

/**
 * 开场第二阶段：香槟金 & 贝儿粉金双螺旋星轨彗星沿树体轮廓对称扶摇直上，
 * 拖出瀑布级碎钻星尘逐层点亮整棵圣诞树；播完立即隐藏零开销。
 */
export class TwinHelixComets {
  constructor() {
    this.active = false;
    this.elapsed = 0;
    this.duration = 2.15;
    this.spawnAcc = 0;
    this.cursor = 2;

    const total = HELIX_TRAIL_PARTICLES + 2;
    this.positions = new Float32Array(total * 3);
    this.velocities = new Float32Array(total * 3);
    this.colors = new Float32Array(total * 3);
    this.sizes = new Float32Array(total);
    this.lives = new Float32Array(total);
    this.ages = new Float32Array(total);
    this.maxAges = new Float32Array(total);
    this.kinds = new Float32Array(total);
    this.kinds[0] = 1;
    this.kinds[1] = 1;

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    this.geometry.setAttribute('aLife', new THREE.BufferAttribute(this.lives, 1));
    this.geometry.setAttribute('aKind', new THREE.BufferAttribute(this.kinds, 1));

    this.uniforms = { u_pixelScale: { value: 500 } };
    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.uniforms,
      vertexShader: DUST_VS,
      fragmentShader: DUST_FS,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  trigger(sparkColors, duration = 2.15) {
    this.duration = duration;
    this.elapsed = 0;
    this.spawnAcc = 0;
    this.cursor = 2;
    this.lives.fill(0);
    this.ages.fill(0);
    this.sparkColors = sparkColors || [[3.8, 3.0, 2.0], [3.5, 2.4, 2.9], [4.1, 3.8, 3.2]];
    this.active = true;
    this.points.visible = true;
  }

  cancel() {
    this.active = false;
    this.lives.fill(0);
    this.points.visible = false;
  }

  _spawnTail(x, y, z, color) {
    const idx = this.cursor;
    this.cursor = this.cursor >= HELIX_TRAIL_PARTICLES + 1 ? 2 : this.cursor + 1;
    const i3 = idx * 3;
    this.positions[i3] = x + (Math.random() - 0.5) * 0.24;
    this.positions[i3 + 1] = y + (Math.random() - 0.5) * 0.22;
    this.positions[i3 + 2] = z + (Math.random() - 0.5) * 0.24;
    this.velocities[i3] = (Math.random() - 0.5) * 0.72;
    this.velocities[i3 + 1] = -0.35 - Math.random() * 0.85;
    this.velocities[i3 + 2] = (Math.random() - 0.5) * 0.72;
    this.colors[i3] = color[0];
    this.colors[i3 + 1] = color[1];
    this.colors[i3 + 2] = color[2];
    this.sizes[idx] = 0.16 + Math.random() * 0.28;
    this.ages[idx] = 0;
    this.maxAges[idx] = 0.62 + Math.random() * 0.68;
    this.lives[idx] = 1.0;
  }

  update(dt, elapsedGlobal, pixelScale) {
    if (!this.active) return;
    this.elapsed += dt;
    this.uniforms.u_pixelScale.value = pixelScale;

    const rawT = Math.min(1, this.elapsed / this.duration);
    const spinOffset = elapsedGlobal * 0.065;
    // 丝滑起势加速 + 抵达树尖前优雅收束
    const h = rawT < 0.5
      ? 2 * rawT * rawT
      : 1 - Math.pow(-2 * rawT + 2, 2) / 2;

    if (this.elapsed <= this.duration) {
      const headLife = Math.min(1, rawT / 0.09) * (1 - Math.max(0, (rawT - 0.88) / 0.12));
      const cA = this.sparkColors[0] || [4.6, 3.8, 2.8];
      const cB = this.sparkColors[1] || [4.5, 3.1, 3.7];

      const [r0, a0, y0] = helixPoint(h, 0);
      const rBoost = 1.06 + 0.10 * (1 - h);
      const x0 = r0 * rBoost * Math.cos(a0 + spinOffset);
      const z0 = r0 * rBoost * Math.sin(a0 + spinOffset);

      const [r1, a1, y1] = helixPoint(h, Math.PI);
      const x1 = r1 * rBoost * Math.cos(a1 + spinOffset);
      const z1 = r1 * rBoost * Math.sin(a1 + spinOffset);

      this.positions[0] = x0;
      this.positions[1] = y0;
      this.positions[2] = z0;
      this.colors[0] = Math.max(4.4, cA[0] * 1.25);
      this.colors[1] = Math.max(3.8, cA[1] * 1.25);
      this.colors[2] = Math.max(2.9, cA[2] * 1.25);
      this.sizes[0] = 1.05 * (1 - 0.25 * h);
      this.lives[0] = headLife;

      this.positions[3] = x1;
      this.positions[4] = y1;
      this.positions[5] = z1;
      this.colors[3] = Math.max(4.3, cB[0] * 1.25);
      this.colors[4] = Math.max(3.1, cB[1] * 1.25);
      this.colors[5] = Math.max(3.7, cB[2] * 1.25);
      this.sizes[1] = 0.98 * (1 - 0.25 * h);
      this.lives[1] = headLife;

      this.spawnAcc += dt * 190;
      while (this.spawnAcc >= 1) {
        this.spawnAcc -= 1;
        this._spawnTail(x0, y0, z0, cA);
        this._spawnTail(x1, y1, z1, cB);
      }
    } else {
      this.lives[0] = 0;
      this.lives[1] = 0;
    }

    let anyAlive = this.lives[0] > 0 || this.lives[1] > 0;
    const drag = Math.exp(-dt * 1.55);
    for (let i = 2; i < HELIX_TRAIL_PARTICLES + 2; i++) {
      if (this.lives[i] <= 0) continue;
      this.ages[i] += dt;
      const p = this.ages[i] / this.maxAges[i];
      if (p >= 1) {
        this.lives[i] = 0;
        continue;
      }
      anyAlive = true;
      this.lives[i] = 1 - p;
      const i3 = i * 3;
      this.velocities[i3] *= drag;
      this.velocities[i3 + 1] = this.velocities[i3 + 1] * drag - 0.30 * dt;
      this.velocities[i3 + 2] *= drag;
      this.positions[i3] += this.velocities[i3] * dt;
      this.positions[i3 + 1] += this.velocities[i3 + 1] * dt;
      this.positions[i3 + 2] += this.velocities[i3 + 2] * dt;
    }

    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.aColor.needsUpdate = true;
    this.geometry.attributes.aSize.needsUpdate = true;
    this.geometry.attributes.aLife.needsUpdate = true;

    if (!anyAlive) {
      this.active = false;
      this.points.visible = false;
    }
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
  }
}

