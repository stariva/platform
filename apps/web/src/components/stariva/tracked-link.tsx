"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps, MouseEvent } from "react";
import { reachGoal, reachGoalBeforeLeave } from "@/lib/analytics";

type TrackedLinkProps = ComponentProps<typeof Link> & {
  goal: string;
  goalParams?: Record<string, unknown>;
  /** Дождаться подтверждения Метрики перед переходом (не дольше 800 мс). */
  beforeLeave?: boolean;
};

function opensOutsideClick(
  event: MouseEvent<HTMLAnchorElement>,
  target?: string,
) {
  return Boolean(
    target ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0,
  );
}

/** Ссылка, которая отправляет цель в Яндекс Метрику — для оптимизации Директа. */
export function TrackedLink({
  goal,
  goalParams,
  beforeLeave = false,
  onClick,
  href,
  target,
  ...props
}: TrackedLinkProps) {
  const router = useRouter();
  return (
    <Link
      {...props}
      href={href}
      target={target}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        if (
          !beforeLeave ||
          typeof href !== "string" ||
          opensOutsideClick(event, target)
        ) {
          reachGoal(goal, goalParams);
          return;
        }
        event.preventDefault();
        void reachGoalBeforeLeave(goal, goalParams).finally(() => {
          router.push(href);
        });
      }}
    />
  );
}
