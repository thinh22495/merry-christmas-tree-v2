import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as THREE from 'three';
import { TreeMode } from '../types';
import { getTierProfile, tierSurfacePoint, treeOuterRadiusAt } from './treeShape';

interface PolaroidsProps {
  mode: TreeMode;
  uploadedPhotos: string[];
  twoHandsDetected: boolean;
  onClosestPhotoChange?: (photoUrl: string | null) => void;
  onPhotoSelect?: (photoUrl: string) => void;
}

interface PhotoData {
  id: number;
  url: string;
  chaosPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  /** Unit "up" of the card while hung on the tree (from card centre toward its branch tie). */
  targetUp: THREE.Vector3;
  /** Horizontal facing of the card while hung on the tree. */
  targetFacing: THREE.Vector3;
  /** Local-space distance from the card centre up to its branch tie. */
  threadLength: number;
  speed: number;
}

// Local geometry landmarks (shared by every card).
const CLIP_Y = 0.8;
const FRAME_HALF_HEIGHT = 0.81;
const CHAOS_THREAD_LOCAL = 1.05;

// Card sizes per mode. Tree-mode cards are petite so they read as ornaments hung on the
// boughs; gift-box cards float a little larger for easy clicking.
const FORMED_SCALE = 0.78;
const CHAOS_SCALE = 0.95;

// Tree-mode hanging rig: the clip sits at CLIP_Y, a short visible thread (THREAD_GAP) runs
// up to a bough ridge, and FORM_CLEARANCE keeps the card just outside the frosted rim sprays.
const THREAD_GAP = 0.42;
const FORM_CLEARANCE = 0.16;
const FORMED_TIER_START = 1;
const FORMED_TIER_END = 6;

// Gift-box mode constellation: photos orbit in two staggered rings (near ~8, far ~11 units)
// so they scatter around the scene at mixed depths and heights, weaving between the drifting
// ornaments and gifts instead of crowding together in front of the camera. The 16-slot ring
// is tuned so no two cards overlap from the default viewpoint.
const CHAOS_NEAR_RADIUS = [8.2, 7.9, 8.6, 8.0, 8.3, 8.0, 8.5, 7.9];
const CHAOS_FAR_RADIUS = [11.4, 10.8, 11.8, 11.0, 10.7, 11.6, 10.9, 11.5];
const CHAOS_NEAR_HEIGHT = [4.9, 5.1, 7.5, 6.2, 6.8, 9.7, 9.5, 5.0];
const CHAOS_FAR_HEIGHT = [9.8, 6.6, 10.2, 8.8, 4.8, 5.4, 9.0, 5.2];

interface PolaroidResources {
  frameGeometry: THREE.BufferGeometry;
  clipGeometry: THREE.BufferGeometry;
  matGeometry: THREE.BufferGeometry;
  photoGeometry: THREE.BufferGeometry;
  labelGeometry: THREE.BufferGeometry;
  threadGeometry: THREE.BufferGeometry;
  frameMaterial: THREE.Material;
  matMaterial: THREE.Material;
  clipMaterial: THREE.Material;
  threadMaterial: THREE.Material;
  labelMaterial: THREE.Material;
  labelTexture: THREE.Texture;
}

interface PolaroidItemProps {
  data: PhotoData;
  mode: TreeMode;
  resources: PolaroidResources;
  onSelect: (url: string) => void;
}

/** Hand-lettered caption drawn once on a small canvas and shared by every polaroid. */
const createLabelTexture = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 104;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#7c5a33';
    ctx.font = 'italic 600 42px "Cormorant Garamond", "Noto Serif", Georgia, serif';
    ctx.fillText('Our Memories', canvas.width / 2, canvas.height / 2 + 2);

    ctx.strokeStyle = 'rgba(124, 90, 51, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(96, 52);
    ctx.lineTo(148, 52);
    ctx.moveTo(364, 52);
    ctx.lineTo(416, 52);
    ctx.stroke();

    ctx.fillStyle = '#b08a4f';
    for (const x of [84, 428]) {
      ctx.beginPath();
      ctx.arc(x, 52, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
};

const PolaroidItem: React.FC<PolaroidItemProps> = ({ data, mode, resources, onSelect }) => {
  const groupRef = useRef<THREE.Group>(null);
  const gl = useThree((state) => state.gl);
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  const [error, setError] = useState(false);
  const [hovered, setHovered] = useState(false);

  const swayOffset = useMemo(() => Math.random() * 100, []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const baseQuat = useMemo(() => new THREE.Quaternion(), []);
  const targetQuat = useMemo(() => new THREE.Quaternion(), []);
  const basis = useMemo(() => new THREE.Matrix4(), []);
  const upVec = useMemo(() => new THREE.Vector3(), []);
  const faceVec = useMemo(() => new THREE.Vector3(), []);
  const rightVec = useMemo(() => new THREE.Vector3(), []);
  const swayEuler = useMemo(() => new THREE.Euler(), []);
  const swayQuat = useMemo(() => new THREE.Quaternion(), []);
  const cameraLocal = useMemo(() => new THREE.Vector3(), []);
  const threadRef = useRef<THREE.Mesh>(null);
  const threadLenRef = useRef(CHAOS_THREAD_LOCAL);
  const scaleRef = useRef(FORMED_SCALE);

  // Load the memory photo with high-quality filtering.
  useEffect(() => {
    let cancelled = false;
    let loadedTexture: THREE.Texture | null = null;
    const loader = new THREE.TextureLoader();

    setError(false);
    loader.load(
      data.url,
      (tex) => {
        if (cancelled) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy());
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.needsUpdate = true;
        loadedTexture = tex;
        setTexture(tex);
        setError(false);
      },
      undefined,
      () => {
        if (!cancelled) {
          console.warn(`Failed to load image: ${data.url}`);
          setError(true);
        }
      }
    );

    return () => {
      cancelled = true;
      if (loadedTexture) loadedTexture.dispose();
    };
  }, [data.url, gl]);

  useEffect(() => {
    return () => {
      document.body.style.cursor = '';
    };
  }, []);

  useFrame((state, delta) => {
    if (!groupRef.current) return;

    const dt = Math.min(delta, 0.05);
    const time = state.clock.elapsedTime;
    const isFormed = mode === TreeMode.FORMED;

    // 1. Float smoothly toward the current destination.
    const destination = isFormed ? data.targetPos : data.chaosPos;
    groupRef.current.position.lerp(destination, 1 - Math.exp(-dt * data.speed * 1.35));

    // 2. Orient the frame: hung on a bough (tilted with the cone, leaning back against the
    //    branch), or billboarded toward the camera while floating in gift-box mode.
    if (isFormed) {
      upVec.copy(data.targetUp);
      faceVec.copy(data.targetFacing);
      faceVec.addScaledVector(upVec, -faceVec.dot(upVec));
      if (faceVec.lengthSq() < 1e-5) faceVec.set(0, 0, 1);
      faceVec.normalize();
      rightVec.crossVectors(upVec, faceVec).normalize();
      basis.makeBasis(rightVec, upVec, faceVec);
      targetQuat.setFromRotationMatrix(basis);
    } else if (groupRef.current.parent) {
      cameraLocal.copy(state.camera.position);
      groupRef.current.parent.worldToLocal(cameraLocal);
      dummy.position.copy(groupRef.current.position);
      dummy.up.set(0, 1, 0);
      dummy.lookAt(cameraLocal);
      targetQuat.copy(dummy.quaternion);
    } else {
      return;
    }

    baseQuat.slerp(targetQuat, 1 - Math.exp(-dt * (isFormed ? 3.2 : 2.6)));

    // Gentle physical sway, added on top of the base orientation without accumulating drift.
    const swayA = Math.sin(time * 1.35 + swayOffset) * 0.042;
    const swayB = Math.cos(time * 1.75 + swayOffset * 1.3) * 0.05;
    const swayC = Math.sin(time * 1.05 + swayOffset * 0.7) * 0.035;
    swayEuler.set(swayA, swayB, swayC);
    swayQuat.setFromEuler(swayEuler);
    groupRef.current.quaternion.copy(baseQuat).multiply(swayQuat);

    // 3. Thread reaches the bough while hung; a longer loose string trails above the card
    //    when it floats free in gift-box mode.
    if (threadRef.current) {
      const goalThread = isFormed
        ? Math.max(0.05, data.threadLength - CLIP_Y)
        : CHAOS_THREAD_LOCAL;
      threadLenRef.current = THREE.MathUtils.lerp(
        threadLenRef.current,
        goalThread,
        1 - Math.exp(-dt * 7)
      );
      const threadLen = threadLenRef.current;
      threadRef.current.scale.y = threadLen;
      threadRef.current.position.y = CLIP_Y + threadLen * 0.5;
    }

    // 4. Tactile hover response, sized per mode.
    const baseScale = isFormed ? FORMED_SCALE : CHAOS_SCALE;
    const targetScale = baseScale * (hovered ? 1.1 : 1);
    scaleRef.current = THREE.MathUtils.lerp(scaleRef.current, targetScale, 1 - Math.exp(-dt * 6));
    groupRef.current.scale.setScalar(scaleRef.current);
  });

  const handlePointerOver = useCallback((event: any) => {
    event.stopPropagation();
    setHovered(true);
    document.body.style.cursor = 'pointer';
  }, []);

  const handlePointerOut = useCallback(() => {
    setHovered(false);
    document.body.style.cursor = '';
  }, []);

  const handleClick = useCallback(
    (event: any) => {
      event.stopPropagation();
      onSelect(data.url);
    },
    [data.url, onSelect]
  );

  return (
    <group
      ref={groupRef}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
      onClick={handleClick}
    >
      {/* Hanging thread — stretched per frame from the clip to the branch tie */}
      <mesh
        ref={threadRef}
        geometry={resources.threadGeometry}
        material={resources.threadMaterial}
        position={[0, CLIP_Y + CHAOS_THREAD_LOCAL * 0.5, -0.02]}
        scale={[1, CHAOS_THREAD_LOCAL, 1]}
      />

      {/* Cream paper frame */}
      <mesh geometry={resources.frameGeometry} material={resources.frameMaterial} />

      {/* Fine gold inner mat */}
      <mesh geometry={resources.matGeometry} material={resources.matMaterial} position={[0, 0.14, 0.023]} />

      {/* Photo — basic material keeps the image colours clean and true */}
      <mesh geometry={resources.photoGeometry} position={[0, 0.14, 0.028]}>
        {texture && !error ? (
          <meshBasicMaterial map={texture} toneMapped={false} />
        ) : (
          <meshStandardMaterial color={error ? '#6b2b2b' : '#d8cbb8'} roughness={0.8} />
        )}
      </mesh>

      {/* Mirrored photo on the reverse so cards on the far side never look blank */}
      <mesh geometry={resources.matGeometry} material={resources.matMaterial} position={[0, 0.14, -0.023]} rotation={[0, Math.PI, 0]} />
      <mesh geometry={resources.photoGeometry} position={[0, 0.14, -0.028]} rotation={[0, Math.PI, 0]}>
        {texture && !error ? (
          <meshBasicMaterial map={texture} toneMapped={false} />
        ) : (
          <meshStandardMaterial color={error ? '#6b2b2b' : '#d8cbb8'} roughness={0.8} />
        )}
      </mesh>

      {/* Golden clip */}
      <mesh geometry={resources.clipGeometry} material={resources.clipMaterial} position={[0, 0.79, 0.025]} />

      {/* Hand-lettered caption */}
      <mesh geometry={resources.labelGeometry} material={resources.labelMaterial} position={[0, -0.635, 0.025]} />
    </group>
  );
};

export const Polaroids: React.FC<PolaroidsProps> = ({
  mode,
  uploadedPhotos,
  twoHandsDetected,
  onClosestPhotoChange,
  onPhotoSelect,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const lastClosestRef = useRef<string | null>(null);
  const worldPos = useMemo(() => new THREE.Vector3(), []);

  // Shared geometry & materials keep the 16 frames to a handful of GPU resources.
  const resources = useMemo<PolaroidResources>(() => {
    const labelTexture = createLabelTexture();
    return {
      frameGeometry: new RoundedBoxGeometry(1.32, 1.62, 0.04, 2, 0.05),
      clipGeometry: new RoundedBoxGeometry(0.18, 0.075, 0.06, 1, 0.02),
      matGeometry: new THREE.PlaneGeometry(1.21, 1.21),
      photoGeometry: new THREE.PlaneGeometry(1.11, 1.11),
      labelGeometry: new THREE.PlaneGeometry(1.16, 0.24),
      threadGeometry: new THREE.CylinderGeometry(0.011, 0.011, 1, 5),
      frameMaterial: new THREE.MeshStandardMaterial({
        color: '#fff8ea',
        roughness: 0.86,
        metalness: 0,
        envMapIntensity: 0.4,
      }),
      matMaterial: new THREE.MeshStandardMaterial({
        color: '#caa257',
        roughness: 0.34,
        metalness: 0.72,
        envMapIntensity: 1.2,
      }),
      clipMaterial: new THREE.MeshStandardMaterial({
        color: '#d9ae55',
        metalness: 1,
        roughness: 0.2,
        envMapIntensity: 1.5,
      }),
      threadMaterial: new THREE.MeshStandardMaterial({ color: '#d9b25a', metalness: 1, roughness: 0.25 }),
      labelMaterial: new THREE.MeshBasicMaterial({
        map: labelTexture,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
      labelTexture,
    };
  }, []);

  useEffect(() => {
    return () => {
      resources.frameGeometry.dispose();
      resources.clipGeometry.dispose();
      resources.matGeometry.dispose();
      resources.photoGeometry.dispose();
      resources.labelGeometry.dispose();
      resources.threadGeometry.dispose();
      resources.frameMaterial.dispose();
      resources.matMaterial.dispose();
      resources.clipMaterial.dispose();
      resources.threadMaterial.dispose();
      resources.labelMaterial.dispose();
      resources.labelTexture.dispose();
    };
  }, [resources]);

  const photoData = useMemo(() => {
    if (uploadedPhotos.length === 0) return [];

    const data: PhotoData[] = [];
    const count = uploadedPhotos.length;

    const s = FORMED_SCALE;
    const anchorDistance = CLIP_Y * s + THREAD_GAP;
    const frameHalfH = FRAME_HALF_HEIGHT * s;
    const tierSpan = FORMED_TIER_END - FORMED_TIER_START + 1;

    for (let i = 0; i < count; i++) {
      // 1. Tree mode: tie each photo to a scalloped bough ridge (snapped to the nearest lobe)
      //    so it drapes down over the tier below, leaning with the cone and resting on the
      //    foliage instead of floating beside it.
      const tierIndex =
        FORMED_TIER_START + Math.min(tierSpan - 1, Math.floor((i * tierSpan) / count));
      const profile = getTierProfile(tierIndex);
      const period = (Math.PI * 2) / profile.lobes;
      const ridge = Math.round((i * 2.39996 + 0.4 - profile.phase) / period);
      const theta = profile.phase + ridge * period;

      const tie = tierSurfacePoint(profile, theta, 0.985);
      const tieRadius = tie.radius;
      const tieY = tie.y;

      // Solve the outward lean: the clip hangs anchorDistance below the branch tie and the
      // card's whole height stays just outside the foliage surface.
      let sinTilt = 0;
      let cardRadius = tieRadius;
      for (let pass = 0; pass < 12; pass++) {
        const cosTilt = Math.sqrt(Math.max(0, 1 - sinTilt * sinTilt));
        const centerY = tieY - anchorDistance * cosTilt;
        let required = tieRadius + anchorDistance * sinTilt;
        for (let k = -2; k <= 2; k++) {
          const localY = (k / 2) * frameHalfH;
          const worldY = centerY + localY * cosTilt;
          required = Math.max(
            required,
            treeOuterRadiusAt(worldY, theta) + FORM_CLEARANCE + localY * sinTilt
          );
        }
        cardRadius = required;
        const nextTilt = THREE.MathUtils.clamp(
          (cardRadius - tieRadius) / anchorDistance,
          -0.45,
          0.62
        );
        if (Math.abs(nextTilt - sinTilt) < 0.0005) {
          sinTilt = nextTilt;
          break;
        }
        sinTilt = nextTilt;
      }
      const cosTilt = Math.sqrt(Math.max(0, 1 - sinTilt * sinTilt));
      const cosTheta = Math.cos(theta);
      const sinTheta = Math.sin(theta);
      const centerY = tieY - anchorDistance * cosTilt;
      const targetPos = new THREE.Vector3(cardRadius * cosTheta, centerY, cardRadius * sinTheta);
      const targetUp = new THREE.Vector3(-sinTilt * cosTheta, cosTilt, -sinTilt * sinTheta);

      // Face outward, swinging side-hung frames partway toward the front camera so they read
      // as photos instead of edge-on slivers (frames at the back still open outward).
      const alpha = Math.atan2(targetPos.x, targetPos.z);
      const back = THREE.MathUtils.clamp(
        (Math.abs(alpha) - Math.PI * 0.35) / (Math.PI * 0.65),
        0,
        1
      );
      const backEase = back * back * (3 - 2 * back);
      const facingAngle = alpha * (0.58 + 0.42 * backEase);
      const targetFacing = new THREE.Vector3(Math.sin(facingAngle), 0, Math.cos(facingAngle));

      // 2. Gift-box mode: a wide two-ring constellation around the tree, alternating near/far
      //    depths and high/low slots so the photos weave between the drifting ornaments.
      const slot = Math.floor(i / 2) % CHAOS_NEAR_RADIUS.length;
      const nearRing = i % 2 === 0;
      const phi = ((i + 0.5) / count) * Math.PI * 2;
      const ringRadius = nearRing ? CHAOS_NEAR_RADIUS[slot] : CHAOS_FAR_RADIUS[slot];
      const ringHeight = nearRing ? CHAOS_NEAR_HEIGHT[slot] : CHAOS_FAR_HEIGHT[slot];
      const chaosPos = new THREE.Vector3(
        Math.sin(phi) * ringRadius,
        ringHeight,
        Math.cos(phi) * ringRadius
      );

      data.push({
        id: i,
        url: uploadedPhotos[i],
        chaosPos,
        targetPos,
        targetUp,
        targetFacing,
        threadLength: anchorDistance / s,
        speed: 0.85 + ((i * 37) % 100) / 80,
      });
    }
    return data;
  }, [uploadedPhotos]);

  const handleSelect = useCallback(
    (url: string) => {
      onPhotoSelect?.(url);
    },
    [onPhotoSelect]
  );

  // Gesture mode: report only the closest photo, and only when it changes.
  useFrame((state) => {
    if (!groupRef.current) return;

    if (twoHandsDetected && photoData.length > 0) {
      let minDistance = Infinity;
      let closestUrl: string | null = null;

      groupRef.current.children.forEach((child, index) => {
        if (index < photoData.length) {
          child.getWorldPosition(worldPos);
          const distance = worldPos.distanceToSquared(state.camera.position);
          if (distance < minDistance) {
            minDistance = distance;
            closestUrl = photoData[index].url;
          }
        }
      });

      if (closestUrl && closestUrl !== lastClosestRef.current) {
        lastClosestRef.current = closestUrl;
        onClosestPhotoChange?.(closestUrl);
      }
    } else if (lastClosestRef.current !== null) {
      lastClosestRef.current = null;
      onClosestPhotoChange?.(null);
    }
  });

  return (
    <group ref={groupRef}>
      {photoData.map((data) => (
        <PolaroidItem key={data.id} data={data} mode={mode} resources={resources} onSelect={handleSelect} />
      ))}
    </group>
  );
};
