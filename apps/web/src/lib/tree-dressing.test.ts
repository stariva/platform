import { test } from "bun:test";
import assert from "node:assert/strict";
import { ornaments } from "./new-year";
import {
  ornamentWishes,
  parseTreeParam,
  serializeTreeParam,
  slotAzimuth,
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

test("передние точки подвеса не менялись: старые ссылки смотрят так же", () => {
  const front = TREE_SLOTS.slice(0, 24);
  assert.deepEqual(
    front.map((slot) => [slot.x, slot.y, slot.tier, slot.turn]),
    [
      [50, 17, 0, undefined],
      [41, 26, 1, undefined],
      [59, 26, 1, undefined],
      [33, 35, 2, undefined],
      [50, 34, 2, undefined],
      [67, 35, 2, undefined],
      [26, 45, 3, undefined],
      [42, 44, 3, undefined],
      [58, 44, 3, undefined],
      [74, 45, 3, undefined],
      [22, 56, 4, undefined],
      [37, 55, 4, undefined],
      [53, 56, 4, undefined],
      [68, 55, 4, undefined],
      [79, 56, 4, undefined],
      [17, 67, 5, undefined],
      [33, 67, 5, undefined],
      [50, 67, 5, undefined],
      [67, 67, 5, undefined],
      [83, 67, 5, undefined],
      [26, 78, 5, undefined],
      [44, 78, 5, undefined],
      [60, 78, 5, undefined],
      [76, 78, 5, undefined],
    ],
  );
});

test("боковые и задняя стороны — тот же рисунок точек, повёрнутый на четверти круга", () => {
  assert.equal(TREE_SLOTS.length, 96);
  for (let i = 0; i < 24; i++) {
    const base = TREE_SLOTS[i];
    assert.ok(base);
    for (let copy = 1; copy <= 3; copy++) {
      const turned = TREE_SLOTS[i + 24 * copy];
      assert.ok(turned, `нет точки ${i + 24 * copy}`);
      assert.equal(slotAzimuth(turned), (slotAzimuth(base) ?? 0) + 90 * copy);
      // Высота и ярус те же: ель вращается, фигурка висит на той же ветви.
      assert.equal(turned.y, base.y);
      assert.equal(turned.tier, base.tier);
    }
  }
});

test("азимут передней точки выводится из её положения: центр — перед елью", () => {
  assert.equal(slotAzimuth(TREE_SLOTS[0] ?? { x: 50, y: 0, tier: 0 }), 0);
  const left = TREE_SLOTS[15];
  const right = TREE_SLOTS[19];
  assert.ok(left && right);
  assert.ok((slotAzimuth(left) ?? 0) < -40 && (slotAzimuth(left) ?? 0) > -50);
  assert.ok((slotAzimuth(right) ?? 0) > 40 && (slotAzimuth(right) ?? 0) < 50);
});

test("parseTreeParam принимает фигурку на задней стороне ели", () => {
  assert.deepEqual(parseTreeParam("petukh.48,loshadka.95"), [
    { id: "petukh", slot: 48 },
    { id: "loshadka", slot: 95 },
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

test("serializeTreeParam сохраняет порядок подвешивания и совместим с parse", () => {
  const placements = parseTreeParam("loshadka.5,petukh.0,samovar.12");
  const serialized = serializeTreeParam(placements);
  assert.equal(serialized, "loshadka.5,petukh.0,samovar.12");
  assert.deepEqual(parseTreeParam(serialized), placements);
});

test("parseTreeParam читает образы с дефисом в идентификаторе", () => {
  const placements = [
    { id: "petukh", slot: 0 },
    { id: "ded-moroz", slot: 5 },
  ] as const;
  const serialized = serializeTreeParam(placements);
  assert.equal(serialized, "petukh.0,ded-moroz.5");
  assert.deepEqual(parseTreeParam(serialized), placements);
});

test("пожелание открытки совпадает с пожеланием автора", () => {
  const hung = [
    { id: "petukh", slot: 20 },
    { id: "loshadka", slot: 18 },
    { id: "bell", slot: 15 },
    { id: "shar", slot: 0 },
  ] as const;
  const received = parseTreeParam(serializeTreeParam(hung));
  assert.equal(
    treeWish(received.map((p) => p.id)),
    treeWish(hung.map((p) => p.id)),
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
