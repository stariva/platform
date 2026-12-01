import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import {
  OBEREG_YEAR,
  parseOberegNumberParam,
  readingForNumber,
} from "@/lib/obereg";

export const runtime = "nodejs";

async function readKozaImage() {
  const appPath = join(process.cwd(), "public/images/new-year/koza.png");
  const data = await readFile(appPath, "base64").catch(() => null);
  if (data) return data;
  const monorepoPath = join(
    process.cwd(),
    "apps/web/public/images/new-year/koza.png",
  );
  return readFile(monorepoPath, "base64").catch(() => null);
}

const kozaImage = await readKozaImage();
const kozaSrc = kozaImage ? `data:image/png;base64,${kozaImage}` : null;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const number = parseOberegNumberParam(searchParams.get("god"));
  const reading = number ? readingForNumber(number) : undefined;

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
          width: 680,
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
          {`Stariva · Оберег ${OBEREG_YEAR}`}
        </div>
        {reading ? (
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div
              style={{
                display: "flex",
                alignItems: "flex-end",
                marginTop: 34,
              }}
            >
              <div
                style={{
                  display: "flex",
                  color: "#a52127",
                  fontSize: 178,
                  fontWeight: 700,
                  lineHeight: 0.82,
                  marginRight: 30,
                }}
              >
                {number}
              </div>
              <div
                style={{
                  display: "flex",
                  fontSize: 56,
                  fontWeight: 700,
                  lineHeight: 1.05,
                  maxWidth: 500,
                }}
              >
                {reading.title}
              </div>
            </div>
            <div
              style={{
                display: "flex",
                color: "#4a4845",
                fontSize: 30,
                lineHeight: 1.35,
                marginTop: 34,
                maxWidth: 580,
              }}
            >
              {reading.wish}
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div
              style={{
                display: "flex",
                fontSize: 68,
                fontWeight: 700,
                lineHeight: 1.04,
                marginTop: 34,
                maxWidth: 700,
              }}
            >
              {`Какой оберег ждёт вас в ${OBEREG_YEAR} году?`}
            </div>
            <div
              style={{
                display: "flex",
                color: "#4a4845",
                fontSize: 31,
                lineHeight: 1.35,
                marginTop: 30,
                maxWidth: 580,
              }}
            >
              {
                "Дата рождения складывается в число года, а число — в семь фигурок-оберегов с народными орнаментами."
              }
            </div>
          </div>
        )}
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
            7 фигурок · ровно в подарочный футляр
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
            width: 340,
            height: 340,
            borderRadius: "50%",
            background: "rgba(165, 33, 39, 0.08)",
          }}
        />
        {kozaSrc ? (
          // biome-ignore lint/performance/noImgElement: ImageResponse renders outside the Next.js image pipeline.
          <img
            src={kozaSrc}
            width={290}
            height={390}
            style={{ objectFit: "contain", position: "relative" }}
            alt=""
          />
        ) : null}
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
