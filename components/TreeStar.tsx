import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { TreeMode } from '../types';

interface TreeStarProps {
  mode: TreeMode;
}

const createStarShape = (outerRadius: number, innerRadius: number) => {
  const shape = new THREE.Shape();
  const points = 5;

  for (let i = 0; i < points * 2; i++) {
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const radius = i % 2 === 0 ? outerRadius : innerRadius;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;

    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
};

const createHaloTexture = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    gradient.addColorStop(0, 'rgba(255, 244, 210, 1)');
    gradient.addColorStop(0.12, 'rgba(255, 224, 155, 0.85)');
    gradient.addColorStop(0.32, 'rgba(255, 184, 96, 0.34)');
    gradient.addColorStop(0.62, 'rgba(255, 150, 70, 0.1)');
    gradient.addColorStop(1, 'rgba(255, 150, 70, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

export const TreeStar: React.FC<TreeStarProps> = ({ mode }) => {
  const starRef = useRef<THREE.Group>(null);
  const innerStarRef = useRef<THREE.Mesh>(null);
  const haloRef = useRef<THREE.Sprite>(null);
  const lightRef = useRef<THREE.PointLight>(null);
  const facingDummy = useMemo(() => new THREE.Object3D(), []);
  const haloMaterialRef = useRef<THREE.SpriteMaterial>(null);

  const outerShape = useMemo(() => createStarShape(0.86, 0.34), []);
  const innerShape = useMemo(() => createStarShape(0.56, 0.21), []);
  const haloTexture = useMemo(() => createHaloTexture(), []);

  const formedPos = useMemo(() => new THREE.Vector3(0, 12.55, 0), []);
  const chaosPos = useMemo(() => new THREE.Vector3(9.5, 15.5, 4.5), []);

  const extrudeSettings = useMemo(
    () => ({
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.07,
      bevelSize: 0.07,
      bevelSegments: 3,
      curveSegments: 2,
    }),
    []
  );

  useFrame((state, delta) => {
    if (!starRef.current) return;
    const dt = Math.min(delta, 0.05);
    const isFormed = mode === TreeMode.FORMED;
    const time = state.clock.elapsedTime;

    if (isFormed) {
      const bob = Math.sin(time * 1.65) * 0.09;
      const targetY = formedPos.y + bob;
      starRef.current.position.x = THREE.MathUtils.lerp(starRef.current.position.x, formedPos.x, 1 - Math.exp(-dt * 2.2));
      starRef.current.position.y = THREE.MathUtils.lerp(starRef.current.position.y, targetY, 1 - Math.exp(-dt * 2.2));
      starRef.current.position.z = THREE.MathUtils.lerp(starRef.current.position.z, formedPos.z, 1 - Math.exp(-dt * 2.2));

      // Keep the star upright and facing the camera while orbiting the tree. Yaw only, so the
      // top point always stays on top instead of rolling toward a camera that sits above it.
      facingDummy.position.copy(starRef.current.position);
      facingDummy.lookAt(state.camera.position.x, starRef.current.position.y, state.camera.position.z);
      starRef.current.quaternion.slerp(facingDummy.quaternion, 1 - Math.exp(-dt * 5));
    } else {
      starRef.current.position.lerp(chaosPos, 1 - Math.exp(-dt * 1.5));
      starRef.current.rotation.x += dt * 1.8;
      starRef.current.rotation.y += dt * 2.5;
      starRef.current.rotation.z += dt * 0.7;
    }

    if (innerStarRef.current) {
      // Gentle shimmer around upright — never a full spin that would read as an inverted star.
      innerStarRef.current.rotation.z = Math.sin(time * 1.15) * 0.16;
      const innerPulse = 1 + Math.sin(time * 2.4) * 0.045;
      innerStarRef.current.scale.setScalar(innerPulse);
    }

    if (haloRef.current) {
      const haloPulse = 1 + Math.sin(time * 2.1) * 0.055;
      const currentScale = haloRef.current.scale.x;
      const targetScale = 3.7 * haloPulse;
      const nextScale = THREE.MathUtils.lerp(currentScale, targetScale, 1 - Math.exp(-dt * 3));
      haloRef.current.scale.set(nextScale, nextScale, 1);
    }

    if (haloMaterialRef.current) {
      const targetOpacity = isFormed ? 0.46 + Math.sin(time * 2.1) * 0.06 : 0.16;
      haloMaterialRef.current.opacity = THREE.MathUtils.lerp(
        haloMaterialRef.current.opacity,
        targetOpacity,
        1 - Math.exp(-dt * 2.5)
      );
    }

    if (lightRef.current) {
      const pulse = 11 + Math.sin(time * 2.6) * 2.2;
      lightRef.current.intensity = THREE.MathUtils.lerp(
        lightRef.current.intensity,
        isFormed ? pulse : 7,
        1 - Math.exp(-dt * 2)
      );
    }
  });

  return (
    <group ref={starRef} position={[0, 12.55, 0]}>
      {/* Warm halo behind the star */}
      <sprite ref={haloRef} scale={[3.7, 3.7, 1]} position={[0, 0, -0.35]}>
        <spriteMaterial
          ref={haloMaterialRef}
          map={haloTexture}
          color="#ffd485"
          transparent
          opacity={0.46}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </sprite>

      {/* Sculpted golden star */}
      <mesh castShadow>
        <extrudeGeometry args={[outerShape, extrudeSettings]} />
        <meshPhysicalMaterial
          color="#e8b44a"
          emissive="#ffa737"
          emissiveIntensity={0.42}
          metalness={0.88}
          roughness={0.17}
          clearcoat={0.9}
          clearcoatRoughness={0.16}
          envMapIntensity={1.9}
        />
      </mesh>

      {/* Bright inner star */}
      <mesh ref={innerStarRef} position={[0, 0, 0.17]}>
        <extrudeGeometry args={[innerShape, { ...extrudeSettings, depth: 0.08 }]} />
        <meshBasicMaterial color={new THREE.Color().setRGB(1.5, 1.12, 0.5)} toneMapped={false} />
      </mesh>

      {/* Sparkling star dust */}
      <Sparkles count={20} scale={[2.7, 2.7, 2.2]} size={3.6} speed={0.3} opacity={0.6} color="#ffe3a8" noise={0.7} />

      {/* Physical light that softly washes the top of the tree */}
      <pointLight ref={lightRef} color="#ffd07c" intensity={11} distance={10} decay={2} />
    </group>
  );
};
