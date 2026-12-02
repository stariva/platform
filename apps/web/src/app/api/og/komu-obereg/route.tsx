import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const runtime = "nodejs";

async function readOrnamentImage(id: string) {
  const fileName = `${id}.png`;
  const appPath = join(process.cwd(), "public/images/new-year", fileName);
  const data = await readFile(appPath, "base64").catch(() => null);
  if (data) return data;
  const monorepoPath = join(
    process.cwd(),
    "apps/web/public/images/new-year",
    fileName,
  );
  return readFile(monorepoPath, "base64").catch(() => null);
}

const ornamentIds = ["matryoshka", "koza", "house"] as const;
const ornamentSrcs = await Promise.all(
  ornamentIds.map(async (id) => {
    const data = await readOrnamentImage(id);
    return data ? `data:image/png;base64,${data}` : null;
  }),
);

export async function GET() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        background:
          "radial-gradient(circle at 86% 12%, rgba(165, 33, 39, 0.12), transparent 34%), #f5eee3",
        color: "#161513",
        padding: 64,
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 28,
          right: 28,
          bottom: 28,
          left: 28,
          border: "2px solid rgba(165, 33, 39, 0.22)",
          borderRadius: 32,
        }}
      />
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          height: "100%",
          width: 700,
          position: "relative",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            color: "#a52127",
            fontSize: 25,
            letterSpacing: 5,
            textTransform: "uppercase",
          }}
        >
          Stariva · Подбор подарка
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              display: "flex",
              fontSize: 76,
              fontWeight: 700,
              lineHeight: 1.04,
              marginTop: 30,
              maxWidth: 660,
            }}
          >
            Кому какой оберег?
          </div>
          <div
            style={{
              display: "flex",
              color: "#4a4845",
              fontSize: 31,
              lineHeight: 1.35,
              marginTop: 30,
              maxWidth: 600,
            }}
          >
            {
              "Три вопроса — кому дарите, что пожелать, какой бюджет — и готовый подарок: набор или семёрка фигурок со смыслом."
            }
          </div>
        </div>
        <div style={{ display: "flex" }}>
          <div
            style={{
              display: "flex",
              borderRadius: 999,
              background: "#a52127",
              color: "#fff7ed",
              fontSize: 24,
              padding: "14px 24px",
            }}
          >
            3 вопроса · полминуты до подарка
          </div>
        </div>
      </div>
      <div
        style={{
          display: "flex",
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute",
            width: 360,
            height: 360,
            borderRadius: "50%",
            background: "rgba(165, 33, 39, 0.08)",
          }}
        />
        {ornamentSrcs.map((src, index) =>
          src ? (
            // biome-ignore lint/performance/noImgElement: ImageResponse renders outside the Next.js image pipeline.
            <img
              key={ornamentIds[index]}
              src={src}
              width={index === 1 ? 240 : 180}
              height={index === 1 ? 240 : 180}
              style={{
                objectFit: "contain",
                position: "relative",
                marginLeft: index === 0 ? 0 : -40,
                marginTop: index === 1 ? -60 : 60,
              }}
              alt=""
            />
          ) : null,
        )}
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
      headers: {
        "Cache-Control":
          "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      },
    },
  );
}
