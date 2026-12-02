import { type Ornament, ornaments } from "./new-year";

export const MEANING_QUIZ_PATH = "/ugaday-smysl";
export const MEANING_QUIZ_SIZE = 16;
export const MEANING_QUIZ_OPTIONS = 4;

export const MEANING_QUIZ_IDS = [
  "shar",
  "matryoshka",
  "loshadka",
  "house",
  "samovar",
  "window",
  "balalaika",
  "petukh",
  "bublik",
  "koza",
  "kozlik",
  "kokoshnik",
  "snowflake",
  "bell",
  "star",
  "varezhka",
] as const satisfies readonly Ornament["id"][];

export type MeaningQuizOrnamentId = (typeof MEANING_QUIZ_IDS)[number];
export type MeaningQuizMode = "meaning" | "image";

export interface MeaningQuizQuestion {
  targetId: MeaningQuizOrnamentId;
  mode: MeaningQuizMode;
  optionIds: MeaningQuizOrnamentId[];
}

const quizOrnamentEntries = MEANING_QUIZ_IDS.map((id) => {
  const ornament = ornaments.find((item) => item.id === id);
  if (!ornament) throw new Error(`Unknown quiz ornament: ${id}`);
  return [id, ornament] as const;
});
const quizOrnamentsById = new Map(quizOrnamentEntries);

export function meaningQuizOrnament(id: MeaningQuizOrnamentId): Ornament {
  const ornament = quizOrnamentsById.get(id);
  if (!ornament) throw new Error(`Unknown quiz ornament: ${id}`);
  return ornament;
}

export const meaningQuizOrnaments = MEANING_QUIZ_IDS.map((id) =>
  meaningQuizOrnament(id),
);

export function lowerFirst(value: string): string {
  return `${value.charAt(0).toLocaleLowerCase("ru-RU")}${value.slice(1)}`;
}

export function withoutFinalPunctuation(value: string): string {
  return value.replace(/[.!?…]+$/u, "");
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  return items
    .map((item) => ({ item, rank: random() }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ item }) => item);
}

export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildMeaningQuiz(seed: number): MeaningQuizQuestion[] {
  const random = seededRandom(seed);
  const targetOrder = shuffled(MEANING_QUIZ_IDS, random);
  const modes = shuffled(
    [
      "meaning",
      "meaning",
      "meaning",
      "meaning",
      "meaning",
      "meaning",
      "meaning",
      "meaning",
      "image",
      "image",
      "image",
      "image",
      "image",
      "image",
      "image",
      "image",
    ] as const,
    random,
  );

  return targetOrder.map((targetId, index) => {
    const distractors = shuffled(
      MEANING_QUIZ_IDS.filter((id) => id !== targetId),
      random,
    ).slice(0, MEANING_QUIZ_OPTIONS - 1);
    return {
      targetId,
      mode: modes[index] ?? "meaning",
      optionIds: shuffled([targetId, ...distractors], random),
    };
  });
}

export function meaningQuizFaq() {
  return meaningQuizOrnaments.map((ornament) => ({
    question: `Что символизирует ${lowerFirst(ornament.name)}?`,
    answer: `${ornament.name} — ${lowerFirst(ornament.meaning)} ${ornament.detail}`,
  }));
}

export function meaningQuizResultText(score: number): string {
  if (score === MEANING_QUIZ_SIZE) {
    return "Безупречный результат: ты знаешь коллекцию как её автор. Можно смело собирать семёрку не только по красоте, но и по смыслу.";
  }
  if (score >= 12) {
    return "Очень уверенно: народные образы уже почти не хранят от тебя тайн. Пара неразгаданных смыслов — повод сыграть ещё раз.";
  }
  if (score >= 8) {
    return "Хороший результат: половина коллекции уже знакома. Остальные образы легко запомнить по ассоциациям — они повторяются в вопросах.";
  }
  if (score >= 1) {
    return "Начало положено: несколько смыслов уже твои. В коллекции каждый образ говорит о доме, дороге, заботе или добрых вестях — попробуй пройти ещё раз.";
  }
  return "Пока коллекция хранит свои тайны. Зато после одного раунда смыслы запоминаются быстро: начни с баранки, петуха и варежки.";
}

export function meaningQuizShareText(score: number): string {
  return `Мой результат в викторине «Угадай смысл» — ${score} из ${MEANING_QUIZ_SIZE}. Сможешь угадать больше народных образов?`;
}
