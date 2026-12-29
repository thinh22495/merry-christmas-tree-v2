import React, { useEffect, useMemo, useRef } from 'react';
import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette, Noise, SMAA, ToneMapping } from '@react-three/postprocessing';
import { BlendFunction, ToneMappingMode } from 'postprocessing';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Foliage } from './Foliage';
import { Ornaments } from './Ornaments';
import { Polaroids } from './Polaroids';
import { TreeStar } from './TreeStar';
import { Snowfall } from './Snowfall';
import { WinterStage } from './WinterStage';
import { TreeMode } from '../types';

interface ExperienceProps {
  mode: TreeMode;
  handPosition: { x: number; y: number; detected: boolean };
  uploadedPhotos: string[];
  twoHandsDetected: boolean;
  onClosestPhotoChange?: (photoUrl: string | null) => void;
  onPhotoSelect?: (photoUrl: string) => void;
  zoomLevel?: number;
}

const TARGET_Y = 1.25;
const MIN_POLAR = Math.PI / 3.2;
const MAX_POLAR = Math.PI / 2.04;

export const Experience: React.FC<ExperienceProps> = ({
  mode,
  handPosition,
  uploadedPhotos,
  twoHandsDetected,
  onClosestPhotoChange,
  onPhotoSelect,
  zoomLevel = 27,
}) => {
  const controlsRef = useRef<any>(null);
  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const shadowTickRef = useRef(0);
  const viewDirRef = useRef(new THREE.Vector3());

  // Aim the orbit pivot at the heart of the tree from the very first frame.
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    controls.target.set(0, TARGET_Y, 0);
    controls.update();
  }, []);

  // The key light shadow only needs to refresh a few times per second while ornaments drift.
  useEffect(() => {
    const light = keyLightRef.current;
    if (!light) return;
    light.shadow.autoUpdate = false;
    light.shadow.needsUpdate = true;
  }, [mode]);

  // Smoothly drive the orbit camera from the zoom controls and webcam hand position.
  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const dt = Math.min(delta, 0.1);

    // Refresh the soft shadow map at ~8 Hz instead of every single frame.
    shadowTickRef.current += 1;
    const light = keyLightRef.current;
    if (light && shadowTickRef.current % 8 === 0) {
      light.shadow.needsUpdate = true;
    }

    const camera = controls.object as THREE.Camera;
    const target = controls.target as THREE.Vector3;
    const currentDistance = controls.getDistance();
    const newDistance = currentDistance + (zoomLevel - currentDistance) * (1 - Math.exp(-dt * 5));

    if (handPosition.detected) {
      // Map hand x (left ↔ right) to azimuth and hand y (up ↔ down) to a gentle vertical tilt.
      const currentPolar = controls.getPolarAngle();
      const currentAzimuth = controls.getAzimuthalAngle();
      const targetAzimuth = (handPosition.x - 0.5) * Math.PI * 2.6;
      const clampedY = Math.max(0, Math.min(1, handPosition.y));
      const targetPolar = MIN_POLAR + clampedY * (MAX_POLAR - MIN_POLAR);

      let azimuthDiff = targetAzimuth - currentAzimuth;
      while (azimuthDiff > Math.PI) azimuthDiff -= Math.PI * 2;
      while (azimuthDiff < -Math.PI) azimuthDiff += Math.PI * 2;

      const smoothing = 1 - Math.exp(-dt * 4.5);
      const newAzimuth = currentAzimuth + azimuthDiff * smoothing;
      const newPolar = currentPolar + (targetPolar - currentPolar) * smoothing;

      camera.position.set(
        newDistance * Math.sin(newPolar) * Math.sin(newAzimuth),
        TARGET_Y + newDistance * Math.cos(newPolar),
        newDistance * Math.sin(newPolar) * Math.cos(newAzimuth)
      );
      target.set(0, TARGET_Y, 0);
      controls.update();
    } else if (Math.abs(zoomLevel - currentDistance) > 0.02) {
      // Let OrbitControls own rotation damping; only nudge the orbit radius toward the zoom target.
      viewDirRef.current.copy(camera.position).sub(target).normalize();
      camera.position.copy(target).addScaledVector(viewDirRef.current, newDistance);
      controls.update();
    }
  });

  return (
    <>
      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        minPolarAngle={MIN_POLAR}
        maxPolarAngle={MAX_POLAR}
        minDistance={8}
        maxDistance={50}
        enableDamping
        dampingFactor={0.06}
        rotateSpeed={0.65}
        zoomSpeed={0.8}
        enabled={true}
      />

      {/* Local studio reflections — warm key + cool winter fill, no external HDR needed */}
      <Environment resolution={128} frames={1}>
        <Lightformer
          form="rect"
          intensity={5}
          color="#ffd2a0"
          position={[6, 8, 6]}
          scale={[9, 9, 1]}
          target={[0, 4, 0]}
        />
        <Lightformer
          form="rect"
          intensity={2.3}
          color="#8fb7ff"
          position={[-8, 5, -4]}
          scale={[8, 8, 1]}
          target={[0, 4, 0]}
        />
        <Lightformer
          form="circle"
          intensity={2.2}
          color="#ffb86b"
          position={[0, -3, 5]}
          scale={[6, 6, 1]}
          target={[0, 2, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.6}
          color="#fff6e6"
          position={[0, 12, 0]}
          rotation-x={Math.PI / 2}
          scale={[10, 10, 1]}
        />
      </Environment>

      {/* Warm/cool cinematic lighting */}
      <hemisphereLight args={['#b9cdf7', '#4f3428', 0.66]} />
      <directionalLight
        ref={keyLightRef}
        position={[9, 14, 10]}
        intensity={2.05}
        color="#ffd3a0"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={1}
        shadow-camera-far={45}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-bias={-0.0005}
        shadow-normalBias={0.03}
      />
      <directionalLight position={[-10, 7, -6]} intensity={1.05} color="#7da4ff" />
      <pointLight position={[0, 8.5, 1.5]} intensity={7} distance={16} decay={2} color="#ffd38a" />

      {/* The tree, decorations, photos and snowy stage */}
      <group position={[0, -5, 0]}>
        <Foliage mode={mode} />
        <Ornaments mode={mode} count={600} />
        <Polaroids
          mode={mode}
          uploadedPhotos={uploadedPhotos}
          twoHandsDetected={twoHandsDetected}
          onClosestPhotoChange={onClosestPhotoChange}
          onPhotoSelect={onPhotoSelect}
        />
        <TreeStar mode={mode} />
        <WinterStage />
      </group>

      {/* Drifting snow across the whole scene */}
      <Snowfall count={1700} />

      <EffectComposer multisampling={0} enableNormalPass={false}>
        <Bloom luminanceThreshold={0.92} mipmapBlur intensity={0.7} radius={0.55} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette eskil={false} offset={0.18} darkness={0.44} />
        <Noise opacity={0.024} blendFunction={BlendFunction.SOFT_LIGHT} />
        <SMAA />
      </EffectComposer>
    </>
  );
};
