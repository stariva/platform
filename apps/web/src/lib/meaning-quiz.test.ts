import { test } from "bun:test";
import assert from "node:assert/strict";
import {
  buildMeaningQuiz,
  MEANING_QUIZ_IDS,
  MEANING_QUIZ_OPTIONS,
  MEANING_QUIZ_SIZE,
  meaningQuizFaq,
  meaningQuizOrnaments,
} from "./meaning-quiz";
import { ornamentSlug, parseOrnamentsParam } from "./new-year";

test("викторина использует ровно 16 уникальных образов красной коллекции", () => {
  assert.equal(MEANING_QUIZ_IDS.length, MEANING_QUIZ_SIZE);
  assert.equal(new Set(MEANING_QUIZ_IDS).size, MEANING_QUIZ_SIZE);
  assert.equal(meaningQuizOrnaments.length, MEANING_QUIZ_SIZE);
  assert.equal(
    meaningQuizOrnaments.some((item) => item.id === "ded-moroz"),
    false,
  );
});

test("каждый образ встречается в вопросах один раз, направления поровну", () => {
  const questions = buildMeaningQuiz(42);
  assert.equal(questions.length, MEANING_QUIZ_SIZE);
  assert.equal(
    new Set(questions.map((item) => item.targetId)).size,
    MEANING_QUIZ_SIZE,
  );
  assert.equal(questions.filter((item) => item.mode === "meaning").length, 8);
  assert.equal(questions.filter((item) => item.mode === "image").length, 8);
});

test("в каждом вопросе четыре уникальных варианта, включая правильный", () => {
  for (const question of buildMeaningQuiz(7)) {
    assert.equal(question.optionIds.length, MEANING_QUIZ_OPTIONS);
    assert.equal(new Set(question.optionIds).size, MEANING_QUIZ_OPTIONS);
    assert.equal(question.optionIds.includes(question.targetId), true);
  }
});

test("FAQ даёт отдельный SEO-блок для каждого из 16 образов", () => {
  const faq = meaningQuizFaq();
  assert.equal(faq.length, MEANING_QUIZ_SIZE);
  const bublik = faq.find(
    (item) => item.question === "Что символизирует баранка?",
  );
  assert.ok(bublik);
  assert.match(bublik.answer, /круга жизни, изобилия и гостеприимства/);
});

test("семёрка результата даёт валидные slug'и для конфигуратора", () => {
  const slugs = MEANING_QUIZ_IDS.slice(0, 7).map((id) => ornamentSlug(id));
  assert.deepEqual(parseOrnamentsParam(slugs.join(",")), slugs);
});
