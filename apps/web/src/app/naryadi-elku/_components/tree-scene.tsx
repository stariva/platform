"use client";

import Image from "next/image";
import { useMemo } from "react";
import { ornamentImage, ornaments } from "@/lib/new-year";
import { slotScale, TREE_SLOTS, type TreePlacement } from "@/lib/tree-dressing";
import { cn } from "@/lib/utils";

/**
 * Сцена живой ели: ярусная народная ель в SVG, тёплая гирлянда, снег и точки
 * подвеса. Ярусы — отдельные группы, чтобы ветка могла качнуться под игрушкой.
 * Координаты точек — в процентах от коробки сцены, как в TREE_SLOTS.
 */

const VIEW_W = 500;
const VIEW_H = 700;
const CX = VIEW_W / 2;
const TIER_COUNT = 6;
const TIER_TOP = 40;
const TIER_STEP = 92;
const TIER_HEIGHT = 128;

interface TierShape {
  body: string;
  snow: string;
  fringe: string;
}

/** Ярус ветвей: расклешённая «юбка» с зубчатым нижним краем хвои. */
function tierShape(index: number): TierShape {
  const topY = TIER_TOP + index * TIER_STEP;
  const bottomY = topY + TIER_HEIGHT;
  const halfWidth = 46 + index * 30;
  const scallops = 4 + index;
  const stepX = (halfWidth * 2) / scallops;
  const tooth = 16 + index * 2.5;

  // Верхний край: дуга от макушки яруса к краям ветвей.
  const leftX = CX - halfWidth;
  const rightX = CX + halfWidth;
  const edgeY = bottomY - tooth;

  let body = `M ${CX} ${topY}`;
  body += ` Q ${CX - halfWidth * 0.42} ${topY + TIER_HEIGHT * 0.34} ${leftX} ${edgeY}`;
  // Нижний зубчатый край слева направо.
  for (let s = 0; s < scallops; s++) {
    const x0 = leftX + s * stepX;
    const x1 = x0 + stepX / 2;
    const x2 = x0 + stepX;
    const sag = edgeY + (s % 2 === 0 ? tooth * 0.35 : 0);
    body += ` L ${x1} ${sag + tooth} L ${x2} ${edgeY + (s % 2 === 0 ? tooth * 0.35 : 0)}`;
  }
  body += ` Q ${CX + halfWidth * 0.42} ${topY + TIER_HEIGHT * 0.34} ${CX} ${topY} Z`;

  // Снежная кромка по верхней дуге яруса — симметрично с обеих сторон.
  const snow =
    `M ${CX} ${topY + 4}` +
    ` Q ${CX - halfWidth * 0.42} ${topY + TIER_HEIGHT * 0.34 + 4} ${leftX + 8} ${edgeY - 2}` +
    ` M ${CX} ${topY + 4}` +
    ` Q ${CX + halfWidth * 0.42} ${topY + TIER_HEIGHT * 0.34 + 4} ${rightX - 8} ${edgeY - 2}`;

  // Бахрома хвои — короткие штрихи внутри яруса.
  const strokes: string[] = [];
  const rows = 3;
  for (let row = 0; row < rows; row++) {
    const ry = topY + TIER_HEIGHT * (0.34 + row * 0.2);
    const spread = halfWidth * (0.3 + row * 0.24);
    const count = 3 + row * 2;
    for (let k = 0; k < count; k++) {
      const t = count === 1 ? 0.5 : k / (count - 1);
      const x = CX - spread + t * spread * 2;
      const len = 9 + row * 3;
      strokes.push(`M ${x} ${ry} q 3 ${len * 0.5} 0 ${len}`);
    }
  }

  return { body, snow, fringe: strokes.join(" ") };
}

const TIERS = Array.from({ length: TIER_COUNT }, (_, i) => tierShape(i));

/** Огоньки гирлянды вдоль нижних краёв ярусов. */
function garlandLights() {
  const lights: { x: number; y: number; warm: boolean }[] = [];
  for (let i = 1; i < TIER_COUNT; i++) {
    const topY = TIER_TOP + i * TIER_STEP;
    const bottomY = topY + TIER_HEIGHT;
    const halfWidth = 46 + i * 30;
    const count = 3 + i;
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count;
      const x = CX - halfWidth * 0.86 + t * halfWidth * 1.72;
      const y = bottomY - 26 - Math.sin(t * Math.PI) * 12;
      lights.push({ x, y, warm: (k + i) % 3 !== 0 });
    }
  }
  return lights;
}

const LIGHTS = garlandLights();

/** Детерминированный «случайный» снег: одинаков на сервере и клиенте. */
function snowflakes(count: number) {
  return Array.from({ length: count }, (_, i) => {
    const seed = (i * 137.51) % 1;
    const x = ((i * 61.8) % 100) + (((i * 7) % 10) - 5) * 0.4;
    const size = 2.5 + ((i * 13) % 10) * 0.32;
    const duration = 9 + ((i * 29) % 10) * 0.9;
    const delay = -(((i * 47) % 100) / 10);
    const drift = ((i * 31) % 20) - 10;
    const opacity = 0.35 + seed * 0.5;
    return { x, size, duration, delay, drift, opacity, key: i };
  });
}

const SNOW = snowflakes(34);

export interface TreeSceneProps {
  lit: boolean;
  placements: readonly TreePlacement[];
  /** Какой ярус сейчас качается (null — покой). */
  swayTier: number | null;
  /** Ключ только что повешенной игрушки для маятниковой анимации. */
  lastHungKey: string | null;
  /** Подсвечивать ли свободные точки подвеса. */
  selecting: boolean;
  interactive: boolean;
  onSlotClick?: (slot: number) => void;
  onOrnamentClick?: (placement: TreePlacement) => void;
  className?: string;
}

export function TreeScene({
  lit,
  placements,
  swayTier,
  lastHungKey,
  selecting,
  interactive,
  onSlotClick,
  onOrnamentClick,
  className,
}: TreeSceneProps) {
  const occupiedSlots = useMemo(
    () => new Set(placements.map((placement) => placement.slot)),
    [placements],
  );

  return (
    <div
      className={cn(
        "tg-scene relative h-full w-full select-none",
        lit && "tg-scene-lit",
        className,
      )}
      data-testid="tree-scene"
    >
      {/* Снег за елью */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {SNOW.map((flake) => (
          <span
            key={flake.key}
            className="tg-snowflake"
            style={
              {
                left: `${flake.x}%`,
                width: flake.size,
                height: flake.size,
                opacity: flake.opacity,
                animationDuration: `${flake.duration}s`,
                animationDelay: `${flake.delay}s`,
                "--tg-drift": `${flake.drift}px`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      {/* Тёплое свечение за кроной */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-x-[8%] top-[4%] bottom-[10%] rounded-full transition-opacity duration-1000",
          lit ? "opacity-100" : "opacity-0",
        )}
        style={{
          background:
            "radial-gradient(ellipse 50% 46% at 50% 44%, rgba(255, 196, 110, 0.16), transparent 70%)",
        }}
      />

      {/* Ель */}
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        className="absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="tg-needles" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2c5440" />
            <stop offset="100%" stopColor="#16301f" />
          </linearGradient>
          <linearGradient id="tg-needles-dark" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1d3a2b" />
            <stop offset="100%" stopColor="#10241a" />
          </linearGradient>
        </defs>

        {/* Ствол */}
        <path
          d={`M ${CX - 16} 610 L ${CX - 12} 690 L ${CX + 12} 690 L ${CX + 16} 610 Z`}
          fill="#5d4230"
        />
        <path
          d={`M ${CX - 16} 610 L ${CX - 12} 690 L ${CX - 2} 690 L ${CX - 4} 610 Z`}
          fill="#6e5039"
          opacity="0.7"
        />

        {/* Ярусы от нижнего к верхнему: верхние перекрывают нижние */}
        {[...TIERS].reverse().map((shape) => {
          const tierIndex = TIERS.indexOf(shape);
          return (
            <g
              key={tierIndex}
              className={cn(
                "tg-tier",
                swayTier === tierIndex && "tg-tier-sway",
                !lit && "tg-tier-dark",
              )}
              style={{
                transformOrigin: `${CX}px ${TIER_TOP + tierIndex * TIER_STEP}px`,
              }}
            >
              <path d={shape.body} fill="url(#tg-needles)" />
              <path
                d={shape.fringe}
                fill="none"
                stroke="#3d7054"
                strokeWidth="4.5"
                strokeLinecap="round"
                opacity="0.55"
              />
              {tierIndex > 0 && (
                <path
                  d={shape.snow}
                  fill="none"
                  stroke="#f3ede2"
                  strokeWidth="7"
                  strokeLinecap="round"
                  opacity={lit ? 0.85 : 0.4}
                />
              )}
              {tierIndex === 0 && (
                <ellipse
                  cx={CX}
                  cy={TIER_TOP + 26}
                  rx="26"
                  ry="12"
                  fill="#f3ede2"
                  opacity={lit ? 0.85 : 0.4}
                />
              )}
            </g>
          );
        })}

        {/* Гирлянда */}
        {LIGHTS.map((light) => (
          <circle
            key={`${light.x}-${light.y}`}
            cx={light.x}
            cy={light.y}
            r={light.warm ? 6 : 5}
            className={cn("tg-light", lit && "tg-light-on")}
            style={{ animationDelay: `${((light.x + light.y) % 7) * 0.42}s` }}
            fill={light.warm ? "#ffc46e" : "#e8b4a0"}
          />
        ))}

        {/* Звезда на макушке */}
        <g
          className={cn(
            "transition-opacity duration-700",
            lit ? "opacity-100" : "opacity-35",
          )}
          transform={`translate(${CX} 30)`}
        >
          <path
            d="M 0 -26 L 6.5 -8 L 25 -8 L 10 3 L 15.5 21 L 0 10 L -15.5 21 L -10 3 L -25 -8 L -6.5 -8 Z"
            fill="#a52127"
            stroke="#f3ede2"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        </g>
      </svg>

      {/* Точки подвеса: видны и доступны, только когда выбрана фигурка.
          На плоской ели есть только передняя сторона — боковые точки не показываем. */}
      {interactive &&
        selecting &&
        TREE_SLOTS.map((slot, index) => {
          if (occupiedSlots.has(index) || slot.turn !== undefined) return null;
          return (
            <button
              key={`${slot.x}-${slot.y}`}
              type="button"
              aria-label={`Повесить игрушку на ветку ${index + 1}`}
              onClick={() => onSlotClick?.(index)}
              className="tg-slot tg-slot-active"
              style={{
                left: `${slot.x}%`,
                top: `${slot.y}%`,
              }}
            />
          );
        })}

      {/* Повешенные игрушки */}
      {placements.map((placement) => {
        const slot = TREE_SLOTS[placement.slot];
        if (!slot) return null;
        const key = `${placement.id}.${placement.slot}`;
        const justHung = key === lastHungKey;
        return (
          <span
            key={key}
            className="absolute block"
            style={{
              left: `${slot.x}%`,
              top: `${slot.y}%`,
              width: `${slotScale(slot) * 12.5}%`,
              transform: "translateX(-50%)",
            }}
          >
            {/* Нитка подвеса */}
            <span
              aria-hidden="true"
              className="mx-auto block w-px bg-[#d9c9a8]/80"
              style={{ height: 10 }}
            />
            <button
              type="button"
              disabled={!interactive}
              onClick={() => onOrnamentClick?.(placement)}
              aria-label={`Снять с ветки «${ornaments.find((item) => item.id === placement.id)?.name ?? placement.id}»`}
              className={cn(
                "tg-hung block w-full cursor-pointer",
                justHung && "tg-hung-swing",
                !interactive && "pointer-events-none",
              )}
            >
              <Image
                src={ornamentImage(placement.id)}
                alt=""
                width={240}
                height={240}
                className="h-auto w-full drop-shadow-[0_10px_14px_rgba(0,0,0,0.4)]"
                priority={false}
              />
            </button>
          </span>
        );
      })}
    </div>
  );
}
