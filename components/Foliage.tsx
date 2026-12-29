import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { TreeMode } from '../types';
import {
  TREE_HEIGHT,
  TREE_RADIUS,
  TREE_TIERS,
  getTierProfile,
  lobeStrength,
  tierSurfacePoint,
  treeRadiusAtY,
  type TierProfile,
} from './treeShape';

interface FoliageProps {
  mode: TreeMode;
}

const EMBER_COUNT = 3200;
const GLINT_COUNT = 90;

const createRandom = (initialSeed: number) => {
  let seed = initialSeed;
  return () => {
    seed += 0x6d2b79f5;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const smoothstep = (edge0: number, edge1: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

/** Collects interleaved vertex data for the merged fir geometry. */
class TreeGeometryBuilder {
  positions: number[] = [];
  normals: number[] = [];
  colors: number[] = [];
  uvs: number[] = [];
  sways: number[] = [];
  indices: number[] = [];

  get vertexCount() {
    return this.positions.length / 3;
  }

  pushVertex(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    r: number,
    g: number,
    b: number,
    u: number,
    v: number,
    swayWeight: number,
    swayPhase: number
  ) {
    this.positions.push(x, y, z);
    this.normals.push(nx, ny, nz);
    this.colors.push(r, g, b);
    this.uvs.push(u, v);
    this.sways.push(swayWeight, swayPhase);
    return this.vertexCount - 1;
  }

  pushQuad(a: number, b: number, c: number, d: number) {
    this.indices.push(a, b, c, a, c, d);
  }

  toGeometry() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute('aSway', new THREE.Float32BufferAttribute(this.sways, 2));
    geometry.setIndex(this.indices);
    geometry.computeBoundingSphere();
    return geometry;
  }
}

/**
 * Hand-painted style fir frond drawn procedurally onto a canvas (no binary assets).
 * Deliberately uses fewer, bolder needles than real foliage so each bough reads as a single
 * clean brush stroke instead of a noisy point cloud.
 */
const createSprigTexture = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const random = createRandom(41292026);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = 'round';

    const stemY = (t: number) => 64 + Math.sin(t * Math.PI) * 2.4;

    // Deep, cool under-layer.
    for (let i = 0; i < 26; i++) {
      const t = 0.04 + (i / 26) * 0.86 + (random() - 0.5) * 0.02;
      const x = 10 + t * 226;
      const y = stemY(t);
      const profile = 0.4 + 0.6 * Math.sin(Math.PI * Math.pow(t, 0.72));
      for (const side of [-1, 1]) {
        const len = (26 + 38 * profile) * (0.84 + random() * 0.28);
        const angle = 0.74 + random() * 0.28 + (1 - t) * 0.14;
        const shade = 198 + Math.floor(random() * 34);
        ctx.strokeStyle = `rgb(${shade}, ${Math.min(255, shade + 8)}, ${Math.max(0, shade - 10)})`;
        ctx.lineWidth = 3.8 + random() * 1.0;
        ctx.beginPath();
        ctx.moveTo(x - 2, y + side * 1.5);
        ctx.lineTo(x + Math.cos(angle) * len, y + side * Math.sin(angle) * len);
        ctx.stroke();
      }
    }

    // Bold sunlit needles with a soft warm tint.
    for (let i = 0; i < 25; i++) {
      const t = 0.03 + (i / 25) * 0.9 + (random() - 0.5) * 0.018;
      const x = 10 + t * 228;
      const y = stemY(t);
      const profile = 0.36 + 0.64 * Math.sin(Math.PI * Math.pow(t, 0.7));
      for (const side of [-1, 1]) {
        const len = (23 + 34 * profile) * (0.88 + random() * 0.24);
        const angle = 0.68 + random() * 0.3 + (1 - t) * 0.08;
        const shade = 228 + Math.floor(random() * 24);
        ctx.strokeStyle = `rgb(${Math.min(255, shade + 3)}, ${Math.min(255, shade + 6)}, ${Math.max(0, shade - 12)})`;
        ctx.lineWidth = 3.0 + random() * 0.9;
        ctx.beginPath();
        ctx.moveTo(x - 1.5, y + side * 1.3);
        ctx.lineTo(x + Math.cos(angle) * len, y + side * Math.sin(angle) * len);
        ctx.stroke();
      }
    }

    // Forked brush tip.
    for (let i = 0; i < 12; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const baseX = 200 + random() * 34;
      const baseY = stemY(Math.min(1, baseX / 256));
      const len = 28 + random() * 24;
      const angle = 0.16 + random() * 0.32;
      const shade = 238 + Math.floor(random() * 17);
      ctx.strokeStyle = `rgb(${Math.min(255, shade + 3)}, ${Math.min(255, shade + 6)}, ${Math.max(0, shade - 12)})`;
      ctx.lineWidth = 3.1 + random() * 0.8;
      ctx.beginPath();
      ctx.moveTo(baseX, baseY);
      ctx.lineTo(Math.min(254, baseX + Math.cos(angle) * len), baseY + side * Math.sin(angle) * len);
      ctx.stroke();
    }

    // Slim woody twig down the centre.
    ctx.strokeStyle = 'rgb(220, 230, 204)';
    ctx.lineWidth = 5.0;
    ctx.beginPath();
    ctx.moveTo(6, stemY(0));
    for (let i = 1; i <= 14; i++) {
      const t = i / 14;
      ctx.lineTo(8 + t * 240, stemY(t));
    }
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
};

/**
 * Soft painted-needle wash mapped across the sculpted tier shells.
 * Kept light and low-contrast so vertex colours still drive the shading.
 */
const createFoliageTexture = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const random = createRandom(20771225);
    ctx.fillStyle = 'rgb(216, 228, 206)';
    ctx.fillRect(0, 0, 256, 256);
    ctx.lineCap = 'round';

    for (let i = 0; i < 620; i++) {
      const x = random() * 256;
      const y = random() * 256;
      const len = 9 + random() * 18;
      const angle = (random() < 0.5 ? 1 : -1) * (0.45 + random() * 0.55);
      const light = random() > 0.44;
      const shade = light ? 240 + Math.floor(random() * 15) : 142 + Math.floor(random() * 46);
      const g = Math.min(255, shade + 8);
      const b = Math.max(0, shade - 12);
      ctx.strokeStyle = `rgba(${shade}, ${g}, ${b}, ${light ? 0.62 : 0.42})`;
      ctx.lineWidth = 1.6 + random() * 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
      ctx.stroke();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
};

interface FoliageUniforms {
  uTime: { value: number };
  uDissolve: { value: number };
}

/**
 * Injects wind sway and a golden dissolve sweep into a standard material.
 * Wind is cheap vertex math; dissolve is a per-fragment discard with a glowing edge,
 * so the tree can melt into embers without transparency sorting.
 */
const patchFoliageMaterial = (material: THREE.MeshStandardMaterial, uniforms: FoliageUniforms) => {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uDissolve = uniforms.uDissolve;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 aSway;
        uniform float uTime;
        varying vec3 vTreeLocal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vTreeLocal = position;
        float windWeight = aSway.x;
        float windPhase = aSway.y;
        transformed.x += sin(uTime * 0.82 + windPhase + position.y * 0.42) * 0.075 * windWeight;
        transformed.z += cos(uTime * 0.66 + windPhase * 1.7 + position.y * 0.5) * 0.055 * windWeight;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uDissolve;
        varying vec3 vTreeLocal;
        float treeHash(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }
        float treeDissolveOrder(vec3 p) {
          float cell = treeHash(floor(p * vec3(2.6, 2.1, 2.6)));
          return clamp(0.05 + (p.y / 12.2) * 0.5 + cell * 0.45, 0.0, 1.0);
        }`
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        float dissolveOrder = treeDissolveOrder(vTreeLocal);
        if (uDissolve > 0.001 && dissolveOrder < uDissolve) discard;`
      )
      .replace(
        '#include <opaque_fragment>',
        `float dissolveEdge = (1.0 - smoothstep(uDissolve, uDissolve + 0.1, dissolveOrder)) * smoothstep(0.02, 0.08, uDissolve);
        outgoingLight += vec3(2.4, 1.25, 0.42) * dissolveEdge * 0.9;
        #include <opaque_fragment>`
      );
  };
  material.customProgramCacheKey = () => 'fir-wind-dissolve';
};

const buildTree = () => {
  const random = createRandom(8241225);
  const wood = new TreeGeometryBuilder();
  const shells = new TreeGeometryBuilder();
  const sprigs = new TreeGeometryBuilder();

  const palette = [
    new THREE.Color('#113a2c'), // deep pine shadow
    new THREE.Color('#1a5340'), // forest green
    new THREE.Color('#246d53'), // fir green
    new THREE.Color('#338566'), // lit pine
    new THREE.Color('#52a47d'), // sun-touched tips
  ];
  const tipTint = new THREE.Color('#b6d99b');
  const snowTint = new THREE.Color('#e4edf4');
  // Soft sage that matches how the lit shells read on screen. Sprig cards are unlit
  // (MeshBasicMaterial), so their colours must be lifted toward this value to sit in the rim.
  const sageTint = new THREE.Color('#7fb695');

  const worldUp = new THREE.Vector3(0, 1, 0);
  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const sideVec = new THREE.Vector3();
  const upVec = new THREE.Vector3();
  const yAxis = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const edgePoint = new THREE.Vector3();
  const direction = new THREE.Vector3();

  const colorAt = (t: number, out: THREE.Color) => {
    const scaled = THREE.MathUtils.clamp(t, 0, 1) * (palette.length - 1);
    const i0 = Math.floor(scaled);
    const i1 = Math.min(palette.length - 1, i0 + 1);
    return out.copy(palette[i0]).lerp(palette[i1], scaled - i0);
  };

  const swayWeightAt = (p: THREE.Vector3) => {
    const radial = Math.sqrt(p.x * p.x + p.z * p.z);
    const h = THREE.MathUtils.clamp(p.y / TREE_HEIGHT, 0, 1);
    return THREE.MathUtils.clamp((0.14 + 0.46 * (radial / TREE_RADIUS)) * (0.38 + 0.72 * h), 0, 0.82);
  };

  const addTaperedTube = (
    builder: TreeGeometryBuilder,
    pointAt: (t: number, out: THREE.Vector3) => THREE.Vector3,
    tangentAt: (t: number, out: THREE.Vector3) => THREE.Vector3,
    segments: number,
    radialSegments: number,
    radiusStart: number,
    radiusEnd: number,
    swayPhase: number,
    shadeColor: (t: number, normalY: number, out: THREE.Color) => void
  ) => {
    const start = builder.vertexCount;
    const localUp = new THREE.Vector3();
    const localSide = new THREE.Vector3();
    const n = new THREE.Vector3();
    const c = new THREE.Color();

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      pointAt(t, P);
      tangentAt(t, T).normalize();

      localSide.crossVectors(worldUp, T);
      if (localSide.lengthSq() < 0.001) localSide.set(1, 0, 0);
      localSide.normalize();
      localUp.crossVectors(T, localSide).normalize();

      const radius = THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(t, 0.85));
      const sway = swayWeightAt(P);

      for (let j = 0; j < radialSegments; j++) {
        const a = (j / radialSegments) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        n.set(0, 0, 0)
          .addScaledVector(localSide, ca)
          .addScaledVector(localUp, sa)
          .normalize();
        const x = P.x + localSide.x * ca * radius + localUp.x * sa * radius * 0.82;
        const y = P.y + localSide.y * ca * radius + localUp.y * sa * radius * 0.82;
        const z = P.z + localSide.z * ca * radius + localUp.z * sa * radius * 0.82;
        shadeColor(t, n.y, c);
        builder.pushVertex(
          x, y, z,
          n.x, n.y, n.z,
          c.r, c.g, c.b,
          t, j / radialSegments,
          sway, swayPhase
        );
      }
    }

    for (let i = 0; i < segments; i++) {
      for (let j = 0; j < radialSegments; j++) {
        const a = start + i * radialSegments + j;
        const b = start + i * radialSegments + ((j + 1) % radialSegments);
        const c = a + radialSegments;
        const d = b + radialSegments;
        builder.indices.push(a, b, d, a, d, c);
      }
    }
  };

  const addSprigCard = (
    builder: TreeGeometryBuilder,
    base: THREE.Vector3,
    tangent: THREE.Vector3,
    side: THREE.Vector3,
    up: THREE.Vector3,
    roll: number,
    length: number,
    width: number,
    baseColor: THREE.Color,
    tipColor: THREE.Color,
    swayWeight: number,
    swayPhase: number
  ) => {
    const cs = Math.cos(roll);
    const sn = Math.sin(roll);
    yAxis.copy(up).multiplyScalar(cs).addScaledVector(side, sn).normalize();
    normal.crossVectors(tangent, yAxis).normalize();
    normal.addScaledVector(worldUp, 0.35).normalize();

    const halfW = width * 0.5;
    const startX = base.x - tangent.x * 0.05;
    const startY = base.y - tangent.y * 0.05;
    const startZ = base.z - tangent.z * 0.05;
    const endX = base.x + tangent.x * length;
    const endY = base.y + tangent.y * length;
    const endZ = base.z + tangent.z * length;

    const v0 = builder.pushVertex(
      startX - yAxis.x * halfW, startY - yAxis.y * halfW, startZ - yAxis.z * halfW,
      normal.x, normal.y, normal.z,
      baseColor.r, baseColor.g, baseColor.b,
      0, 0, swayWeight, swayPhase
    );
    const v1 = builder.pushVertex(
      startX + yAxis.x * halfW, startY + yAxis.y * halfW, startZ + yAxis.z * halfW,
      normal.x, normal.y, normal.z,
      baseColor.r, baseColor.g, baseColor.b,
      0, 1, swayWeight, swayPhase
    );
    const v2 = builder.pushVertex(
      endX + yAxis.x * halfW * 0.94, endY + yAxis.y * halfW * 0.94, endZ + yAxis.z * halfW * 0.94,
      normal.x, normal.y, normal.z,
      tipColor.r, tipColor.g, tipColor.b,
      1, 1, swayWeight, swayPhase
    );
    const v3 = builder.pushVertex(
      endX - yAxis.x * halfW * 0.94, endY - yAxis.y * halfW * 0.94, endZ - yAxis.z * halfW * 0.94,
      normal.x, normal.y, normal.z,
      tipColor.r, tipColor.g, tipColor.b,
      1, 0, swayWeight, swayPhase
    );
    builder.pushQuad(v0, v1, v2, v3);
  };

  // ---------- Tiered fir skirts ----------
  // Each tier is one soft scalloped shell whose inner edge tucks under the tier above, so the
  // cone is solid from every orbit angle with no dark risers. A sparse row of short needle
  // sprays feathers each scalloped rim, keeping the silhouette crafted instead of leafy.
  type TierSpec = TierProfile & { fringeExtra: number; fringeScale: number };

  const tiers: TierSpec[] = [];
  for (let tier = 0; tier < TREE_TIERS; tier++) {
    const profile = getTierProfile(tier);
    tiers.push({
      ...profile,
      fringeExtra: 0.44,
      fringeScale: THREE.MathUtils.clamp(profile.R / TREE_RADIUS, 0.36, 1),
    });
  }

  const addTier = (spec: TierSpec) => {
    const { tier: tierIndex, tierT, lobes, phase, fringeExtra, fringeScale } = spec;
    const segsPerLobe = 8;
    const segs = lobes * segsPerLobe;
    const us = [0, 0.12, 0.24, 0.38, 0.52, 0.66, 0.8, 0.92, 1];
    const period = (Math.PI * 2) / lobes;

    const lobeSnow: number[] = [];
    const lobeShade: number[] = [];
    for (let j = 0; j < lobes; j++) {
      lobeSnow.push(random() < 0.55 ? 0.35 + random() * 0.65 : 0);
      lobeShade.push(0.9 + random() * 0.2);
    }

    const surfaceAt = (theta: number, u: number, out: THREE.Vector3) => {
      const point = tierSurfacePoint(spec, theta, u);
      out.set(Math.cos(theta) * point.radius, point.y, Math.sin(theta) * point.radius);
      return point.radius;
    };

    const startVertex = shells.vertexCount;
    const thetaStart = phase + period * 0.5;

    for (let ring = 0; ring < us.length; ring++) {
      const u = us[ring];
      for (let i = 0; i <= segs; i++) {
        const uNorm = i / segs;
        const theta = thetaStart + uNorm * Math.PI * 2;
        const lobe = lobeStrength(theta, spec);
        const lobeFloat = ((theta - phase) / (Math.PI * 2)) * lobes;
        const lobeIdx = ((Math.round(lobeFloat) % lobes) + lobes) % lobes;

        surfaceAt(theta, u, P);

        const val = THREE.MathUtils.clamp(
          0.03 + u * 0.15 + lobe * 0.24 + tierT * 0.2 + 0.03 * Math.sin(theta * 4 + tierIndex),
          0,
          1
        );
        colorAt(val, baseColorScratch);
        // Soft contact shadow where the tier tucks under the one above, brightening to the rim.
        const ao = 0.62 + 0.38 * smoothstep(0.04, 0.32, u);
        const bright =
          (0.76 + 0.22 * Math.pow(u, 0.9) + 0.1 * lobe) * lobeShade[lobeIdx] * ao;
        baseColorScratch.multiplyScalar(bright);
        if (lobeShade[lobeIdx] > 1.0) baseColorScratch.lerp(tipTint, 0.05);

        const snow = smoothstep(0.68, 0.96, u) * Math.pow(lobe, 2.6) * lobeSnow[lobeIdx];
        if (snow > 0.012) baseColorScratch.lerp(snowTint, 0.5 * snow);

        shells.pushVertex(
          P.x, P.y, P.z,
          0, 1, 0,
          baseColorScratch.r, baseColorScratch.g, baseColorScratch.b,
          uNorm * lobes * 0.5, tierIndex * 0.37 + u * 1.3,
          swayWeightAt(P), phase + tierIndex
        );
      }
    }

    for (let ring = 0; ring < us.length - 1; ring++) {
      for (let i = 0; i < segs; i++) {
        const a = startVertex + ring * (segs + 1) + i;
        const b = a + 1;
        const c = a + segs + 1;
        const d = c + 1;
        shells.indices.push(a, b, c, b, d, c);
      }
    }

    // Short rim sprays: one on each scallop ridge and one on each shoulder. They start just
    // inside the rim and share the shell's hue so they read as feathered edge tips, not leaves.
    // The slender leader spire is left as clean shells so no scale-like cards appear up top.
    const rimSprays = tierIndex < TREE_TIERS - 1;
    for (let j = 0; rimSprays && j < lobes; j++) {
      for (let k = 0; k < 3; k++) {
        const ridge = k === 1;
        const theta = phase + (j + (k - 1) * 0.24) * period;
        const lobe = lobeStrength(theta, spec);
        const anchorU = ridge ? 0.84 : 0.78;

        surfaceAt(theta, 1, edgePoint);
        surfaceAt(theta, anchorU, P);
        P.y += 0.008;

        direction.copy(edgePoint).sub(P);
        const dist = direction.length();
        direction.normalize();

        const yaw = (k - 1) * 0.2;
        const cy = Math.cos(yaw);
        const sy = Math.sin(yaw);
        T.set(
          direction.x * cy + direction.z * sy,
          direction.y,
          -direction.x * sy + direction.z * cy
        ).normalize();

        sideVec.crossVectors(worldUp, T);
        if (sideVec.lengthSq() < 0.0005) sideVec.set(1, 0, 0);
        sideVec.normalize();
        upVec.crossVectors(T, sideVec).normalize();

        const extra = (ridge ? 0.92 : 0.66) * fringeExtra * fringeScale * (0.9 + random() * 0.22);
        const length = dist + extra;
        const width = length * (ridge ? 0.8 : 0.72);
        // Lie almost flat along the skirt surface so the spray feathers the rim itself,
        // with just a slight twist so the tips catch the night air.
        const rollSign = (j + k + tierIndex) % 2 === 0 ? 1 : -1;
        const roll = rollSign * (1.24 + random() * 0.12);

        // Match the shell surface colour at the anchor, then let the tip catch a little more light.
        colorAt(
          THREE.MathUtils.clamp(
            0.03 + anchorU * 0.15 + lobe * 0.24 + tierT * 0.2 + (lobeShade[j] - 0.9) * 0.2,
            0,
            1
          ),
          baseColorScratch
        );
        baseColorScratch
          .multiplyScalar(
            (0.76 + 0.22 * Math.pow(anchorU, 0.9) + 0.1 * lobe) * lobeShade[j]
          )
          .lerp(sageTint, 0.34)
          .multiplyScalar(1.24);
        const snow = smoothstep(0.68, 0.96, 0.94) * Math.pow(lobe, 2.6) * lobeSnow[j];
        if (snow > 0.012) baseColorScratch.lerp(snowTint, 0.4 * snow);
        else if ((j + k + tierIndex) % 8 === 0) baseColorScratch.lerp(tipTint, 0.12);
        tipColorScratch.copy(baseColorScratch).multiplyScalar(1.1);
        darkColorScratch.copy(baseColorScratch).multiplyScalar(0.9);

        addSprigCard(
          sprigs, P, T, sideVec, upVec, roll,
          length, width, darkColorScratch, tipColorScratch,
          swayWeightAt(P), phase + tierIndex + k * 0.7
        );
      }
    }
  };

  for (let tier = 0; tier < tiers.length; tier++) {
    addTier(tiers[tier]);
  }

  // ---------- Leader spire & small overlapping tip tiers ----------
  addTaperedTube(
    wood,
    (t, out) => out.set(Math.sin(t * 1.9) * 0.03, 9.35 + t * 2.42, Math.cos(t * 1.6) * 0.025),
    (t, out) => out.set(Math.cos(t * 1.9) * 0.06, 2.42, -Math.sin(t * 1.6) * 0.045),
    3,
    5,
    0.16,
    0.012,
    0.7,
    (t, normalY, out) => {
      colorAt(0.35 + 0.4 * t, out);
      out.multiplyScalar(0.72 + 0.26 * Math.max(0, normalY) + 0.1 * t);
    }
  );

  const capSpecs: TierSpec[] = [
    {
      tier: 8, tierT: 0.86, baseY: 10.28, R: 0.46, yTop: 11.42, rTop: 0.07,
      lobes: 5, phase: 0.35, dropBase: 0.12, dropLobe: 0.14, fringeExtra: 0.36, fringeScale: 0.55,
    },
    {
      tier: 9, tierT: 0.9, baseY: 10.72, R: 0.35, yTop: 11.62, rTop: 0.055,
      lobes: 4, phase: 1.1, dropBase: 0.11, dropLobe: 0.13, fringeExtra: 0.34, fringeScale: 0.46,
    },
    {
      tier: 10, tierT: 0.94, baseY: 11.08, R: 0.25, yTop: 11.8, rTop: 0.035,
      lobes: 3, phase: 0.5, dropBase: 0.09, dropLobe: 0.11, fringeExtra: 0.32, fringeScale: 0.4,
    },
    {
      tier: 11, tierT: 0.98, baseY: 11.38, R: 0.16, yTop: 11.94, rTop: 0.02,
      lobes: 3, phase: 1.3, dropBase: 0.07, dropLobe: 0.09, fringeExtra: 0.3, fringeScale: 0.34,
    },
  ];
  for (let i = 0; i < capSpecs.length; i++) {
    addTier(capSpecs[i]);
  }

  // ---------- Trunk peeking out at the base ----------
  addTaperedTube(
    wood,
    (t, out) => out.set(0, 0.05 + t * 1.72, 0),
    (_, out) => out.set(0, 1, 0),
    2,
    8,
    0.38,
    0.23,
    0,
    (t, normalY, out) => {
      out.setRGB(0.075, 0.047, 0.03).multiplyScalar(0.7 + 0.35 * Math.max(0, normalY));
    }
  );

  const shellGeometry = shells.toGeometry();
  shellGeometry.computeVertexNormals();

  return {
    woodGeometry: wood.toGeometry(),
    shellGeometry,
    sprigGeometry: sprigs.toGeometry(),
  };
};
const baseColorScratch = new THREE.Color();
const tipColorScratch = new THREE.Color();
const darkColorScratch = new THREE.Color();

const emberVertexShader = `
  uniform float uTime;
  uniform float uChaos;
  uniform float uPixelRatio;

  attribute vec3 aSwirl;
  attribute float aRandom;
  attribute float aSize;

  varying vec3 vColor;
  varying float vAlpha;

  float cubicInOut(float t) {
    return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) / 2.0;
  }

  void main() {
    float stagger = clamp(uChaos * 1.3 - aRandom * 0.3, 0.0, 1.0);
    float e = cubicInOut(stagger);
    vec3 pos = mix(position, aSwirl, e);

    // Slow orbital drift once the embers are airborne.
    float drift = smoothstep(0.1, 1.0, e);
    float angle = uTime * (0.05 + 0.13 * aRandom) * drift;
    float ca = cos(angle);
    float sa = sin(angle);
    pos.xz = vec2(pos.x * ca - pos.z * sa, pos.x * sa + pos.z * ca);
    pos.y += sin(uTime * (0.45 + aRandom * 0.8) + aRandom * 41.0) * 0.45 * drift;
    pos.x += sin(uTime * 0.33 + aRandom * 23.0) * 0.22 * drift;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float twinkle = 0.6 + 0.4 * sin(uTime * (1.4 + aRandom * 2.2) + aRandom * 80.0);
    float depth = max(4.0, -mvPosition.z);
    gl_PointSize = clamp((1.5 + aSize * 3.2) * uPixelRatio * (26.0 / depth), 0.0, 13.0 * uPixelRatio);

    vec3 warm = mix(vec3(1.0, 0.46, 0.14), vec3(1.0, 0.84, 0.52), fract(aRandom * 7.3));
    vColor = warm * (1.15 + 0.55 * twinkle);
    vAlpha = smoothstep(0.02, 0.28, e) * twinkle;
  }
`;

const emberFragmentShader = `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float r = length(gl_PointCoord - vec2(0.5));
    if (r > 0.5) discard;
    float glow = smoothstep(0.5, 0.06, r);
    gl_FragColor = vec4(vColor, vAlpha * glow * 0.82);
  }
`;

const glintVertexShader = `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uShow;

  attribute float aPhase;
  attribute float aSize;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float wave = 0.5 + 0.5 * sin(uTime * (1.1 + aPhase * 1.8) + aPhase * 90.0);
    float twinkle = pow(wave, 5.0);
    float depth = max(4.0, -mvPosition.z);

    gl_PointSize = clamp((1.3 + aSize * 2.4 + twinkle * 2.6) * uPixelRatio * (26.0 / depth), 0.0, 10.0 * uPixelRatio);
    vColor = mix(vec3(1.0, 0.74, 0.36), vec3(1.0, 0.95, 0.84), aPhase);
    vAlpha = (0.12 + 0.88 * twinkle) * uShow;
  }
`;

const glintFragmentShader = `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float r = length(gl_PointCoord - vec2(0.5));
    if (r > 0.5) discard;
    float glow = smoothstep(0.5, 0.05, r);
    gl_FragColor = vec4(vColor * 1.25, vAlpha * glow);
  }
`;

export const Foliage: React.FC<FoliageProps> = ({ mode }) => {
  const treeGroupRef = useRef<THREE.Group>(null);
  const emberRef = useRef<THREE.Points>(null);
  const glintRef = useRef<THREE.Points>(null);
  const revealRef = useRef(0);

  const { woodGeometry, shellGeometry, sprigGeometry } = useMemo(() => buildTree(), []);

  const sprigTexture = useMemo(() => createSprigTexture(), []);
  const foliageTexture = useMemo(() => createFoliageTexture(), []);

  const uniforms = useMemo<FoliageUniforms>(
    () => ({
      uTime: { value: 0 },
      uDissolve: { value: 1 },
    }),
    []
  );

  const materials = useMemo(() => {
    const boughMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.02,
      envMapIntensity: 0.25,
      side: THREE.DoubleSide,
    });
    patchFoliageMaterial(boughMaterial, uniforms);

    const shellMaterial = new THREE.MeshStandardMaterial({
      map: foliageTexture,
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.0,
      envMapIntensity: 0.34,
      side: THREE.DoubleSide,
    });
    patchFoliageMaterial(shellMaterial, uniforms);

    // The needle sprays are drawn unlit so their bright painted needles stay crisp next to
    // the shaded shells (a lit version fell into deep shadow on the shaded side of the tree).
    const sprigMaterial = new THREE.MeshBasicMaterial({
      map: sprigTexture,
      vertexColors: true,
      alphaTest: 0.3,
      side: THREE.DoubleSide,
    }) as unknown as THREE.MeshStandardMaterial;
    patchFoliageMaterial(sprigMaterial, uniforms);

    return { boughMaterial, shellMaterial, sprigMaterial };
  }, [foliageTexture, sprigTexture, uniforms]);

  useEffect(() => {
    return () => {
      woodGeometry.dispose();
      shellGeometry.dispose();
      sprigGeometry.dispose();
      sprigTexture.dispose();
      foliageTexture.dispose();
      materials.boughMaterial.dispose();
      materials.shellMaterial.dispose();
      materials.sprigMaterial.dispose();
    };
  }, [woodGeometry, shellGeometry, sprigGeometry, sprigTexture, foliageTexture, materials]);

  // ---------- Embers (gift-box mode) ----------
  const emberGeometry = useMemo(() => {
    const random = createRandom(12252026);
    const start = new Float32Array(EMBER_COUNT * 3);
    const swirl = new Float32Array(EMBER_COUNT * 3);
    const rnd = new Float32Array(EMBER_COUNT);
    const size = new Float32Array(EMBER_COUNT);

    for (let i = 0; i < EMBER_COUNT; i++) {
      // Start on the tree's silhouette so the tree appears to dissolve into dust.
      const y = 0.9 + Math.pow(random(), 0.85) * 10.7;
      const maxRadius = treeRadiusAtY(y);
      const radius = maxRadius * (0.35 + 0.65 * Math.pow(random(), 0.5));
      const angle = random() * Math.PI * 2;
      start[i * 3] = Math.cos(angle) * radius;
      start[i * 3 + 1] = y;
      start[i * 3 + 2] = Math.sin(angle) * radius;

      // Swirl cloud in front of and around the tree.
      const theta = random() * Math.PI * 2;
      const phi = Math.acos(2 * random() - 1);
      const r = 3.8 + 10.6 * Math.pow(random(), 0.7);
      swirl[i * 3] = r * Math.sin(phi) * Math.cos(theta) * 1.12;
      swirl[i * 3 + 1] = 6.6 + r * Math.cos(phi) * 0.72;
      swirl[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) * 0.85 + 1.0;

      rnd[i] = random();
      size[i] = 0.35 + Math.pow(random(), 1.6) * 1.25;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(start, 3));
    geometry.setAttribute('aSwirl', new THREE.Float32BufferAttribute(swirl, 3));
    geometry.setAttribute('aRandom', new THREE.Float32BufferAttribute(rnd, 1));
    geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    return geometry;
  }, []);

  const emberUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uChaos: { value: 1 },
      uPixelRatio: { value: 1 },
    }),
    []
  );

  // ---------- Warm glints twinkling in the needles ----------
  const glintGeometry = useMemo(() => {
    const random = createRandom(5152026);
    const position = new Float32Array(GLINT_COUNT * 3);
    const phase = new Float32Array(GLINT_COUNT);
    const size = new Float32Array(GLINT_COUNT);

    for (let i = 0; i < GLINT_COUNT; i++) {
      const y = 1.4 + Math.pow(random(), 0.9) * 9.3;
      const maxRadius = treeRadiusAtY(y);
      const radius = maxRadius * (0.68 + random() * 0.28);
      const angle = random() * Math.PI * 2;
      position[i * 3] = Math.cos(angle) * radius;
      position[i * 3 + 1] = y;
      position[i * 3 + 2] = Math.sin(angle) * radius;
      phase[i] = random();
      size[i] = 0.3 + random() * 0.95;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
    geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    return geometry;
  }, []);

  const glintUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uShow: { value: 0 },
    }),
    []
  );

  useEffect(() => {
    return () => {
      emberGeometry.dispose();
      glintGeometry.dispose();
    };
  }, [emberGeometry, glintGeometry]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const time = state.clock.elapsedTime;
    const pixelRatio = state.gl.getPixelRatio();

    const target = mode === TreeMode.FORMED ? 1 : 0;
    revealRef.current += (target - revealRef.current) * (1 - Math.exp(-dt * 2.35));
    const reveal = THREE.MathUtils.clamp(revealRef.current, 0, 1);
    const chaos = 1 - reveal;

    uniforms.uTime.value = time;
    uniforms.uDissolve.value = chaos;

    emberUniforms.uTime.value = time;
    emberUniforms.uChaos.value = chaos;
    emberUniforms.uPixelRatio.value = pixelRatio;

    glintUniforms.uTime.value = time;
    glintUniforms.uPixelRatio.value = pixelRatio;
    glintUniforms.uShow.value = reveal;

    if (treeGroupRef.current) treeGroupRef.current.visible = reveal > 0.004;
    if (emberRef.current) emberRef.current.visible = chaos > 0.01;
    if (glintRef.current) glintRef.current.visible = reveal > 0.03;
  });

  return (
    <group>
      <group ref={treeGroupRef}>
        <mesh geometry={woodGeometry} material={materials.boughMaterial} castShadow receiveShadow />
        <mesh geometry={shellGeometry} material={materials.shellMaterial} receiveShadow />
        <mesh geometry={sprigGeometry} material={materials.sprigMaterial} />

        <points ref={glintRef} geometry={glintGeometry} frustumCulled={false} renderOrder={3}>
          {/* @ts-ignore custom ShaderMaterial props */}
          <shaderMaterial
            vertexShader={glintVertexShader}
            fragmentShader={glintFragmentShader}
            uniforms={glintUniforms}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </points>
      </group>

      <points ref={emberRef} geometry={emberGeometry} frustumCulled={false} renderOrder={4}>
        {/* @ts-ignore custom ShaderMaterial props */}
        <shaderMaterial
          vertexShader={emberVertexShader}
          fragmentShader={emberFragmentShader}
          uniforms={emberUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
};
