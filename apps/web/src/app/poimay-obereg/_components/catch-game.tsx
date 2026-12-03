"use client";

import { ORPCError } from "@orpc/client";
import {
  CATCH_GAME_LEADERBOARD_LIMIT,
  type CatchGameFinishRoundInput,
  type CatchGameLeaderboard,
  type CatchGamePlayer,
  catchGameNicknameSchema,
} from "@stariva/web-api/contract";
import {
  CheckIcon,
  Loader2Icon,
  PlayIcon,
  RotateCcwIcon,
  Share2Icon,
  SparklesIcon,
  TrophyIcon,
  Volume2Icon,
  VolumeXIcon,
} from "lucide-react";
import Image from "next/image";
import {
  type FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { TrackedLink } from "@/components/stariva/tracked-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { reachGoal } from "@/lib/analytics";
import {
  CATCH_GAME_TITLE,
  catchGameScore,
  catchGameSpawns,
} from "@/lib/catch-game";
import { NEW_YEAR_PATH, pluralFigurines } from "@/lib/new-year";
import { cn } from "@/lib/utils";
import { formErrorMessage, webApi } from "@/lib/web-api";

type Phase =
  | "loading"
  | "register"
  | "ready"
  | "starting"
  | "countdown"
  | "playing"
  | "finished";

interface LiveStats {
  score: number;
  caught: number;
  goldenCaught: number;
  missed: number;
  combo: number;
  maxCombo: number;
}

interface RoundInfo {
  roundId: string;
  seed: number;
  durationMs: number;
}

const EMPTY_STATS: LiveStats = {
  score: 0,
  caught: 0,
  goldenCaught: 0,
  missed: 0,
  combo: 0,
  maxCombo: 0,
};

const EMPTY_BOARD: CatchGameLeaderboard = { entries: [], totalPlayers: 0 };
const PLAYER_TOKEN_KEY = "stariva:catch-game:player-token";
const COUNTDOWN_STEP_MS = 620;

const SNOWFLAKES = Array.from({ length: 34 }, (_, index) => ({
  left: (index * 37 + 11) % 100,
  size: 2 + ((index * 7) % 4),
  duration: 8 + ((index * 11) % 9),
  delay: -((index * 1.37) % 8),
  opacity: 0.28 + ((index * 13) % 40) / 100,
  drift: ((index % 5) - 2) * 9,
}));

function pluralPlayers(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return "игрок";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return "игрока";
  }
  return "игроков";
}

function statPluralScore(score: number): string {
  const mod10 = score % 10;
  const mod100 = score % 100;
  if (mod10 === 1 && mod100 !== 11) return "очко";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "очка";
  return "очков";
}

function pluralGoldenGoats(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return "золотая коза";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return "золотые козы";
  }
  return "золотых коз";
}

function TournamentTable({
  board,
  currentPlayerId,
  compact = false,
}: {
  board: CatchGameLeaderboard;
  currentPlayerId?: string;
  compact?: boolean;
}) {
  return (
    <section
      aria-label="Турнирная таблица"
      className={cn(
        "self-start rounded-3xl border border-[#f3ede2]/14 bg-black/24 p-4 backdrop-blur-md",
        compact ? "text-sm" : "p-5",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 font-serif text-xl text-[#fff7ed]">
          <TrophyIcon className="size-5 text-[#ffd98a]" aria-hidden="true" />
          Турнирная таблица
        </h3>
        {board.totalPlayers > 0 && (
          <span className="rounded-full bg-white/8 px-2.5 py-1 text-xs text-[#f3ede2]/75">
            {board.totalPlayers} {pluralPlayers(board.totalPlayers)}
          </span>
        )}
      </div>
      {board.entries.length === 0 ? (
        <p className="mt-4 text-sm leading-relaxed text-[#f3ede2]/68">
          Пока таблица пустая — первое место ещё никто не занял.
        </p>
      ) : (
        <ol className="mt-4 space-y-2">
          {board.entries.map((entry) => {
            const current = entry.playerId === currentPlayerId;
            return (
              <li
                key={entry.playerId}
                className={cn(
                  "flex items-center gap-3 rounded-2xl border px-3 py-2.5 transition-colors",
                  current
                    ? "border-[#ffd98a]/55 bg-[#ffd98a]/14 text-[#fff7ed]"
                    : "border-white/7 bg-white/4.5 text-[#f3ede2]/86",
                )}
              >
                <span
                  className={cn(
                    "grid size-7 shrink-0 place-items-center rounded-full font-serif text-sm",
                    entry.rank <= 3
                      ? "bg-[#ffd98a] text-[#3d1517]"
                      : "bg-white/10 text-[#f3ede2]/76",
                  )}
                >
                  {entry.rank}
                </span>
                <span className="min-w-0 flex-1 truncate font-medium">
                  {entry.nickname}
                  {current && (
                    <span className="ml-2 rounded-full bg-[#ffd98a]/20 px-2 py-0.5 text-[11px] text-[#ffe6ad]">
                      вы
                    </span>
                  )}
                </span>
                <span className="text-right">
                  <span className="block font-serif text-lg leading-none">
                    {entry.score}
                  </span>
                  {!compact && (
                    <span className="mt-0.5 block text-[11px] text-[#f3ede2]/55">
                      {entry.caught} {pluralFigurines(entry.caught)}
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function RulesList() {
  return (
    <ul className="grid gap-2.5 text-left text-sm leading-relaxed text-[#f3ede2]/76">
      <li className="flex gap-2.5">
        <span className="mt-1 size-1.5 shrink-0 rounded-full bg-[#ffd98a]" />
        Ведите корзину одним пальцем или мышью — фигурка в корзине даёт 1 очко.
      </li>
      <li className="flex gap-2.5">
        <span className="mt-1 size-1.5 shrink-0 rounded-full bg-[#ffd98a]" />
        Золотая коза даёт 3 очка. Раунд длится 45 секунд.
      </li>
      <li className="flex gap-2.5">
        <span className="mt-1 size-1.5 shrink-0 rounded-full bg-[#ffd98a]" />
        Промах не страшен: фигурка весело отскакивает, потому что не бьётся.
      </li>
    </ul>
  );
}

export function CatchGame() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [player, setPlayer] = useState<CatchGamePlayer | null>(null);
  const [playerToken, setPlayerToken] = useState<string | null>(null);
  const [board, setBoard] = useState<CatchGameLeaderboard>(EMPTY_BOARD);
  const [nickname, setNickname] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [round, setRound] = useState<RoundInfo | null>(null);
  const [stats, setStats] = useState<LiveStats>(EMPTY_STATS);
  const [finalStats, setFinalStats] = useState<LiveStats>(EMPTY_STATS);
  const [timeLeft, setTimeLeft] = useState(45);
  const [countdown, setCountdown] = useState(3);
  const [result, setResult] = useState<{
    rank: number;
    newBest: boolean;
  } | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [muted, setMuted] = useState(false);

  const sceneRef = useRef<HTMLElement>(null);
  const objectLayerRef = useRef<HTMLDivElement>(null);
  const effectLayerRef = useRef<HTMLDivElement>(null);
  const basketRef = useRef<HTMLDivElement>(null);
  const statsRef = useRef<LiveStats>(EMPTY_STATS);
  const pendingResultRef = useRef<CatchGameFinishRoundInput | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const mutedRef = useRef(false);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const getAudioContext = useCallback(() => {
    try {
      const AudioCtor =
        window.AudioContext ??
        (window as Window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtor) return null;
      audioRef.current ??= new AudioCtor();
      const context = audioRef.current;
      if (context.state === "suspended") {
        void context.resume().catch(() => {});
      }
      return context;
    } catch {
      return null;
    }
  }, []);

  const tone = useCallback(
    (frequency: number, duration = 0.075, type: OscillatorType = "sine") => {
      if (mutedRef.current) return;
      try {
        const context = getAudioContext();
        if (!context) return;
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = type;
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, context.currentTime);
        gain.gain.exponentialRampToValueAtTime(
          0.045,
          context.currentTime + 0.012,
        );
        gain.gain.exponentialRampToValueAtTime(
          0.0001,
          context.currentTime + duration,
        );
        oscillator.connect(gain).connect(context.destination);
        oscillator.start();
        oscillator.stop(context.currentTime + duration + 0.02);
      } catch {
        // Звук — приятное дополнение, но без него игра работает полностью.
      }
    },
    [getAudioContext],
  );

  const submitResult = useCallback(async (input: CatchGameFinishRoundInput) => {
    pendingResultRef.current = input;
    setSaveError(null);
    setResult(null);
    try {
      const response = await webApi.catchGame.finishRound(input);
      if (pendingResultRef.current !== input) return;
      setResult({ rank: response.rank, newBest: response.newBest });
      setPlayer(response.player);
      setBoard(response.leaderboard);
      reachGoal("catch_game_finish", {
        score: input.score,
        rank: response.rank,
        newBest: response.newBest,
      });
    } catch (error) {
      if (pendingResultRef.current !== input) return;
      setSaveError(
        formErrorMessage(
          error,
          "Не удалось сохранить результат. Проверьте интернет и попробуйте ещё раз.",
        ),
      );
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      let token: string | null = null;
      try {
        token = window.localStorage.getItem(PLAYER_TOKEN_KEY);
      } catch {
        token = null;
      }
      try {
        if (token) {
          const response = await webApi.catchGame.me({ playerToken: token });
          if (cancelled) return;
          setPlayer(response.player);
          setPlayerToken(token);
          setBoard(response.leaderboard);
          setNickname(response.player.nickname);
          setPhase("ready");
          return;
        }
        const leaderboard = await webApi.catchGame.leaderboard({
          limit: CATCH_GAME_LEADERBOARD_LIMIT,
        });
        if (cancelled) return;
        setBoard(leaderboard);
        setPhase("register");
      } catch (error) {
        if (cancelled) return;
        // Стираем токен только если сервер точно не знает игрока: при сбое сети
        // профиль должен восстановиться после перезагрузки.
        if (
          error instanceof ORPCError &&
          error.code === "CATCH_GAME_PLAYER_NOT_FOUND"
        ) {
          try {
            window.localStorage.removeItem(PLAYER_TOKEN_KEY);
          } catch {
            // localStorage недоступен — просто начнём с формы ника
          }
        }
        setPhase("register");
      }
    }
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  const register = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setFormError(null);
    const parsedNickname = catchGameNicknameSchema.safeParse(nickname);
    if (!parsedNickname.success) {
      setFormError(
        parsedNickname.error.issues[0]?.message ??
          "Проверьте ник для турнирной таблицы",
      );
      setBusy(false);
      return;
    }
    try {
      const response = await webApi.catchGame.register({
        nickname: parsedNickname.data,
      });
      try {
        window.localStorage.setItem(PLAYER_TOKEN_KEY, response.playerToken);
      } catch {
        // Токен останется в памяти вкладки; после перезагрузки можно создать новый ник
      }
      setPlayerToken(response.playerToken);
      setPlayer(response.player);
      setBoard(response.leaderboard);
      setNickname(response.player.nickname);
      setTimeLeft(45);
      setCountdown(3);
      setPhase("ready");
      reachGoal("catch_game_register");
    } catch (error) {
      setFormError(
        formErrorMessage(
          error,
          "Не удалось сохранить ник. Попробуйте ещё раз.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  const switchPlayer = () => {
    try {
      window.localStorage.removeItem(PLAYER_TOKEN_KEY);
    } catch {
      // localStorage недоступен
    }
    setPlayer(null);
    setPlayerToken(null);
    setNickname("");
    setRound(null);
    setStats(EMPTY_STATS);
    setFinalStats(EMPTY_STATS);
    setTimeLeft(45);
    setCountdown(3);
    setResult(null);
    setSaveError(null);
    setFormError(null);
    pendingResultRef.current = null;
    setPhase("register");
  };

  const startRound = async () => {
    if (!playerToken || busy) {
      setPhase("register");
      return;
    }
    if (!mutedRef.current) getAudioContext();
    setBusy(true);
    setFormError(null);
    setPhase("starting");
    try {
      const response = await webApi.catchGame.startRound({ playerToken });
      const roundSpawns = catchGameSpawns(response.seed, response.durationMs);
      for (const src of new Set([
        "/images/new-year/koza-gold.webp",
        ...roundSpawns.map(
          (spawn) => `/images/new-year/${spawn.ornamentId}.webp`,
        ),
      ])) {
        const image = new window.Image();
        image.src = src;
      }
      setRound({
        roundId: response.roundId,
        seed: response.seed,
        durationMs: response.durationMs,
      });
      statsRef.current = { ...EMPTY_STATS };
      setStats(EMPTY_STATS);
      setFinalStats(EMPTY_STATS);
      setTimeLeft(Math.ceil(response.durationMs / 1000));
      setCountdown(3);
      setPhase("countdown");
      reachGoal("catch_game_start");
    } catch (error) {
      const message = formErrorMessage(
        error,
        "Не удалось начать раунд. Попробуйте ещё раз.",
      );
      if (message.includes("Не нашли игрока")) {
        try {
          window.localStorage.removeItem(PLAYER_TOKEN_KEY);
        } catch {
          // localStorage недоступен
        }
        setPlayer(null);
        setPlayerToken(null);
        setPhase("register");
      } else {
        setPhase("ready");
      }
      setFormError(message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (phase !== "countdown") return;
    const timers = [
      window.setTimeout(() => setCountdown(2), COUNTDOWN_STEP_MS),
      window.setTimeout(() => setCountdown(1), COUNTDOWN_STEP_MS * 2),
      window.setTimeout(() => setPhase("playing"), COUNTDOWN_STEP_MS * 3),
    ];
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [phase]);

  useEffect(() => {
    if (phase !== "playing" || !round || !playerToken) return;
    const scene = sceneRef.current;
    const objectLayer = objectLayerRef.current;
    const effectLayer = effectLayerRef.current;
    const basket = basketRef.current;
    if (!scene || !objectLayer || !effectLayer || !basket) return;

    let width = scene.clientWidth;
    let height = scene.clientHeight;
    let basketX = width / 2;
    let targetX = width / 2;
    let frame = 0;
    let finished = false;
    let lastTime = performance.now();
    let lastTimeLeft = Number.POSITIVE_INFINITY;
    let elapsedMs = 0;
    let pausedMs = 0;
    let pauseStartedAt: number | null = document.hidden
      ? performance.now()
      : null;
    const startedAt = performance.now();
    const spawns = catchGameSpawns(round.seed, round.durationMs);
    const keys = new Set<string>();
    const active = new Map<
      number,
      {
        el: HTMLDivElement;
        spawn: (typeof spawns)[number];
      }
    >();
    let nextSpawn = 0;

    const clampBasket = (value: number) => {
      const half = basket.offsetWidth / 2 + 4;
      return Math.min(width - half, Math.max(half, value));
    };

    const resize = () => {
      width = scene.clientWidth;
      height = scene.clientHeight;
      basketX = clampBasket(basketX);
      targetX = clampBasket(targetX);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(scene);

    const updatePointer = (event: PointerEvent) => {
      if ((event.target as HTMLElement | null)?.closest("button")) return;
      const rect = scene.getBoundingClientRect();
      targetX = clampBasket(event.clientX - rect.left);
    };
    scene.addEventListener("pointerdown", updatePointer);
    scene.addEventListener("pointermove", updatePointer);

    const keyName = (key: string) => key.toLowerCase();
    const keyDown = (event: KeyboardEvent) => {
      const key = keyName(event.key);
      if (!["arrowleft", "arrowright", "a", "d", "ф", "в"].includes(key))
        return;
      event.preventDefault();
      keys.add(key);
    };
    const keyUp = (event: KeyboardEvent) => {
      keys.delete(keyName(event.key));
    };
    window.addEventListener("keydown", keyDown);
    window.addEventListener("keyup", keyUp);

    const visibilityChange = () => {
      if (document.hidden) {
        pauseStartedAt = performance.now();
      } else if (pauseStartedAt !== null) {
        pausedMs += performance.now() - pauseStartedAt;
        pauseStartedAt = null;
      }
    };
    document.addEventListener("visibilitychange", visibilityChange);

    const effect = (
      className: string,
      text: string,
      x: number,
      y: number,
      removeAfter = 1100,
    ) => {
      const el = document.createElement("div");
      el.className = className;
      el.textContent = text;
      el.style.setProperty("--cg-x", `${x}px`);
      el.style.setProperty("--cg-y", `${y}px`);
      effectLayer.appendChild(el);
      window.setTimeout(() => el.remove(), removeAfter);
    };

    const pulseBasket = () => {
      basket.classList.remove("cg-basket-catch");
      void basket.offsetWidth;
      basket.classList.add("cg-basket-catch");
    };

    const spawnObject = (spawn: (typeof spawns)[number]) => {
      const el = document.createElement("div");
      el.className = cn("cg-falling", spawn.golden && "cg-golden");
      const img = document.createElement("img");
      img.src = spawn.golden
        ? "/images/new-year/koza-gold.webp"
        : `/images/new-year/${spawn.ornamentId}.webp`;
      img.alt = "";
      img.draggable = false;
      el.appendChild(img);
      objectLayer.appendChild(el);
      active.set(spawn.index, { el, spawn });
    };

    const catchObject = (
      object: { el: HTMLDivElement; spawn: (typeof spawns)[number] },
      x: number,
    ) => {
      active.delete(object.spawn.index);
      const current = statsRef.current;
      const golden = object.spawn.golden;
      const caught = current.caught + 1;
      const goldenCaught = current.goldenCaught + (golden ? 1 : 0);
      const combo = current.combo + 1;
      const next: LiveStats = {
        ...current,
        caught,
        goldenCaught,
        combo,
        maxCombo: Math.max(current.maxCombo, combo),
      };
      next.score = catchGameScore(next.caught, next.goldenCaught);
      statsRef.current = next;
      setStats({ ...next });
      pulseBasket();
      effect("cg-score-pop", golden ? "+3" : "+1", x, height * 0.78, 850);
      tone(
        golden ? 880 : 620,
        golden ? 0.12 : 0.07,
        golden ? "triangle" : "sine",
      );
      if (golden) window.setTimeout(() => tone(1175, 0.1, "triangle"), 65);
      object.el.style.transition =
        "transform 250ms cubic-bezier(.2,.8,.3,1), opacity 240ms ease";
      object.el.style.transform = `translate3d(${basketX}px, ${height * 0.88}px, 0) translate(-50%, -50%) scale(.18)`;
      object.el.style.opacity = "0";
      window.setTimeout(() => object.el.remove(), 270);
    };

    const missObject = (
      object: { el: HTMLDivElement; spawn: (typeof spawns)[number] },
      x: number,
      rotation: number,
    ) => {
      active.delete(object.spawn.index);
      const current = statsRef.current;
      const next: LiveStats = {
        ...current,
        missed: current.missed + 1,
        combo: 0,
      };
      statsRef.current = next;
      setStats({ ...next });

      const floorY = height * 0.91;
      const direction = x < width / 2 ? -1 : 1;
      effect("cg-unbreakable", "не бьются!", x, floorY - 18, 1080);
      tone(210, 0.09, "triangle");
      const base = `translate3d(${x}px, ${floorY}px, 0) translate(-50%, -50%) rotate(${rotation}deg)`;
      const animation = object.el.animate(
        [
          { transform: base, opacity: 1 },
          {
            transform: `translate3d(${x + direction * 42}px, ${floorY - height * 0.065}px, 0) translate(-50%, -50%) rotate(${rotation + direction * 32}deg)`,
            opacity: 1,
            offset: 0.42,
          },
          {
            transform: `translate3d(${x + direction * 86}px, ${floorY + 12}px, 0) translate(-50%, -50%) rotate(${rotation + direction * 58}deg)`,
            opacity: 0,
          },
        ],
        {
          duration: 880,
          easing: "cubic-bezier(.18,.72,.28,1)",
          fill: "forwards",
        },
      );
      animation.finished.then(
        () => object.el.remove(),
        () => object.el.remove(),
      );
    };

    const finish = () => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      const elapsed = Math.round(elapsedMs);
      const final = { ...statsRef.current };
      setFinalStats(final);
      setStats(final);
      setPhase("finished");
      void submitResult({
        playerToken,
        roundId: round.roundId,
        score: final.score,
        caught: final.caught,
        goldenCaught: final.goldenCaught,
        missed: final.missed,
        maxCombo: final.maxCombo,
        durationMs: elapsed,
      });
    };

    const tick = (now: number) => {
      if (finished) return;
      const hiddenMs =
        pauseStartedAt === null ? pausedMs : pausedMs + now - pauseStartedAt;
      elapsedMs = Math.max(0, now - startedAt - hiddenMs);
      const elapsed = elapsedMs;
      const dt = Math.min(0.045, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const left = keys.has("arrowleft") || keys.has("a") || keys.has("ф");
      const right = keys.has("arrowright") || keys.has("d") || keys.has("в");
      if (left !== right) {
        basketX = clampBasket(basketX + (right ? 1 : -1) * width * 0.92 * dt);
        targetX = basketX;
      } else {
        basketX += (targetX - basketX) * Math.min(1, dt * 15);
      }
      basket.style.transform = `translate3d(${basketX}px, 0, 0) translateX(-50%)`;

      while (nextSpawn < spawns.length) {
        const spawn = spawns[nextSpawn];
        if (!spawn || spawn.atMs > elapsed) break;
        spawnObject(spawn);
        nextSpawn += 1;
      }

      const catchY = height * 0.79;
      const floorY = height * 0.91;
      const catchRadius = basket.offsetWidth * 0.46 + width * 0.012;

      for (const object of [...active.values()]) {
        const age = (elapsed - object.spawn.atMs) / 1000;
        if (age < 0) continue;
        const wobble = Math.sin(age * 3.2 + object.spawn.index) * 1.15;
        const xPct = Math.min(
          96,
          Math.max(
            4,
            object.spawn.xPct + object.spawn.driftPctPerSecond * age + wobble,
          ),
        );
        const objectHalf =
          ((object.el.offsetWidth * object.spawn.scale) / 2) * Math.SQRT2 + 2;
        const x = Math.min(
          width - objectHalf,
          Math.max(objectHalf, (xPct / 100) * width),
        );
        const y = ((-11 + object.spawn.speedPctPerSecond * age) / 100) * height;
        const rotation =
          object.spawn.spinDirection * age * 34 * object.spawn.scale;
        object.el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) rotate(${rotation}deg) scale(${object.spawn.scale})`;

        if (
          y >= catchY &&
          y <= floorY - height * 0.025 &&
          Math.abs(x - basketX) <= catchRadius
        ) {
          catchObject(object, x);
        } else if (y >= floorY) {
          missObject(object, x, rotation);
        }
      }

      const secondsLeft = Math.max(
        0,
        Math.ceil((round.durationMs - elapsed) / 1000),
      );
      if (secondsLeft !== lastTimeLeft) {
        lastTimeLeft = secondsLeft;
        setTimeLeft(secondsLeft);
      }

      if (elapsed >= round.durationMs) finish();
      else frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => {
      finished = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      scene.removeEventListener("pointerdown", updatePointer);
      scene.removeEventListener("pointermove", updatePointer);
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      document.removeEventListener("visibilitychange", visibilityChange);
      objectLayer.replaceChildren();
      effectLayer.replaceChildren();
    };
  }, [phase, round, playerToken, submitResult, tone]);

  const share = async () => {
    const final = finalStats;
    const text = `Я набрал(а) ${final.score} ${statPluralScore(final.score)} в игре «${CATCH_GAME_TITLE}». Попробуй поймать больше — фигурки не бьются!`;
    const url = window.location.href;
    reachGoal("catch_game_share", { score: final.score });
    if (navigator.share) {
      try {
        await navigator.share({ title: CATCH_GAME_TITLE, text, url });
        return;
      } catch {
        return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Буфер обмена недоступен — молча пропускаем
    }
  };

  const playing = phase === "playing" || phase === "countdown";
  const overlayVisible = phase !== "playing";

  return (
    <div className="cg-root relative overflow-hidden text-[#f3ede2]">
      <section
        ref={sceneRef}
        className={cn(
          "cg-scene relative flex min-h-[calc(100vh-60px)] w-full overflow-hidden",
          phase === "playing" && "cg-scene-playing",
        )}
        aria-label="Игровое поле: ловите падающие фигурки корзиной"
      >
        {/* Атмосфера: снег, ветви и шкатулка, из которой всё началось */}
        <div aria-hidden="true" className="absolute inset-0">
          {SNOWFLAKES.map((flake) => (
            <span
              key={`${flake.left}-${flake.size}-${flake.duration}`}
              className="cg-snowflake"
              style={{
                left: `${flake.left}%`,
                width: flake.size,
                height: flake.size,
                opacity: flake.opacity,
                animationDuration: `${flake.duration}s`,
                animationDelay: `${flake.delay}s`,
                ["--cg-drift" as string]: `${flake.drift}px`,
              }}
            />
          ))}
          <span className="cg-branch left-[-8vw]" />
          <span className="cg-branch right-[-8vw] rotate-2" />
          <span className="absolute inset-x-0 bottom-0 h-[24%] bg-[radial-gradient(ellipse_80%_100%_at_50%_100%,rgba(255,247,237,0.08),transparent_70%)]" />
        </div>

        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute left-1/2 top-15 z-1 w-20 -translate-x-1/2 rotate-[-4deg] transition-opacity duration-500 sm:w-24",
            phase === "playing" ? "opacity-58" : "opacity-78",
          )}
        >
          <Image
            src="/images/new-year/gift-box-open-cutout.webp"
            alt=""
            width={610}
            height={565}
            sizes="(min-width: 640px) 96px, 80px"
            priority
            className="h-auto w-full drop-shadow-[0_18px_34px_rgba(0,0,0,0.38)]"
          />
        </div>

        {/* HUD */}
        <div className="pointer-events-none absolute inset-x-0 top-3 z-30 flex items-start justify-between gap-2 px-3 sm:px-6">
          <div className="max-w-32 truncate rounded-full border border-white/12 bg-black/52 px-3.5 py-2 text-sm backdrop-blur-md sm:max-w-44">
            {player ? player.nickname : "Гость"}
          </div>
          <div className="flex items-center gap-2">
            <div className="rounded-full border border-white/12 bg-black/52 px-3.5 py-2 text-center backdrop-blur-md">
              <span className="block text-[10px] uppercase tracking-[0.16em] text-[#f3ede2]/58">
                время
              </span>
              <span className="font-serif text-xl leading-none">
                {timeLeft}
              </span>
            </div>
            <div className="rounded-full border border-[#ffd98a]/24 bg-black/52 px-3.5 py-2 text-center backdrop-blur-md">
              <span className="block text-[10px] uppercase tracking-[0.16em] text-[#f3ede2]/58">
                очки
              </span>
              <span className="font-serif text-xl leading-none text-[#ffd98a]">
                {stats.score}
              </span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setMuted((value) => !value)}
              className="pointer-events-auto size-11 rounded-full border border-white/12 bg-black/52 text-[#f3ede2] hover:bg-black/45 hover:text-white"
              aria-label={muted ? "Включить звук" : "Выключить звук"}
            >
              {muted ? (
                <VolumeXIcon className="size-4" aria-hidden="true" />
              ) : (
                <Volume2Icon className="size-4" aria-hidden="true" />
              )}
            </Button>
          </div>
        </div>

        <div ref={objectLayerRef} className="cg-object-layer z-10" />
        <div ref={effectLayerRef} className="cg-effect-layer z-20" />
        {playing && (
          <div ref={basketRef} className="cg-basket" aria-hidden="true" />
        )}

        {playing && (
          <p className="cg-control-hint pointer-events-none absolute bottom-24 left-1/2 z-30 -translate-x-1/2 rounded-full bg-black/24 px-3 py-1 text-[11px] whitespace-nowrap text-[#f3ede2]/58 backdrop-blur-sm">
            Ведите корзину пальцем или мышью
          </p>
        )}

        {/* Оверлеи состояний */}
        {overlayVisible && (
          <div className="cg-overlay-scroll absolute inset-0 z-40 flex items-start justify-center overflow-y-auto bg-[#13090d]/38 p-4 backdrop-blur-[2px] lg:items-center">
            {phase === "loading" && (
              <div className="flex items-center gap-3 rounded-full border border-white/12 bg-black/35 px-5 py-3 text-[#f3ede2]/82">
                <Loader2Icon
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
                Открываем шкатулку…
              </div>
            )}

            {phase === "register" && (
              <div className="grid w-[min(94vw,880px)] gap-4 lg:grid-cols-[1fr_330px]">
                <form
                  onSubmit={register}
                  className="rounded-4xl border border-[#f3ede2]/14 bg-[#211116]/88 p-5 shadow-[0_30px_90px_-34px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:p-8"
                >
                  <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#ffd98a]/78">
                    Турнирная ловилка Stariva
                  </p>
                  <h1 className="mt-2 font-serif text-4xl leading-[0.98] text-[#fff7ed] sm:text-5xl">
                    Поймай, <br />
                    они не бьются!
                  </h1>
                  <p className="mt-4 max-w-md text-base leading-relaxed text-[#f3ede2]/74">
                    Фигурки сыплются из новогодней шкатулки. Ловите их корзиной,
                    набирайте очки и поднимайтесь в турнирной таблице. Для игры
                    нужен только ник — без почты и регистрации.
                  </p>
                  <div className="mt-6">
                    <label
                      htmlFor="catch-game-nickname"
                      className="text-sm font-medium text-[#fff7ed]"
                    >
                      Ваш ник в таблице
                    </label>
                    <Input
                      id="catch-game-nickname"
                      value={nickname}
                      onChange={(event) => setNickname(event.target.value)}
                      maxLength={16}
                      autoComplete="off"
                      placeholder="Например, Маша"
                      className="mt-2 h-13 rounded-2xl border-[#f3ede2]/18 bg-[#fff7ed]/10 px-4 text-lg text-[#fff7ed] placeholder:text-[#f3ede2]/34 focus-visible:border-[#ffd98a]/60 focus-visible:ring-[#ffd98a]/20 sm:h-14"
                    />
                    <p className="mt-2 text-xs leading-relaxed text-[#f3ede2]/52">
                      Ник увидят другие игроки. Пожалуйста, без фамилии,
                      телефона и недобрых слов.
                    </p>
                  </div>
                  {formError && (
                    <p className="mt-4 rounded-2xl border border-red-300/25 bg-red-950/45 px-4 py-3 text-sm text-red-100">
                      {formError}
                    </p>
                  )}
                  <Button
                    type="submit"
                    disabled={busy || nickname.trim().length < 2}
                    className="mt-5 h-13 w-full rounded-2xl bg-[#a52127] text-lg text-white hover:bg-[#7f2d26] sm:mt-6 sm:h-14"
                  >
                    {busy ? (
                      <Loader2Icon
                        className="size-5 animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <PlayIcon className="size-5" aria-hidden="true" />
                    )}
                    Войти в турнир
                  </Button>
                  <div className="mt-6">
                    <RulesList />
                  </div>
                </form>
                <TournamentTable
                  board={board}
                  currentPlayerId={player?.playerId}
                />
              </div>
            )}

            {(phase === "ready" || phase === "starting") && player && (
              <div className="grid w-[min(94vw,900px)] gap-4 lg:grid-cols-[1fr_330px]">
                <div className="rounded-4xl border border-[#f3ede2]/14 bg-[#211116]/88 p-6 text-center shadow-[0_30px_90px_-34px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:p-8">
                  <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#ffd98a]/78">
                    Игрок турнира
                  </p>
                  <h2 className="mt-2 font-serif text-4xl text-[#fff7ed] sm:text-5xl">
                    {player.nickname}, ловим?
                  </h2>
                  <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-[#f3ede2]/72">
                    {player.roundsPlayed > 0 ? (
                      <>
                        Ваш лучший результат — {player.bestScore}{" "}
                        {statPluralScore(player.bestScore)}. Золотая коза уже
                        ждёт где-то в шкатулке.
                      </>
                    ) : (
                      "Это ваш первый раунд. Золотая коза уже ждёт где-то в шкатулке."
                    )}
                  </p>
                  {formError && (
                    <p className="mx-auto mt-4 max-w-md rounded-2xl border border-red-300/25 bg-red-950/45 px-4 py-3 text-sm text-red-100">
                      {formError}
                    </p>
                  )}
                  <Button
                    type="button"
                    onClick={startRound}
                    disabled={busy || phase === "starting"}
                    className="mt-7 h-16 rounded-2xl bg-[#a52127] px-9 text-xl text-white hover:bg-[#7f2d26]"
                  >
                    {phase === "starting" ? (
                      <Loader2Icon
                        className="size-5 animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <PlayIcon className="size-5" aria-hidden="true" />
                    )}
                    Начать раунд
                  </Button>
                  <button
                    type="button"
                    onClick={switchPlayer}
                    className="mt-3 min-h-11 rounded-xl px-3 text-sm text-[#f3ede2]/58 underline decoration-[#f3ede2]/25 underline-offset-4 transition-colors hover:text-[#fff7ed]"
                  >
                    Не {player.nickname}? Сменить ник
                  </button>
                  <div className="mx-auto mt-5 max-w-md">
                    <RulesList />
                  </div>
                </div>
                <TournamentTable
                  board={board}
                  currentPlayerId={player.playerId}
                />
              </div>
            )}

            {phase === "countdown" && (
              <div className="text-center" aria-live="polite">
                <div
                  key={countdown}
                  className="cg-countdown font-serif text-[110px] leading-none text-[#fff7ed] drop-shadow-[0_10px_28px_rgba(0,0,0,0.55)] sm:text-[150px]"
                >
                  {countdown}
                </div>
                <p className="mt-2 text-lg text-[#f3ede2]/78">
                  Приготовьте корзину…
                </p>
              </div>
            )}

            {phase === "finished" && player && (
              <div className="grid w-[min(94vw,960px)] gap-4 lg:grid-cols-[1fr_350px]">
                <div className="rounded-4xl border border-[#f3ede2]/14 bg-[#211116]/92 p-6 text-center shadow-[0_30px_90px_-34px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:p-8">
                  <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#ffd98a]/78">
                    Раунд завершён
                  </p>
                  <div className="mt-2 font-serif text-[76px] leading-none text-[#fff7ed] sm:text-[96px]">
                    {finalStats.score}
                  </div>
                  <p className="text-lg text-[#f3ede2]/75">
                    {statPluralScore(finalStats.score)}
                    {result?.newBest && (
                      <span className="ml-2 rounded-full bg-[#ffd98a] px-3 py-1 text-sm font-medium text-[#3d1517]">
                        новый рекорд!
                      </span>
                    )}
                  </p>

                  <div className="mx-auto mt-6 grid max-w-xl grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {[
                      [String(finalStats.caught), "поймано"],
                      [
                        String(finalStats.goldenCaught),
                        pluralGoldenGoats(finalStats.goldenCaught),
                      ],
                      [String(finalStats.missed), "отскочило"],
                      [String(finalStats.maxCombo), "серия"],
                    ].map(([value, label]) => (
                      <div
                        key={label}
                        className="rounded-2xl border border-white/9 bg-white/5.5 px-3 py-3"
                      >
                        <div className="font-serif text-2xl text-[#fff7ed]">
                          {value}
                        </div>
                        <div className="mt-0.5 text-[11px] uppercase tracking-[0.12em] text-[#f3ede2]/52">
                          {label}
                        </div>
                      </div>
                    ))}
                  </div>

                  {saveError ? (
                    <div className="mx-auto mt-5 max-w-lg rounded-2xl border border-red-300/25 bg-red-950/45 px-4 py-3 text-sm text-red-100">
                      <p>{saveError}</p>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          const pending = pendingResultRef.current;
                          if (pending) void submitResult(pending);
                        }}
                        className="mt-3 rounded-xl border-red-100/25 bg-transparent text-red-50 hover:bg-red-100/10"
                      >
                        Повторить сохранение
                      </Button>
                    </div>
                  ) : result ? (
                    <p className="mt-5 text-[#f3ede2]/78" aria-live="polite">
                      Ваше место в турнире:{" "}
                      <span className="font-serif text-2xl text-[#ffd98a]">
                        №{result.rank}
                      </span>
                    </p>
                  ) : (
                    <p className="mt-5 flex items-center justify-center gap-2 text-[#f3ede2]/66">
                      <Loader2Icon
                        className="size-4 animate-spin"
                        aria-hidden="true"
                      />
                      Сохраняем результат…
                    </p>
                  )}

                  <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
                    <Button
                      type="button"
                      onClick={startRound}
                      disabled={busy}
                      className="h-13 rounded-2xl bg-[#a52127] px-6 text-white hover:bg-[#7f2d26]"
                    >
                      <RotateCcwIcon className="size-4" aria-hidden="true" />
                      Играть ещё
                    </Button>
                    <Button
                      asChild
                      variant="outline"
                      className="h-13 rounded-2xl border-[#ffd98a]/36 bg-[#ffd98a]/8 px-6 text-[#ffe0a3] hover:bg-[#ffd98a]/16 hover:text-[#fff0cf]"
                    >
                      <TrackedLink
                        href={`${NEW_YEAR_PATH}#configurator`}
                        goal="catch_game_collection"
                        beforeLeave
                      >
                        <SparklesIcon className="size-4" aria-hidden="true" />
                        Собрать набор фигурок
                      </TrackedLink>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={share}
                      className="h-13 rounded-2xl px-6 text-[#f3ede2]/78 hover:bg-white/8 hover:text-white"
                    >
                      {copied ? (
                        <CheckIcon className="size-4" aria-hidden="true" />
                      ) : (
                        <Share2Icon className="size-4" aria-hidden="true" />
                      )}
                      {copied ? "Скопировано" : "Поделиться"}
                    </Button>
                  </div>
                  <button
                    type="button"
                    onClick={switchPlayer}
                    className="mt-2 min-h-11 rounded-xl px-3 text-sm text-[#f3ede2]/58 underline decoration-[#f3ede2]/25 underline-offset-4 transition-colors hover:text-[#fff7ed]"
                  >
                    Другой игрок? Сменить ник
                  </button>
                </div>
                <TournamentTable
                  board={board}
                  currentPlayerId={player.playerId}
                  compact
                />
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
