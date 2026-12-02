"use client";

import {
  CheckIcon,
  RotateCcwIcon,
  Share2Icon,
  SparklesIcon,
} from "lucide-react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import {
  Component,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { TrackedLink } from "@/components/stariva/tracked-link";
import { Button } from "@/components/ui/button";
import { reachGoal } from "@/lib/analytics";
import {
  NEW_YEAR_PATH,
  type Ornament,
  ornamentImage,
  ornamentSlug,
  ornaments,
  pluralFigurines,
} from "@/lib/new-year";
import { formatPrice } from "@/lib/products";
import {
  parseTreeParam,
  serializeTreeParam,
  TREE_SLOTS,
  type TreePlacement,
  treeWish,
} from "@/lib/tree-dressing";
import { cn } from "@/lib/utils";
import { TreeScene } from "./tree-scene";
import type { ProjectedSlot } from "./tree-scene-3d";

// Тяжёлая WebGL-сцена грузится отдельным чанком и только в браузере;
// пока она в пути (или если WebGL недоступен), посетитель видит SVG-ель.
const TreeScene3D = dynamic(
  () => import("./tree-scene-3d").then((module) => module.TreeScene3D),
  { ssr: false },
);

/** Если WebGL падает (старый браузер, блокировка GPU) — тихо уходим в 2D. */
class Scene3DBoundary extends Component<
  { onError: () => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

interface HybridSceneProps {
  lit: boolean;
  placements: readonly TreePlacement[];
  swayTier: number | null;
  lastHungKey: string | null;
  selecting: boolean;
  interactive: boolean;
  projectedRef: React.MutableRefObject<(ProjectedSlot | null)[]>;
  /** Финальный показ: ель медленно поворачивается, пока её не трогают. */
  autoTurn?: boolean;
  onSlotClick?: (slot: number) => void;
  onOrnamentClick?: (placement: TreePlacement) => void;
}

/**
 * Прогрессивное улучшение: SVG-ель отрисовывается сразу (и остаётся фолбэком),
 * а когда 3D-сцена загрузилась и смонтировалась — плавно её заменяет.
 */
function HybridScene(props: HybridSceneProps) {
  const [mounted3d, setMounted3d] = useState(false);
  const [failed3d, setFailed3d] = useState(false);
  const show2d = failed3d || !mounted3d;

  return (
    <div className="absolute inset-0" data-testid="tree-scene">
      {show2d && (
        <TreeScene
          lit={props.lit}
          placements={props.placements}
          swayTier={props.swayTier}
          lastHungKey={props.lastHungKey}
          selecting={props.selecting}
          interactive={props.interactive}
          onSlotClick={props.onSlotClick}
          onOrnamentClick={props.onOrnamentClick}
        />
      )}
      {!failed3d && (
        <div
          ref={(el) => {
            if (el && !mounted3d) {
              requestAnimationFrame(() => setMounted3d(true));
            }
          }}
          className={cn(
            "absolute inset-0 transition-opacity duration-700",
            mounted3d ? "opacity-100" : "opacity-0",
          )}
          aria-hidden={show2d}
        >
          <Scene3DBoundary onError={() => setFailed3d(true)}>
            <TreeScene3D
              lit={props.lit}
              placements={props.placements}
              swayTier={props.swayTier}
              lastHungKey={props.lastHungKey}
              selecting={props.selecting}
              interactive={props.interactive}
              autoTurn={props.autoTurn}
              projectedRef={props.projectedRef}
              onSlotClick={props.onSlotClick}
              onOrnamentClick={props.onOrnamentClick}
            />
          </Scene3DBoundary>
        </div>
      )}
    </div>
  );
}

/** Данные фигурки для игры: живой товар каталога, если он продаётся. */
export interface TreeOrnamentData {
  slug: string;
  price?: number;
  purchasable: boolean;
}

export type TreeOrnamentMap = Partial<Record<Ornament["id"], TreeOrnamentData>>;

type Phase = "intro" | "playing" | "finished";

const STORAGE_KEY = "stariva:tree-dressing";
const TOAST_MS = 5200;
const SWAY_MS = 1100;
const SWING_MS = 2400;
/** Порог ближайшей точки подвеса при броске — в процентах ширины сцены. */
const DROP_RADIUS_PCT = 11;

function ornamentMeta(id: Ornament["id"]) {
  return ornaments.find((item) => item.id === id);
}

function readStoredPlacements(): TreePlacement[] {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return parseTreeParam(decodeURIComponent(raw));
  } catch {
    return [];
  }
}

function samePlacements(
  a: readonly TreePlacement[],
  b: readonly TreePlacement[],
): boolean {
  return a.length > 0 && serializeTreeParam(a) === serializeTreeParam(b);
}

interface DragState {
  id: Ornament["id"];
  x: number;
  y: number;
  active: boolean;
}

export function TreeGame({ data }: { data: TreeOrnamentMap }) {
  const searchParams = useSearchParams();
  const sharedParam = searchParams.get("tree");
  const sharedPlacements = useMemo(
    () => parseTreeParam(sharedParam),
    [sharedParam],
  );
  const isSharedArrival = sharedPlacements.length > 0;

  const [phase, setPhase] = useState<Phase>(
    isSharedArrival ? "finished" : "intro",
  );
  const [sharedView, setSharedView] = useState(isSharedArrival);
  const [placements, setPlacements] =
    useState<TreePlacement[]>(sharedPlacements);
  const [selectedId, setSelectedId] = useState<Ornament["id"] | null>(null);
  const [swayTier, setSwayTier] = useState<number | null>(null);
  const [lastHungKey, setLastHungKey] = useState<string | null>(null);
  const [toastId, setToastId] = useState<Ornament["id"] | null>(null);
  const [copied, setCopied] = useState(false);
  const [drag, setDrag] = useState<DragState | null>(null);

  const sceneRef = useRef<HTMLDivElement>(null);
  const projectedRef = useRef<(ProjectedSlot | null)[]>([]);
  const swayTimer = useRef<number>(0);
  const swingTimer = useRef<number>(0);
  const toastTimer = useRef<number>(0);

  const suppressClick = useRef(false);
  const hydratedRef = useRef(false);
  // Чужая ёлка, взятая в редактирование: черновик вкладки не трогаем до первой правки.
  const adoptedRef = useRef<TreePlacement[] | null>(null);

  // Восстанавливаем наряд вкладки. Ссылка, совпадающая с черновиком вкладки, —
  // собственная ёлка после перезагрузки, а не чужая открытка.
  useEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;
    const stored = readStoredPlacements();
    if (isSharedArrival && !samePlacements(stored, sharedPlacements)) return;
    if (stored.length > 0) {
      setPlacements(stored);
      setSharedView(false);
      setPhase("playing");
    }
  }, [isSharedArrival, sharedPlacements]);

  // Своя композиция живёт в адресной строке: ссылка всегда готова к отправке.
  useEffect(() => {
    if (sharedView || phase === "intro") return;
    if (adoptedRef.current === placements) return;
    adoptedRef.current = null;
    const url = new URL(window.location.href);
    const serialized = serializeTreeParam(placements);
    if (serialized) {
      url.searchParams.set("tree", serialized);
    } else {
      url.searchParams.delete("tree");
    }
    window.history.replaceState(null, "", url);
    try {
      window.sessionStorage.setItem(
        STORAGE_KEY,
        encodeURIComponent(serialized),
      );
    } catch {
      // sessionStorage недоступен — наряд останется в состоянии вкладки
    }
  }, [placements, sharedView, phase]);

  const hungIds = useMemo(
    () => new Set(placements.map((placement) => placement.id)),
    [placements],
  );
  const orderedIds = useMemo(
    () => placements.map((placement) => placement.id),
    [placements],
  );

  const hang = useCallback((id: Ornament["id"], slot: number) => {
    const key = `${id}.${slot}`;
    setPlacements((current) => {
      if (
        current.some(
          (placement) => placement.id === id || placement.slot === slot,
        )
      ) {
        return current;
      }
      return [...current, { id, slot }];
    });
    setSelectedId(null);
    setLastHungKey(key);
    setSwayTier(TREE_SLOTS[slot]?.tier ?? null);
    setToastId(id);
    window.clearTimeout(swayTimer.current);
    window.clearTimeout(swingTimer.current);
    window.clearTimeout(toastTimer.current);
    swayTimer.current = window.setTimeout(() => setSwayTier(null), SWAY_MS);
    swingTimer.current = window.setTimeout(
      () => setLastHungKey(null),
      SWING_MS,
    );
    toastTimer.current = window.setTimeout(() => setToastId(null), TOAST_MS);
    reachGoal("tree_hang", { ornament: id });
  }, []);

  const remove = useCallback((placement: TreePlacement) => {
    setPlacements((current) =>
      current.filter(
        (item) => !(item.id === placement.id && item.slot === placement.slot),
      ),
    );
    reachGoal("tree_remove", { ornament: placement.id });
  }, []);

  const handleSlotClick = useCallback(
    (slot: number) => {
      if (!selectedId || phase !== "playing") return;
      hang(selectedId, slot);
    },
    [selectedId, phase, hang],
  );

  const hungSlotsRef = useRef(new Set<number>());
  useEffect(() => {
    hungSlotsRef.current = new Set(
      placements.map((placement) => placement.slot),
    );
  }, [placements]);

  /** Ближайшая свободная точка к позиции броска, в процентах коробки сцены. */
  const nearestSlot = useCallback(
    (pctX: number, pctY: number): number | null => {
      let bestIndex = -1;
      let bestDist = Number.POSITIVE_INFINITY;
      // В 3D-сцене сцена каждый кадр записывает проекции всех точек, а null
      // означает «точка на дальней стороне ели» — туда не повесить. Пока 3D нет
      // (SVG-фолбэк), точки живут в статичных процентах.
      const projected = projectedRef.current;
      const in3d = projected.length >= TREE_SLOTS.length;
      TREE_SLOTS.forEach((slot, index) => {
        if (hungSlotsRef.current.has(index)) return;
        // На плоской ели боковых и задней точек нет — их не показывают и туда не бросают.
        if (!in3d && slot.turn !== undefined) return;
        const point = in3d ? projected[index] : { x: slot.x, y: slot.y };
        if (!point) return;
        // Ель вытянута по вертикали: y взвешиваем мягче, чтобы бросок под
        // веткой находил её точку, а не соседний ярус.
        const dx = point.x - pctX;
        const dy = (point.y - pctY) * 0.62;
        const dist = Math.hypot(dx, dy);
        if (dist < bestDist) {
          bestDist = dist;
          bestIndex = index;
        }
      });
      return bestIndex >= 0 && bestDist <= DROP_RADIUS_PCT ? bestIndex : null;
    },
    [],
  );

  // ── Перетаскивание из лавки (мышь); касания работают через выбор + тап ──
  const onTrayPointerDown = (event: ReactPointerEvent, id: Ornament["id"]) => {
    if (event.pointerType !== "mouse" || phase !== "playing") return;
    if (hungIds.has(id)) return;
    const startX = event.clientX;
    const startY = event.clientY;
    let dragging = false;
    const onMove = (moveEvent: PointerEvent) => {
      if (
        !dragging &&
        Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) > 9
      ) {
        dragging = true;
        setSelectedId(id);
      }
      if (dragging) {
        setDrag({
          id,
          x: moveEvent.clientX,
          y: moveEvent.clientY,
          active: true,
        });
      }
    };
    const onUp = (upEvent: PointerEvent) => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (dragging) {
        suppressClick.current = true;
        window.setTimeout(() => {
          suppressClick.current = false;
        }, 80);
        const scene = sceneRef.current;
        if (scene) {
          const rect = scene.getBoundingClientRect();
          const pctX = ((upEvent.clientX - rect.left) / rect.width) * 100;
          const pctY = ((upEvent.clientY - rect.top) / rect.height) * 100;
          if (pctX >= -5 && pctX <= 105 && pctY >= -5 && pctY <= 105) {
            const slot = nearestSlot(pctX, pctY);
            if (slot !== null) hang(id, slot);
          }
        }
      }
      setDrag(null);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const toggleSelect = (id: Ornament["id"]) => {
    if (suppressClick.current) return;
    if (hungIds.has(id)) return;
    setSelectedId((current) => (current === id ? null : id));
  };

  const reset = useCallback(() => {
    setPlacements([]);
    setSelectedId(null);
    setToastId(null);
    setSharedView(false);
    setPhase("playing");
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // sessionStorage недоступен — пропускаем
    }
    const url = new URL(window.location.href);
    url.searchParams.delete("tree");
    window.history.replaceState(null, "", url);
    reachGoal("tree_restart");
  }, []);

  const lightUp = () => {
    setPhase("playing");
    reachGoal("tree_light");
  };

  const finish = () => {
    setPhase("finished");
    reachGoal("tree_finish", { count: placements.length });
  };

  const share = async () => {
    const url = new URL(window.location.href);
    url.searchParams.set("tree", serializeTreeParam(placements));
    const count = placements.length;
    const text = `Моя нарядная ёлка со смыслом — ${count} ${pluralFigurines(count)} на добрый год. Наряди свою!`;
    reachGoal("tree_share", { count });
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Моя ёлка — Stariva",
          text,
          url: url.toString(),
        });
        return;
      } catch {
        return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url.toString()}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Буфер обмена недоступен — молча пропускаем
    }
  };

  const orderHrefs = useMemo(() => {
    const slugs = orderedIds
      .map((id) => {
        const product = data[id];
        return product?.purchasable ? product.slug : ornamentSlug(id);
      })
      .filter(Boolean);
    const unique = [...new Set(slugs)];
    return `${NEW_YEAR_PATH}?ornaments=${unique.join(",")}#configurator`;
  }, [orderedIds, data]);

  const totalPrice = useMemo(() => {
    let sum = 0;
    for (const id of orderedIds) {
      const price = data[id]?.price;
      if (!price) return undefined;
      sum += price;
    }
    return sum > 0 ? sum : undefined;
  }, [orderedIds, data]);

  // Играть можно только тем, что реально печатается в мастерской; если каталог
  // не ответил, показываем всю коллекцию — заказ разберётся в конфигураторе.
  const playableOrnaments = useMemo(() => {
    const entries = ornaments.filter((meta) => data[meta.id]?.purchasable);
    return entries.length > 0 ? entries : ornaments;
  }, [data]);

  const wish = treeWish(orderedIds);
  const toastMeta = toastId ? ornamentMeta(toastId) : undefined;
  const lit = phase !== "intro";

  return (
    <div className="tg-root relative overflow-hidden">
      {/* Далёкий зимний лес — силуэт на фоне */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[34%] opacity-60"
        style={{
          background:
            "radial-gradient(ellipse 90% 100% at 50% 100%, rgba(9, 20, 14, 0.9), transparent)",
        }}
      />

      <div className="relative mx-auto flex min-h-[92svh] w-full max-w-6xl flex-col px-4 pb-4 pt-6 sm:px-6 lg:px-8">
        {/* Шапка сцены */}
        <div className="relative z-10 flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#d9c9a8]/70">
              Зимняя игра Stariva
            </p>
            <h1 className="mt-1 font-serif text-3xl text-[#f3ede2] sm:text-4xl">
              Наряди свою ёлку
            </h1>
          </div>
          {phase === "playing" && placements.length > 0 && (
            <div className="flex flex-col items-end gap-2">
              <span className="rounded-full border border-[#d9c9a8]/25 bg-black/25 px-3.5 py-1.5 text-[13px] text-[#f3ede2]/90 backdrop-blur">
                На ёлке {placements.length}{" "}
                {placements.length === 1
                  ? "добрый символ"
                  : placements.length < 5
                    ? "добрых символа"
                    : "добрых символов"}
              </span>
              <Button
                type="button"
                size="sm"
                onClick={finish}
                className="rounded-full bg-[#a52127] text-white hover:bg-[#7f2d26]"
              >
                <SparklesIcon className="size-3.5" aria-hidden="true" />
                Ёлка готова
              </Button>
            </div>
          )}
        </div>

        {/* Сцена с елью */}
        <div className="relative z-10 mt-2 flex flex-1 items-end justify-center">
          <div
            ref={sceneRef}
            className={cn(
              "relative w-full transition-all duration-700",
              phase === "finished"
                ? "max-w-75 sm:max-w-85"
                : "max-w-105 sm:max-w-120",
            )}
          >
            <div className="relative aspect-5/7">
              <HybridScene
                lit={lit}
                placements={placements}
                swayTier={swayTier}
                lastHungKey={lastHungKey}
                selecting={selectedId !== null}
                interactive={phase === "playing"}
                autoTurn={phase === "finished"}
                projectedRef={projectedRef}
                onSlotClick={handleSlotClick}
                onOrnamentClick={remove}
              />
            </div>
          </div>

          {/* Тост со смыслом повешенной игрушки */}
          {toastMeta && phase === "playing" && (
            <div
              key={toastId}
              className="absolute inset-x-0 top-[8%] z-20 mx-auto w-[min(92%,380px)] animate-in fade-in slide-in-from-top-3 zoom-in-95 duration-500 fill-mode-backwards motion-reduce:animate-none"
              role="status"
            >
              <div className="flex items-center gap-3.5 rounded-2xl border border-[#d9c9a8]/25 bg-[#131009]/85 p-3.5 shadow-[0_18px_50px_-18px_rgba(0,0,0,0.8)] backdrop-blur-md">
                <span className="relative block size-14 shrink-0 overflow-hidden rounded-xl bg-[#f5eee3]">
                  <Image
                    src={ornamentImage(toastMeta.id)}
                    alt=""
                    fill
                    sizes="56px"
                    className="object-contain p-1"
                  />
                </span>
                <span className="min-w-0">
                  <span className="block font-serif text-lg leading-tight text-[#f3ede2]">
                    {toastMeta.name}
                  </span>
                  <span className="mt-1 block text-[13px] leading-snug text-[#d9c9a8]/85">
                    {toastMeta.meaning}
                  </span>
                </span>
              </div>
            </div>
          )}

          {/* Приглашение зажечь гирлянду */}
          {phase === "intro" && (
            <div className="absolute inset-0 z-20 grid place-items-center">
              <div className="w-[min(92%,420px)] rounded-3xl border border-[#d9c9a8]/20 bg-[#131009]/80 p-7 text-center shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)] backdrop-blur-md sm:p-9">
                <p className="font-serif text-2xl leading-snug text-[#f3ede2] sm:text-[1.7rem]">
                  Здравствуйте! Вот ваша ель — настоящая, лесная.
                </p>
                <p className="mt-3 text-[15px] leading-relaxed text-[#d9c9a8]/85">
                  Нарядите её, как в старину — со смыслом: каждая фигурка
                  коллекции приносит в дом своё пожелание на новый год.
                </p>
                <Button
                  type="button"
                  size="lg"
                  onClick={lightUp}
                  className="mt-6 min-h-13 w-full rounded-2xl bg-[#a52127] text-base text-white transition-colors hover:bg-[#7f2d26]"
                >
                  <SparklesIcon className="size-4" aria-hidden="true" />
                  Зажечь гирлянду
                </Button>
                <p className="mt-4 text-[12.5px] leading-snug text-[#d9c9a8]/60">
                  Без регистрации: наряд собирается прямо в вашем браузере
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Лавка с фигурками */}
        {phase === "playing" && (
          <div className="relative z-10 mt-3">
            <p className="mb-2 text-center text-[13px] text-[#d9c9a8]/75">
              {selectedId
                ? "Теперь выберите ветку — точки на ели подсвечены"
                : "Возьмите фигурку из лавки — потяните на ель или просто нажмите"}
            </p>
            <div className="tg-tray flex gap-2.5 overflow-x-auto rounded-2xl border border-[#d9c9a8]/15 bg-black/30 p-3 backdrop-blur-sm">
              {playableOrnaments.map((meta) => {
                const hung = hungIds.has(meta.id);
                const selected = selectedId === meta.id;
                return (
                  <button
                    key={meta.id}
                    type="button"
                    aria-pressed={selected}
                    aria-label={
                      hung
                        ? `${meta.name} — уже на ёлке`
                        : `Взять фигурку «${meta.name}»`
                    }
                    disabled={hung}
                    onClick={() => toggleSelect(meta.id)}
                    onPointerDown={(event) => onTrayPointerDown(event, meta.id)}
                    className={cn(
                      "group relative w-18.5 shrink-0 cursor-grab rounded-xl border p-1.5 pb-2 text-center transition-all duration-200 active:cursor-grabbing",
                      selected
                        ? "border-[#ffc46e]/70 bg-[#ffc46e]/10 shadow-[0_0_0_3px_rgba(255,196,110,0.15)]"
                        : "border-[#d9c9a8]/15 bg-[#f5eee3]/4 hover:border-[#d9c9a8]/40 hover:bg-[#f5eee3]/8",
                      hung && "cursor-default opacity-35",
                    )}
                  >
                    <span className="relative block aspect-square">
                      <Image
                        src={ornamentImage(meta.id)}
                        alt=""
                        fill
                        sizes="72px"
                        className={cn(
                          "object-contain transition-transform duration-200",
                          !hung && "group-hover:-translate-y-1",
                        )}
                        draggable={false}
                      />
                    </span>
                    <span className="mt-1 block truncate text-[11px] leading-tight text-[#f3ede2]/85">
                      {meta.name}
                    </span>
                    {hung && (
                      <span className="absolute inset-x-1 top-1 rounded-md bg-black/60 px-1 py-0.5 text-[10px] text-[#d9c9a8]">
                        на ёлке
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Финал: свиток смыслов, шеринг и заказ */}
        {phase === "finished" && (
          <div className="relative z-10 mx-auto mt-4 w-full max-w-xl">
            {sharedView && (
              <div className="mb-4 rounded-2xl border border-[#ffc46e]/25 bg-[#131009]/85 p-4 text-center text-sm leading-snug text-[#f3ede2] backdrop-blur">
                Этой ёлкой с вами поделились — вот её пожелание на год.{" "}
                <button
                  type="button"
                  onClick={reset}
                  className="font-medium text-[#ffc46e] underline underline-offset-4 decoration-[#ffc46e]/40 hover:decoration-[#ffc46e]"
                >
                  Нарядите свою
                </button>
              </div>
            )}
            <div className="rounded-3xl border border-[#d9c9a8]/20 bg-[#131009]/85 p-6 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)] backdrop-blur-md sm:p-8">
              <p className="text-center font-serif text-2xl text-[#f3ede2]">
                {sharedView ? "Ёлка с добрыми знаками" : "Моя ёлка"}
              </p>
              <p className="mx-auto mt-3 max-w-md text-center font-serif text-lg leading-relaxed text-[#ffc46e]/95">
                {wish}
              </p>

              <ul className="mt-5 space-y-2.5">
                {orderedIds.map((id) => {
                  const meta = ornamentMeta(id);
                  if (!meta) return null;
                  return (
                    <li
                      key={id}
                      className="flex items-center gap-3 rounded-xl border border-[#d9c9a8]/12 bg-[#f5eee3]/4 px-3 py-2"
                    >
                      <span className="relative block size-10 shrink-0 overflow-hidden rounded-lg bg-[#f5eee3]">
                        <Image
                          src={ornamentImage(id)}
                          alt=""
                          fill
                          sizes="40px"
                          className="object-contain p-0.5"
                        />
                      </span>
                      <span className="min-w-0 text-[13.5px] leading-snug text-[#f3ede2]/90">
                        <span className="font-medium">{meta.name}</span>
                        {" — "}
                        <span className="text-[#d9c9a8]/85">
                          {meta.meaning}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>

              <Button
                asChild
                size="lg"
                className="mt-6 min-h-13 w-full rounded-2xl bg-[#a52127] text-base text-white transition-colors hover:bg-[#7f2d26]"
              >
                <TrackedLink
                  href={orderHrefs}
                  goal="tree_to_configurator"
                  goalParams={{ count: placements.length, shared: sharedView }}
                  beforeLeave
                >
                  Заказать такой набор
                  {totalPrice !== undefined
                    ? ` — ${formatPrice(totalPrice)}`
                    : ""}
                </TrackedLink>
              </Button>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  onClick={share}
                  className="min-h-12 flex-1 rounded-2xl border-[#d9c9a8]/30 bg-transparent text-[#f3ede2] hover:bg-[#f5eee3]/10"
                >
                  {copied ? (
                    <>
                      <CheckIcon className="size-4" aria-hidden="true" />
                      Ссылка скопирована
                    </>
                  ) : (
                    <>
                      <Share2Icon className="size-4" aria-hidden="true" />
                      Поделиться ёлкой
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    if (sharedView) adoptedRef.current = placements;
                    setSharedView(false);
                    setPhase("playing");
                  }}
                  className="min-h-12 flex-1 rounded-2xl border-[#d9c9a8]/30 bg-transparent text-[#f3ede2] hover:bg-[#f5eee3]/10"
                >
                  <RotateCcwIcon className="size-4" aria-hidden="true" />
                  {sharedView ? "Нарядить свою" : "Продолжить наряд"}
                </Button>
              </div>
              {sharedView && (
                <p className="mt-3 text-center">
                  <button
                    type="button"
                    onClick={reset}
                    className="text-[13px] text-[#d9c9a8]/70 underline underline-offset-4 decoration-[#d9c9a8]/30 hover:text-[#d9c9a8]"
                  >
                    Начать с пустой ели
                  </button>
                </p>
              )}
              <p className="mt-4 text-center text-[12.5px] leading-snug text-[#d9c9a8]/60">
                Кнопка заказа перенесёт весь наряд в конфигуратор наборов — там
                можно добавить футляр-шкатулку и изменить состав
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Призрак перетаскиваемой игрушки */}
      {drag?.active && (
        <span
          aria-hidden="true"
          className="pointer-events-none fixed z-50 block w-18.5 -translate-x-1/2 -translate-y-1/2 opacity-90"
          style={{ left: drag.x, top: drag.y }}
        >
          <Image
            src={ornamentImage(drag.id)}
            alt=""
            width={148}
            height={148}
            className="h-auto w-full drop-shadow-[0_14px_18px_rgba(0,0,0,0.5)]"
            draggable={false}
          />
        </span>
      )}
    </div>
  );
}
