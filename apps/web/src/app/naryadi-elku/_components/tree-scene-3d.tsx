"use client";

import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import * as THREE from "three";
import { ornamentImage, ornaments } from "@/lib/new-year";
import { slotScale, TREE_SLOTS, type TreePlacement } from "@/lib/tree-dressing";
import { cn } from "@/lib/utils";

/**
 * Объёмная зимняя сцена: ель собрана из сотен инстансированных ветвей со снежными
 * шапками, шишками и спиральной гирляндой; вокруг — снегопад, далёкий лес в тумане
 * и мерцающие звёзды. Игрушки — билборды с народными фигурками, ярусы качаются
 * при подвешивании. Камера мягко следит за курсором, крона медленно дышит.
 */

// ── Параметры кроны ──────────────────────────────────────────────────────────
const CROWN_BOTTOM = 0.85;
const CROWN_TOP = 6.85;
const CROWN_H = CROWN_TOP - CROWN_BOTTOM;
const MAX_R = 2.55;
const TIER_COUNT = 6;

/** Радиус кроны: s=0 — макушка, s=1 — низ. */
function crownRadius(s: number) {
  return 0.18 + (MAX_R - 0.18) * s ** 0.92;
}

function crownY(s: number) {
  return CROWN_TOP - s * CROWN_H;
}

/** Параметр высоты точки подвеса из y-процента старой 2D-сцены. */
function slotParamS(yPct: number) {
  return Math.min(1, Math.max(0, (yPct - 10) / 75));
}

/**
 * Точка подвеса на передней полусфере кроны: горизонтальный процент слота
 * переводим в угол от оси, так разлёт игрушек повторяет 2D-композицию,
 * поэтому старые ссылки `?tree=` выглядят так же.
 */
export function slotPosition3D(slot: {
  x: number;
  y: number;
}): [number, number, number] {
  const s = slotParamS(slot.y);
  const r = crownRadius(s) * 1.2;
  const dx = (slot.x - 50) / 50;
  const sinA = Math.max(-0.95, Math.min(0.95, dx * 1.08));
  const angle = Math.asin(sinA);
  return [Math.sin(angle) * r, crownY(s), Math.cos(angle) * r];
}

// ── Детерминированный шум: сцена одинакова при каждом рендере ────────────────
function hash(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// ── Мягкие спрайт-текстуры ───────────────────────────────────────────────────
function makeRadialTexture(inner: string, outer: string, size = 128) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const gradient = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  );
  gradient.addColorStop(0, inner);
  gradient.addColorStop(1, outer);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// ── Геометрия ветви: загнутый вниз конус с рваным краем хвои ─────────────────
function buildBranchGeometry() {
  const geometry = new THREE.ConeGeometry(0.42, 1, 7, 5);
  geometry.rotateX(Math.PI / 2); // вершиной вдоль +Z
  geometry.translate(0, 0, 0.5); // основание в origin, кончик на z=1
  const position = geometry.attributes.position as THREE.BufferAttribute;
  const vertex = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    vertex.fromBufferAttribute(position, i);
    const z = Math.max(0, Math.min(1, vertex.z));
    const noise =
      (hash(i * 3.7) - 0.5) * 0.16 * z +
      Math.sin(z * 22 + hash(i) * 6) * 0.03 * z;
    position.setXYZ(
      i,
      vertex.x * (1 + noise * 2.4) * 1.18,
      vertex.y * 0.52 - 0.34 * z * z + noise * 0.5,
      vertex.z,
    );
  }
  geometry.computeVertexNormals();
  return geometry;
}

interface BranchInstance {
  matrix: THREE.Matrix4;
  color: THREE.Color;
}

interface TreeLayout {
  tiers: BranchInstance[][];
  snow: THREE.Matrix4[];
  cones: THREE.Matrix4[];
}

/** Раскладка ветвей: кольца от низа к макушке + плотная сердцевина без просветов. */
function layoutBranches(): TreeLayout {
  const tiers: BranchInstance[][] = Array.from(
    { length: TIER_COUNT },
    () => [],
  );
  const snow: THREE.Matrix4[] = [];
  const cones: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();
  const snowDummy = new THREE.Object3D();
  const greens = ["#1e4030", "#25493a", "#2b5442", "#1a3729", "#2f5c46"].map(
    (c) => new THREE.Color(c),
  );

  const RINGS = 34;
  let seed = 1;
  const rand = () => hash(seed++ * 7.13);

  for (let ring = 0; ring < RINGS; ring++) {
    const s = 0.03 + (ring / (RINGS - 1)) * 0.95;
    const r = crownRadius(s);
    const y = crownY(s) + (rand() - 0.5) * 0.1;
    const tier = Math.min(
      TIER_COUNT - 1,
      Math.max(0, Math.floor((1 - s) * 6.4)),
    );
    const count = Math.max(4, Math.round(r * 5.4) + 2);
    const ringOffset = rand() * Math.PI * 2;

    for (let k = 0; k < count; k++) {
      const angle =
        ringOffset + (k / count) * Math.PI * 2 + (rand() - 0.5) * 0.3;
      const length = r * (0.98 + rand() * 0.22) + 0.3;
      const width = 0.68 + rand() * 0.42 + s * 0.5;
      const startR = Math.max(0.05, r * (0.1 + rand() * 0.12));

      dummy.position.set(
        Math.sin(angle) * startR,
        y + (rand() - 0.5) * 0.08,
        Math.cos(angle) * startR,
      );
      dummy.rotation.order = "YXZ";
      dummy.rotation.set(0, angle, 0);
      // Кончик ветви смотрит наружу и вниз; нижние ярусы провисают сильнее.
      dummy.rotation.x = 0.34 + s * 0.3 + (rand() - 0.5) * 0.22;
      dummy.scale.set(width, width, length);
      dummy.updateMatrix();

      const color = (
        greens[Math.floor(rand() * greens.length)] ??
        greens[0] ??
        new THREE.Color()
      )
        .clone()
        .multiplyScalar(0.92 + rand() * 0.5);
      tiers[tier]?.push({ matrix: dummy.matrix.clone(), color });

      // Снежная шапка на части ветвей: чаще к макушке.
      if (rand() < 0.46 - s * 0.12) {
        const along = 0.4 + rand() * 0.45;
        const point = new THREE.Vector3(0, 0.05, along).applyMatrix4(
          dummy.matrix,
        );
        snowDummy.position.copy(point);
        snowDummy.rotation.set(0, rand() * Math.PI, 0);
        const sc = (0.09 + rand() * 0.09) * (0.55 + length * 0.3);
        snowDummy.scale.set(sc * 1.15, sc * 0.34, sc * 1.3);
        snowDummy.updateMatrix();
        snow.push(snowDummy.matrix.clone());
      }

      // Шишки висят под ветвями средних и нижних ярусов.
      if (s > 0.42 && s < 0.95 && rand() < 0.06) {
        const along = 0.55 + rand() * 0.3;
        const point = new THREE.Vector3(0, -0.1, along).applyMatrix4(
          dummy.matrix,
        );
        snowDummy.position.copy(point);
        snowDummy.rotation.set((rand() - 0.5) * 0.5, 0, (rand() - 0.5) * 0.5);
        const sc = 0.09 + rand() * 0.05;
        snowDummy.scale.set(sc, sc * 1.7, sc);
        snowDummy.updateMatrix();
        cones.push(snowDummy.matrix.clone());
      }
    }

    // Сердцевина: короткие ветви внутри кроны, чтобы не было просветов.
    const innerCount = Math.max(2, Math.round(count * 0.45));
    for (let k = 0; k < innerCount; k++) {
      const angle = ringOffset + (k / innerCount) * Math.PI * 2 + rand();
      dummy.position.set(0, y + 0.05, 0);
      dummy.rotation.order = "YXZ";
      dummy.rotation.set(0, angle, 0);
      dummy.rotation.x = 0.1 + (rand() - 0.5) * 0.3;
      dummy.scale.set(0.4 + rand() * 0.2, 0.4 + rand() * 0.2, r * 0.6 + 0.2);
      dummy.updateMatrix();
      const color = new THREE.Color("#152e21").multiplyScalar(
        0.8 + rand() * 0.35,
      );
      tiers[tier]?.push({ matrix: dummy.matrix.clone(), color });
    }
  }

  return { tiers, snow, cones };
}

// ── Ветви одного яруса: отдельная группа, чтобы ветка качалась под игрушкой ──
function TierBranches({
  instances,
  geometry,
  groupRef,
}: {
  instances: BranchInstance[];
  geometry: THREE.BufferGeometry;
  groupRef: (el: THREE.Group | null) => void;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    instances.forEach((instance, i) => {
      mesh.setMatrixAt(i, instance.matrix);
      mesh.setColorAt(i, instance.color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [instances]);

  return (
    <group ref={groupRef}>
      <instancedMesh
        ref={meshRef}
        args={[geometry, undefined, instances.length]}
        frustumCulled={false}
      >
        <meshStandardMaterial roughness={0.92} metalness={0} />
      </instancedMesh>
    </group>
  );
}

// ── Снегопад ─────────────────────────────────────────────────────────────────
const SNOW_COUNT = 620;

function Snowfall({ texture }: { texture: THREE.Texture | null }) {
  const pointsRef = useRef<THREE.Points>(null);
  const data = useMemo(() => {
    const base = new Float32Array(SNOW_COUNT * 3);
    const positions = new Float32Array(SNOW_COUNT * 3);
    const speeds = new Float32Array(SNOW_COUNT);
    const phases = new Float32Array(SNOW_COUNT);
    for (let i = 0; i < SNOW_COUNT; i++) {
      base[i * 3] = (hash(i * 1.3) - 0.5) * 17;
      base[i * 3 + 1] = hash(i * 2.7) * 13;
      base[i * 3 + 2] = (hash(i * 4.1) - 0.5) * 9 - 2;
      speeds[i] = 0.35 + hash(i * 5.9) * 0.75;
      phases[i] = hash(i * 8.3) * Math.PI * 2;
    }
    positions.set(base);
    return { base, positions, speeds, phases };
  }, []);

  useFrame(({ clock }) => {
    const points = pointsRef.current;
    if (!points) return;
    const time = clock.elapsedTime;
    const attribute = points.geometry.attributes
      .position as THREE.BufferAttribute;
    const { base, speeds, phases } = data;
    for (let i = 0; i < SNOW_COUNT; i++) {
      const baseY = base[i * 3 + 1] ?? 0;
      const baseX = base[i * 3] ?? 0;
      const fall = (baseY + time * (speeds[i] ?? 0.5)) % 13;
      attribute.setY(i, 13 - fall);
      attribute.setX(i, baseX + Math.sin(time * 0.7 + (phases[i] ?? 0)) * 0.5);
    }
    attribute.needsUpdate = true;
  });

  if (!texture) return null;
  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[data.positions, 3]}
        />
      </bufferGeometry>
      <pointsMaterial
        map={texture}
        size={0.09}
        sizeAttenuation
        transparent
        opacity={0.7}
        depthWrite={false}
        color="#e8f0fa"
      />
    </points>
  );
}

// ── Гирлянда: спираль огоньков по конусу кроны ───────────────────────────────
function Garland({ lit }: { lit: boolean }) {
  const groupRef = useRef<THREE.Group>(null);
  const bulbs = useMemo(() => {
    const list: {
      position: [number, number, number];
      warm: boolean;
      phase: number;
    }[] = [];
    const COUNT = 46;
    for (let i = 0; i < COUNT; i++) {
      const u = i / (COUNT - 1);
      const s = 0.07 + u * 0.85;
      const angle = u * Math.PI * 2 * 3.1 + 0.6;
      const r = crownRadius(s) * 1.05;
      list.push({
        position: [Math.sin(angle) * r, crownY(s) - 0.04, Math.cos(angle) * r],
        warm: i % 3 !== 2,
        phase: hash(i * 3.3) * Math.PI * 2,
      });
    }
    return list;
  }, []);

  const litRef = useRef(0);
  useFrame(({ clock }, delta) => {
    litRef.current = THREE.MathUtils.damp(
      litRef.current,
      lit ? 1 : 0,
      3.2,
      delta,
    );
    const group = groupRef.current;
    if (!group) return;
    const time = clock.elapsedTime;
    group.children.forEach((child, i) => {
      const bulb = bulbs[i];
      if (!bulb) return;
      const twinkle =
        0.72 + 0.28 * Math.sin(time * 2.4 + bulb.phase * 3) * litRef.current;
      child.scale.setScalar(
        Math.max(0.001, (0.55 + 0.45 * litRef.current) * twinkle),
      );
      const material = (child as THREE.Mesh)
        .material as THREE.MeshStandardMaterial;
      material.emissiveIntensity = 0.12 + litRef.current * 2.5;
    });
  });

  return (
    <>
      <group ref={groupRef}>
        {bulbs.map((bulb) => (
          <mesh key={bulb.position.join(",")} position={bulb.position}>
            <sphereGeometry args={[0.055, 10, 10]} />
            <meshStandardMaterial
              color={bulb.warm ? "#ffc46e" : "#e8b4a0"}
              emissive={bulb.warm ? "#ffb040" : "#e89090"}
              emissiveIntensity={0.12}
            />
          </mesh>
        ))}
      </group>
      <GarlandGlow bulbs={bulbs} lit={lit} />
    </>
  );
}

function GarlandGlow({
  bulbs,
  lit,
}: {
  bulbs: { position: [number, number, number] }[];
  lit: boolean;
}) {
  const materialRef = useRef<THREE.PointsMaterial>(null);
  const texture = useMemo(
    () =>
      typeof document === "undefined"
        ? null
        : makeRadialTexture("rgba(255,190,110,0.9)", "rgba(255,190,110,0)"),
    [],
  );
  const positions = useMemo(
    () => new Float32Array(bulbs.flatMap((bulb) => bulb.position)),
    [bulbs],
  );
  const level = useRef(0);
  useFrame((_, delta) => {
    level.current = THREE.MathUtils.damp(level.current, lit ? 1 : 0, 3, delta);
    if (materialRef.current) {
      materialRef.current.opacity = level.current * 0.55;
      materialRef.current.size = 0.34 * (0.4 + 0.6 * level.current);
    }
  });
  if (!texture) return null;
  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        ref={materialRef}
        map={texture}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        color="#ffc46e"
      />
    </points>
  );
}

// ── Звезда на макушке ────────────────────────────────────────────────────────
function buildStarGeometry() {
  const shape = new THREE.Shape();
  const outer = 0.42;
  const inner = 0.17;
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(angle) * radius;
    const y = -Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 1,
  });
  geometry.center();
  return geometry;
}

function StarTopper({ lit }: { lit: boolean }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.MeshStandardMaterial>(null);
  const geometry = useMemo(buildStarGeometry, []);
  const level = useRef(0);

  useFrame(({ clock }, delta) => {
    level.current = THREE.MathUtils.damp(level.current, lit ? 1 : 0, 3, delta);
    if (meshRef.current) meshRef.current.rotation.y = clock.elapsedTime * 0.5;
    if (materialRef.current) {
      materialRef.current.emissiveIntensity =
        0.15 + level.current * (1.6 + Math.sin(clock.elapsedTime * 1.8) * 0.25);
    }
  });

  return (
    <mesh ref={meshRef} geometry={geometry} position={[0, CROWN_TOP + 0.5, 0]}>
      <meshStandardMaterial
        ref={materialRef}
        color="#b0242a"
        emissive="#d0302f"
        emissiveIntensity={0.15}
        roughness={0.35}
        metalness={0.25}
      />
    </mesh>
  );
}

// ── Далёкий лес и звёздное небо ──────────────────────────────────────────────
function FarForest() {
  const trees = useMemo(() => {
    const list: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 16; i++) {
      const x = (hash(i * 3.1) - 0.5) * 26;
      const z = -8 - hash(i * 5.7) * 11;
      if (Math.abs(x) < 2.4 && z > -7) continue;
      const scale = 0.8 + hash(i * 7.9) * 1.1;
      dummy.position.set(x, scale * 1.6 - 0.2, z);
      dummy.scale.set(scale * 0.5, scale * 1.9, scale * 0.5);
      dummy.rotation.set(0, hash(i) * Math.PI, 0);
      dummy.updateMatrix();
      list.push(dummy.matrix.clone());
    }
    return list;
  }, []);

  const meshRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    trees.forEach((matrix, i) => {
      mesh.setMatrixAt(i, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [trees]);

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, trees.length]}
      frustumCulled={false}
    >
      <coneGeometry args={[1, 2, 6]} />
      <meshBasicMaterial color="#0d1c13" />
    </instancedMesh>
  );
}

function StarrySky() {
  const positions = useMemo(() => {
    const count = 110;
    const array = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      array[i * 3] = (hash(i * 1.7) - 0.5) * 44;
      array[i * 3 + 1] = 4 + hash(i * 2.3) * 16;
      array[i * 3 + 2] = -10 - hash(i * 3.9) * 14;
    }
    return array;
  }, []);
  const materialRef = useRef<THREE.PointsMaterial>(null);
  useFrame(({ clock }) => {
    if (materialRef.current) {
      materialRef.current.opacity =
        0.4 + 0.15 * Math.sin(clock.elapsedTime * 0.8);
    }
  });
  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        ref={materialRef}
        size={0.055}
        transparent
        opacity={0.5}
        depthWrite={false}
        color="#cfe0ff"
        sizeAttenuation
      />
    </points>
  );
}

// ── Повешенная игрушка: нитка + билборд с фигуркой ───────────────────────────
function HungOrnament({
  placement,
  justHung,
  interactive,
  onClick,
}: {
  placement: TreePlacement;
  justHung: boolean;
  interactive: boolean;
  onClick?: (placement: TreePlacement) => void;
}) {
  const slot = TREE_SLOTS[placement.slot] ?? { x: 50, y: 50, tier: 3 };
  const texture = useLoader(THREE.TextureLoader, ornamentImage(placement.id));
  const pivotRef = useRef<THREE.Group>(null);
  const planeRef = useRef<THREE.Mesh>(null);
  const hungAtRef = useRef<number | null>(null);
  const wantSwingRef = useRef(false);
  const phase = useMemo(
    () => hash(placement.slot * 3.1) * Math.PI * 2,
    [placement.slot],
  );
  const worldQuat = useMemo(() => new THREE.Quaternion(), []);
  const alphaMask = useMemo(
    () => buildAlphaMask(texture.image as CanvasImageSource | undefined),
    [texture],
  );
  const raycast = useCallback(
    function (
      this: THREE.Mesh,
      raycaster: THREE.Raycaster,
      intersects: THREE.Intersection[],
    ) {
      const hits: THREE.Intersection[] = [];
      THREE.Mesh.prototype.raycast.call(this, raycaster, hits);
      for (const hit of hits) {
        if (!alphaMask || !hit.uv || isOpaqueAt(alphaMask, hit.uv)) {
          intersects.push(hit);
        }
      }
    },
    [alphaMask],
  );

  useEffect(() => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
  }, [texture]);

  useEffect(() => {
    if (justHung) wantSwingRef.current = true;
  }, [justHung]);

  const position = useMemo(() => slotPosition3D(slot), [slot]);
  const s = slotParamS(slot.y);
  const size = 0.62 * slotScale(slot) * 1.35;
  const thread = 0.16 + s * 0.06;

  useFrame(({ clock, camera }) => {
    const pivot = pivotRef.current;
    const plane = planeRef.current;
    if (!pivot || !plane) return;
    const time = clock.elapsedTime;

    if (wantSwingRef.current) {
      hungAtRef.current = time;
      wantSwingRef.current = false;
    }

    // Маятник: постоянное лёгкое покачивание + затухающий всплеск после подвеса.
    let swing = 0.045 * Math.sin(time * 1.25 + phase);
    if (hungAtRef.current !== null) {
      const elapsed = time - hungAtRef.current;
      if (elapsed < 3.4) {
        swing += 0.5 * Math.exp(-1.9 * elapsed) * Math.sin(elapsed * 8.5);
      }
    }
    pivot.rotation.z = swing;
    pivot.rotation.x = 0.03 * Math.sin(time * 0.9 + phase * 1.7);

    // Билборд: компенсируем поворот кроны, фигурка всегда лицом к зрителю.
    pivot.getWorldQuaternion(worldQuat);
    plane.quaternion.copy(worldQuat.invert().multiply(camera.quaternion));
  });

  return (
    <group position={position}>
      <group ref={pivotRef}>
        <mesh position={[0, -thread / 2, 0]}>
          <cylinderGeometry args={[0.006, 0.006, thread, 4]} />
          <meshBasicMaterial color="#d9c9a8" />
        </mesh>
        <mesh
          ref={planeRef}
          position={[0, -thread - size / 2, 0]}
          raycast={raycast}
          onClick={(event) => {
            if (!interactive) return;
            event.stopPropagation();
            onClick?.(placement);
          }}
          onPointerOver={(event) => {
            if (!interactive) return;
            event.stopPropagation();
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            document.body.style.cursor = "";
          }}
        >
          <planeGeometry args={[size, size]} />
          <meshStandardMaterial
            map={texture}
            transparent
            alphaTest={0.08}
            side={THREE.DoubleSide}
            roughness={0.6}
            emissive="#ffffff"
            emissiveMap={texture}
            emissiveIntensity={0.28}
          />
        </mesh>
      </group>
    </group>
  );
}

// ── Точка подвеса: пульсирующий огонёк с широкой зоной нажатия ───────────────
function SlotMarker({
  index,
  onClick,
}: {
  index: number;
  onClick?: (slot: number) => void;
}) {
  const slot = TREE_SLOTS[index] ?? { x: 50, y: 50, tier: 3 };
  const meshRef = useRef<THREE.Mesh>(null);
  const position = useMemo(() => slotPosition3D(slot), [slot]);
  const phase = useMemo(() => hash(index * 9.7) * Math.PI * 2, [index]);

  useFrame(({ clock }) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    mesh.scale.setScalar(1 + 0.3 * Math.sin(clock.elapsedTime * 3.2 + phase));
  });

  return (
    <group position={position}>
      <mesh ref={meshRef}>
        <sphereGeometry args={[0.055, 12, 12]} />
        <meshBasicMaterial
          color="#ffc46e"
          transparent
          opacity={0.95}
          depthTest={false}
        />
      </mesh>
      <mesh
        onClick={(event) => {
          event.stopPropagation();
          onClick?.(index);
        }}
        onPointerOver={(event) => {
          event.stopPropagation();
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          document.body.style.cursor = "";
        }}
      >
        <sphereGeometry args={[0.3, 8, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

// ── Попадание только по непрозрачным пикселям фигурки ────────────────────────
const ALPHA_HIT_THRESHOLD = 0.08;
const ALPHA_MASK_SIZE = 64;

/** Маска альфы текстуры: прозрачные края билборда не перехватывают клик. */
function buildAlphaMask(image: CanvasImageSource | undefined) {
  if (!image) return null;
  const canvas = document.createElement("canvas");
  canvas.width = ALPHA_MASK_SIZE;
  canvas.height = ALPHA_MASK_SIZE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  try {
    ctx.drawImage(image, 0, 0, ALPHA_MASK_SIZE, ALPHA_MASK_SIZE);
    return ctx.getImageData(0, 0, ALPHA_MASK_SIZE, ALPHA_MASK_SIZE).data;
  } catch {
    return null;
  }
}

function isOpaqueAt(mask: Uint8ClampedArray, uv: THREE.Vector2) {
  const x = Math.min(
    ALPHA_MASK_SIZE - 1,
    Math.max(0, Math.floor(uv.x * ALPHA_MASK_SIZE)),
  );
  // flipY: строка 0 картинки — верх плоскости (v = 1).
  const y = Math.min(
    ALPHA_MASK_SIZE - 1,
    Math.max(0, Math.floor((1 - uv.y) * ALPHA_MASK_SIZE)),
  );
  const alpha = mask[(y * ALPHA_MASK_SIZE + x) * 4 + 3] ?? 0;
  return alpha / 255 >= ALPHA_HIT_THRESHOLD;
}

// ── Проекция точек подвеса на экран для drag-and-drop из лавки ───────────────
export interface ProjectedSlot {
  x: number;
  y: number;
}

function SlotProjector({
  worldRef,
  outRef,
}: {
  worldRef: React.RefObject<THREE.Group | null>;
  outRef: React.MutableRefObject<(ProjectedSlot | null)[]>;
}) {
  const { camera } = useThree();
  const vector = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const world = worldRef.current;
    if (!world) return;
    TREE_SLOTS.forEach((slot, index) => {
      const [x, y, z] = slotPosition3D(slot);
      vector.set(x, y, z);
      world.localToWorld(vector);
      vector.project(camera);
      if (vector.z > 1) {
        outRef.current[index] = null;
        return;
      }
      outRef.current[index] = {
        x: ((vector.x + 1) / 2) * 100,
        y: ((1 - vector.y) / 2) * 100,
      };
    });
  });

  return null;
}

// ── Свет с плавным «зажиганием» гирлянды ─────────────────────────────────────
function SceneLights({ lit }: { lit: boolean }) {
  const warmRef = useRef<THREE.PointLight>(null);
  const fillRef = useRef<THREE.PointLight>(null);
  const ambientRef = useRef<THREE.AmbientLight>(null);
  const level = useRef(0);

  useFrame((_, delta) => {
    level.current = THREE.MathUtils.damp(
      level.current,
      lit ? 1 : 0,
      2.6,
      delta,
    );
    if (warmRef.current) warmRef.current.intensity = level.current * 26;
    if (fillRef.current) fillRef.current.intensity = 1.2 + level.current * 5;
    if (ambientRef.current) {
      ambientRef.current.intensity = 0.34 + level.current * 0.22;
    }
  });

  return (
    <>
      <ambientLight ref={ambientRef} intensity={0.34} color="#546a8f" />
      <directionalLight position={[7, 11, 5]} intensity={0.7} color="#a8c4ee" />
      <directionalLight
        position={[-6, 6, -4]}
        intensity={0.25}
        color="#3d5a8a"
      />
      {/* Тепло гирлянды изнутри кроны */}
      <pointLight
        ref={warmRef}
        position={[0, 3.6, 1.2]}
        intensity={0}
        color="#ffb56e"
        distance={13}
        decay={1.9}
      />
      {/* Мягкий подсвет фигурок со стороны зрителя */}
      <pointLight
        ref={fillRef}
        position={[0, 4, 9]}
        intensity={1.2}
        color="#ffe2b8"
        distance={20}
        decay={2}
      />
    </>
  );
}

// ── Земля: сугроб под ёлкой; даль растворяется в тумане и фоне страницы ──────
function Ground() {
  return (
    <mesh position={[0, -0.34, 0]} scale={[1, 0.16, 1]}>
      <sphereGeometry args={[3.6, 32, 20]} />
      <meshStandardMaterial color="#b9cadd" roughness={0.95} />
    </mesh>
  );
}

// ── Ствол ────────────────────────────────────────────────────────────────────
function Trunk() {
  return (
    <group>
      <mesh position={[0, 0.45, 0]}>
        <cylinderGeometry args={[0.12, 0.19, 1.1, 8]} />
        <meshStandardMaterial color="#4a3323" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.19, 0.26, 0.24, 8]} />
        <meshStandardMaterial color="#3c2a1d" roughness={0.95} />
      </mesh>
    </group>
  );
}

// ── Камера: взгляд в сердце кроны + мягкий параллакс за курсором ─────────────
function CameraRig({ reducedMotion }: { reducedMotion: boolean }) {
  const { camera, pointer } = useThree();
  const target = useMemo(() => new THREE.Vector3(0, 3.8, 13.2), []);
  const lookTarget = useMemo(() => new THREE.Vector3(0, 3.4, 0), []);

  useFrame((_, delta) => {
    const strength = reducedMotion ? 0.15 : 1;
    target.set(
      pointer.x * 1.1 * strength,
      3.8 - pointer.y * 0.45 * strength,
      13.2,
    );
    camera.position.x = THREE.MathUtils.damp(
      camera.position.x,
      target.x,
      2.2,
      delta,
    );
    camera.position.y = THREE.MathUtils.damp(
      camera.position.y,
      target.y,
      2.2,
      delta,
    );
    camera.position.z = THREE.MathUtils.damp(
      camera.position.z,
      target.z,
      2.2,
      delta,
    );
    camera.lookAt(lookTarget);
  });

  return null;
}

// ── Мир сцены ────────────────────────────────────────────────────────────────
function World({
  lit,
  placements,
  swayTier,
  lastHungKey,
  selecting,
  interactive,
  reducedMotion,
  onSlotClick,
  onOrnamentClick,
  worldRef,
  projectorRef,
}: {
  lit: boolean;
  placements: readonly TreePlacement[];
  swayTier: number | null;
  lastHungKey: string | null;
  selecting: boolean;
  interactive: boolean;
  reducedMotion: boolean;
  onSlotClick?: (slot: number) => void;
  onOrnamentClick?: (placement: TreePlacement) => void;
  worldRef: React.RefObject<THREE.Group | null>;
  projectorRef: React.MutableRefObject<(ProjectedSlot | null)[]>;
}) {
  const branchGeometry = useMemo(buildBranchGeometry, []);
  const { tiers, snow, cones } = useMemo(layoutBranches, []);
  const snowTexture = useMemo(
    () =>
      typeof document === "undefined"
        ? null
        : makeRadialTexture("rgba(255,255,255,1)", "rgba(255,255,255,0)", 64),
    [],
  );

  const tierRefs = useRef<(THREE.Group | null)[]>([]);
  const swayRef = useRef<{ tier: number; at: number | null } | null>(null);

  useEffect(() => {
    if (swayTier !== null) swayRef.current = { tier: swayTier, at: null };
  }, [swayTier]);

  const snowMeshRef = useRef<THREE.InstancedMesh>(null);
  const coneMeshRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const mesh = snowMeshRef.current;
    if (!mesh) return;
    snow.forEach((matrix, i) => {
      mesh.setMatrixAt(i, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [snow]);

  useEffect(() => {
    const mesh = coneMeshRef.current;
    if (!mesh) return;
    cones.forEach((matrix, i) => {
      mesh.setMatrixAt(i, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [cones]);

  useFrame(({ clock }, delta) => {
    const time = clock.elapsedTime;

    // Покачивание яруса, на который села игрушка.
    const sway = swayRef.current;
    tierRefs.current.forEach((group, tier) => {
      if (!group) return;
      if (sway && sway.tier === tier) {
        if (sway.at === null) sway.at = time;
        const elapsed = time - sway.at;
        if (elapsed < 1.6) {
          group.rotation.z =
            0.045 * Math.exp(-2.6 * elapsed) * Math.sin(elapsed * 9);
          group.rotation.x =
            0.02 * Math.exp(-2.6 * elapsed) * Math.sin(elapsed * 7 + 1);
          return;
        }
        swayRef.current = null;
      }
      group.rotation.z = THREE.MathUtils.damp(group.rotation.z, 0, 6, delta);
      group.rotation.x = THREE.MathUtils.damp(group.rotation.x, 0, 6, delta);
    });

    // Крона медленно дышит — лёгкое покачивание, как от ветра.
    const world = worldRef.current;
    if (world) {
      const idle = reducedMotion ? 0 : Math.sin(time * 0.16) * 0.05;
      world.rotation.y = THREE.MathUtils.damp(
        world.rotation.y,
        idle,
        1.4,
        delta,
      );
    }
  });

  const occupiedSlots = useMemo(
    () => new Set(placements.map((placement) => placement.slot)),
    [placements],
  );

  return (
    <>
      <SceneLights lit={lit} />
      <fog attach="fog" args={["#0a140e", 13, 27]} />

      <group ref={worldRef}>
        <Trunk />
        {tiers.map((instances, tier) => (
          <TierBranches
            key={tier}
            instances={instances}
            geometry={branchGeometry}
            groupRef={(el) => {
              tierRefs.current[tier] = el;
            }}
          />
        ))}

        {/* Снежные шапки на ветвях */}
        <instancedMesh
          ref={snowMeshRef}
          args={[undefined, undefined, snow.length]}
          frustumCulled={false}
        >
          <icosahedronGeometry args={[1, 1]} />
          <meshStandardMaterial color="#c2d2e4" roughness={0.9} />
        </instancedMesh>

        {/* Шишки */}
        <instancedMesh
          ref={coneMeshRef}
          args={[undefined, undefined, cones.length]}
          frustumCulled={false}
        >
          <sphereGeometry args={[1, 8, 8]} />
          <meshStandardMaterial color="#5a3d26" roughness={0.9} />
        </instancedMesh>

        <Garland lit={lit} />
        <StarTopper lit={lit} />

        {/* Точки подвеса */}
        {interactive &&
          selecting &&
          TREE_SLOTS.map((slot, index) =>
            occupiedSlots.has(index) ? null : (
              <SlotMarker
                key={`${slot.x}-${slot.y}`}
                index={index}
                onClick={onSlotClick}
              />
            ),
          )}

        {/* Повешенные игрушки */}
        {placements.map((placement) => {
          const key = `${placement.id}.${placement.slot}`;
          return (
            <Suspense key={key} fallback={null}>
              <HungOrnament
                placement={placement}
                justHung={key === lastHungKey}
                interactive={interactive}
                onClick={onOrnamentClick}
              />
            </Suspense>
          );
        })}
      </group>

      <Ground />
      <FarForest />
      <Snowfall texture={snowTexture} />
      <StarrySky />
      <SlotProjector worldRef={worldRef} outRef={projectorRef} />
    </>
  );
}

// ── Корень сцены ─────────────────────────────────────────────────────────────
export interface TreeScene3DProps {
  lit: boolean;
  placements: readonly TreePlacement[];
  swayTier: number | null;
  lastHungKey: string | null;
  selecting: boolean;
  interactive: boolean;
  /** Сюда сцена каждый кадр пишет экранные позиции точек подвеса (в % канваса). */
  projectedRef: React.MutableRefObject<(ProjectedSlot | null)[]>;
  onSlotClick?: (slot: number) => void;
  onOrnamentClick?: (placement: TreePlacement) => void;
}

/** Доли высоты канваса: фигурка (при slotScale = 1) и нитка подвеса на экране. */
const ORNAMENT_SCREEN_SHARE = 0.09;
const THREAD_SCREEN_SHARE = 0.02;

// ── Клавиатурный слой: невидимые кнопки поверх канваса по проекции 3D-точек ──
function KeyboardLayer({
  placements,
  selecting,
  interactive,
  projectedRef,
  onSlotClick,
  onOrnamentClick,
}: Pick<
  TreeScene3DProps,
  | "placements"
  | "selecting"
  | "interactive"
  | "projectedRef"
  | "onSlotClick"
  | "onOrnamentClick"
>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonsRef = useRef(new Map<number, HTMLButtonElement>());

  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const height = containerRef.current?.clientHeight ?? 0;
      buttonsRef.current.forEach((button, index) => {
        const point = projectedRef.current[index];
        if (!point) return;
        button.style.left = `${point.x}%`;
        button.style.top = `${point.y}%`;
        // Кнопка снятия накрывает саму фигурку, висящую под точкой подвеса.
        const scale = Number(button.dataset.ornamentScale);
        if (scale > 0) {
          const size = height * ORNAMENT_SCREEN_SHARE * scale;
          button.style.width = `${size}px`;
          button.style.height = `${size}px`;
          button.style.marginTop = `${height * THREAD_SCREEN_SHARE}px`;
        }
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [projectedRef]);

  if (!interactive) return null;

  const bindButton = (index: number) => (el: HTMLButtonElement | null) => {
    if (el) buttonsRef.current.set(index, el);
    else buttonsRef.current.delete(index);
  };
  const occupied = new Map(
    placements.map((placement) => [placement.slot, placement]),
  );
  const buttonClass =
    "pointer-events-none absolute -translate-x-1/2 opacity-0 outline-none focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-[#ffc46e]";

  return (
    <div ref={containerRef} className="pointer-events-none absolute inset-0">
      {TREE_SLOTS.map((slot, index) => {
        const placement = occupied.get(index);
        if (placement) {
          const name =
            ornaments.find((item) => item.id === placement.id)?.name ??
            placement.id;
          return (
            <button
              key={`${slot.x}-${slot.y}`}
              ref={bindButton(index)}
              type="button"
              aria-label={`Снять с ветки «${name}»`}
              data-ornament-scale={slotScale(slot)}
              onClick={() => onOrnamentClick?.(placement)}
              className={cn(buttonClass, "rounded-xl")}
            />
          );
        }
        if (!selecting) return null;
        return (
          <button
            key={`${slot.x}-${slot.y}`}
            ref={bindButton(index)}
            type="button"
            aria-label={`Повесить игрушку на ветку ${index + 1}`}
            onClick={() => onSlotClick?.(index)}
            className={cn(buttonClass, "size-9 -translate-y-1/2 rounded-full")}
          />
        );
      })}
    </div>
  );
}

export function TreeScene3D(props: TreeScene3DProps) {
  const worldRef = useRef<THREE.Group>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(query.matches);
    const listener = (event: MediaQueryListEvent) =>
      setReducedMotion(event.matches);
    query.addEventListener("change", listener);
    return () => query.removeEventListener("change", listener);
  }, []);

  return (
    <>
      <Canvas
        dpr={[1, 1.8]}
        camera={{ position: [0, 3.8, 13.2], fov: 40, near: 0.1, far: 60 }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
        }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.12;
        }}
        style={{ position: "absolute", inset: 0 }}
      >
        <CameraRig reducedMotion={reducedMotion} />
        <World
          {...props}
          reducedMotion={reducedMotion}
          worldRef={worldRef}
          projectorRef={props.projectedRef}
        />
      </Canvas>
      <KeyboardLayer
        placements={props.placements}
        selecting={props.selecting}
        interactive={props.interactive}
        projectedRef={props.projectedRef}
        onSlotClick={props.onSlotClick}
        onOrnamentClick={props.onOrnamentClick}
      />
    </>
  );
}
