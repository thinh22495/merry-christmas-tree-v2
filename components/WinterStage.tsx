import React, { useEffect, useMemo } from 'react';
import { Sparkles } from '@react-three/drei';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as THREE from 'three';

interface WinterStageProps {
  mode?: unknown;
}

const MOUND_RADIUS_X = 6.7;
const MOUND_RADIUS_Z = 4.9;
const MOUND_SEMI_Y = 0.72;
const MOUND_CENTER_Y = -0.36;

/** Height of the snow mound surface at local (x, z). */
const moundSurfaceY = (x: number, z: number) => {
  const term =
    1 - (x * x) / (MOUND_RADIUS_X * MOUND_RADIUS_X) - (z * z) / (MOUND_RADIUS_Z * MOUND_RADIUS_Z);
  return MOUND_CENTER_Y + MOUND_SEMI_Y * Math.sqrt(Math.max(0, term));
};

const smoothstep = (edge0: number, edge1: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

/**
 * Soft-edged snowbank geometry: a flattened sphere dome with baked vertex colours
 * and per-vertex alpha so its rim melts into the painted snowfield behind it
 * instead of ending in a hard CG ellipse.
 */
const createSnowMoundGeometry = () => {
  const geometry = new THREE.SphereGeometry(1, 56, 32);
  const position = geometry.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(position.count * 4);

  // Moonlit snow: dimmer and cooler than pure white so it never blooms into a flat disc.
  const centerColor = new THREE.Color('#c6b09d');
  const midColor = new THREE.Color('#a5b6d0');
  const edgeColor = new THREE.Color('#8198b9');
  const scratch = new THREE.Color();

  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const r = Math.min(1, Math.sqrt(x * x + z * z));

    // Warm, faintly lantern-lit snow near the trunk fading to cool moonlit snow.
    const warmth = Math.pow(1 - smoothstep(0.0, 0.7, r), 1.35);
    if (warmth > 0.5) {
      scratch.copy(edgeColor).lerp(midColor, smoothstep(0.4, 0.8, r)).lerp(centerColor, (warmth - 0.5) * 2);
    } else {
      scratch.copy(edgeColor).lerp(midColor, smoothstep(0.4, 0.8, r) * 0.9);
    }

    // Slight top-down lift so the crown of the mound catches the key light.
    const crown = 0.88 + 0.12 * smoothstep(-0.1, 0.45, y);
    colors[i * 4] = scratch.r * crown;
    colors[i * 4 + 1] = scratch.g * crown;
    colors[i * 4 + 2] = scratch.b * crown;
    colors[i * 4 + 3] = 1 - smoothstep(0.72, 1.0, r);
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  return geometry;
};

interface GiftSpec {
  x: number;
  z: number;
  size: [number, number, number];
  color: string;
  rotation: number;
  ribbon?: string;
}

// Two mirrored gift clusters flank the trunk; each side has one hero box, one mid box
// and one small accent box tucked closer to the front.
const GIFTS: GiftSpec[] = [
  { x: -3.65, z: 2.55, size: [1.06, 0.82, 0.94], color: '#b5283a', rotation: 0.34 },
  { x: -4.45, z: 1.4, size: [0.74, 0.62, 0.72], color: '#d6b067', rotation: 0.58, ribbon: '#8c2438' },
  { x: -2.25, z: 3.35, size: [0.6, 0.52, 0.6], color: '#2b4e91', rotation: -0.36 },
  { x: 3.65, z: 2.55, size: [0.98, 0.76, 0.9], color: '#1e6a4e', rotation: -0.34 },
  { x: 4.45, z: 1.4, size: [0.76, 0.64, 0.74], color: '#862142', rotation: -0.56 },
  { x: 2.25, z: 3.35, size: [0.6, 0.52, 0.6], color: '#e6cf9f', rotation: 0.42, ribbon: '#9a2a34' },
];

const GiftBox: React.FC<{ spec: GiftSpec; geometry: THREE.BufferGeometry }> = ({ spec, geometry }) => {
  const [w, h, d] = spec.size;
  const surface = moundSurfaceY(spec.x, spec.z);
  const ribbonColor = spec.ribbon ?? '#efc66d';
  const band = Math.max(0.1, Math.min(w, d) * 0.16);

  return (
    <group position={[spec.x, surface + h / 2 + 0.01, spec.z]} rotation={[0, spec.rotation, 0]}>
      <mesh geometry={geometry} scale={spec.size} castShadow receiveShadow>
        <meshStandardMaterial color={spec.color} roughness={0.5} metalness={0.08} envMapIntensity={0.7} />
      </mesh>

      {/* Crossed silk ribbons */}
      <mesh position={[0, 0, 0]} castShadow>
        <boxGeometry args={[band, h * 1.03, d * 1.025]} />
        <meshStandardMaterial color={ribbonColor} roughness={0.3} metalness={0.55} envMapIntensity={1.1} />
      </mesh>
      <mesh position={[0, 0, 0]} castShadow>
        <boxGeometry args={[w * 1.025, h * 1.03, band]} />
        <meshStandardMaterial color={ribbonColor} roughness={0.3} metalness={0.55} envMapIntensity={1.1} />
      </mesh>

      {/* Bow loops */}
      <group position={[0, h / 2 + 0.06, 0]}>
        <mesh position={[-0.12, 0.03, 0]} rotation={[0, 0, 0.65]} scale={[1.25, 0.8, 0.55]} castShadow>
          <torusGeometry args={[0.11, 0.038, 6, 14]} />
          <meshStandardMaterial color={ribbonColor} roughness={0.28} metalness={0.6} envMapIntensity={1.2} />
        </mesh>
        <mesh position={[0.12, 0.03, 0]} rotation={[0, 0, -0.65]} scale={[1.25, 0.8, 0.55]} castShadow>
          <torusGeometry args={[0.11, 0.038, 6, 14]} />
          <meshStandardMaterial color={ribbonColor} roughness={0.28} metalness={0.6} envMapIntensity={1.2} />
        </mesh>
        <mesh castShadow>
          <sphereGeometry args={[0.07, 10, 8]} />
          <meshStandardMaterial color={ribbonColor} roughness={0.28} metalness={0.65} envMapIntensity={1.2} />
        </mesh>
      </group>
    </group>
  );
};

// A symmetric pair of outer lanterns frames the tree, two smaller ones warm the gift
// clusters, and a single low lantern anchors the front centre.
const LANTERNS: Array<{ x: number; z: number; scale: number }> = [
  { x: -5.0, z: 1.15, scale: 0.95 },
  { x: 5.0, z: 1.15, scale: 0.95 },
  { x: -3.3, z: 3.35, scale: 0.8 },
  { x: 3.3, z: 3.35, scale: 0.8 },
  { x: 0, z: 4.25, scale: 0.72 },
];

const Lantern: React.FC<{ x: number; z: number; scale: number }> = ({ x, z, scale }) => {
  const y = moundSurfaceY(x, z);
  return (
    <group position={[x, y, z]} scale={scale}>
      {/* Base */}
      <mesh position={[0, 0.07, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.19, 0.14, 12]} />
        <meshStandardMaterial color="#3a2620" roughness={0.75} metalness={0.25} />
      </mesh>
      {/* Warm glass body */}
      <mesh position={[0, 0.34, 0]}>
        <capsuleGeometry args={[0.115, 0.22, 4, 10]} />
        <meshStandardMaterial
          color="#ffd894"
          emissive="#ffb657"
          emissiveIntensity={2.4}
          roughness={0.35}
          toneMapped={false}
        />
      </mesh>
      {/* Top cap */}
      <mesh position={[0, 0.55, 0]}>
        <coneGeometry args={[0.17, 0.16, 10]} />
        <meshStandardMaterial color="#33201b" roughness={0.65} metalness={0.3} />
      </mesh>
      {/* Handle */}
      <mesh position={[0, 0.66, 0]} rotation={[0, 0, Math.PI / 2]}>
        <torusGeometry args={[0.055, 0.014, 5, 12]} />
        <meshStandardMaterial color="#d8a94f" metalness={0.9} roughness={0.28} envMapIntensity={1.4} />
      </mesh>
    </group>
  );
};

export const WinterStage: React.FC<WinterStageProps> = () => {
  const moundGeometry = useMemo(() => createSnowMoundGeometry(), []);
  const giftGeometry = useMemo(() => new RoundedBoxGeometry(1, 1, 1, 2, 0.055), []);

  useEffect(() => {
    return () => {
      moundGeometry.dispose();
      giftGeometry.dispose();
    };
  }, [moundGeometry, giftGeometry]);

  const moundScale = useMemo<[number, number, number]>(
    () => [MOUND_RADIUS_X, MOUND_SEMI_Y, MOUND_RADIUS_Z],
    []
  );

  return (
    <group>
      {/* Soft-edged snowbank the tree grows out of — its rim fades into the painted snowfield */}
      <mesh
        position={[0, MOUND_CENTER_Y, 0]}
        scale={moundScale}
        geometry={moundGeometry}
        receiveShadow
        renderOrder={-1}
      >
        <meshStandardMaterial
          vertexColors
          transparent
          depthWrite={false}
          roughness={1}
          metalness={0}
          envMapIntensity={0.16}
        />
      </mesh>

      {/* Wrapped gifts tucked into the snow */}
      {GIFTS.map((gift, index) => (
        <GiftBox key={index} spec={gift} geometry={giftGeometry} />
      ))}

      {/* Little warm lanterns (emissive glass glows through bloom, no extra lights needed) */}
      {LANTERNS.map((lantern, index) => (
        <Lantern key={index} {...lantern} />
      ))}

      {/* Snow crystals glinting in the light */}
      <Sparkles
        count={48}
        scale={[8.5, 0.5, 6]}
        position={[0, 0.55, 0.6]}
        size={1.9}
        speed={0.14}
        opacity={0.38}
        color="#fff1d6"
        noise={0.45}
      />
    </group>
  );
};
