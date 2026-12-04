const SVG_NS = "http://www.w3.org/2000/svg";

interface PathBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function inheritedAttribute(el: Element, name: string): string | null {
  let node: Element | null = el;
  while (node && node.tagName !== "svg") {
    const value = node.getAttribute(name);
    if (value) return value;
    node = node.parentElement;
  }
  return null;
}

export function inheritedFill(el: Element): string | null {
  return inheritedAttribute(el, "fill");
}

function inheritedFillRule(el: Element): CanvasFillRule {
  return inheritedAttribute(el, "fill-rule") === "evenodd"
    ? "evenodd"
    : "nonzero";
}

export function splitPathSubpaths(d: string): string[] {
  const parts = d.match(/[Mm][^Mm]*/g)?.map((part) => part.trim());
  if (!parts?.length) return [d.trim()].filter(Boolean);
  const commands = [...d.matchAll(/[Mm]/g)].map((match) => match[0]);
  if (commands.slice(1).includes("m")) return [d.trim()];
  return parts.filter(Boolean);
}

function boxesOverlap(a: PathBox, b: PathBox) {
  return (
    a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY
  );
}

function measurePathBoxes(subpaths: string[]): Array<PathBox | null> {
  if (typeof document === "undefined") return subpaths.map(() => null);
  const probe = document.createElementNS(SVG_NS, "svg");
  probe.setAttribute("aria-hidden", "true");
  probe.style.cssText =
    "position:absolute;left:0;top:0;width:0;height:0;overflow:visible;opacity:0;pointer-events:none";
  document.body.appendChild(probe);
  try {
    return subpaths.map((d) => {
      const node = document.createElementNS(SVG_NS, "path");
      node.setAttribute("d", d);
      probe.appendChild(node);
      try {
        const box = node.getBBox();
        return {
          minX: box.x,
          minY: box.y,
          maxX: box.x + box.width,
          maxY: box.y + box.height,
        };
      } catch {
        return null;
      } finally {
        node.remove();
      }
    });
  } finally {
    probe.remove();
  }
}

function insideSamples(
  ctx: CanvasRenderingContext2D,
  path: Path2D,
  box: PathBox,
  fillRule: CanvasFillRule,
) {
  const points: Array<{ x: number; y: number }> = [];
  const fractions = [0.5, 0.25, 0.75, 0.125, 0.375, 0.625, 0.875];
  for (const yPart of fractions) {
    for (const xPart of fractions) {
      const x = box.minX + (box.maxX - box.minX) * xPart;
      const y = box.minY + (box.maxY - box.minY) * yPart;
      if (ctx.isPointInPath(path, x, y, fillRule)) points.push({ x, y });
    }
  }
  return points;
}

function groupSubpaths(
  subpaths: string[],
  fillRule: CanvasFillRule,
): string[][] {
  if (subpaths.length < 2) return [subpaths];
  if (typeof document === "undefined" || typeof Path2D === "undefined") {
    return [subpaths];
  }
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return [subpaths];

  let paths: Path2D[];
  try {
    paths = subpaths.map((d) => new Path2D(d));
  } catch {
    return [subpaths];
  }

  const boxes = measurePathBoxes(subpaths);
  const samples = paths.map((path, index) => {
    const box = boxes[index];
    return box ? insideSamples(ctx, path, box, fillRule) : [];
  });
  const parent = subpaths.map((_, index) => index);
  const parentAt = (index: number) => parent[index] ?? index;
  const find = (index: number): number => {
    let root = index;
    while (parentAt(root) !== root) root = parentAt(root);
    while (parentAt(index) !== index) {
      const next = parentAt(index);
      parent[index] = root;
      index = next;
    }
    return root;
  };
  const union = (a: number, b: number) => {
    const rootA = find(a);
    const rootB = find(b);
    if (rootA !== rootB) parent[rootB] = rootA;
  };

  // Вложенность: подпуть внутри другого (по рамке и точке) — это либо дырка
  // (нечётная глубина, принадлежит ближайшему внешнему контуру), либо
  // отдельная деталь внутри дырки (чётная глубина, своя зона). Без этого
  // внешний ободок «поглощал» узоры, лежащие в его прорезях.
  const boxContains = (outer: PathBox, inner: PathBox) =>
    outer.minX <= inner.minX &&
    outer.minY <= inner.minY &&
    outer.maxX >= inner.maxX &&
    outer.maxY >= inner.maxY;
  const boxArea = (box: PathBox) =>
    (box.maxX - box.minX) * (box.maxY - box.minY);
  const containers = subpaths.map((_, i) => {
    const boxI = boxes[i];
    const point =
      samples[i]?.[0] ??
      (boxI
        ? { x: (boxI.minX + boxI.maxX) / 2, y: (boxI.minY + boxI.maxY) / 2 }
        : null);
    if (!(boxI && point)) return [] as number[];
    const result: number[] = [];
    subpaths.forEach((__, j) => {
      const boxJ = boxes[j];
      const pathJ = paths[j];
      if (j === i || !(boxJ && pathJ)) return;
      if (boxArea(boxJ) <= boxArea(boxI) || !boxContains(boxJ, boxI)) return;
      if (ctx.isPointInPath(pathJ, point.x, point.y, fillRule)) result.push(j);
    });
    return result;
  });
  const depth = containers.map((list) => list.length);

  subpaths.forEach((_, i) => {
    const d = depth[i] ?? 0;
    if (d % 2 === 0) return;
    // Дырка: присоединяем к ближайшему (наименьшему) контуру уровнем выше
    let owner = -1;
    let ownerArea = Number.POSITIVE_INFINITY;
    for (const j of containers[i] ?? []) {
      const boxJ = boxes[j];
      if (!boxJ || (depth[j] ?? 0) !== d - 1) continue;
      const area = boxArea(boxJ);
      if (area < ownerArea) {
        owner = j;
        ownerArea = area;
      }
    }
    if (owner >= 0) union(owner, i);
  });

  // Пересекающиеся (не вложенные) детали одного уровня — одна зона
  for (let i = 0; i < subpaths.length; i++) {
    for (let j = i + 1; j < subpaths.length; j++) {
      const boxA = boxes[i];
      const boxB = boxes[j];
      if (!(boxA && boxB && boxesOverlap(boxA, boxB))) continue;
      if (depth[i] !== depth[j] || (depth[i] ?? 0) % 2 !== 0) continue;
      if (containers[i]?.includes(j) || containers[j]?.includes(i)) continue;
      const pathA = paths[i];
      const pathB = paths[j];
      if (!(pathA && pathB)) continue;
      const touches =
        (samples[i] ?? []).some((point) =>
          ctx.isPointInPath(pathB, point.x, point.y, fillRule),
        ) ||
        (samples[j] ?? []).some((point) =>
          ctx.isPointInPath(pathA, point.x, point.y, fillRule),
        );
      if (touches) union(i, j);
    }
  }

  const groups = new Map<number, string[]>();
  subpaths.forEach((d, index) => {
    const root = find(index);
    const group = groups.get(root) ?? [];
    group.push(d);
    groups.set(root, group);
  });
  return [...groups.values()];
}

export function splitDisconnectedZones(shape: Element) {
  const d = shape.getAttribute("d");
  if (!d) return;
  const subpaths = splitPathSubpaths(d);
  if (subpaths.length < 2) return;
  const zones = groupSubpaths(subpaths, inheritedFillRule(shape));
  if (zones.length < 2) return;
  const parentNode = shape.parentNode;
  if (!parentNode) return;
  const baseId = shape.getAttribute("id");
  zones.forEach((zone, index) => {
    const clone = shape.cloneNode(false) as Element;
    clone.setAttribute("d", zone.join(" "));
    if (baseId) clone.setAttribute("id", `${baseId}-zone-${index + 1}`);
    parentNode.insertBefore(clone, shape);
  });
  shape.remove();
}
