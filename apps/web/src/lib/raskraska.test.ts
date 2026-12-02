import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { ornaments } from "./new-year";
import {
  BRAND_RED,
  raskraskaFigures,
  raskraskaOrnament,
  raskraskaPalette,
} from "./raskraska";

test("в паке 18 фигурок — все образы с производственными контурами", () => {
  assert.equal(raskraskaFigures.length, 18);
  assert.equal(new Set(raskraskaFigures.map((f) => f.id)).size, 18);
});

test("каждая фигурка — образ каталога с именем и смыслом", () => {
  for (const figure of raskraskaFigures) {
    const ornament = raskraskaOrnament(figure.id);
    assert.ok(ornament.name.length > 0, figure.id);
    assert.ok(ornament.meaning.length > 0, figure.id);
  }
});

test("контуры лежат в public по заявленным путям", () => {
  const publicDir = path.join(import.meta.dirname, "..", "..", "public");
  for (const figure of raskraskaFigures) {
    assert.ok(
      existsSync(path.join(publicDir, figure.svg)),
      `${figure.id}: нет файла ${figure.svg}`,
    );
  }
});

test("фигурки не дублируют каталог лишними образами", () => {
  const ids = new Set(ornaments.map((o) => o.id));
  for (const figure of raskraskaFigures) {
    assert.ok(ids.has(figure.id), figure.id);
  }
});

test("палитра начинается с фирменных цветов и содержит ластик", () => {
  assert.equal(raskraskaPalette[0].color, BRAND_RED);
  assert.ok(raskraskaPalette.some((item) => item.color === "#ffffff"));
});
