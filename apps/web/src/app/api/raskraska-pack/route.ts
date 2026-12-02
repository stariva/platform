import { readFile } from "node:fs/promises";
import path from "node:path";
import { raskraskaFigures } from "@/lib/raskraska";
import { buildRaskraskaPdf } from "@/lib/raskraska-pdf";

// Пак собирается из статичных контуров и не зависит от запроса:
// пререндерим на этапе сборки и раздаём как файл.
export const dynamic = "force-static";

async function buildPack(): Promise<Uint8Array<ArrayBuffer>> {
  const publicDir = path.join(process.cwd(), "public");
  const pages = await Promise.all(
    raskraskaFigures.map(async (figure) => ({
      id: figure.id as string,
      svgText: await readFile(path.join(publicDir, figure.svg), "utf8"),
    })),
  );
  const fontBytes = await readFile(
    path.join(process.cwd(), "src/lib/fonts/CormorantGaramond-Medium.ttf"),
  );
  return buildRaskraskaPdf(pages, fontBytes);
}

export async function GET() {
  const pdf = await buildPack();
  return new Response(new Blob([pdf], { type: "application/pdf" }), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition":
        'attachment; filename="raskraska-russkaya-skazka.pdf"',
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
    },
  });
}
