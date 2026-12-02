import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { PDFDocument } from "@cantoo/pdf-lib";
import { raskraskaFigures } from "./raskraska";
import { buildRaskraskaPdf, lineArtSvg } from "./raskraska-pdf";

const SAMPLE = `<svg xmlns="http://www.w3.org/2000/svg" width="80mm" height="108mm" viewBox="0 0 80 108">
  <g id="base" fill="#bd241d" fill-rule="evenodd">
    <path d="M 40 2 C 44.36 2 47.9 5.54 47.9 9.9 Z"/>
  </g>
  <g id="relief" fill="#fff0d5">
    <path d="M 38 20 L 41 20 Q 44 20 44 22 Z"/>
  </g>
</svg>`;

test("lineArtSvg снимает заливки и вешает контурный обвод на корень", () => {
  const art = lineArtSvg(SAMPLE);
  assert.equal(art.aspect, 80 / 108);
  assert.ok(
    !/fill="#(bd241d|fff0d5)"/.test(art.svg),
    "фирменные заливки сняты",
  );
  assert.ok(art.svg.includes('fill="none"'));
  assert.ok(art.svg.includes('stroke="#443628"'));
  // fill-rule не трогаем — на обводку он не влияет
  assert.ok(art.svg.includes('fill-rule="evenodd"'));
});

test("lineArtSvg схлопывает переносы строк внутри d — их не понимает парсер", () => {
  const art = lineArtSvg(SAMPLE.replace("M 40 2", "M 40\n2"));
  assert.ok(!/d="[^"]*\n/.test(art.svg), "в d не осталось переносов строк");
});

test("lineArtSvg считает толщину от большей стороны viewBox", () => {
  const art = lineArtSvg(SAMPLE);
  // max(80, 108) / 400 = 0.27
  assert.ok(art.svg.includes('stroke-width="0.270"'), art.svg.slice(0, 300));
});

test("lineArtSvg отказывается от контура без viewBox", () => {
  assert.throws(() => lineArtSvg("<svg><path d='M 0 0'/></svg>"));
});

test("lineArtSvg разбирает все производственные контуры пака", () => {
  const publicDir = path.join(import.meta.dirname, "..", "..", "public");
  for (const figure of raskraskaFigures) {
    const text = readFileSync(path.join(publicDir, figure.svg), "utf8");
    const art = lineArtSvg(text);
    assert.ok(art.aspect > 0, figure.id);
    assert.ok(art.svg.includes("<svg"), figure.id);
  }
});

test("buildRaskraskaPdf собирает обложку и страницу на каждую фигурку", async () => {
  const publicDir = path.join(import.meta.dirname, "..", "..", "public");
  const font = readFileSync(
    path.join(import.meta.dirname, "fonts", "CormorantGaramond-Medium.ttf"),
  );
  const figures = raskraskaFigures.map((figure) => ({
    id: figure.id,
    svgText: readFileSync(path.join(publicDir, figure.svg), "utf8"),
  }));
  const pdf = await buildRaskraskaPdf(figures, font);
  assert.ok(pdf.length > 10_000, "pdf подозрительно мал");
  // %PDF-заголовок
  assert.equal(new TextDecoder().decode(pdf.slice(0, 5)), "%PDF-");
  const parsed = await PDFDocument.load(pdf);
  assert.equal(parsed.getPageCount(), raskraskaFigures.length + 1);
});
