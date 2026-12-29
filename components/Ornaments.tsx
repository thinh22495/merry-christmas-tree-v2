import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TreeMode } from '../types';
import {
  TREE_TIERS,
  getTierProfile,
  tierSurfacePoint,
  treeOuterRadiusAt,
} from './treeShape';

interface OrnamentsProps {
  mode: TreeMode;
  count: number;
}

type LightColorName = 'warm' | 'amber' | 'ruby' | 'ice' | 'emerald' | 'violet';

interface BallData {
  chaos: THREE.Vector3;
  target: THREE.Vector3;
  current: THREE.Vector3;
  color: THREE.Color;
  scale: number;
  speed: number;
  phase: number;
}

interface GiftData {
  chaos: THREE.Vector3;
  target: THREE.Vector3;
  current: THREE.Vector3;
  color: THREE.Color;
  ribbonColor: THREE.Color;
  scale: number;
  speed: number;
  phase: number;
}

interface BowData {
  chaos: THREE.Vector3;
  target: THREE.Vector3;
  current: THREE.Vector3;
  facing: THREE.Quaternion;
  color: THREE.Color;
  scale: number;
  speed: number;
  phase: number;
}

interface LightData {
  chaos: THREE.Vector3;
  target: THREE.Vector3;
  current: THREE.Vector3;
  color: THREE.Color;
  scale: number;
  speed: number;
  phase: number;
}

const LIGHT_COLORS: Record<LightColorName, [number, number, number]> = {
  warm: [2.9, 1.72, 0.72],
  amber: [3.0, 1.15, 0.36],
  ruby: [2.8, 0.52, 0.42],
  ice: [1.25, 1.9, 2.75],
  emerald: [0.72, 2.45, 1.3],
  violet: [1.85, 0.9, 2.95],
};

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

const randomSpherePoint = (random: () => number, minR: number, maxR: number, lift = 6) => {
  const r = minR + random() * (maxR - minR);
  const theta = random() * Math.PI * 2;
  const phi = Math.acos(2 * random() - 1);
  return new THREE.Vector3(
    r * Math.sin(phi) * Math.cos(theta),
    r * Math.sin(phi) * Math.sin(theta) + lift,
    r * Math.cos(phi)
  );
};

const BALL_PALETTE: Record<string, string> = {
  ruby: '#b91c32',
  scarlet: '#d2372f',
  gold: '#e2ad42',
  champagne: '#f5e2bd',
  copper: '#c06a34',
  emerald: '#0f8a63',
  pine: '#1c6b4a',
  teal: '#1b8a8f',
  blue: '#2a56a8',
  sapphire: '#1f3f8f',
  violet: '#7d4bb0',
  lilac: '#b58ad6',
  berry: '#9c2150',
  rose: '#e09aa0',
  coral: '#e86a5a',
  ivory: '#fff1d6',
  silver: '#cfd9e6',
};

/** Weighted colour rhythm repeated around every tier so no hue clumps on one side. */
const BALL_CYCLE = [
  'ruby', 'gold', 'emerald', 'champagne', 'scarlet', 'sapphire', 'gold', 'rose',
  'copper', 'teal', 'ruby', 'violet', 'gold', 'pine', 'coral', 'blue',
  'berry', 'gold', 'lilac', 'ruby', 'emerald', 'ivory', 'scarlet', 'silver',
];

const GIFT_PALETTE = [
  '#b22032', '#1b6046', '#d9b56a', '#77243f', '#274b8c',
  '#c8542f', '#2f8a80', '#84408f', '#efe0c2', '#b8324a',
];

const RIBBON_PALETTE = ['#f3cf7f', '#fff1d0', '#d7deea', '#e36a5c', '#9fe3cf'];

const BOW_PALETTE = [
  '#eac36a', '#c22e3c', '#f7ead2', '#2f9077', '#3d5fbd',
  '#e6a0a8', '#c06a34', '#9a63c4', '#248f95',
];

/** A warm strand with evenly dotted jewel-tone accents for a classic colourful glow. */
const LIGHT_PATTERN: LightColorName[] = [
  'warm', 'amber', 'emerald', 'warm', 'ruby', 'warm', 'ice', 'warm', 'violet', 'amber',
  'warm', 'warm', 'ruby', 'emerald', 'warm', 'ice', 'amber', 'warm', 'violet', 'warm',
];

/**
 * A stylised ribbon bow facing +Z: two puffed loops, a centre knot and two trailing tails.
 * Merged once so every bow on the tree shares one instanced draw call.
 */
const createBowGeometry = () => {
  const loop = (side: number) => {
    const g = new THREE.TorusGeometry(0.3, 0.115, 6, 12);
    g.scale(1.18, 0.86, 0.62);
    g.rotateY(side * -0.32);
    g.translate(side * 0.36, 0.06, 0.02);
    return g;
  };

  const knot = new THREE.SphereGeometry(0.145, 8, 6);
  knot.scale(0.95, 0.95, 0.85);
  knot.translate(0, 0.02, 0.12);

  const tail = (side: number) => {
    const g = new THREE.BoxGeometry(0.125, 0.5, 0.05);
    g.rotateZ(side * 0.5);
    g.translate(side * 0.22, -0.3, 0.03);
    return g;
  };

  const merged = mergeGeometries([loop(-1), loop(1), knot, tail(-1), tail(1)], false);
  return merged ?? new THREE.TorusGeometry(0.28, 0.11, 6, 12);
};

export const Ornaments: React.FC<OrnamentsProps> = ({ mode, count }) => {
  const ballsRef = useRef<THREE.InstancedMesh>(null);
  const capsRef = useRef<THREE.InstancedMesh>(null);
  const giftsRef = useRef<THREE.InstancedMesh>(null);
  const ribbonsHRef = useRef<THREE.InstancedMesh>(null);
  const ribbonsVRef = useRef<THREE.InstancedMesh>(null);
  const bowsRef = useRef<THREE.InstancedMesh>(null);
  const lightsRef = useRef<THREE.InstancedMesh>(null);
  const garlandRef = useRef<THREE.Mesh>(null);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const upVector = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const radialVector = useMemo(() => new THREE.Vector3(), []);
  const quaternion = useMemo(() => new THREE.Quaternion(), []);
  const bowRight = useMemo(() => new THREE.Vector3(), []);
  const bowBasis = useMemo(() => new THREE.Matrix4(), []);
  const wobble = useMemo(() => new THREE.Quaternion(), []);
  const wobbleEuler = useMemo(() => new THREE.Euler(), []);

  const bowGeometry = useMemo(() => createBowGeometry(), []);

  const { ballsData, giftsData, bowsData, lightsData, garlandGeometry } = useMemo(() => {
    const random = createRandom(987654321);

    // ---------- Glass & metallic baubles ----------
    // One hero bauble per scalloped bough ridge plus a petite jewel tucked into each valley,
    // tier by tier, so colour and sparkle stay even all the way around the tree.
    const balls: BallData[] = [];
    for (let tier = 0; tier < TREE_TIERS; tier++) {
      const profile = getTierProfile(tier);
      const sizeScale = 0.6 + 0.4 * Math.min(1, profile.R / 4.6);
      const period = (Math.PI * 2) / profile.lobes;

      for (let j = 0; j < profile.lobes; j++) {
        const theta = profile.phase + j * period;
        const atRim = tierSurfacePoint(profile, theta, 0.92);
        const statement = (j * 2 + tier) % 5 === 0;
        const scale = (statement ? 0.2 + random() * 0.045 : 0.112 + random() * 0.036) * sizeScale;
        const radius = atRim.radius + scale * 0.35 + 0.05;
        const colorName = BALL_CYCLE[(j + tier * 5) % BALL_CYCLE.length];

        balls.push({
          chaos: randomSpherePoint(random, 12, 24),
          target: new THREE.Vector3(
            Math.cos(theta) * radius,
            atRim.y - 0.045 - scale * 0.22,
            Math.sin(theta) * radius
          ),
          current: randomSpherePoint(random, 12, 24),
          color: new THREE.Color(BALL_PALETTE[colorName]),
          scale,
          speed: 0.9 + random() * 0.8,
          phase: random(),
        });

        // Petite valley bauble hanging from the higher valley rim between two ridges.
        const valleyTheta = profile.phase + (j + 0.5) * period;
        const atValley = tierSurfacePoint(profile, valleyTheta, 0.985);
        const valleyScale = (0.062 + random() * 0.034) * sizeScale;
        const valleyRadius = atValley.radius + valleyScale * 0.4 + 0.04;
        const valleyColor = BALL_CYCLE[(j * 3 + tier * 7 + 4) % BALL_CYCLE.length];

        balls.push({
          chaos: randomSpherePoint(random, 12, 24),
          target: new THREE.Vector3(
            Math.cos(valleyTheta) * valleyRadius,
            atValley.y - 0.02 - valleyScale * 0.2,
            Math.sin(valleyTheta) * valleyRadius
          ),
          current: randomSpherePoint(random, 12, 24),
          color: new THREE.Color(BALL_PALETTE[valleyColor]),
          scale: valleyScale,
          speed: 0.95 + random() * 0.8,
          phase: random(),
        });
      }
    }

    // ---------- Tiny wrapped gift boxes ----------
    // Five per tier nestled in the valleys between ridges, evenly spaced around the cone and
    // tied with mixed-colour ribbons.
    const gifts: GiftData[] = [];
    const giftsPerTier = 5;
    let giftIndex = 0;
    for (let tier = 0; tier < TREE_TIERS; tier++) {
      const profile = getTierProfile(tier);
      const sizeScale = 0.62 + 0.38 * Math.min(1, profile.R / 4.6);
      const period = (Math.PI * 2) / profile.lobes;

      for (let m = 0; m < giftsPerTier; m++) {
        const valleyIndex =
          Math.floor(((m + 0.5) / giftsPerTier) * profile.lobes + tier * 0.37) % profile.lobes;
        const theta = profile.phase + (valleyIndex + 0.5) * period;
        const atValley = tierSurfacePoint(profile, theta, 0.92);
        const scale = (0.17 + random() * 0.085) * sizeScale;
        const radius = atValley.radius + 0.1 + scale * 0.25;

        gifts.push({
          chaos: randomSpherePoint(random, 13, 25),
          target: new THREE.Vector3(Math.cos(theta) * radius, atValley.y - 0.02, Math.sin(theta) * radius),
          current: randomSpherePoint(random, 13, 25),
          color: new THREE.Color(GIFT_PALETTE[(giftIndex * 3 + tier) % GIFT_PALETTE.length]),
          ribbonColor: new THREE.Color(RIBBON_PALETTE[(giftIndex + tier * 2) % RIBBON_PALETTE.length]),
          scale,
          speed: 0.85 + random() * 0.7,
          phase: random(),
        });
        giftIndex++;
      }
    }

    // ---------- Ribbon bows pinned to the bough ridges ----------
    // Four per tier, facing outward from the ridge tips so they read as jaunty hand-tied bows.
    const bows: BowData[] = [];
    const bowsPerTier = 4;
    let bowIndex = 0;
    for (let tier = 0; tier < TREE_TIERS; tier++) {
      const profile = getTierProfile(tier);
      const sizeScale = 0.62 + 0.38 * Math.min(1, profile.R / 4.6);
      const period = (Math.PI * 2) / profile.lobes;

      for (let m = 0; m < bowsPerTier; m++) {
        const ridgeIndex =
          Math.round(((m + 0.5) / bowsPerTier) * profile.lobes + tier * 0.61) % profile.lobes;
        const theta = profile.phase + ridgeIndex * period;
        const atRidge = tierSurfacePoint(profile, theta, 0.99);
        const scale = (0.2 + random() * 0.06) * sizeScale;
        const radius = atRidge.radius + 0.05 + scale * 0.35;

        radialVector.set(Math.cos(theta), 0, Math.sin(theta));
        bowRight.crossVectors(upVector, radialVector).normalize();
        bowBasis.makeBasis(bowRight, upVector, radialVector);

        bows.push({
          chaos: randomSpherePoint(random, 12, 24, 6.5),
          target: new THREE.Vector3(
            radialVector.x * radius,
            atRidge.y + 0.05,
            radialVector.z * radius
          ),
          current: randomSpherePoint(random, 12, 24, 6.5),
          facing: new THREE.Quaternion().setFromRotationMatrix(bowBasis),
          color: new THREE.Color(BOW_PALETTE[(bowIndex * 2 + tier) % BOW_PALETTE.length]),
          scale,
          speed: 0.8 + random() * 0.6,
          phase: random(),
        });
        bowIndex++;
      }
    }

    // ---------- Spiral fairy-light garland ----------
    // Nearly five even turns from the lowest skirt to the spire, threaded just outside the
    // sculpted foliage so the strand kisses each scalloped rim instead of floating.
    const lightsCount = Math.round(count * 0.24) + 12;
    const lights: LightData[] = [];
    const turns = 4.9;

    for (let i = 0; i < lightsCount; i++) {
      const t = i / (lightsCount - 1);
      const angle = t * turns * Math.PI * 2 + 0.65;
      const y = 1.5 + t * 8.6 + (random() - 0.5) * 0.04;
      const radius = treeOuterRadiusAt(y, angle) + 0.105 + (random() - 0.5) * 0.035;
      const colorName = LIGHT_PATTERN[i % LIGHT_PATTERN.length];

      lights.push({
        chaos: randomSpherePoint(random, 12, 24),
        target: new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius),
        current: randomSpherePoint(random, 12, 24),
        color: new THREE.Color().setRGB(...LIGHT_COLORS[colorName]),
        scale: 0.055 + random() * 0.02,
        speed: 1.25 + random() * 0.8,
        phase: random(),
      });
    }

    const curve = new THREE.CatmullRomCurve3(lights.map((light) => light.target.clone()));
    const garland = new THREE.TubeGeometry(curve, 300, 0.016, 5, false);

    return {
      ballsData: balls,
      giftsData: gifts,
      bowsData: bows,
      lightsData: lights,
      garlandGeometry: garland,
    };
  }, [count, bowBasis, bowRight, radialVector, upVector]);

  useEffect(() => {
    return () => {
      garlandGeometry.dispose();
      bowGeometry.dispose();
    };
  }, [garlandGeometry, bowGeometry]);

  useLayoutEffect(() => {
    if (ballsRef.current) {
      ballsRef.current.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      ballsData.forEach((ball, index) => {
        ballsRef.current!.setColorAt(index, ball.color);
      });
      if (ballsRef.current.instanceColor) ballsRef.current.instanceColor.needsUpdate = true;
    }

    if (capsRef.current) capsRef.current.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (giftsRef.current) {
      giftsRef.current.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      giftsData.forEach((gift, index) => {
        giftsRef.current!.setColorAt(index, gift.color);
      });
      if (giftsRef.current.instanceColor) giftsRef.current.instanceColor.needsUpdate = true;
    }
    if (ribbonsHRef.current) {
      ribbonsHRef.current.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      giftsData.forEach((gift, index) => {
        ribbonsHRef.current!.setColorAt(index, gift.ribbonColor);
      });
      if (ribbonsHRef.current.instanceColor) ribbonsHRef.current.instanceColor.needsUpdate = true;
    }
    if (ribbonsVRef.current) {
      ribbonsVRef.current.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      giftsData.forEach((gift, index) => {
        ribbonsVRef.current!.setColorAt(index, gift.ribbonColor);
      });
      if (ribbonsVRef.current.instanceColor) ribbonsVRef.current.instanceColor.needsUpdate = true;
    }
    if (bowsRef.current) {
      bowsRef.current.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      bowsData.forEach((bow, index) => {
        bowsRef.current!.setColorAt(index, bow.color);
      });
      if (bowsRef.current.instanceColor) bowsRef.current.instanceColor.needsUpdate = true;
    }

    if (lightsRef.current) {
      lightsRef.current.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      lightsData.forEach((light, index) => {
        lightsRef.current!.setColorAt(index, light.color);
      });
      if (lightsRef.current.instanceColor) lightsRef.current.instanceColor.needsUpdate = true;
    }
  }, [ballsData, giftsData, bowsData, lightsData]);

  useFrame((state, delta) => {
    const time = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    const isFormed = mode === TreeMode.FORMED;
    const ease = 1 - Math.exp(-dt * 1.45);

    // ---------- Baubles + their little golden caps ----------
    if (ballsRef.current && capsRef.current) {
      for (let i = 0; i < ballsData.length; i++) {
        const d = ballsData[i];
        const destination = isFormed ? d.target : d.chaos;
        d.current.lerp(destination, ease * d.speed);

        dummy.position.copy(d.current);
        if (isFormed) {
          dummy.position.y += Math.sin(time * 1.05 + d.phase * 6.2831) * 0.012;
        }
        dummy.quaternion.identity();
        dummy.scale.setScalar(d.scale);
        dummy.updateMatrix();
        ballsRef.current.setMatrixAt(i, dummy.matrix);

        radialVector.set(d.current.x, 0, d.current.z);
        if (radialVector.lengthSq() < 0.0001) radialVector.set(0, 0, 1);
        radialVector.normalize();
        quaternion.setFromUnitVectors(upVector, radialVector);

        dummy.position.copy(d.current).addScaledVector(radialVector, d.scale * 0.98);
        dummy.quaternion.copy(quaternion);
        dummy.scale.set(d.scale * 0.34, d.scale * 0.32, d.scale * 0.34);
        dummy.updateMatrix();
        capsRef.current.setMatrixAt(i, dummy.matrix);
      }
      ballsRef.current.instanceMatrix.needsUpdate = true;
      capsRef.current.instanceMatrix.needsUpdate = true;
    }

    // ---------- Wrapped gift boxes + ribbons ----------
    if (giftsRef.current && ribbonsHRef.current && ribbonsVRef.current) {
      for (let i = 0; i < giftsData.length; i++) {
        const d = giftsData[i];
        const destination = isFormed ? d.target : d.chaos;
        d.current.lerp(destination, ease * d.speed);

        dummy.position.copy(d.current);
        dummy.rotation.set(
          Math.sin(time * 0.55 + d.phase * 6.2831) * 0.22,
          time * 0.25 + d.phase * 6.2831,
          Math.cos(time * 0.47 + d.phase * 5.1) * 0.14
        );
        dummy.quaternion.setFromEuler(dummy.rotation);

        dummy.scale.setScalar(d.scale);
        dummy.updateMatrix();
        giftsRef.current.setMatrixAt(i, dummy.matrix);

        dummy.scale.set(d.scale * 1.045, d.scale * 0.2, d.scale * 1.045);
        dummy.updateMatrix();
        ribbonsHRef.current.setMatrixAt(i, dummy.matrix);

        dummy.scale.set(d.scale * 0.2, d.scale * 1.045, d.scale * 1.045);
        dummy.updateMatrix();
        ribbonsVRef.current.setMatrixAt(i, dummy.matrix);
      }
      giftsRef.current.instanceMatrix.needsUpdate = true;
      ribbonsHRef.current.instanceMatrix.needsUpdate = true;
      ribbonsVRef.current.instanceMatrix.needsUpdate = true;
    }

    // ---------- Ribbon bows ----------
    if (bowsRef.current) {
      for (let i = 0; i < bowsData.length; i++) {
        const d = bowsData[i];
        const destination = isFormed ? d.target : d.chaos;
        d.current.lerp(destination, ease * d.speed);

        dummy.position.copy(d.current);
        if (isFormed) {
          dummy.quaternion.copy(d.facing);
          wobbleEuler.set(
            0,
            0,
            Math.sin(time * 1.15 + d.phase * 6.2831) * 0.07
          );
          wobble.setFromEuler(wobbleEuler);
          dummy.quaternion.multiply(wobble);
        } else {
          dummy.rotation.set(
            time * 0.5 + d.phase * 6.2831,
            time * 0.65 + d.phase * 4.2,
            Math.sin(time * 0.7 + d.phase * 5.1) * 0.4
          );
        }
        dummy.scale.setScalar(d.scale);
        dummy.updateMatrix();
        bowsRef.current.setMatrixAt(i, dummy.matrix);
      }
      bowsRef.current.instanceMatrix.needsUpdate = true;
    }

    // ---------- Twinkling fairy lights ----------
    if (lightsRef.current) {
      for (let i = 0; i < lightsData.length; i++) {
        const d = lightsData[i];
        const destination = isFormed ? d.target : d.chaos;
        d.current.lerp(destination, ease * d.speed * 1.07);

        dummy.position.copy(d.current);
        dummy.quaternion.identity();

        const pulse = isFormed ? 0.8 + 0.28 * (0.5 + 0.5 * Math.sin(time * 2.15 + d.phase * 6.2831)) : 1;
        dummy.scale.setScalar(d.scale * pulse);
        dummy.updateMatrix();
        lightsRef.current.setMatrixAt(i, dummy.matrix);
      }
      lightsRef.current.instanceMatrix.needsUpdate = true;
    }

    // ---------- Golden spiral garland thread ----------
    if (garlandRef.current) {
      const currentScale = garlandRef.current.scale.x;
      const nextScale = THREE.MathUtils.lerp(currentScale, isFormed ? 1 : 0.0001, 1 - Math.exp(-dt * 2.2));
      garlandRef.current.scale.setScalar(Math.max(0.0001, nextScale));
      garlandRef.current.visible = nextScale > 0.02;
    }
  });

  return (
    <>
      {/* Glossy, lacquered baubles */}
      <instancedMesh ref={ballsRef} args={[undefined, undefined, ballsData.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 18, 12]} />
        <meshPhysicalMaterial
          roughness={0.12}
          metalness={0.52}
          clearcoat={1}
          clearcoatRoughness={0.08}
          envMapIntensity={1.55}
        />
      </instancedMesh>

      {/* Golden bauble caps */}
      <instancedMesh ref={capsRef} args={[undefined, undefined, ballsData.length]} frustumCulled={false}>
        <cylinderGeometry args={[1, 1, 1, 8]} />
        <meshStandardMaterial color="#dcb35b" metalness={1} roughness={0.24} envMapIntensity={1.5} />
      </instancedMesh>

      {/* Tiny gift boxes */}
      <instancedMesh ref={giftsRef} args={[undefined, undefined, giftsData.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial roughness={0.42} metalness={0.16} envMapIntensity={0.9} />
      </instancedMesh>

      {/* Mixed-colour ribbons on the gift boxes */}
      <instancedMesh ref={ribbonsHRef} args={[undefined, undefined, giftsData.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" metalness={0.62} roughness={0.3} envMapIntensity={1.25} />
      </instancedMesh>
      <instancedMesh ref={ribbonsVRef} args={[undefined, undefined, giftsData.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#ffffff" metalness={0.62} roughness={0.3} envMapIntensity={1.25} />
      </instancedMesh>

      {/* Hand-tied ribbon bows pinned along the boughs */}
      <instancedMesh
        ref={bowsRef}
        args={[bowGeometry, undefined, bowsData.length]}
        frustumCulled={false}
      >
        <meshStandardMaterial roughness={0.46} metalness={0.24} envMapIntensity={1.15} />
      </instancedMesh>

      {/* HDR emissive fairy lights — picked up by the bloom pass */}
      <instancedMesh ref={lightsRef} args={[undefined, undefined, lightsData.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>

      {/* Warm golden wire carrying the lights */}
      <mesh ref={garlandRef} geometry={garlandGeometry} frustumCulled={false}>
        <meshStandardMaterial
          color="#d9a94f"
          emissive="#ffb85c"
          emissiveIntensity={0.35}
          metalness={0.85}
          roughness={0.32}
          envMapIntensity={1.2}
        />
      </mesh>
    </>
  );
};
