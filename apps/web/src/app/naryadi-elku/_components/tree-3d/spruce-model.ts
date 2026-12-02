import * as THREE from "three";
import {
  branchEnvelope,
  periodicNoise,
  type Random,
  seededRandom,
} from "./spruce-textures";

/**
 * Геометрия и раскладка ели. Ветвь — одна общая геометрия в единичной длине
 * (ось вдоль +Z, кончик на z=1), которая инстансируется сотни раз: мутовки
 * главных ветвей, боковые веточки и тёмная сердцевина.
 */

// ── Параметры кроны ──────────────────────────────────────────────────────────
export const CROWN_BOTTOM = 0.85;
export const CROWN_TOP = 6.85;
const CROWN_H = CROWN_TOP - CROWN_BOTTOM;
const MAX_R = 2.55;
export const TIER_COUNT = 6;

/** Радиус кроны: s=0 — макушка, s=1 — низ. */
export function crownRadius(s: number): number {
  return 0.18 + (MAX_R - 0.18) * s ** 0.92;
}

export function crownY(s: number): number {
  return CROWN_TOP - s * CROWN_H;
}

function tierOf(s: number): number {
  return Math.min(TIER_COUNT - 1, Math.max(0, Math.floor((1 - s) * 6.4)));
}

/**
 * Наружная поверхность кроны: на ней лежит гирлянда и висят игрушки — сразу
 * за кончиками ветвей, чтобы фигурки не тонули в хвое.
 */
export function crownSurface(s: number): number {
  return crownRadius(s) + 0.16 + 0.12 * s;
}

// ── Геометрия ветви ──────────────────────────────────────────────────────────

/** Полувысота полосы хвои в долях длины ветви: веер настоящей ветви широкий. */
const NEEDLE_SPREAD = 0.3;
/** Прогиб кончика ветви вниз в долях длины. */
const DROOP = 0.1;
const STRIP_ROLLS = [0, Math.PI / 3, (2 * Math.PI) / 3];
const STRIP_SEGMENTS = 6;
const TUFT_POSITIONS = [0.2, 0.46, 0.72];

/** Точка оси ветви на доле длины t. */
const axisY = (t: number) => -DROOP * t * t;

function normalize3(x: number, y: number, z: number): [number, number, number] {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}

/**
 * Ветвь целиком: три продольные полосы хвои под разными углами вокруг оси,
 * три поперечных пучка (чтобы ветвь, смотрящая на зрителя, не превращалась
 * в линию) и стволик. Полосы повторяют огибающую `branchEnvelope`.
 */
export function buildBranchGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const push = (
    x: number,
    y: number,
    z: number,
    normal: [number, number, number],
    u: number,
    v: number,
  ) => {
    positions.push(x, y, z);
    normals.push(...normal);
    uvs.push(u, v);
    return positions.length / 3 - 1;
  };

  for (const roll of STRIP_ROLLS) {
    // Поперёк полосы; нормаль тянем вверх и к кончику — свет ложится объёмнее.
    const acrossX = Math.cos(roll);
    const acrossY = Math.sin(roll);
    const normal = normalize3(-acrossY * 0.75, acrossX * 0.75 + 0.45, 0.25);
    for (let i = 0; i <= STRIP_SEGMENTS; i++) {
      const t = i / STRIP_SEGMENTS;
      const y = axisY(t);
      const half = NEEDLE_SPREAD * branchEnvelope(t);
      const a = push(acrossX * half, y + acrossY * half, t, normal, t * 0.5, 1);
      const b = push(
        -acrossX * half,
        y - acrossY * half,
        t,
        normal,
        t * 0.5,
        0,
      );
      if (i > 0) indices.push(a - 2, b - 2, a, a, b - 2, b);
    }
  }

  const tuftNormal = normalize3(0, 0.4, 1);
  for (const t of TUFT_POSITIONS) {
    const half = NEEDLE_SPREAD * branchEnvelope(t) * 1.08;
    const y = axisY(t);
    const a = push(-half, y - half, t, tuftNormal, 0.5, 0);
    const b = push(half, y - half, t, tuftNormal, 1, 0);
    const c = push(-half, y + half, t, tuftNormal, 0.5, 1);
    const d = push(half, y + half, t, tuftNormal, 1, 1);
    indices.push(a, b, c, c, b, d);
  }

  // Стволик: трёхгранный, следует прогибу оси. UV — тексель коры в левом нижнем
  // углу атласа (v растёт вверх, поэтому оба значения близки к нулю).
  const sides = 3;
  const rungs = [0, 0.55, 1];
  const barkU = 0.011;
  const barkV = 0.011;
  for (let r = 0; r < rungs.length; r++) {
    const t = rungs[r] ?? 0;
    const radius = 0.012 - 0.008 * t;
    for (let k = 0; k < sides; k++) {
      const angle = (k / sides) * Math.PI * 2;
      const nx = Math.cos(angle);
      const ny = Math.sin(angle);
      push(nx * radius, axisY(t) + ny * radius, t, [nx, ny, 0], barkU, barkV);
    }
  }
  for (let r = 0; r < rungs.length - 1; r++) {
    for (let k = 0; k < sides; k++) {
      const next = (k + 1) % sides;
      const a = r * sides + k;
      const b = r * sides + next;
      const c = (r + 1) * sides + k;
      const d = (r + 1) * sides + next;
      indices.push(a, b, c, c, b, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Комок снега: приплюснутый многогранник с рваной поверхностью. Шапки лежат
 * на ветвях отдельными комками — так снег лежит на настоящей ели. Комков
 * много и они мелкие, поэтому достаточно грубой сферы.
 */
export function buildSnowLumpGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const position = geometry.attributes.position as THREE.BufferAttribute;
  const rand: Random = seededRandom(47);
  const vertex = new THREE.Vector3();
  const seen = new Map<string, number>();
  for (let i = 0; i < position.count; i++) {
    vertex.fromBufferAttribute(position, i);
    // Совпадающие вершины на рёбрах смещаются одинаково — ключ по позиции.
    const key = `${vertex.x.toFixed(3)}|${vertex.y.toFixed(3)}|${vertex.z.toFixed(3)}`;
    let k = seen.get(key);
    if (k === undefined) {
      k = 0.84 + rand() * 0.3;
      seen.set(key, k);
    }
    position.setXYZ(i, vertex.x * k, vertex.y * k * 0.5, vertex.z * k);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Профиль шишки [радиус, высота]: от носика внизу до черенка. */
const CONE_PROFILE: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.04, 0.012],
  [0.062, 0.038],
  [0.072, 0.072],
  [0.07, 0.1],
  [0.058, 0.125],
  [0.034, 0.142],
  [0, 0.149],
];

/** Шишка: веретено с округлыми чешуйками, носиком вниз. */
export function buildConeGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.LatheGeometry(
    CONE_PROFILE.map(([radius, y]) => new THREE.Vector2(radius, y)),
    9,
  );
  geometry.computeVertexNormals();
  return geometry;
}

/** Тёмная сердцевина кроны: сквозь ель не видно неба и задних ветвей напропалую. */
export function buildCrownCoreGeometry(): THREE.BufferGeometry {
  const height = CROWN_H + 0.2;
  const geometry = new THREE.CylinderGeometry(
    0.1,
    crownRadius(1) * 0.5,
    height,
    20,
    10,
    true,
  );
  geometry.translate(0, CROWN_BOTTOM + height / 2 - 0.1, 0);
  const position = geometry.attributes.position as THREE.BufferAttribute;
  const rand: Random = seededRandom(53);
  const vertex = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    vertex.fromBufferAttribute(position, i);
    const radius = Math.hypot(vertex.x, vertex.z);
    if (radius < 0.05) continue;
    // Рваная поверхность: ядро не должно читаться как гладкий конус.
    const k = 0.82 + rand() * 0.3;
    position.setXYZ(i, vertex.x * k, vertex.y, vertex.z * k);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Ствол с развалом у земли: ель стоит на снегу, а не воткнута в него. */
export function buildTrunkGeometry(): THREE.LatheGeometry {
  const profile: [number, number][] = [
    [0.34, -0.12],
    [0.3, 0.04],
    [0.23, 0.2],
    [0.19, 0.45],
    [0.165, 0.9],
    [0.15, 1.6],
    [0.13, 2.8],
    [0.11, 4.6],
    [0.09, 6.6],
    [0.0, 7.05],
  ];
  return new THREE.LatheGeometry(
    profile.map(([radius, y]) => new THREE.Vector2(radius, y)),
    14,
  );
}

/**
 * Снежный островок под елью: мягкий купол с неровностями, края тают в фоне
 * страницы через альфу в цветах вершин.
 */
export function buildIslandGeometry(): THREE.BufferGeometry {
  const radius = 3.15;
  const rings = 18;
  const segments = 56;
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= rings; i++) {
    const share = (i / rings) ** 0.8;
    const r = radius * share;
    for (let j = 0; j <= segments; j++) {
      const angle = (j / segments) * Math.PI * 2;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      const noise =
        periodicNoise(x / 5 + 0.5, z / 5 + 0.5, 6, 9) * 0.6 +
        periodicNoise(x / 2 + 0.5, z / 2 + 0.5, 4, 13) * 0.4;
      const bumps = (noise - 0.5) * 0.16 * Math.min(1, r / 1.1);
      const y = 0.26 * (1 - (r / radius) ** 2) + bumps - 0.05 * share ** 8;
      positions.push(x, y, z);
      uvs.push(x / 1.6, z / 1.6);
      // Край тает: от 62% радиуса альфа спадает к нулю.
      const fade = Math.max(0, Math.min(1, (1 - share) / 0.38));
      colors.push(1, 1, 1, fade * fade * (3 - 2 * fade));
    }
  }
  const row = segments + 1;
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < segments; j++) {
      const a = i * row + j;
      const b = a + row;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 4));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Дальняя ель — рваный конус: в тумане читается силуэтом, а не гранёной фигурой. */
export function buildFarTreeGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.ConeGeometry(1, 1, 9, 5, false);
  geometry.translate(0, 0.5, 0);
  const position = geometry.attributes.position as THREE.BufferAttribute;
  const rand: Random = seededRandom(61);
  const vertex = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    vertex.fromBufferAttribute(position, i);
    if (Math.hypot(vertex.x, vertex.z) < 0.02) continue;
    const k = 0.8 + rand() * 0.38;
    position.setXYZ(i, vertex.x * k, vertex.y, vertex.z * k);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// ── Раскладка ────────────────────────────────────────────────────────────────

export interface BranchInstance {
  matrix: THREE.Matrix4;
  color: THREE.Color;
  /** Комки снега на ветви: матрицы в системе ели, без крена — снег остаётся сверху. */
  snow: THREE.Matrix4[];
}

export interface SpruceLayout {
  /** Ветви по ярусам — ярус качается, когда на него села игрушка. */
  tiers: BranchInstance[][];
  cones: THREE.Matrix4[];
}

const WHORLS = 24;
const SNOW_CHANCE = 0.38;

/**
 * Ель мутовками: на каждой высоте кольцо главных ветвей, из них выходят
 * боковые веточки веером, между мутовками — короткие тёмные ветви сердцевины.
 * Ветвь масштабируется равномерно по длине: веер хвои и прогиб длинной ветви
 * больше, чем у короткой, как на настоящей ели.
 */
export function layoutSpruce(): SpruceLayout {
  const rand = seededRandom(1224);
  const tiers = Array.from(
    { length: TIER_COUNT },
    () => [] as BranchInstance[],
  );
  const cones: THREE.Matrix4[] = [];
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const rotation = new THREE.Euler();
  const quaternion = new THREE.Quaternion();

  /** Рама ветви: перенос, поворот (рыскание → наклон → крен) и масштаб по длине. */
  const frame = (
    at: THREE.Vector3,
    yaw: number,
    pitch: number,
    roll: number,
    length: number,
  ) =>
    new THREE.Matrix4().compose(
      at,
      quaternion.setFromEuler(rotation.set(pitch, yaw, roll, "YXZ")),
      scale.setScalar(length),
    );

  const tint = (lightness: number) =>
    new THREE.Color().setHSL(
      (142 + rand() * 20) / 360,
      0.2 + rand() * 0.14,
      lightness,
    );

  /**
   * Наст на ветви: вытянутые вдоль неё полосы-наствы, размер — по ширине хвои.
   * Полосы перекрываются, поэтому снег лежит сплошной дорожкой с буграми.
   */
  const snowLumps = (
    axis: THREE.Matrix4,
    yaw: number,
    length: number,
    count: number,
  ): THREE.Matrix4[] => {
    const lumps: THREE.Matrix4[] = [];
    for (let n = 0; n < count; n++) {
      const t = 0.18 + ((n + 0.1 + rand() * 0.8) / count) * 0.74;
      const radius =
        NEEDLE_SPREAD * branchEnvelope(t) * length * (0.26 + rand() * 0.16);
      // Наств чуть утоплен в хвою — снег лежит на иглах, а не сидит на них.
      const at = new THREE.Vector3(
        (rand() - 0.5) * radius * 0.5,
        axisY(t) - radius * 0.04,
        t,
      ).applyMatrix4(axis);
      lumps.push(
        new THREE.Matrix4().compose(
          at,
          quaternion.setFromEuler(
            rotation.set(0, yaw + (rand() - 0.5) * 0.6, (rand() - 0.5) * 0.2),
          ),
          scale.set(
            radius * (0.9 + rand() * 0.4),
            radius * 0.55,
            radius * (1.7 + rand() * 1.1),
          ),
        ),
      );
    }
    return lumps;
  };

  /**
   * `axis` — рама ветви без крена: в ней откладываются точки на её оси
   * (боковые веточки, шишки, комки снега). Крен у каждой ветви свой.
   */
  const addBranch = (
    tier: number,
    axis: THREE.Matrix4,
    origin: THREE.Vector3,
    yaw: number,
    pitch: number,
    length: number,
    lightness: number,
    lumps: number,
  ) => {
    tiers[tier]?.push({
      matrix: frame(origin, yaw, pitch, rand() * Math.PI * 2, length),
      color: tint(lightness),
      snow: lumps > 0 ? snowLumps(axis, yaw, length, lumps) : [],
    });
  };

  for (let w = 0; w < WHORLS; w++) {
    const s = 0.03 + (w / (WHORLS - 1)) * 0.96;
    const y = crownY(s);
    const radius = crownRadius(s);
    const tier = tierOf(s);
    const count = Math.max(3, Math.round(3.5 + s * 4.5 + (rand() - 0.5)));
    // Мутовки повёрнуты друг относительно друга золотым углом — ветви не выстраиваются в колонны.
    const base = w * 2.39996 + (rand() - 0.5) * 0.4;

    for (let k = 0; k < count; k++) {
      const yaw = base + (k / count) * Math.PI * 2 + (rand() - 0.5) * 0.3;
      const length = radius * (0.8 + rand() * 0.22) + 0.1;
      // Нижние ветви повисают сильнее.
      const pitch = 0.06 + s * 0.2 + rand() * 0.1;
      position.set(
        Math.sin(yaw) * 0.06,
        y + (rand() - 0.5) * 0.12,
        Math.cos(yaw) * 0.06,
      );
      const origin = position.clone();
      const axis = frame(origin, yaw, pitch, 0, length);
      addBranch(
        tier,
        axis,
        origin,
        yaw,
        pitch,
        length,
        0.6 + rand() * 0.2,
        rand() < SNOW_CHANCE ? 5 : 0,
      );

      // Боковые веточки веером: сидят на оси главной ветви.
      const twigs = 2 + Math.floor(rand() * 3);
      for (let n = 0; n < twigs; n++) {
        const t = 0.3 + rand() * 0.5;
        const at = new THREE.Vector3(0, axisY(t), t).applyMatrix4(axis);
        const side = rand() < 0.5 ? -1 : 1;
        const twigYaw = yaw + side * (0.5 + rand() * 0.5);
        const twigPitch = pitch * 0.5 + (rand() - 0.5) * 0.3;
        const twigLength = (length * (1 - t) + 0.08) * (0.8 + rand() * 0.45);
        const twigOrigin = at.clone();
        const twigAxis = frame(twigOrigin, twigYaw, twigPitch, 0, twigLength);
        addBranch(
          tier,
          twigAxis,
          twigOrigin,
          twigYaw,
          twigPitch,
          twigLength,
          0.64 + rand() * 0.22,
          rand() < SNOW_CHANCE * 0.7 ? 4 : 0,
        );
      }

      // Шишка под ветвью средних и нижних ярусов.
      if (s > 0.42 && s < 0.95 && rand() < 0.08) {
        const t = 0.5 + rand() * 0.3;
        const at = new THREE.Vector3(0, axisY(t) - 0.06, t).applyMatrix4(axis);
        rotation.set(Math.PI + (rand() - 0.5) * 0.4, rand() * Math.PI * 2, 0);
        const size = 0.8 + rand() * 0.5;
        cones.push(
          new THREE.Matrix4().compose(
            at,
            quaternion.setFromEuler(rotation),
            scale.setScalar(size),
          ),
        );
      }
    }

    // Сердцевина: короткие тёмные ветви между главными, чтобы крона была глубокой.
    const inner = Math.max(2, Math.round(count * 0.6));
    for (let k = 0; k < inner; k++) {
      const yaw = base + ((k + 0.5) / inner) * Math.PI * 2 + rand() * 0.5;
      position.set(0, y + 0.08 + (rand() - 0.5) * 0.2, 0);
      const origin = position.clone();
      const pitch = 0.2 + rand() * 0.2;
      const innerLength = radius * (0.4 + rand() * 0.2);
      addBranch(
        tier,
        frame(origin, yaw, pitch, 0, innerLength),
        origin,
        yaw,
        pitch,
        innerLength,
        0.3 + rand() * 0.1,
        0,
      );
    }
  }

  // Макушка: вертикальный побег-шпиль.
  position.set(0, CROWN_TOP - 0.45, 0);
  const topOrigin = position.clone();
  addBranch(
    0,
    frame(topOrigin, 0, -1.35, 0, 0.62),
    topOrigin,
    0,
    -1.35,
    0.62,
    0.7 + rand() * 0.1,
    1,
  );

  return { tiers, cones };
}
