import fontkit from "@cantoo/fontkit";
import { PDFDocument, type PDFFont, rgb } from "@cantoo/pdf-lib";
import { RASKRASKA_FIGURE_COUNT, raskraskaOrnament } from "./raskraska";

/**
 * PDF-пак «Раскрась всю коллекцию» — лид-магнит игры-раскраски.
 * Страница на фигурку: контур — тот же векторный профиль, по которому
 * печатают украшение, только заливки сняты, а контуры обведены тонкой
 * тёплой линией. Собирается на лету из production-SVG в public, поэтому
 * пак не устаревает при правках контуров.
 */

const A4: [number, number] = [595.28, 841.89];
const INK = rgb(0x2c / 255, 0x24 / 255, 0x1b / 255);
const MUTED = rgb(0x6b / 255, 0x5d / 255, 0x4f / 255);
const ACCENT = rgb(0xa5 / 255, 0x21 / 255, 0x27 / 255);

export interface LineArt {
  svg: string;
  /** viewBox width/height — чтобы посадить контур на страницу без искажений. */
  aspect: number;
}

/**
 * Переводит производственный контур в раскраску: снимает все заливки
 * (у наследуемых тоже — fill="none" не пробивает наследование в рендерере,
 * поэтому атрибуты именно удаляем) и вешает на корень тонкий контурный
 * обвод, который наследуют все пути. Толщина — от ширины viewBox:
 * при печати фигурки на ~15 см даёт линию около 1,1 pt на любой фигурке.
 */
export function lineArtSvg(svgText: string): LineArt {
  const viewBox = /viewBox="([^"]+)"/.exec(svgText)?.[1];
  if (!viewBox) throw new Error("контур без viewBox");
  const parts = viewBox
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (parts.length !== 4 || parts.some(Number.isNaN)) {
    throw new Error(`неожиданный viewBox: ${viewBox}`);
  }
  const vbWidth = parts[2] ?? 0;
  const vbHeight = parts[3] ?? 0;
  const strokeWidth = Math.max(vbWidth, vbHeight) / 400;

  let svg = svgText.replace(/<\?xml[^?]*\?>/g, "");
  // fill-rule оставляем: на обводку он не влияет, а парсер его понимает
  svg = svg.replace(/\sfill="[^"]*"/g, "");
  // Парсер путей не считает перенос строки разделителем координат —
  // схлопываем пробельные внутри d в один пробел
  svg = svg.replace(
    /\sd="([^"]+)"/g,
    (_, d: string) => ` d="${d.replace(/\s+/g, " ").trim()}"`,
  );
  svg = svg.replace(
    /<svg/,
    `<svg fill="none" stroke="#443628" stroke-width="${strokeWidth.toFixed(3)}" stroke-linecap="round" stroke-linejoin="round"`,
  );
  return { svg, aspect: vbWidth / vbHeight };
}

function centeredX(
  text: string,
  font: PDFFont,
  size: number,
  pageWidth: number,
) {
  return (pageWidth - font.widthOfTextAtSize(text, size)) / 2;
}

/** Перенос строк по ширине — как в code-page мастерской, только короче. */
function wrap(text: string, font: PDFFont, size: number, width: number) {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) > width && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

const COVER_TITLE = "Раскрась всю коллекцию";
const COVER_SUBTITLE = `Русская сказка · ${RASKRASKA_FIGURE_COUNT} фигурок`;
const COVER_LINES = [
  "Контуры настоящие: по этим самым профилям в мастерской Stariva",
  "печатают небьющиеся ёлочные украшения. Раскрасьте их фломастерами,",
  "карандашами или красками — дома, в детском саду или на занятии.",
  "",
  "Фирменный узор — красный с молочным, у зимнего леса — синий с белым.",
  "Но свой придумать интереснее!",
];
const COVER_FOOTER = "Онлайн-раскраска и коллекция — stariva.ru/raskraska";

/**
 * Собирает PDF-пак: обложка + по странице на каждую фигурку с контуром.
 * Контуры читает из уже загруженных текстов — файловую систему знает
 * только вызывающая сторона, так пак можно тестировать на строках.
 */
export async function buildRaskraskaPdf(
  pages: { id: string; svgText: string }[],
  fontBytes: Uint8Array,
): Promise<Uint8Array<ArrayBuffer>> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontBytes, { subset: true });

  drawCover(doc, font);

  for (const { id, svgText } of pages) {
    const art = lineArtSvg(svgText);
    const ornament = raskraskaOrnament(
      id as Parameters<typeof raskraskaOrnament>[0],
    );
    const page = doc.addPage(A4);
    const [w, h] = A4;

    const titleSize = 30;
    page.drawText(ornament.name, {
      x: centeredX(ornament.name, font, titleSize, w),
      y: h - 84,
      size: titleSize,
      font,
      color: INK,
    });

    const meaningSize = 12.5;
    const meaningLines = wrap(ornament.meaning, font, meaningSize, w * 0.72);
    let meaningY = h - 112;
    for (const line of meaningLines) {
      page.drawText(line, {
        x: centeredX(line, font, meaningSize, w),
        y: meaningY,
        size: meaningSize,
        font,
        color: MUTED,
      });
      meaningY -= meaningSize * 1.35;
    }

    // Контур — в рамку между подписью и подвалом, центрируем по ширине
    const frameW = w * 0.74;
    const frameH = h - 260;
    let drawW = frameW;
    let drawH = drawW / art.aspect;
    if (drawH > frameH) {
      drawH = frameH;
      drawW = drawH * art.aspect;
    }
    const svg = await doc.embedSvg(art.svg);
    // drawSvg откладывает картинку ВНИЗ от y: точка — верх рамки,
    // а не низ, как у drawText. Поэтому прибавляем высоту фигурки.
    page.drawSvg(svg, {
      x: (w - drawW) / 2,
      y: 110 + (frameH - drawH) / 2 + drawH,
      width: drawW,
      height: drawH,
    });

    const footer = `${ordinal(pages, id)} из ${pages.length} · stariva.ru/raskraska`;
    const footerSize = 10;
    page.drawText(footer, {
      x: centeredX(footer, font, footerSize, w),
      y: 48,
      size: footerSize,
      font,
      color: MUTED,
    });
  }

  doc.setTitle(`${COVER_TITLE} — раскраска Stariva`);
  doc.setProducer("stariva.ru");
  doc.setCreator("stariva.ru");
  return (await doc.save()) as Uint8Array<ArrayBuffer>;
}

function ordinal(pages: { id: string }[], id: string) {
  return pages.findIndex((page) => page.id === id) + 1;
}

function drawCover(doc: PDFDocument, font: PDFFont) {
  const page = doc.addPage(A4);
  const [w, h] = A4;

  const titleSize = 40;
  page.drawText(COVER_TITLE, {
    x: centeredX(COVER_TITLE, font, titleSize, w),
    y: h - 220,
    size: titleSize,
    font,
    color: ACCENT,
  });

  const subtitleSize = 20;
  page.drawText(COVER_SUBTITLE, {
    x: centeredX(COVER_SUBTITLE, font, subtitleSize, w),
    y: h - 262,
    size: subtitleSize,
    font,
    color: INK,
  });

  const bodySize = 14;
  let y = h - 330;
  for (const line of COVER_LINES) {
    if (line) {
      page.drawText(line, {
        x: centeredX(line, font, bodySize, w),
        y,
        size: bodySize,
        font,
        color: INK,
      });
    }
    y -= bodySize * 1.55;
  }

  const footerSize = 12;
  page.drawText(COVER_FOOTER, {
    x: centeredX(COVER_FOOTER, font, footerSize, w),
    y: 100,
    size: footerSize,
    font,
    color: MUTED,
  });
}
