import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { type Ornament, ornaments } from "@/lib/new-year";
import { parseTreeParam, TREE_SLOTS, treeWish } from "@/lib/tree-dressing";

export const runtime = "nodejs";

/** Кэш прочитанных файлов фигурок: маршрут отдаётся на каждый запрос превью. */
const imageCache = new Map<string, string | null>();

async function readOrnamentImage(id: Ornament["id"]): Promise<string | null> {
  if (imageCache.has(id)) return imageCache.get(id) ?? null;
  const rel = `public/images/new-year/${id}.png`;
  let data = await readFile(join(process.cwd(), rel), "base64").catch(
    () => null,
  );
  if (!data) {
    data = await readFile(
      join(process.cwd(), `apps/web/${rel}`),
      "base64",
    ).catch(() => null);
  }
  const result = data ? `data:image/png;base64,${data}` : null;
  imageCache.set(id, result);
  return result;
}

/** Область ёлки в открытке: та же раскладка точек, что в игре. */
const TREE_BOX = { left: 30, top: 18, width: 480, height: 596 };

/** Ярусный силуэт ели с зубчатым краем — в той же стилистике, что в игре. */
function silhouetteSvg(): string {
  const cx = 240;
  const tiers = [
    { top: 16, height: 150, half: 62, color: "#235040" },
    { top: 108, height: 168, half: 102, color: "#1d3a2b" },
    { top: 208, height: 184, half: 142, color: "#16301f" },
    { top: 318, height: 200, half: 182, color: "#12281a" },
    { top: 428, height: 152, half: 216, color: "#0f2115" },
  ];
  const parts: string[] = [];
  for (const tier of tiers) {
    const bottom = tier.top + tier.height;
    const left = cx - tier.half;
    const scallops = 4 + Math.round(tier.half / 60);
    const step = (tier.half * 2) / scallops;
    let d = `M ${cx} ${tier.top} L ${left} ${bottom - 22}`;
    for (let s = 0; s < scallops; s++) {
      const x0 = left + s * step;
      d += ` L ${x0 + step / 2} ${bottom} L ${x0 + step} ${bottom - 22}`;
    }
    d += ` L ${cx} ${tier.top} Z`;
    parts.push(`<path d="${d}" fill="${tier.color}"/>`);
  }
  parts.push(
    `<path d="M ${cx - 15} 548 L ${cx - 11} 592 L ${cx + 11} 592 L ${cx + 15} 548 Z" fill="#5d4230"/>`,
  );
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="596" viewBox="0 0 480 596">${parts.join("")}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

const treeSilhouetteSrc = silhouetteSvg();

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const treeParam = searchParams.get("tree");
  const placements = parseTreeParam(treeParam);
  const hasTree = placements.length > 0;

  // Без композиции — приглашающая открытка: все образы рассыпаны по кроне.
  const shown = hasTree
    ? placements
    : ornaments.slice(0, 9).map((item, index) => ({
        id: item.id,
        slot: [0, 2, 4, 6, 8, 11, 13, 16, 18][index] ?? index,
      }));

  const ids = [...new Set(shown.map((placement) => placement.id))];
  const images = new Map<Ornament["id"], string | null>();
  await Promise.all(
    ids.map(async (id) => {
      images.set(id, await readOrnamentImage(id));
    }),
  );

  const wish = hasTree ? treeWish(ids) : null;
  const count = ids.length;

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        background:
          "radial-gradient(circle at 24% 30%, rgba(60, 96, 74, 0.5), transparent 60%), linear-gradient(180deg, #16281e 0%, #0e1c14 60%, #0a140e 100%)",
        color: "#f3ede2",
      }}
    >
      {/* Тонкая резная рамка */}
      <div
        style={{
          position: "absolute",
          top: 20,
          right: 20,
          bottom: 20,
          left: 20,
          border: "2px solid rgba(217, 201, 168, 0.25)",
          borderRadius: 28,
        }}
      />

      {/* Ёлка из фигурок — та же композиция, что в игре */}
      <div
        style={{
          position: "absolute",
          left: TREE_BOX.left,
          top: TREE_BOX.top,
          width: TREE_BOX.width,
          height: TREE_BOX.height,
          display: "flex",
        }}
      >
        {/* Тёплое свечение кроны */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(ellipse 46% 42% at 50% 44%, rgba(255, 196, 110, 0.14), transparent 72%)",
          }}
        />
        {/* Силуэт ели за фигурками: satori не умеет border-треугольники,
            поэтому резная крона встроена svg-картинкой */}
        {/* biome-ignore lint/performance/noImgElement: satori не понимает next/image */}
        <img
          src={treeSilhouetteSrc}
          alt=""
          width={TREE_BOX.width}
          height={TREE_BOX.height}
          style={{ position: "absolute", left: 0, top: 0 }}
        />
        {shown.map((placement) => {
          const slot = TREE_SLOTS[placement.slot];
          const src = images.get(placement.id);
          if (!slot || !src) return null;
          const size = 84 + (slot.y / 100) * 34;
          return (
            // biome-ignore lint/performance/noImgElement: satori не понимает next/image, в OG-открытке только img
            <img
              key={`${placement.id}.${placement.slot}`}
              src={src}
              alt=""
              width={size}
              height={size}
              style={{
                position: "absolute",
                left: (slot.x / 100) * TREE_BOX.width - size / 2,
                top: (slot.y / 100) * TREE_BOX.height - size / 6,
              }}
            />
          );
        })}
      </div>

      {/* Текст открытки */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          position: "absolute",
          top: 52,
          right: 52,
          bottom: 52,
          width: 596,
        }}
      >
        <div
          style={{
            display: "flex",
            fontSize: 24,
            letterSpacing: 5,
            textTransform: "uppercase",
            color: "rgba(217, 201, 168, 0.75)",
          }}
        >
          Stariva · Русская сказка
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              display: "flex",
              fontSize: 86,
              fontWeight: 700,
              lineHeight: 1,
              color: "#f3ede2",
            }}
          >
            {hasTree ? "Моя ёлка" : "Наряди свою ёлку"}
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 26,
              fontSize: 30,
              lineHeight: 1.4,
              color: "#ffc46e",
              maxWidth: 560,
            }}
          >
            {wish ??
              "Новогодняя игра со смыслом: нарядите виртуальную ель народными оберегами — и получите пожелание на год"}
          </div>
          {hasTree && (
            <div
              style={{
                display: "flex",
                marginTop: 22,
                fontSize: 25,
                color: "rgba(243, 237, 226, 0.75)",
              }}
            >
              {`${count} ${count === 1 ? "добрый символ" : count < 5 ? "добрых символа" : "добрых символов"} на ветках`}
            </div>
          )}
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 25,
            color: "rgba(217, 201, 168, 0.8)",
          }}
        >
          stariva.ru/naryadi-elku — нарядите свою
        </div>
      </div>
    </div>,
    { width: 1200, height: 630 },
  );
}
