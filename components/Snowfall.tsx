import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface SnowfallProps {
  count?: number;
}

const vertexShader = `
  uniform float uTime;
  uniform float uPixelRatio;

  attribute vec3 aSeed;
  attribute float aSize;
  attribute float aPhase;

  varying float vAlpha;
  varying float vWarm;

  void main() {
    float speed = 0.018 + aSeed.x * 0.022;
    // aSeed.y slowly falls from 1 -> 0 and wraps around, creating endless snowfall.
    float fall = fract(aSeed.y - uTime * speed);

    vec3 pos;
    pos.x = (aSeed.x * 2.0 - 1.0) * 23.0 + sin(uTime * 0.32 + aPhase * 6.2831) * 1.35 + sin(uTime * 0.11 + aSeed.z * 9.0) * 0.55;
    pos.y = -5.0 + fall * 20.5 + sin(uTime * 0.55 + aPhase * 4.0) * 0.22;
    pos.z = -11.0 + aSeed.z * 25.0 + cos(uTime * 0.26 + aPhase * 5.1) * 1.1;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // Fade in at the top and out near the snow, and keep flakes near the camera delicate.
    float topFade = smoothstep(1.0, 0.9, fall);
    float bottomFade = smoothstep(0.0, 0.07, fall);
    float depthFade = smoothstep(2.0, 9.0, -mvPosition.z);
    vAlpha = topFade * bottomFade * (0.3 + 0.7 * aPhase) * (0.35 + 0.65 * depthFade);

    // Some flakes catch the warm lantern glow.
    vWarm = smoothstep(0.72, 1.0, aSeed.y + 0.18 * sin(uTime * 0.3 + aSeed.x * 12.0));

    gl_PointSize = clamp(aSize * uPixelRatio * (250.0 / max(4.0, -mvPosition.z)), 1.5, 22.0 * uPixelRatio);
  }
`;

const fragmentShader = `
  varying float vAlpha;
  varying float vWarm;

  void main() {
    float r = length(gl_PointCoord - vec2(0.5));
    if (r > 0.5) discard;
    float soft = smoothstep(0.5, 0.08, r);
    vec3 cool = vec3(0.93, 0.96, 1.0);
    vec3 warm = vec3(1.0, 0.88, 0.7);
    vec3 color = mix(cool, warm, vWarm) * 1.08;
    gl_FragColor = vec4(color, soft * vAlpha * 0.94);
  }
`;

export const Snowfall: React.FC<SnowfallProps> = ({ count = 1500 }) => {
  const pointsRef = useRef<THREE.Points>(null);

  const { positions, seeds, sizes, phases } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);

    let s = 20261225;
    const random = () => {
      s += 0x6d2b79f5;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), 1 | t);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    for (let i = 0; i < count; i++) {
      seed[i * 3] = random();
      seed[i * 3 + 1] = random();
      seed[i * 3 + 2] = random();
      size[i] = 0.11 + Math.pow(random(), 1.55) * 0.26;
      phase[i] = random();
    }

    return { positions: pos, seeds: seed, sizes: size, phases: phase };
  }, [count]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
    }),
    []
  );

  useFrame((state) => {
    if (!pointsRef.current) return;
    const material = pointsRef.current.material as THREE.ShaderMaterial;
    material.uniforms.uTime.value = state.clock.elapsedTime;
    material.uniforms.uPixelRatio.value = state.gl.getPixelRatio();
  });

  return (
    <points ref={pointsRef} frustumCulled={false} renderOrder={5}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={count} array={positions} itemSize={3} />
        <bufferAttribute attach="attributes-aSeed" count={count} array={seeds} itemSize={3} />
        <bufferAttribute attach="attributes-aSize" count={count} array={sizes} itemSize={1} />
        <bufferAttribute attach="attributes-aPhase" count={count} array={phases} itemSize={1} />
      </bufferGeometry>
      {/* @ts-ignore custom ShaderMaterial props */}
      <shaderMaterial
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.NormalBlending}
      />
    </points>
  );
};
