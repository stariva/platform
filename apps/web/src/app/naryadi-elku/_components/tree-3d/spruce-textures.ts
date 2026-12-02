import * as THREE from "three";

/**
 * Процедурные текстуры ели: хвоя, снег и кора рисуются на canvas при первом
 * рендере — сцене не нужны файлы ассетов. Всё детерминировано: при каждом
 * открытии страницы ель выглядит одинаково.
 */

/** Детерминированный ГПСЧ (mulberry32): вместо Math.random, чтобы сцена не «мигала» между рендерами. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x06d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Random = () => number;

function hash2(x: number, y: number, seed: number): number {
  let h =
    Math.imul(x, 374761393) ^
    Math.imul(y, 668265263) ^
    Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Периодический value-noise: решётка из `period` клеток замыкается без шва,
 * поэтому текстуру можно тайлить. u и v — в долях текстуры.
 */
export function periodicNoise(
  u: number,
  v: number,
  period: number,
  seed: number,
): number {
  const x = u * period;
  const y = v * period;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const wrap = (n: number) => ((n % period) + period) % period;
  const a = hash2(wrap(x0), wrap(y0), seed);
  const b = hash2(wrap(x0 + 1), wrap(y0), seed);
  const c = hash2(wrap(x0), wrap(y0 + 1), seed);
  const d = hash2(wrap(x0 + 1), wrap(y0 + 1), seed);
  const top = a + (b - a) * sx;
  const bottom = c + (d - c) * sx;
  return top + (bottom - top) * sy;
}

function makeTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function createCanvas(width: number, height: number) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  return { canvas, ctx };
}

// ── Хвоя ─────────────────────────────────────────────────────────────────────

/**
 * Огибающая ветви: доля полной ширины (0..1) на доле длины t. Общая для
 * текстуры и геометрии — полоса хвои ровно накрывает нарисованные иглы.
 */
export function branchEnvelope(t: number): number {
  return Math.sin(Math.PI * (0.08 + 0.92 * t)) ** 0.8;
}

function needleColor(rand: Random, lighten = 0): string {
  const hue = 136 + rand() * 24;
  const saturation = 30 + rand() * 18;
  const lightness = 25 + rand() * 17 + lighten;
  return `hsl(${hue} ${saturation}% ${lightness}%)`;
}

/** Одна игла: слегка изогнутый сужающийся штрих. */
function needle(
  ctx: CanvasRenderingContext2D,
  rand: Random,
  x: number,
  y: number,
  angle: number,
  length: number,
  width: number,
  color: string,
): void {
  const bend = (rand() - 0.5) * 0.35;
  const midX =
    x +
    Math.cos(angle) * length * 0.55 +
    Math.cos(angle + Math.PI / 2) * length * bend;
  const midY =
    y +
    Math.sin(angle) * length * 0.55 +
    Math.sin(angle + Math.PI / 2) * length * bend;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(
    midX,
    midY,
    x + Math.cos(angle) * length,
    y + Math.sin(angle) * length,
  );
  ctx.stroke();
}

/** Боковой побег: стебелёк с иглами по обе стороны, короче к вершине. */
function drawShoot(
  ctx: CanvasRenderingContext2D,
  rand: Random,
  x: number,
  y: number,
  angle: number,
  length: number,
  needleLength: number,
): void {
  const tipX = x + Math.cos(angle) * length;
  const tipY = y + Math.sin(angle) * length;
  ctx.strokeStyle = "#46552e";
  ctx.lineWidth = 0.9;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  const count = Math.max(6, Math.round(length / 2.6));
  for (let i = 0; i < count; i++) {
    const along = (i + rand()) / count;
    const side = i % 2 === 0 ? 1 : -1;
    const spread = side * (0.55 + rand() * 0.55);
    const lengthScale = (1 - along * 0.3) * (0.75 + rand() * 0.45);
    needle(
      ctx,
      rand,
      x + (tipX - x) * along,
      y + (tipY - y) * along,
      angle + spread,
      needleLength * lengthScale,
      0.9 + rand() * 0.6,
      needleColor(rand, rand() < 0.22 ? 9 : 0),
    );
  }
}

/** Левая половина атласа: ветвь сбоку — ось с боковыми побегами, внутри тёмная хвоя. */
function paintBranchStrip(ctx: CanvasRenderingContext2D, size: number): void {
  const rand = seededRandom(7);
  const axis = size / 2;
  const half = size / 2;

  // Тёмная хвоя глубокой стороной: заполняет огибающую, чтобы ветвь не просвечивала.
  for (let i = 0; i < 1500; i++) {
    const t = rand();
    const offset = (rand() * 2 - 1) * branchEnvelope(t) * half * 0.92;
    needle(
      ctx,
      rand,
      t * size,
      axis + offset,
      rand() * Math.PI * 2,
      6 + rand() * 7,
      1.1 + rand() * 0.9,
      `hsl(146 32% ${15 + rand() * 9}%)`,
    );
  }

  // Ось ветви — сужается к кончику.
  const stem = ctx.createLinearGradient(0, 0, size, 0);
  stem.addColorStop(0, "#5a4a2f");
  stem.addColorStop(1, "#4c5a30");
  ctx.fillStyle = stem;
  ctx.beginPath();
  ctx.moveTo(0, axis - 2);
  ctx.lineTo(size, axis - 0.5);
  ctx.lineTo(size, axis + 0.5);
  ctx.lineTo(0, axis + 2);
  ctx.closePath();
  ctx.fill();

  // Боковые побеги веером: наружу и к кончику.
  for (let t = 0.05; t < 0.9; t += 0.034 + rand() * 0.03) {
    for (const side of [-1, 1]) {
      if (rand() < 0.14) continue;
      const at = Math.min(0.94, t + rand() * 0.03);
      const reach = branchEnvelope(at) * half * 0.9;
      const angle = side * (0.8 + rand() * 0.45);
      const length = Math.min(
        (reach / Math.sin(angle)) * (0.78 + rand() * 0.2),
        size * 0.4,
      );
      drawShoot(
        ctx,
        rand,
        at * size,
        axis,
        angle,
        length,
        (8 + rand() * 4) * (1 - at * 0.2),
      );
    }
  }

  // Хвоя на самой оси: гуще к кончику.
  for (let i = 0; i < 520; i++) {
    const t = 0.38 + rand() * 0.62;
    const length = (6 + rand() * 5) * (1.25 - t * 0.4);
    needle(
      ctx,
      rand,
      t * size,
      axis,
      (rand() < 0.5 ? -1 : 1) * (0.45 + rand() * 0.9),
      length,
      0.9 + rand() * 0.6,
      needleColor(rand, rand() < 0.25 ? 10 : 0),
    );
  }

  // Обрезаем по огибающей: кончики игл остаются рваными, а не обрезанными.
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  for (let i = 0; i <= 50; i++) {
    const t = i / 50;
    const y = axis - branchEnvelope(t) * half;
    if (i === 0) ctx.moveTo(0, y);
    else ctx.lineTo(t * size, y);
  }
  for (let i = 50; i >= 0; i--) {
    const t = i / 50;
    ctx.lineTo(t * size, axis + branchEnvelope(t) * half);
  }
  ctx.closePath();
  ctx.fill();
  ctx.globalCompositeOperation = "source-over";

  // Левый нижний угол (вне огибающей) — непрозрачный тексель коры для стволика ветви.
  ctx.fillStyle = "#4a3a26";
  ctx.fillRect(0, size - 12, 12, 12);
}

/** Правая половина атласа: ветвь с торца — радиальный пучок игл. */
function paintTuft(ctx: CanvasRenderingContext2D, size: number): void {
  const rand = seededRandom(19);
  const center = size / 2;
  const radius = size / 2;

  for (let i = 0; i < 620; i++) {
    const angle = rand() * Math.PI * 2;
    const start = rand() * 12;
    needle(
      ctx,
      rand,
      center + Math.cos(angle) * start,
      center + Math.sin(angle) * start,
      angle + (rand() - 0.5) * 0.6,
      24 + rand() * 60,
      1 + rand() * 0.8,
      `hsl(146 32% ${15 + rand() * 9}%)`,
    );
  }
  for (let i = 0; i < 760; i++) {
    const angle = rand() * Math.PI * 2;
    const start = 2 + rand() * 14;
    needle(
      ctx,
      rand,
      center + Math.cos(angle) * start,
      center + Math.sin(angle) * start,
      angle + (rand() - 0.5) * 0.5,
      (0.55 + rand() * 0.4) * radius,
      0.9 + rand() * 0.6,
      needleColor(rand, rand() < 0.25 ? 10 : 0),
    );
  }
  // Срез стебля в центре пучка.
  ctx.fillStyle = "#5a4a2f";
  ctx.beginPath();
  ctx.arc(center, center, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Атлас хвои 1024×512: u 0..0.5 — ветвь сбоку (для продольных полос),
 * u 0.5..1 — пучок с торца (для поперечных карточек).
 */
export function createFoliageAtlas(): THREE.CanvasTexture | null {
  const size = 512;
  const created = createCanvas(size * 2, size);
  if (!created) return null;
  const { canvas, ctx } = created;
  paintBranchStrip(ctx, size);
  ctx.save();
  ctx.translate(size, 0);
  paintTuft(ctx, size);
  ctx.restore();
  return makeTexture(canvas);
}

// ── Снег ─────────────────────────────────────────────────────────────────────

/** Тайлящийся наст снега: мягкие неровности и редкие искры. */
export function createSnowTexture(): THREE.CanvasTexture | null {
  const size = 256;
  const created = createCanvas(size, size);
  if (!created) return null;
  const { canvas, ctx } = created;
  const image = ctx.createImageData(size, size);
  const rand = seededRandom(31);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const relief =
        periodicNoise(u, v, 6, 3) * 0.55 +
        periodicNoise(u, v, 12, 5) * 0.3 +
        periodicNoise(u, v, 24, 8) * 0.15;
      const shade = 214 + relief * 41;
      const index = (y * size + x) * 4;
      image.data[index] = shade * 0.95;
      image.data[index + 1] = shade * 0.975;
      image.data[index + 2] = shade;
      image.data[index + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  // Искры: отдельные белые точки, в мип-уровнях растворяются в насте.
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < 90; i++) {
    ctx.fillRect(Math.floor(rand() * size), Math.floor(rand() * size), 1, 1);
  }
  const texture = makeTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

// ── Кора ─────────────────────────────────────────────────────────────────────

/** Кора ели: серо-бурая чешуйчатая поверхность с тонкими пластинками. */
export function createBarkTexture(): THREE.CanvasTexture | null {
  const width = 256;
  const height = 512;
  const created = createCanvas(width, height);
  if (!created) return null;
  const { canvas, ctx } = created;
  const rand = seededRandom(43);

  const base = ctx.createLinearGradient(0, 0, 0, height);
  base.addColorStop(0, "#4e4136");
  base.addColorStop(1, "#3a3029");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  // Вертикальные прожилки.
  for (let i = 0; i < 46; i++) {
    const x = rand() * width;
    ctx.strokeStyle = `rgba(20, 14, 10, ${0.1 + rand() * 0.14})`;
    ctx.lineWidth = 1 + rand() * 2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 6, height * 0.3, x - 6, height * 0.7, x + 3, height);
    ctx.stroke();
  }

  // Пластинки коры.
  for (let i = 0; i < 900; i++) {
    const x = rand() * width;
    const y = rand() * height;
    const w = 5 + rand() * 12;
    const h = 12 + rand() * 30;
    const hue = 22 + rand() * 10;
    const lightness = 20 + rand() * 16;
    ctx.fillStyle = `hsl(${hue} ${18 + rand() * 10}% ${lightness}%)`;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 2 + rand() * 2);
    ctx.fill();
    // Нижняя кромка пластинки — тень, под ней кора «отходит».
    ctx.fillStyle = "rgba(12, 8, 6, 0.42)";
    ctx.fillRect(x + 1, y + h - 1.5, w - 2, 1.5);
  }

  // Мелкий шум.
  for (let i = 0; i < 2600; i++) {
    const light = rand() < 0.5;
    ctx.fillStyle = light ? "rgba(190, 170, 150, 0.07)" : "rgba(0, 0, 0, 0.1)";
    ctx.fillRect(rand() * width, rand() * height, 1, 1 + rand() * 2);
  }

  const texture = makeTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 2);
  return texture;
}
