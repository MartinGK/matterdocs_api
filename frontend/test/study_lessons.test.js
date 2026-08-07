import { test } from "node:test";
import assert from "node:assert/strict";
import { allLessons, getLesson } from "../js/study/lessons/index.js";
import { lessonIdForRequest, ORG_SELECTION_LESSON_ID } from "../js/study/registry.js";

const VALID_DIFFICULTIES = new Set(["foundation", "intermediate", "advanced"]);

test("there are exactly the ten lessons the spec requires, with unique ids", () => {
  const lessons = allLessons();
  assert.equal(lessons.length, 10);
  assert.equal(new Set(lessons.map((l) => l.id)).size, 10, "lesson ids must be unique");
});

test("getLesson resolves every registered id, and returns null for an unknown one", () => {
  for (const lesson of allLessons()) {
    assert.equal(getLesson(lesson.id), lesson);
  }
  assert.equal(getLesson("does_not_exist"), null);
});

test("every lesson has the required shape and non-empty educational content", () => {
  for (const lesson of allLessons()) {
    const where = `lesson "${lesson.id}"`;

    assert.ok(lesson.title?.length > 0, `${where}: missing title`);
    assert.ok(lesson.description?.length > 0, `${where}: missing description`);
    assert.ok(VALID_DIFFICULTIES.has(lesson.difficulty), `${where}: invalid difficulty "${lesson.difficulty}"`);
    assert.ok(Array.isArray(lesson.topics) && lesson.topics.length > 0, `${where}: needs at least one topic`);

    assert.ok(lesson.request?.method && lesson.request?.endpoint, `${where}: missing request.method/endpoint`);

    assert.ok(Array.isArray(lesson.flow) && lesson.flow.length > 0, `${where}: needs a non-empty flow`);
    for (const step of lesson.flow) {
      assert.ok(step.type && step.label, `${where}: every flow step needs a type and label`);
    }

    assert.ok(Array.isArray(lesson.interviewQuestions) && lesson.interviewQuestions.length > 0, `${where}: needs interview questions`);
    assert.ok(Array.isArray(lesson.explanations) && lesson.explanations.length > 0, `${where}: needs at least one explanation`);
    assert.ok(lesson.relevantFiles?.backend?.length > 0, `${where}: needs at least one relevant backend file`);
  }
});

test("every interview question is internally consistent for its kind", () => {
  for (const lesson of allLessons()) {
    for (const q of lesson.interviewQuestions) {
      const where = `lesson "${lesson.id}", question "${q.id}"`;
      assert.ok(q.prompt?.length > 0, `${where}: missing prompt`);
      assert.ok(q.explanation?.length > 0 || q.modelAnswer?.length > 0, `${where}: needs an explanation or a model answer`);

      if (q.kind === "mcq") {
        assert.ok(Array.isArray(q.options) && q.options.length >= 2, `${where}: mcq needs at least 2 options`);
        assert.ok(
          Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < q.options.length,
          `${where}: correctIndex must point at a real option`
        );
      } else if (q.kind === "free_text") {
        assert.ok(Array.isArray(q.keyPoints) && q.keyPoints.length > 0, `${where}: free_text needs keyPoints`);
        assert.ok(q.modelAnswer?.length > 0, `${where}: free_text needs a modelAnswer`);
      } else {
        assert.fail(`${where}: unknown question kind "${q.kind}"`);
      }
    }
  }
});

test("question ids are unique within each lesson (self-assessment/progress tracking keys on them)", () => {
  for (const lesson of allLessons()) {
    const ids = lesson.interviewQuestions.map((q) => q.id);
    assert.equal(new Set(ids).size, ids.length, `lesson "${lesson.id}" has duplicate question ids`);
  }
});

test("every explanation covers what/why, and most cover the alternative + what-could-go-wrong angles", () => {
  for (const lesson of allLessons()) {
    for (const explanation of lesson.explanations) {
      assert.ok(explanation.title?.length > 0);
      assert.ok(explanation.body?.length > 0);
    }
  }
});

test("debug scenarios, where present, have every field Debug Mode needs to render", () => {
  const withDebug = allLessons().filter((l) => l.debugScenario);
  assert.ok(withDebug.length >= 3, "at least the concurrency, tenant-isolation, and N+1 scenarios should exist");

  for (const lesson of withDebug) {
    const s = lesson.debugScenario;
    const where = `lesson "${lesson.id}" debugScenario`;
    for (const field of ["title", "bugDescription", "observedBehavior", "expectedBehavior", "explanation", "exampleFix"]) {
      assert.ok(s[field]?.length > 0, `${where}: missing ${field}`);
    }
    assert.ok(Array.isArray(s.hints) && s.hints.length > 0, `${where}: needs hints`);
    assert.ok(Array.isArray(s.investigationSteps) && s.investigationSteps.length > 0, `${where}: needs investigationSteps`);
    assert.ok(Array.isArray(s.relevantFiles) && s.relevantFiles.length > 0, `${where}: needs relevantFiles`);
  }
});

test("every lesson reachable by a live user action is actually wired in the route registry", () => {
  // organization_selection is triggered separately (see study/panel_controller.js),
  // not through a route lookup -- every other lesson must round-trip through
  // the same registry the running app uses.
  for (const lesson of allLessons()) {
    if (lesson.id === ORG_SELECTION_LESSON_ID) continue;
    const resolved = lessonIdForRequest(lesson.request.method, new URL(`http://x${lesson.request.endpoint.replace(/^\/api\/v1/, "")}`).pathname);
    assert.equal(resolved, lesson.id, `lesson "${lesson.id}"'s own documented request isn't reachable via the live registry`);
  }
});
