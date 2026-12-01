import { test } from "bun:test";
import assert from "node:assert/strict";
import { ornaments } from "./new-year";
import {
  ornamentWishes,
  parseTreeParam,
  serializeTreeParam,
  slotScale,
  TREE_SLOTS,
  treeWish,
} from "./tree-dressing";

test("parseTreeParam читает валидную композицию", () => {
  const placements = parseTreeParam("petukh.0,loshadka.5");
  assert.deepEqual(placements, [
    { id: "petukh", slot: 0 },
    { id: "loshadka", slot: 5 },
  ]);
});

test("parseTreeParam отбрасывает мусор, дубликаты и неизвестные образы", () => {
  assert.deepEqual(parseTreeParam(null), []);
  assert.deepEqual(parseTreeParam(""), []);
  assert.deepEqual(parseTreeParam("мусор"), []);
  assert.deepEqual(parseTreeParam("unknown.3,petukh.0"), [
    { id: "petukh", slot: 0 },
  ]);
  // Дубликат образа и занятая точка не проходят
  assert.deepEqual(parseTreeParam("petukh.0,petukh.2,loshadka.0"), [
    { id: "petukh", slot: 0 },
  ]);
  // Точки вне диапазона отбрасываем
  assert.deepEqual(parseTreeParam(`petukh.${TREE_SLOTS.length}`), []);
  assert.deepEqual(parseTreeParam("petukh.99"), []);
});

test("parseTreeParam переживает пробелы и лишние запятые", () => {
  assert.deepEqual(parseTreeParam(" petukh.0 ,, loshadka.5 "), [
    { id: "petukh", slot: 0 },
    { id: "loshadka", slot: 5 },
  ]);
});

test("serializeTreeParam сортирует по точкам и совместим с parse", () => {
  const placements = parseTreeParam("loshadka.5,petukh.0,samovar.12");
  const serialized = serializeTreeParam(placements);
  assert.equal(serialized, "petukh.0,loshadka.5,samovar.12");
  assert.deepEqual(
    parseTreeParam(serialized),
    [...placements].sort((a, b) => a.slot - b.slot),
  );
});

test("у каждого образа коллекции есть короткое пожелание", () => {
  for (const ornament of ornaments) {
    assert.ok(ornamentWishes[ornament.id], `нет пожелания для ${ornament.id}`);
  }
});

test("treeWish: пустая ёлка зовёт нарядить", () => {
  assert.match(treeWish([]), /ветки ждут/i);
});

test("treeWish: один образ — одно пожелание без перечисления", () => {
  const wish = treeWish(["petukh"]);
  assert.match(wish, /достатка/);
  assert.doesNotMatch(wish, /и ещё/);
});

test("treeWish: больше трёх образов считает остальные знаки", () => {
  const wish = treeWish(["petukh", "loshadka", "samovar", "bell", "star"]);
  assert.match(wish, /и ещё 2 добрых знака/);
  assert.match(wish, /нарядно/);
});

test("slotScale растёт к нижним веткам", () => {
  const first = TREE_SLOTS[0];
  const last = TREE_SLOTS[TREE_SLOTS.length - 1];
  assert.ok(first && last);
  assert.ok(slotScale(last) > slotScale(first));
});
