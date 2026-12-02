import * as THREE from "three";

/**
 * Объёмная фигурка из её же картинки: контур силуэта трассируется по альфе и
 * выдавливается с фаской. Фигурки коллекции и в жизни плоские — красная основа
 * с молочным узором на лицевой грани, — поэтому выдавленный силуэт с красной
 * боковиной совпадает с настоящей вещью и честно поворачивается вместе с елью.
 */

const TRACE_WIDTH = 256;
/** Упрощение контура, пикселей маски: на экране фигурка ~90 px, ближе не видно. */
const SIMPLIFY_EPSILON = 1.4;
/** Доля высоты фигурки. */
const THICKNESS = 0.09;
const BEVEL_SIZE = 0.012;
const BEVEL_THICKNESS = 0.02;
/** Контуры меньше — пыль от сглаживания краёв, не часть фигурки. */
const MIN_LOOP_AREA = 10;
/**
 * Дырой в геометрии делаем только крупные вырезы (колечко подвеса). Мелкие
 * прозрачные точки — это узор, а не прорезь.
 */
const MIN_HOLE_AREA = 60;
const DEFAULT_SIDE_COLOR = "#c1272d";

export interface OrnamentShape {
  geometry: THREE.BufferGeometry;
  /** Цвет боковины: красная основа фигурки, средняя по её красным пикселям. */
  sideColor: THREE.Color;
}

type Point = readonly [number, number];

interface Loop {
  points: Point[];
  /** Знаковая площадь в координатах маски (y вниз): у внешнего контура отрицательная. */
  area: number;
}

interface Mask {
  width: number;
  height: number;
  opaque: Uint8Array;
  red: THREE.Color;
}

function buildMask(image: CanvasImageSource): Mask | null {
  const source = image as {
    naturalWidth?: number;
    naturalHeight?: number;
    width?: number;
    height?: number;
  };
  const sourceWidth = source.naturalWidth ?? source.width ?? 0;
  const sourceHeight = source.naturalHeight ?? source.height ?? 0;
  if (!sourceWidth || !sourceHeight) return null;

  const width = TRACE_WIDTH;
  const height = Math.round((TRACE_WIDTH * sourceHeight) / sourceWidth);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  try {
    ctx.drawImage(image, 0, 0, width, height);
  } catch {
    return null;
  }
  const pixels = ctx.getImageData(0, 0, width, height).data;

  const alphaAt = (x: number, y: number) =>
    x < 0 || y < 0 || x >= width || y >= height
      ? 0
      : (pixels[(y * width + x) * 4 + 3] ?? 0);

  const opaque = new Uint8Array(width * height);
  let redR = 0;
  let redG = 0;
  let redB = 0;
  let redCount = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // Альфу сглаживаем окном 3×3: одиночные пиксели сглаживания не рвут контур.
      let alpha = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) alpha += alphaAt(x + dx, y + dy);
      }
      if (alpha >= 127 * 9) opaque[y * width + x] = 1;

      const index = (y * width + x) * 4;
      const r = pixels[index] ?? 0;
      const g = pixels[index + 1] ?? 0;
      const b = pixels[index + 2] ?? 0;
      if ((pixels[index + 3] ?? 0) > 200 && r > g * 1.6 && r > b * 1.6) {
        redR += r;
        redG += g;
        redB += b;
        redCount++;
      }
    }
  }

  const red =
    redCount > 0
      ? new THREE.Color(
          redR / redCount / 255,
          redG / redCount / 255,
          redB / redCount / 255,
        )
      : new THREE.Color(DEFAULT_SIDE_COLOR);
  // Средняя по sRGB-пикселям — это уже экранные значения, а Color конструируется в линейном пространстве.
  red.convertSRGBToLinear();
  return { width, height, opaque, red };
}

/** Все замкнутые контуры маски: обходим рёбра между непрозрачным и прозрачным. */
function traceLoops(mask: Mask): Loop[] {
  const { width, height, opaque } = mask;
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= width || y >= height
      ? 0
      : (opaque[y * width + x] ?? 0);

  // Направленные рёбра: непрозрачный пиксель всегда слева от направления обхода.
  const startX: number[] = [];
  const startY: number[] = [];
  const endX: number[] = [];
  const endY: number[] = [];
  const key = (x: number, y: number) => y * (width + 1) + x;
  const outgoing = new Map<number, number[]>();
  const add = (x0: number, y0: number, x1: number, y1: number) => {
    const index = startX.length;
    startX.push(x0);
    startY.push(y0);
    endX.push(x1);
    endY.push(y1);
    const list = outgoing.get(key(x0, y0));
    if (list) list.push(index);
    else outgoing.set(key(x0, y0), [index]);
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!at(x, y)) continue;
      if (!at(x, y - 1)) add(x + 1, y, x, y);
      if (!at(x - 1, y)) add(x, y, x, y + 1);
      if (!at(x, y + 1)) add(x, y + 1, x + 1, y + 1);
      if (!at(x + 1, y)) add(x + 1, y + 1, x + 1, y);
    }
  }

  const used = new Uint8Array(startX.length);
  const loops: Loop[] = [];
  for (let start = 0; start < startX.length; start++) {
    if (used[start]) continue;
    const points: Point[] = [];
    let current = start;
    // Обход не может быть длиннее числа рёбер: защита от бесконечного цикла.
    for (let step = 0; step <= startX.length; step++) {
      used[current] = 1;
      points.push([startX[current] ?? 0, startY[current] ?? 0]);
      const endKey = key(endX[current] ?? 0, endY[current] ?? 0);
      const candidates = (outgoing.get(endKey) ?? []).filter(
        (index) => !used[index],
      );
      if (candidates.length === 0) break;
      if (candidates.length === 1) {
        current = candidates[0] ?? current;
        continue;
      }
      // Седловая точка: два непрозрачных пикселя касаются углами. Разворот на
      // −90° оставляет обход на том же пикселе — фигуры не слипаются в восьмёрку.
      const inX = (endX[current] ?? 0) - (startX[current] ?? 0);
      const inY = (endY[current] ?? 0) - (startY[current] ?? 0);
      const turn = candidates.find((index) => {
        const dx = (startX[index] ?? 0) - (endX[current] ?? 0);
        const dy = (startY[index] ?? 0) - (endY[current] ?? 0);
        return inX * dy - inY * dx < 0;
      });
      current = turn ?? candidates[0] ?? current;
    }
    const area = signedArea(points);
    if (points.length >= 4 && Math.abs(area) >= MIN_LOOP_AREA) {
      loops.push({ points, area });
    }
  }
  return loops;
}

function signedArea(points: readonly Point[]): number {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i] ?? [0, 0];
    const b = points[(i + 1) % points.length] ?? [0, 0];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area / 2;
}

function segmentDistance(point: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) return Math.hypot(point[0] - a[0], point[1] - a[1]);
  const t = Math.max(
    0,
    Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / lengthSq),
  );
  return Math.hypot(point[0] - (a[0] + t * dx), point[1] - (a[1] + t * dy));
}

/** Рамер–Дуглас–Пекер по замкнутому контуру: пиксельная лесенка → немного вершин. */
function simplify(points: readonly Point[], epsilon: number): Point[] {
  if (points.length < 4) return [...points];
  const closed: Point[] = [...points, points[0] ?? [0, 0]];
  const keep = new Uint8Array(closed.length);
  keep[0] = 1;
  keep[closed.length - 1] = 1;
  const stack: [number, number][] = [[0, closed.length - 1]];
  while (stack.length > 0) {
    const bounds = stack.pop();
    if (!bounds) break;
    const [from, to] = bounds;
    const a = closed[from] ?? [0, 0];
    const b = closed[to] ?? [0, 0];
    let maxDistance = 0;
    let split = -1;
    for (let i = from + 1; i < to; i++) {
      const distance = segmentDistance(closed[i] ?? [0, 0], a, b);
      if (distance > maxDistance) {
        maxDistance = distance;
        split = i;
      }
    }
    if (maxDistance > epsilon && split > 0) {
      keep[split] = 1;
      stack.push([from, split], [split, to]);
    }
  }
  const result: Point[] = [];
  for (let i = 0; i < closed.length - 1; i++) {
    if (keep[i]) result.push(closed[i] ?? [0, 0]);
  }
  return result;
}

/** Срез углов Чайкина: из ломаной получается плавная кривая. */
function smooth(points: readonly Point[]): Point[] {
  const result: Point[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i] ?? [0, 0];
    const b = points[(i + 1) % points.length] ?? [0, 0];
    result.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
    result.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
  }
  return result;
}

function contains(polygon: readonly Point[], point: Point): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i] ?? [0, 0];
    const b = polygon[j] ?? [0, 0];
    if (a[1] > point[1] !== b[1] > point[1]) {
      const crossX = ((b[0] - a[0]) * (point[1] - a[1])) / (b[1] - a[1]) + a[0];
      if (point[0] < crossX) inside = !inside;
    }
  }
  return inside;
}

type UVGenerator = NonNullable<THREE.ExtrudeGeometryOptions["UVGenerator"]>;

/** UV лицевой грани — сама картинка фигурки; боковине хватает цвета основы. */
function imageUVGenerator(aspect: number): UVGenerator {
  const project = (vertices: number[], index: number) =>
    new THREE.Vector2(
      (vertices[index * 3] ?? 0) / aspect + 0.5,
      (vertices[index * 3 + 1] ?? 0) + 0.5,
    );
  return {
    generateTopUV: (_geometry, vertices, a, b, c) => [
      project(vertices, a),
      project(vertices, b),
      project(vertices, c),
    ],
    generateSideWallUV: (_geometry, vertices, a, b, c, d) => [
      project(vertices, a),
      project(vertices, b),
      project(vertices, c),
      project(vertices, d),
    ],
  };
}

/** Склеиваем несколько выдавленных контуров, сохраняя две группы: грани и боковины. */
function mergeExtrusions(
  geometries: THREE.ExtrudeGeometry[],
): THREE.BufferGeometry {
  const caps = {
    position: [] as number[],
    normal: [] as number[],
    uv: [] as number[],
  };
  const sides = {
    position: [] as number[],
    normal: [] as number[],
    uv: [] as number[],
  };
  for (const geometry of geometries) {
    const position = geometry.attributes.position;
    const normal = geometry.attributes.normal;
    const uv = geometry.attributes.uv;
    if (!position || !normal || !uv) continue;
    for (const group of geometry.groups) {
      const target = group.materialIndex === 0 ? caps : sides;
      const end = Math.min(position.count, group.start + group.count);
      for (let v = group.start; v < end; v++) {
        target.position.push(
          position.getX(v),
          position.getY(v),
          position.getZ(v),
        );
        target.normal.push(normal.getX(v), normal.getY(v), normal.getZ(v));
        target.uv.push(uv.getX(v), uv.getY(v));
      }
    }
    geometry.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([...caps.position, ...sides.position], 3),
  );
  merged.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute([...caps.normal, ...sides.normal], 3),
  );
  merged.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute([...caps.uv, ...sides.uv], 2),
  );
  merged.addGroup(0, caps.position.length / 3, 0);
  merged.addGroup(caps.position.length / 3, sides.position.length / 3, 1);
  return merged;
}

const cache = new Map<string, OrnamentShape>();

/** Строит (и кэширует по образу) объёмную геометрию фигурки; null — контур не получился. */
export function buildOrnamentShape(
  id: string,
  image: CanvasImageSource | undefined,
): OrnamentShape | null {
  const cached = cache.get(id);
  if (cached) return cached;
  if (!image) return null;

  const mask = buildMask(image);
  if (!mask) return null;
  const aspect = mask.width / mask.height;

  const loops = traceLoops(mask);
  const outers = loops
    .filter((loop) => loop.area < 0)
    .sort((a, b) => a.area - b.area);
  const holes = loops.filter(
    (loop) => loop.area >= MIN_HOLE_AREA && loop.points[0] !== undefined,
  );
  if (outers.length === 0 || outers[0] === undefined) return null;

  // Дыра принадлежит самому узкому внешнему контуру, в который попала её точка.
  const bySize = [...outers].sort(
    (a, b) => Math.abs(a.area) - Math.abs(b.area),
  );
  const ownerOf = (hole: Loop) =>
    bySize.find((outer) => contains(outer.points, hole.points[0] ?? [0, 0])) ??
    null;

  const toVector = ([x, y]: Point) =>
    new THREE.Vector2((x / mask.width - 0.5) * aspect, 0.5 - y / mask.height);
  const toPath = (loop: Loop) =>
    smooth(simplify(loop.points, SIMPLIFY_EPSILON)).map(toVector);

  const geometries: THREE.ExtrudeGeometry[] = [];
  for (const outer of outers) {
    const shape = new THREE.Shape(toPath(outer));
    for (const hole of holes) {
      if (ownerOf(hole) === outer)
        shape.holes.push(new THREE.Path(toPath(hole)));
    }
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: THICKNESS,
      steps: 1,
      bevelEnabled: true,
      bevelThickness: BEVEL_THICKNESS,
      bevelSize: BEVEL_SIZE,
      bevelSegments: 2,
      curveSegments: 1,
      UVGenerator: imageUVGenerator(aspect),
    });
    geometry.translate(0, 0, -THICKNESS / 2);
    geometries.push(geometry);
  }

  const only = geometries.length === 1 ? geometries[0] : undefined;
  const shape: OrnamentShape = {
    geometry: only ?? mergeExtrusions(geometries),
    sideColor: mask.red,
  };
  cache.set(id, shape);
  return shape;
}
