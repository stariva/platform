"use client";

import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { ChevronLeft, ChevronRight, MoveHorizontal } from "lucide-react";
import {
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import * as THREE from "three";
import { ornamentImage, ornaments } from "@/lib/new-year";
import {
  slotAzimuth,
  slotScale,
  TREE_SLOTS,
  type TreePlacement,
  type TreeSlot,
} from "@/lib/tree-dressing";
import { cn } from "@/lib/utils";
import { buildOrnamentShape } from "./tree-3d/ornament-shape";
import {
  type BranchInstance,
  buildBranchGeometry,
  buildConeGeometry,
  buildCrownCoreGeometry,
  buildFarTreeGeometry,
  buildIslandGeometry,
  buildSnowLumpGeometry,
  buildTrunkGeometry,
  CROWN_TOP,
  crownSurface,
  crownY,
  layoutSpruce,
} from "./tree-3d/spruce-model";
import {
  createBarkTexture,
  createFoliageAtlas,
  createSnowTexture,
  seededRandom,
} from "./tree-3d/spruce-textures";

/**
 * Объёмная зимняя сцена: ель собрана из инстансированных ветвей с процедурной
 * хвоей, снежными шапками и шишками; вокруг — снегопад, далёкий лес в тумане
 * и звёзды. Ель вращается вокруг ствола на полный оборот — нарядить можно
 * любую сторону. Игрушки — выдавленные силуэты фигурок, они поворачиваются
 * вместе с елью; ярусы качаются при подвешивании.
 */

// ── Параметры поворота ───────────────────────────────────────────────────────
/** Бросок быстрее гаснем — ель не должна крутиться юлой. */
const MAX_FLING_SPEED = 8;
/** Автоповорот в финале: медленный, чтобы рассмотреть наряд. */
const AUTO_TURN_SPEED = 0.1;
const AUTO_TURN_DELAY = 5;
/** Насколько фигурка доворачивается к зрителю: 0 — только наружу от ствола, 1 — всегда лицом. */
const TURN_TO_CAMERA = 0.45;
/** Точки подвеса показываются, пока смотрят на зрителя (косинус угла к камере). */
const FACING_MIN = 0.42;

// ── Точки подвеса в 3D ───────────────────────────────────────────────────────

/** Параметр высоты точки подвеса из y-процента плоской сцены. */
function slotParamS(yPct: number): number {
  return Math.min(1, Math.max(0, (yPct - 10) / 75));
}

/**
 * Точка подвеса на наружной поверхности кроны: высота — из y-процента, азимут
 * вокруг ствола — из поля точки (у передних выводится из x).
 */
export function slotPosition3D(slot: TreeSlot): [number, number, number] {
  const s = slotParamS(slot.y);
  const r = crownSurface(s);
  const angle = (slotAzimuth(slot) * Math.PI) / 180;
  return [Math.sin(angle) * r, crownY(s), Math.cos(angle) * r];
}

const SLOT_LOCAL = TREE_SLOTS.map((slot) => ({
  position: slotPosition3D(slot),
  azimuth: (slotAzimuth(slot) * Math.PI) / 180,
}));
const FALLBACK_SLOT: TreeSlot = { x: 50, y: 50, tier: 3 };

// ── Детерминированный шум: сцена одинакова при каждом рендере ────────────────
function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// ── Мягкие спрайт-текстуры ───────────────────────────────────────────────────
function makeRadialTexture(
  inner: string,
  outer: string,
  size = 128,
  mid?: string,
) {
  if (typeof document === "undefined") return null;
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
  if (mid) gradient.addColorStop(0.32, mid);
  gradient.addColorStop(1, outer);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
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
        size={0.085}
        sizeAttenuation
        transparent
        opacity={0.7}
        depthWrite={false}
        color="#e8f0fa"
      />
    </points>
  );
}

// ── Гирлянда: провод-спираль и огоньки по наружной поверхности кроны ─────────
function useGarlandBulbs() {
  return useMemo(() => {
    const list: {
      position: [number, number, number];
      warm: boolean;
      phase: number;
    }[] = [];
    const rand = seededRandom(83);
    const COUNT = 64;
    for (let i = 0; i < COUNT; i++) {
      const u = i / (COUNT - 1);
      const s = 0.07 + u * 0.86;
      const angle = u * Math.PI * 2 * 3.1 + 0.6;
      // Огоньки лежат на ветвях, а не в воздухе: прижимаем к хвое с лёгким разбросом.
      const r = crownSurface(s) - 0.07 + (rand() - 0.5) * 0.1;
      list.push({
        position: [
          Math.sin(angle) * r,
          crownY(s) - 0.04 + (rand() - 0.5) * 0.08,
          Math.cos(angle) * r,
        ],
        warm: i % 3 !== 2,
        phase: hash(i * 3.3) * Math.PI * 2,
      });
    }
    return list;
  }, []);
}

/** Цвета лампочки: потухшая, тёплая и розовая — яркость выше единицы, чтобы гореть сквозь тонмаппинг. */
const BULB_OFF = new THREE.Color("#5a4326");
const BULB_WARM = new THREE.Color("#ffd98a").multiplyScalar(1.9);
const BULB_PINK = new THREE.Color("#f0bfae").multiplyScalar(1.5);

function Garland({ lit }: { lit: boolean }) {
  const groupRef = useRef<THREE.Group>(null);
  const bulbs = useGarlandBulbs();
  const wire = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(
      bulbs.map((bulb) => new THREE.Vector3(...bulb.position)),
    );
    return new THREE.TubeGeometry(curve, 320, 0.012, 5, false);
  }, [bulbs]);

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
      // Лампочка не зависит от источников света: у самого тёплого она бы пересвечивалась.
      const material = (child as THREE.Mesh)
        .material as THREE.MeshBasicMaterial;
      material.color
        .copy(BULB_OFF)
        .lerp(bulb.warm ? BULB_WARM : BULB_PINK, litRef.current * twinkle);
    });
  });

  return (
    <>
      <mesh geometry={wire}>
        <meshStandardMaterial color="#23402d" roughness={0.7} />
      </mesh>
      <group ref={groupRef}>
        {bulbs.map((bulb) => (
          <mesh key={bulb.position.join(",")} position={bulb.position}>
            <sphereGeometry args={[0.052, 10, 10]} />
            <meshBasicMaterial color="#5a4326" />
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
    () => makeRadialTexture("rgba(255,190,110,0.9)", "rgba(255,190,110,0)"),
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
      materialRef.current.opacity = level.current * 0.45;
      materialRef.current.size = 0.17 * (0.5 + 0.5 * level.current);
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

function StarTopper({
  lit,
  worldRef,
}: {
  lit: boolean;
  worldRef: RefObject<THREE.Group | null>;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.MeshStandardMaterial>(null);
  const glowRef = useRef<THREE.Sprite>(null);
  const geometry = useMemo(buildStarGeometry, []);
  const glow = useMemo(
    () =>
      makeRadialTexture(
        "rgba(255,150,110,0.42)",
        "rgba(255,120,90,0)",
        128,
        "rgba(255,130,95,0.12)",
      ),
    [],
  );
  const level = useRef(0);

  useFrame(({ clock }, delta) => {
    level.current = THREE.MathUtils.damp(level.current, lit ? 1 : 0, 3, delta);
    // Звезда всегда лицом к зрителю: сбоку плоская звезда превращается в палку.
    if (meshRef.current) {
      meshRef.current.rotation.y = -(worldRef.current?.rotation.y ?? 0);
    }
    const pulse = 1.6 + Math.sin(clock.elapsedTime * 1.8) * 0.25;
    if (materialRef.current) {
      materialRef.current.emissiveIntensity = 0.15 + level.current * pulse;
    }
    if (glowRef.current) {
      glowRef.current.scale.setScalar(
        0.5 + level.current * (0.9 + pulse * 0.12),
      );
    }
  });

  return (
    <>
      <mesh
        ref={meshRef}
        geometry={geometry}
        position={[0, CROWN_TOP + 0.5, 0]}
        castShadow
      >
        <meshStandardMaterial
          ref={materialRef}
          color="#b0242a"
          emissive="#d0302f"
          emissiveIntensity={0.15}
          roughness={0.35}
          metalness={0.25}
        />
      </mesh>
      {glow && (
        <sprite ref={glowRef} position={[0, CROWN_TOP + 0.5, 0]}>
          <spriteMaterial
            map={glow}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            opacity={0.6}
          />
        </sprite>
      )}
    </>
  );
}

// ── Далёкий лес и звёздное небо ──────────────────────────────────────────────
function FarForest() {
  const geometry = useMemo(buildFarTreeGeometry, []);
  const trees = useMemo(() => {
    const list: THREE.Matrix4[] = [];
    const rand = seededRandom(71);
    const dummy = new THREE.Object3D();
    const COUNT = 40;
    for (let i = 0; i < COUNT; i++) {
      // Дуга за елью: перед камерой деревьев нет, иначе они закроют сцену.
      const angle =
        0.75 + (i / COUNT) * (Math.PI * 2 - 1.5) + (rand() - 0.5) * 0.2;
      const radius = 9 + rand() * 7;
      const height = 2.4 + rand() * 3.4;
      const x = Math.sin(angle) * radius;
      const z = Math.cos(angle) * radius;
      // Каждая ель — четыре рваных конуса ярусами.
      for (let layer = 0; layer < 4; layer++) {
        const share = layer / 4;
        dummy.position.set(x, share * height * 0.62, z);
        dummy.scale.set(
          height * (0.2 - share * 0.045),
          height * (0.52 - share * 0.07),
          height * (0.2 - share * 0.045),
        );
        dummy.rotation.set(0, rand() * Math.PI, 0);
        dummy.updateMatrix();
        list.push(dummy.matrix.clone());
      }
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
      args={[geometry, undefined, trees.length]}
      frustumCulled={false}
    >
      <meshBasicMaterial
        color="#0d1f15"
        transparent
        opacity={0.55}
        depthWrite={false}
      />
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

// ── Инстансированная геометрия: раскладка матриц один раз на экземпляры ──────
interface InstanceData {
  matrix: THREE.Matrix4;
  color?: THREE.Color;
}

function Instanced({
  geometry,
  instances,
  children,
}: {
  geometry: THREE.BufferGeometry;
  instances: readonly InstanceData[];
  children: ReactNode;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    instances.forEach((instance, i) => {
      mesh.setMatrixAt(i, instance.matrix);
      if (instance.color) mesh.setColorAt(i, instance.color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [instances]);

  if (instances.length === 0) return null;
  return (
    <instancedMesh
      ref={ref}
      args={[geometry, undefined, instances.length]}
      frustumCulled={false}
      castShadow
      receiveShadow
    >
      {children}
    </instancedMesh>
  );
}

/** Снежные комки яруса: матрицы без крена — снег всегда остаётся сверху ветви. */
function snowOf(tier: readonly BranchInstance[]): InstanceData[] {
  return tier.flatMap((branch) => branch.snow.map((matrix) => ({ matrix })));
}

// ── Ель: ствол, сердцевина, ветви по ярусам, шишки ───────────────────────────
function Spruce({
  layout,
  assets,
  snowTiers,
  coneInstances,
  tierRefs,
}: {
  layout: ReturnType<typeof layoutSpruce>;
  assets: SceneAssets;
  snowTiers: InstanceData[][];
  coneInstances: InstanceData[];
  tierRefs: React.MutableRefObject<(THREE.Group | null)[]>;
}) {
  return (
    <>
      <mesh geometry={assets.trunk} castShadow>
        <meshStandardMaterial
          map={assets.bark}
          bumpMap={assets.bark}
          bumpScale={1.4}
          roughness={0.95}
        />
      </mesh>
      {/* Не зависит от света: тёплые лампы не сделают глубину кроны бурой */}
      <mesh geometry={assets.core} castShadow>
        <meshBasicMaterial color="#122a1c" />
      </mesh>
      {layout.tiers.map((branches, tier) => (
        <group
          key={tier}
          ref={(el) => {
            tierRefs.current[tier] = el;
          }}
        >
          <Instanced geometry={assets.branch} instances={branches}>
            <meshStandardMaterial
              map={assets.foliage}
              alphaTest={0.42}
              alphaToCoverage
              side={THREE.DoubleSide}
              roughness={0.82}
              metalness={0}
            />
          </Instanced>
          <Instanced
            geometry={assets.snowLump}
            instances={snowTiers[tier] ?? []}
          >
            <meshStandardMaterial
              map={assets.snow}
              color="#d9e3ee"
              roughness={0.88}
              metalness={0}
            />
          </Instanced>
        </group>
      ))}
      <Instanced geometry={assets.cone} instances={coneInstances}>
        <meshStandardMaterial color="#5a3d26" roughness={0.9} />
      </Instanced>
    </>
  );
}

// ── Снежный островок под елью ────────────────────────────────────────────────
function Ground({ assets }: { assets: SceneAssets }) {
  return (
    <mesh geometry={assets.island} receiveShadow renderOrder={-1}>
      <meshStandardMaterial
        map={assets.snow}
        vertexColors
        transparent
        roughness={0.9}
        color="#eef3f9"
      />
    </mesh>
  );
}

// ── Свет: луна с тенями, небо и тепло гирлянды ───────────────────────────────
/**
 * Тёплые источники гирлянды: [x, y, z, сила в кд]. Гирлянда лежит на ветвях,
 * поэтому лампочки светят в хвою вплотную — пятна света расставлены по передней
 * поверхности кроны, а последний стоит на оси и греет крону изнутри и снег.
 * Ель вращается под неподвижным светом, так что с точки зрения зрителя
 * освещение всегда выглядит как у настоящей наряженной ёлки.
 */
const WARM_LIGHTS: readonly {
  position: [number, number, number];
  /** Сила в канделах и радиус действия. */
  power: number;
  reach: number;
}[] = [
  { position: [-1.9, 1.6, 1.2], power: 2.4, reach: 3.5 },
  { position: [1.9, 1.5, 1.1], power: 2.4, reach: 3.5 },
  { position: [-0.75, 2.3, 2.1], power: 3, reach: 3.5 },
  { position: [0.9, 2.8, 1.85], power: 3, reach: 3.5 },
  { position: [-0.6, 3.9, 1.5], power: 3, reach: 3.5 },
  { position: [0.7, 4.8, 1.1], power: 2.8, reach: 3.5 },
  { position: [-0.25, 5.6, 0.65], power: 2.2, reach: 3.5 },
  { position: [0, 2.2, 0], power: 10, reach: 9 },
];

function SceneLights({
  lit,
  shadowSize,
}: {
  lit: boolean;
  shadowSize: number;
}) {
  const warmRefs = useRef<(THREE.PointLight | null)[]>([]);
  const fillRef = useRef<THREE.PointLight>(null);
  const level = useRef(0);

  useFrame((_, delta) => {
    level.current = THREE.MathUtils.damp(
      level.current,
      lit ? 1 : 0,
      2.6,
      delta,
    );
    warmRefs.current.forEach((light, i) => {
      if (light) light.intensity = level.current * (WARM_LIGHTS[i]?.power ?? 0);
    });
    if (fillRef.current) fillRef.current.intensity = 5 + level.current * 7;
  });

  return (
    <>
      <hemisphereLight args={["#86a4dc", "#16241b"]} intensity={0.55} />
      <ambientLight intensity={0.16} color="#22304a" />
      {/* Луна: холодный ключевой свет слева сверху, отбрасывает тень на снег */}
      <directionalLight
        position={[-6, 12, 8]}
        intensity={1.5}
        color="#cfe0ff"
        castShadow
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-5.5}
        shadow-camera-right={5.5}
        shadow-camera-top={6.5}
        shadow-camera-bottom={-3}
        shadow-camera-near={1}
        shadow-camera-far={40}
        shadow-bias={-0.0003}
        shadow-normalBias={0.05}
      />
      {/* Холодный контровой справа-сзади: отделяет крону от фона */}
      <directionalLight position={[7, 5, -7]} intensity={0.5} color="#5d86c4" />
      {/* Тепло гирлянды по кроне */}
      {WARM_LIGHTS.map((light, index) => (
        <pointLight
          key={light.position.join(",")}
          ref={(el) => {
            warmRefs.current[index] = el;
          }}
          position={light.position}
          intensity={0}
          color="#ffc084"
          distance={light.reach}
          decay={2}
        />
      ))}
      {/* Мягкий подсвет фигурок со стороны зрителя */}
      <pointLight
        ref={fillRef}
        position={[0, 4.5, 8.5]}
        intensity={5}
        color="#ffe3bf"
        distance={22}
        decay={2}
      />
    </>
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
      pointer.x * 0.5 * strength,
      3.8 - pointer.y * 0.25 * strength,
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

// ── Поворот ели вокруг ствола ────────────────────────────────────────────────
interface TurnAnimation {
  from: number;
  to: number;
  startedAt: number;
  duration: number;
}

export interface TurnState {
  yaw: number;
  /** Угловая скорость после броска, рад/с. */
  velocity: number;
  animation: TurnAnimation | null;
  dragging: boolean;
  /** performance.now() последнего действия пользователя — для автоповорота. */
  touchedAt: number;
}

function createTurnState(): TurnState {
  return {
    yaw: 0,
    velocity: 0,
    animation: null,
    dragging: false,
    touchedAt: 0,
  };
}

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

/** Применяет состояние поворота к ели: инерция, анимации к цели, автоповорот. */
function Turntable({
  state,
  yawRef,
  worldRef,
  autoTurn,
  reducedMotion,
}: {
  state: React.MutableRefObject<TurnState>;
  yawRef: React.MutableRefObject<number>;
  worldRef: RefObject<THREE.Group | null>;
  autoTurn: boolean;
  reducedMotion: boolean;
}) {
  useFrame((_, delta) => {
    const turn = state.current;
    const dt = Math.min(delta, 0.05);
    const now = performance.now();

    if (turn.dragging) {
      // Палец остановился, но не отпущен: разгон гаснет, чтобы не бросило ель.
      turn.velocity *= Math.exp(-8 * dt);
    } else if (turn.animation) {
      const { from, to, startedAt, duration } = turn.animation;
      const progress = Math.min(1, (now - startedAt) / (duration * 1000));
      const eased =
        duration > 2 ? easeInOutCubic(progress) : easeOutCubic(progress);
      turn.yaw = from + (to - from) * eased;
      if (progress >= 1) turn.animation = null;
    } else {
      turn.yaw += turn.velocity * dt;
      turn.velocity *= Math.exp(-3.2 * dt);
      if (Math.abs(turn.velocity) < 0.03) turn.velocity = 0;
      const idle = (now - turn.touchedAt) / 1000;
      if (
        autoTurn &&
        !reducedMotion &&
        turn.velocity === 0 &&
        idle > AUTO_TURN_DELAY
      ) {
        turn.yaw += AUTO_TURN_SPEED * dt;
      }
    }

    yawRef.current = turn.yaw;
    const world = worldRef.current;
    if (world) {
      // Ель едва заметно дышит — живая, а не деревянная.
      const breathe = reducedMotion ? 0 : Math.sin((now / 1000) * 0.5) * 0.005;
      world.rotation.y = turn.yaw + breathe;
    }
  });
  return null;
}

// ── Повешенная игрушка: нитка и выдавленная фигурка ──────────────────────────
function HungOrnament({
  placement,
  justHung,
  interactive,
  worldRef,
  onClick,
}: {
  placement: TreePlacement;
  justHung: boolean;
  interactive: boolean;
  worldRef: RefObject<THREE.Group | null>;
  onClick?: (placement: TreePlacement) => void;
}) {
  const slot = TREE_SLOTS[placement.slot] ?? FALLBACK_SLOT;
  const local = SLOT_LOCAL[placement.slot];
  const texture = useLoader(THREE.TextureLoader, ornamentImage(placement.id));
  const shape = useMemo(
    () =>
      buildOrnamentShape(
        placement.id,
        texture.image as CanvasImageSource | undefined,
      ),
    [placement.id, texture],
  );
  const pivotRef = useRef<THREE.Group>(null);
  const facingRef = useRef<THREE.Group>(null);
  const hiddenRef = useRef(false);
  const hungAtRef = useRef<number | null>(null);
  const wantSwingRef = useRef(false);
  const phase = useMemo(
    () => hash(placement.slot * 3.1) * Math.PI * 2,
    [placement.slot],
  );
  const worldPosition = useMemo(() => new THREE.Vector3(), []);
  const toCamera = useMemo(() => new THREE.Vector3(), []);
  const azimuth = local?.azimuth ?? 0;

  useEffect(() => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
  }, [texture]);

  useEffect(() => {
    if (justHung) wantSwingRef.current = true;
  }, [justHung]);

  const materials = useMemo(() => {
    const face = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.38,
      metalness: 0,
      emissive: "#ffffff",
      emissiveMap: texture,
      emissiveIntensity: 0.06,
    });
    const side = new THREE.MeshStandardMaterial({
      color: shape?.sideColor ?? "#c1272d",
      roughness: 0.45,
      metalness: 0,
    });
    return [face, side];
  }, [texture, shape]);
  useEffect(
    () => () => {
      for (const material of materials) material.dispose();
    },
    [materials],
  );

  const s = slotParamS(slot.y);
  const size = 0.62 * slotScale(slot) * 1.35;
  const thread = 0.16 + s * 0.06;

  useFrame(({ clock, camera }) => {
    const pivot = pivotRef.current;
    const facing = facingRef.current;
    if (!pivot || !facing) return;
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

    // Фигурка висит лицом наружу от ствола и поворачивается вместе с елью,
    // но отчасти доворачивается к зрителю — узор читается и у боковых точек.
    pivot.getWorldPosition(worldPosition);
    toCamera.subVectors(camera.position, worldPosition);
    const cameraYaw = Math.atan2(toCamera.x, toCamera.z);
    const outward = (worldRef.current?.rotation.y ?? 0) + azimuth;
    const difference = Math.atan2(
      Math.sin(cameraYaw - outward),
      Math.cos(cameraYaw - outward),
    );
    facing.rotation.y = azimuth + TURN_TO_CAMERA * difference;
    // Фигурка на дальней стороне закрыта кроной — её нельзя снять сквозь ель.
    hiddenRef.current = Math.cos(difference) < FACING_MIN;
  });

  const handlers = {
    onClick: (event: { delta: number; stopPropagation: () => void }) => {
      // Потянули ель, начав с фигурки, — это поворот, а не снятие.
      if (!interactive || event.delta > 6 || hiddenRef.current) return;
      event.stopPropagation();
      onClick?.(placement);
    },
    onPointerOver: (event: { stopPropagation: () => void }) => {
      if (!interactive) return;
      event.stopPropagation();
      document.body.style.cursor = "pointer";
    },
    onPointerOut: () => {
      document.body.style.cursor = "";
    },
  };

  return (
    <group position={local?.position ?? [0, 3, 2]}>
      <group ref={pivotRef}>
        <mesh position={[0, -thread / 2, 0]}>
          <cylinderGeometry args={[0.006, 0.006, thread, 5]} />
          <meshBasicMaterial color="#d9c9a8" />
        </mesh>
        <group ref={facingRef} position={[0, -thread - size / 2, 0]}>
          {shape ? (
            <mesh
              geometry={shape.geometry}
              material={materials}
              scale={size}
              castShadow
              {...handlers}
            />
          ) : (
            // Контур не трассируется — показываем хотя бы плоскую карточку.
            <mesh {...handlers}>
              <planeGeometry args={[size, size]} />
              <meshStandardMaterial
                map={texture}
                transparent
                alphaTest={0.08}
                side={THREE.DoubleSide}
                roughness={0.6}
              />
            </mesh>
          )}
        </group>
      </group>
    </group>
  );
}

// ── Точка подвеса: пульсирующий огонёк с широкой зоной нажатия ───────────────
function SlotMarker({
  index,
  projectedRef,
  onClick,
}: {
  index: number;
  projectedRef: React.MutableRefObject<(ProjectedSlot | null)[]>;
  onClick?: (slot: number) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  const haloRef = useRef<THREE.Sprite>(null);
  const local = SLOT_LOCAL[index];
  const halo = useMemo(
    () => makeRadialTexture("rgba(255,196,110,0.85)", "rgba(255,196,110,0)"),
    [],
  );
  const phase = useMemo(() => hash(index * 9.7) * Math.PI * 2, [index]);

  useFrame(({ clock }) => {
    const group = groupRef.current;
    if (!group) return;
    // Точки дальней стороны ели не показываются и не нажимаются.
    group.visible = projectedRef.current[index] != null;
    const pulse = 1 + 0.25 * Math.sin(clock.elapsedTime * 3.2 + phase);
    coreRef.current?.scale.setScalar(pulse);
    haloRef.current?.scale.setScalar(0.46 * pulse);
  });

  return (
    <group ref={groupRef} position={local?.position ?? [0, 3, 2]}>
      <sprite ref={haloRef} renderOrder={19}>
        <spriteMaterial
          map={halo}
          transparent
          depthTest={false}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          opacity={0.5}
        />
      </sprite>
      <mesh ref={coreRef} renderOrder={20}>
        <sphereGeometry args={[0.05, 12, 12]} />
        <meshBasicMaterial
          color="#ffd08a"
          transparent
          opacity={0.95}
          depthTest={false}
          depthWrite={false}
        />
      </mesh>
      <mesh
        onClick={(event) => {
          // Raycaster задевает и невидимые группы: скрытую точку не нажимаем.
          if (event.delta > 6 || projectedRef.current[index] == null) return;
          event.stopPropagation();
          onClick?.(index);
        }}
        onPointerOver={(event) => {
          if (projectedRef.current[index] == null) return;
          event.stopPropagation();
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          document.body.style.cursor = "";
        }}
      >
        <sphereGeometry args={[0.26, 8, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

// ── Проекция точек подвеса на экран для drag-and-drop из лавки ───────────────
export interface ProjectedSlot {
  x: number;
  y: number;
}

function SlotProjector({
  yawRef,
  outRef,
}: {
  yawRef: React.MutableRefObject<number>;
  outRef: React.MutableRefObject<(ProjectedSlot | null)[]>;
}) {
  const { camera } = useThree();
  const point = useMemo(() => new THREE.Vector3(), []);
  const toCamera = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    // Поворот ели вокруг ствола применяем вручную — без матриц прошлого кадра.
    const yaw = yawRef.current;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    SLOT_LOCAL.forEach((slot, index) => {
      const [x, y, z] = slot.position;
      point.set(x * cos + z * sin, y, -x * sin + z * cos);
      toCamera.subVectors(camera.position, point);
      const distance = toCamera.length() || 1;
      // Наружная нормаль точки против направления на камеру: точка на дальней стороне — null.
      const facing =
        (Math.sin(slot.azimuth + yaw) * toCamera.x +
          Math.cos(slot.azimuth + yaw) * toCamera.z) /
        distance;
      if (facing < FACING_MIN) {
        outRef.current[index] = null;
        return;
      }
      point.project(camera);
      if (point.z > 1 || point.z < -1) {
        outRef.current[index] = null;
        return;
      }
      outRef.current[index] = {
        x: ((point.x + 1) / 2) * 100,
        y: ((1 - point.y) / 2) * 100,
      };
    });
  });

  return null;
}

// ── Мир сцены ────────────────────────────────────────────────────────────────
interface SceneAssets {
  foliage: THREE.Texture;
  snow: THREE.Texture;
  bark: THREE.Texture;
  branch: THREE.BufferGeometry;
  snowLump: THREE.BufferGeometry;
  core: THREE.BufferGeometry;
  trunk: THREE.BufferGeometry;
  island: THREE.BufferGeometry;
  cone: THREE.BufferGeometry;
}

function World({
  lit,
  placements,
  swayTier,
  lastHungKey,
  selecting,
  interactive,
  autoTurn,
  reducedMotion,
  state,
  yawRef,
  worldRef,
  shadowSize,
  projectorRef,
  onSlotClick,
  onOrnamentClick,
}: Omit<TreeScene3DProps, "autoTurn" | "projectedRef"> & {
  autoTurn: boolean;
  state: React.MutableRefObject<TurnState>;
  yawRef: React.MutableRefObject<number>;
  worldRef: RefObject<THREE.Group | null>;
  reducedMotion: boolean;
  shadowSize: number;
  projectorRef: React.MutableRefObject<(ProjectedSlot | null)[]>;
}) {
  const layout = useMemo(layoutSpruce, []);
  const snowTiers = useMemo(
    () => layout.tiers.map((branches) => snowOf(branches)),
    [layout],
  );
  const coneInstances = useMemo(
    () => layout.cones.map((matrix) => ({ matrix })),
    [layout],
  );
  const flakeTexture = useMemo(
    () => makeRadialTexture("rgba(255,255,255,1)", "rgba(255,255,255,0)", 64),
    [],
  );
  const assets = useMemo<SceneAssets>(() => {
    const foliage = createFoliageAtlas();
    const snow = createSnowTexture();
    const bark = createBarkTexture();
    if (!foliage || !snow || !bark) throw new Error("canvas 2d недоступен");
    return {
      foliage,
      snow,
      bark,
      branch: buildBranchGeometry(),
      snowLump: buildSnowLumpGeometry(),
      core: buildCrownCoreGeometry(),
      trunk: buildTrunkGeometry(),
      island: buildIslandGeometry(),
      cone: buildConeGeometry(),
    };
  }, []);

  const tierRefs = useRef<(THREE.Group | null)[]>([]);
  const swayRef = useRef<{ tier: number; at: number | null } | null>(null);

  useEffect(() => {
    if (swayTier !== null) swayRef.current = { tier: swayTier, at: null };
  }, [swayTier]);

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
  });

  const occupiedSlots = useMemo(
    () => new Set(placements.map((placement) => placement.slot)),
    [placements],
  );

  return (
    <>
      <Turntable
        state={state}
        yawRef={yawRef}
        worldRef={worldRef}
        autoTurn={autoTurn}
        reducedMotion={reducedMotion}
      />
      <SceneLights lit={lit} shadowSize={shadowSize} />
      <fog attach="fog" args={["#0a140e", 13, 27]} />

      <group ref={worldRef}>
        <Spruce
          layout={layout}
          assets={assets}
          snowTiers={snowTiers}
          coneInstances={coneInstances}
          tierRefs={tierRefs}
        />
        <Garland lit={lit} />
        <StarTopper lit={lit} worldRef={worldRef} />

        {/* Точки подвеса */}
        {interactive &&
          selecting &&
          TREE_SLOTS.map((slot, index) =>
            occupiedSlots.has(index) ? null : (
              <SlotMarker
                key={`${slot.x}-${slot.y}-${slot.turn ?? 0}`}
                index={index}
                projectedRef={projectorRef}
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
                worldRef={worldRef}
                onClick={onOrnamentClick}
              />
            </Suspense>
          );
        })}
      </group>

      <Ground assets={assets} />
      <FarForest />
      <Snowfall texture={flakeTexture} />
      <StarrySky />
      <SlotProjector yawRef={yawRef} outRef={projectorRef} />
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
  /** Медленный автоповорот без действий пользователя — для финального показа наряда. */
  autoTurn?: boolean;
  /** Сюда сцена каждый кадр пишет экранные позиции точек подвеса (в % канваса). */
  projectedRef: React.MutableRefObject<(ProjectedSlot | null)[]>;
  onSlotClick?: (slot: number) => void;
  onOrnamentClick?: (placement: TreePlacement) => void;
}

/** Доли высоты канваса: фигурка (при slotScale = 1) и нитка подвеса на экране. */
const ORNAMENT_SCREEN_SHARE = 0.09;
const THREAD_SCREEN_SHARE = 0.02;
/** Перетаскивание короче — это клик, а не поворот ели. */
const DRAG_THRESHOLD = 6;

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
        // Точка на дальней стороне ели: кнопка скрыта, пока ель не повернётся.
        button.style.visibility = point ? "visible" : "hidden";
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
              key={`${slot.x}-${slot.y}-${slot.turn ?? 0}`}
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
            key={`${slot.x}-${slot.y}-${slot.turn ?? 0}`}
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

// ── Кнопки поворота и подсказка ──────────────────────────────────────────────
function TurnControls({
  onTurn,
  showHint,
}: {
  onTurn: (delta: number) => void;
  showHint: boolean;
}) {
  // 44 px: минимальная комфортная зона нажатия пальцем.
  const buttonClass =
    "pointer-events-auto grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border border-[#d9c9a8]/30 bg-[#131009]/70 text-[#f3ede2] backdrop-blur-md transition-colors hover:border-[#ffc46e]/70 hover:text-[#ffc46e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffc46e]";

  return (
    // Нажатие по кнопке не должно начинать перетаскивание ели.
    <div
      onPointerDown={(event) => event.stopPropagation()}
      className="pointer-events-none absolute inset-x-0 bottom-2 flex items-center justify-between gap-2 px-2"
    >
      <button
        type="button"
        aria-label="Повернуть ель влево"
        onClick={() => onTurn(-Math.PI / 2)}
        className={buttonClass}
      >
        <ChevronLeft className="size-5" aria-hidden="true" />
      </button>
      {showHint && (
        <span className="flex items-center gap-2 whitespace-nowrap rounded-full border border-[#d9c9a8]/20 bg-[#131009]/70 px-3.5 py-2 text-[12.5px] text-[#f3ede2]/90 backdrop-blur-md">
          <MoveHorizontal
            className="size-4 shrink-0 text-[#ffc46e]"
            aria-hidden="true"
          />
          Потяните — ель повернётся
        </span>
      )}
      <button
        type="button"
        aria-label="Повернуть ель вправо"
        onClick={() => onTurn(Math.PI / 2)}
        className={buttonClass}
      >
        <ChevronRight className="size-5" aria-hidden="true" />
      </button>
    </div>
  );
}

export function TreeScene3D(props: TreeScene3DProps) {
  const worldRef = useRef<THREE.Group>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const state = useRef<TurnState>(createTurnState());
  const yawRef = useRef(0);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    lastX: number;
    lastTime: number;
    turned: boolean;
  } | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  // На телефонах карта теней дешевле: экран маленький, разницы не видно.
  const [shadowSize] = useState(() =>
    window.matchMedia("(pointer: coarse)").matches ? 1024 : 2048,
  );
  const [dragging, setDragging] = useState(false);
  const [turned, setTurned] = useState(false);
  const { interactive, lit } = props;
  const autoTurn = props.autoTurn ?? false;

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(query.matches);
    const listener = (event: MediaQueryListEvent) =>
      setReducedMotion(event.matches);
    query.addEventListener("change", listener);
    return () => query.removeEventListener("change", listener);
  }, []);

  /** Плавный поворот к углу: кнопки и приветственный оборот. */
  const animateTo = useCallback((to: number, duration: number) => {
    const turn = state.current;
    turn.velocity = 0;
    turn.animation = {
      from: turn.yaw,
      to,
      startedAt: performance.now(),
      duration,
    };
    turn.touchedAt = performance.now();
  }, []);

  const turnBy = useCallback(
    (delta: number) => {
      const turn = state.current;
      animateTo((turn.animation?.to ?? turn.yaw) + delta, 0.7);
      setTurned(true);
    },
    [animateTo],
  );

  // При зажигании гирлянды ель делает один полный оборот — показывает себя со всех сторон.
  const wasLit = useRef(lit);
  useEffect(() => {
    if (lit && !wasLit.current && !reducedMotion) {
      animateTo(state.current.yaw + Math.PI * 2, 3.4);
    }
    wasLit.current = lit;
  }, [lit, reducedMotion, animateTo]);

  // Движение и отпускание слушаем на окне: канвас продолжает получать свои события.
  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      const turn = state.current;
      const now = performance.now();
      // Скольжение на всю ширину сцены — один полный оборот.
      const width = containerRef.current?.clientWidth ?? 1;
      const step = ((event.clientX - drag.lastX) / width) * Math.PI * 2;
      turn.yaw += step;
      const velocity = (step / Math.max(1, now - drag.lastTime)) * 1000;
      turn.velocity = THREE.MathUtils.lerp(turn.velocity, velocity, 0.4);
      drag.lastX = event.clientX;
      drag.lastTime = now;
      turn.touchedAt = now;
      if (
        !drag.turned &&
        Math.abs(event.clientX - drag.startX) > DRAG_THRESHOLD
      ) {
        drag.turned = true;
        setTurned(true);
        document.body.style.cursor = "grabbing";
      }
    };
    const onUp = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      const turn = state.current;
      turn.dragging = false;
      // Браузер забрал жест на прокрутку — ель не бросаем.
      turn.velocity =
        event.type === "pointercancel"
          ? 0
          : THREE.MathUtils.clamp(
              turn.velocity,
              -MAX_FLING_SPEED,
              MAX_FLING_SPEED,
            );
      turn.touchedAt = performance.now();
      dragRef.current = null;
      setDragging(false);
      document.body.style.cursor = "";
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const turn = state.current;
    turn.dragging = true;
    turn.animation = null;
    turn.velocity = 0;
    turn.touchedAt = performance.now();
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      lastX: event.clientX,
      lastTime: performance.now(),
      turned: false,
    };
    setDragging(true);
  };

  const controlsVisible = interactive || autoTurn;

  return (
    <div
      ref={containerRef}
      onPointerDown={onPointerDown}
      style={{ touchAction: "pan-y pinch-zoom" }}
      className={cn(
        "absolute inset-0 select-none",
        dragging ? "cursor-grabbing" : "cursor-grab",
      )}
    >
      <Canvas
        // Булевого `shadows` недостаточно: он включает удалённый в three r186
        // PCFSoftShadowMap и сыплет предупреждением в консоль.
        shadows="percentage"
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
          autoTurn={autoTurn}
          state={state}
          yawRef={yawRef}
          reducedMotion={reducedMotion}
          shadowSize={shadowSize}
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
      {controlsVisible && (
        <TurnControls onTurn={turnBy} showHint={interactive && !turned} />
      )}
    </div>
  );
}
