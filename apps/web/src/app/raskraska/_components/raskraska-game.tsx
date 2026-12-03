"use client";

import {
  CheckIcon,
  DownloadIcon,
  PaintbrushIcon,
  RotateCcwIcon,
  SparklesIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { reachGoal } from "@/lib/analytics";
import {
  BRAND_MILK,
  BRAND_RED,
  RASKRASKA_PAPER,
  type RaskraskaFigure,
  raskraskaFigures,
  raskraskaOrnament,
  raskraskaPalette,
} from "@/lib/raskraska";
import { inheritedFill, splitDisconnectedZones } from "@/lib/raskraska-zones";
import { cn } from "@/lib/utils";

/**
 * Онлайн-раскраска: заливка зон производственного контура. Вся работа —
 * с живым DOM инлайнового SVG: заливки зон — это fill атрибуты путей,
 * пресет «фирменный узор» возвращает исходные цвета, сохранённые
 * при подготовке, PNG собирается растеризацией сериализованного SVG.
 */

interface PreparedFigure {
  /** Живой узел пустой раскраски — вставляется на сцену целиком. */
  node: SVGSVGElement;
  /** Исходные заливки путей в порядке документа — для фирменного узора. */
  originalFills: string[];
  /** Ширина и высота viewBox — для пропорций экспорта. */
  vbWidth: number;
  vbHeight: number;
}

const SHAPE_SELECTOR = "path";
/** Готовит контур к раскрашиванию: снимает фирменные заливки в бумагу,
 * запоминает их для пресета и добавляет тонкие контурные линии. */
export function prepareFigure(svgText: string): PreparedFigure {
  const doc = new DOMParser().parseFromString(svgText, "image/svg+xml");
  const svg = doc.querySelector("svg");
  if (!svg) throw new Error("в файле нет svg");

  const vb = (svg.getAttribute("viewBox") ?? "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const vbWidth = vb.length === 4 ? (vb[2] ?? 100) : 100;
  const vbHeight = vb.length === 4 ? (vb[3] ?? 100) : 100;

  for (const shape of [...doc.querySelectorAll(SHAPE_SELECTOR)]) {
    splitDisconnectedZones(shape);
  }

  const shapes = [...doc.querySelectorAll(SHAPE_SELECTOR)];
  const originalFills = shapes.map(
    (shape) => inheritedFill(shape) ?? BRAND_RED,
  );

  // Заливка спускается с групп на сами пути: дальше каждая зона красится
  // независимо, и групповые fill не мешают
  shapes.forEach((shape, index) => {
    shape.setAttribute("fill", RASKRASKA_PAPER);
    shape.setAttribute("data-raskraska-zone", String(index + 1));
    shape.setAttribute("role", "button");
    shape.setAttribute("aria-label", `Закрасить зону ${index + 1}`);
    shape.setAttribute("tabindex", "0");
    shape.setAttribute("focusable", "true");
  });
  for (const group of doc.querySelectorAll("g")) group.removeAttribute("fill");
  svg.removeAttribute("fill");

  // Контурные линии наследуются от корня; толщина — как в PDF-паке
  const strokeWidth = Math.max(vbWidth, vbHeight) / 400;
  svg.setAttribute("stroke", "rgba(68, 54, 40, 0.45)");
  svg.setAttribute("stroke-width", strokeWidth.toFixed(3));
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("width", "100%");
  svg.removeAttribute("height");

  return {
    node: svg as unknown as SVGSVGElement,
    originalFills,
    vbWidth,
    vbHeight,
  };
}

function usePreparedFigure(figure: RaskraskaFigure) {
  const [prepared, setPrepared] = useState<PreparedFigure | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setPrepared(null);
    setFailed(false);
    fetch(figure.svg)
      .then((res) => {
        if (!res.ok) throw new Error(`svg ${res.status}`);
        return res.text();
      })
      .then((text) => {
        if (!cancelled) setPrepared(prepareFigure(text));
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [figure]);

  return { prepared, failed };
}

export function RaskraskaGame() {
  const [figureId, setFigureId] = useState<string>(raskraskaFigures[0].id);
  const figure = useMemo(
    () =>
      raskraskaFigures.find((item) => item.id === figureId) ??
      raskraskaFigures[0],
    [figureId],
  );
  const { prepared, failed } = usePreparedFigure(figure);
  const [color, setColor] = useState<string>(BRAND_RED);
  const [paintedCount, setPaintedCount] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const paintedOnceRef = useRef(false);

  const shapes = useCallback(
    () => [...(stageRef.current?.querySelectorAll(SHAPE_SELECTOR) ?? [])],
    [],
  );

  // Выбранный цвет читаем в постоянном слушателе через ref — иначе его
  // пришлось бы перевешивать при каждой смене цвета
  const colorRef = useRef(color);
  useEffect(() => {
    colorRef.current = color;
  }, [color]);
  const figureIdRef = useRef(figure.id);
  useEffect(() => {
    figureIdRef.current = figure.id;
  }, [figure.id]);

  // Вставка подготовленного контура на сцену. Узел живой: закрашенные
  // зоны — его атрибуты, поэтому повторный прогон эффекта работу не стирает
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    if (prepared) {
      if (prepared.node.parentElement !== stage) {
        stage.replaceChildren(prepared.node);
      }
    } else {
      stage.replaceChildren();
    }
  }, [prepared]);

  // Закрашивание — делегированными слушателями на сцене, без JSX-обработчиков:
  // пути появляются вставкой узла, а не рендером React. Мышь и клавиатура
  // идут через одну операцию, чтобы не разойтись в поведении.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const zoneFromEvent = (event: Event) => {
      const target = (event.target as Element | null)?.closest?.(
        SHAPE_SELECTOR,
      );
      return target instanceof Element && stage.contains(target)
        ? target
        : null;
    };
    const paintZone = (target: Element) => {
      target.setAttribute("fill", colorRef.current);
      setPaintedCount((count) => count + 1);
      if (!paintedOnceRef.current) {
        paintedOnceRef.current = true;
        reachGoal("raskraska_paint", { figure: figureIdRef.current });
      }
    };
    const paintByPointer = (event: MouseEvent) => {
      const target = zoneFromEvent(event);
      if (target) paintZone(target);
    };
    const paintByKeyboard = (event: KeyboardEvent) => {
      const space = event.key === " " || event.code === "Space";
      if (event.key !== "Enter" && !space) return;
      const target = zoneFromEvent(event);
      if (!target) return;
      event.preventDefault();
      paintZone(target);
    };
    stage.addEventListener("click", paintByPointer);
    stage.addEventListener("keydown", paintByKeyboard);
    return () => {
      stage.removeEventListener("click", paintByPointer);
      stage.removeEventListener("keydown", paintByKeyboard);
    };
  }, []);

  const applyPreset = useCallback(() => {
    if (!prepared) return;
    shapes().forEach((shape, index) => {
      shape.setAttribute(
        "fill",
        prepared.originalFills[index] ?? RASKRASKA_PAPER,
      );
    });
    reachGoal("raskraska_preset", { figure: figure.id });
  }, [prepared, shapes, figure.id]);

  const reset = useCallback(() => {
    for (const shape of shapes()) shape.setAttribute("fill", RASKRASKA_PAPER);
    reachGoal("raskraska_reset", { figure: figure.id });
  }, [shapes, figure.id]);

  const downloadPng = useCallback(() => {
    const svgEl = stageRef.current?.querySelector("svg");
    if (!svgEl || !prepared) return;
    const clone = svgEl.cloneNode(true) as Element;
    const width = 1600;
    const height = Math.round((width * prepared.vbHeight) / prepared.vbWidth);
    clone.setAttribute("width", String(width));
    clone.setAttribute("height", String(height));
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const markup = new XMLSerializer().serializeToString(clone);
    const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
    const image = new window.Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = RASKRASKA_PAPER;
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(image, 0, 0, width, height);
      const link = document.createElement("a");
      link.download = `raskraska-${figure.id}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
      reachGoal("raskraska_download", { figure: figure.id });
    };
    image.src = url;
  }, [prepared, figure.id]);

  const ornament = raskraskaOrnament(figure.id);

  return (
    <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
      {/* Выбор фигурки: на телефоне идёт первым и показывает всю коллекцию
          без вложенного скролла — иначе часть образов просто не находят. */}
      <div className="order-1">
        <p className="ny-eyebrow">{raskraskaFigures.length} фигурок</p>
        <p className="mt-1 text-xs leading-snug text-taupe">
          Сначала красная сказка, затем синий зимний лес
        </p>
        <div className="mt-4 grid grid-cols-6 gap-1 sm:grid-cols-8 sm:gap-2 lg:max-h-[620px] lg:grid-cols-3 lg:overflow-y-auto lg:pr-1">
          {raskraskaFigures.map((item) => {
            const meta = raskraskaOrnament(item.id);
            const active = item.id === figure.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setFigureId(item.id);
                  setPaintedCount(0);
                }}
                aria-pressed={active}
                title={meta.name}
                className={cn(
                  "relative aspect-square min-h-11 overflow-hidden rounded-xl border bg-white p-1 transition-all sm:p-1.5",
                  active
                    ? "border-(--ny-accent) ring-2 ring-(--ny-accent)/30"
                    : "border-espresso/10 hover:border-(--ny-accent)/40",
                )}
              >
                {/* biome-ignore lint/performance/noImgElement: векторный контур из public, оптимизация next/image не нужна */}
                <img
                  src={item.svg}
                  alt={meta.name}
                  className="h-full w-full object-contain"
                  loading="lazy"
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Сцена раскраски */}
      <div className="order-2">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl text-espresso sm:text-3xl">
              {ornament.name}
            </h2>
            <p className="mt-1 text-sm text-taupe">{ornament.meaning}</p>
          </div>
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            <Button
              type="button"
              size="sm"
              onClick={applyPreset}
              disabled={!prepared}
              className="col-span-2 min-h-11 w-full rounded-full bg-(--ny-accent) text-white hover:bg-(--ny-deep) sm:col-span-1 sm:w-auto"
            >
              <SparklesIcon className="size-4" />
              Фирменный узор
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={reset}
              disabled={!prepared}
              className="min-h-11 w-full rounded-full border-espresso/15 sm:w-auto"
            >
              <RotateCcwIcon className="size-4" />
              Заново
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={downloadPng}
              disabled={!prepared}
              className="min-h-11 w-full rounded-full border-espresso/15 sm:w-auto"
            >
              <DownloadIcon className="size-4" />
              Скачать PNG
            </Button>
          </div>
        </div>

        {/* Палитра */}
        <fieldset className="mt-4 grid grid-cols-6 justify-items-center gap-1 sm:flex sm:flex-wrap sm:items-center sm:gap-2">
          <legend className="sr-only">Палитра</legend>
          <PaintbrushIcon
            className="hidden size-4 text-taupe sm:block"
            aria-hidden
          />
          {raskraskaPalette.map((item) => {
            const active = color === item.color;
            return (
              <button
                key={item.color}
                type="button"
                title={item.name}
                aria-label={item.name}
                aria-pressed={active}
                onClick={() => setColor(item.color)}
                className={cn(
                  "relative size-11 rounded-full border transition-transform sm:size-9",
                  active
                    ? "scale-105 border-espresso ring-2 ring-espresso/25"
                    : "border-espresso/15 hover:scale-105",
                )}
                style={{ backgroundColor: item.color }}
              >
                {active && (
                  <CheckIcon
                    className={cn(
                      "absolute inset-0 m-auto size-4",
                      item.color === RASKRASKA_PAPER ||
                        item.color === BRAND_MILK
                        ? "text-espresso"
                        : "text-white",
                    )}
                  />
                )}
              </button>
            );
          })}
        </fieldset>

        {/* Холст */}
        <div className="mt-4 overflow-hidden rounded-2xl border border-espresso/8 bg-white shadow-[0_18px_50px_-30px_rgba(22,21,19,0.35)] sm:rounded-3xl">
          {failed && (
            <p className="p-10 text-center text-sm text-taupe">
              Не загрузился контур — проверьте соединение и обновите страницу.
            </p>
          )}
          {!failed && !prepared && (
            <div className="aspect-[4/5] animate-pulse p-10 sm:aspect-square">
              <div className="h-full w-full rounded-2xl bg-(--ny-paper)" />
            </div>
          )}
          <div
            ref={stageRef}
            className={cn(
              "raskraska-stage cursor-crosshair touch-manipulation select-none p-2 sm:p-6 lg:p-8 [&_svg]:mx-auto [&_svg]:max-h-[58vh] [&_svg]:w-auto [&_svg]:max-w-full lg:[&_svg]:max-h-[68vh]",
              !prepared && "hidden",
            )}
          />
        </div>
        <p className="mt-3 text-center text-[13px] leading-snug text-taupe">
          Выберите цвет и кликайте по зонам фигурки.
          <span className="hidden sm:inline">
            {" "}
            На клавиатуре переходите к ним клавишей Tab и закрашивайте Enter
            либо пробелом.
          </span>{" "}
          «Фирменный узор» красит так, как в мастерской, —{" "}
          {figure.series === "skazka" ? "красный с молочным" : "синий с белым"}.
          {paintedCount > 0 && " Хорошо получается!"}
        </p>
      </div>
    </div>
  );
}
