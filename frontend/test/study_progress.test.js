import { test } from "node:test";
import assert from "node:assert/strict";
import { createFakeStorage } from "./support/fake_storage.js";

// See study_state.test.js's comment on why the localStorage global must
// exist before this dynamic import: study/progress.js's exported
// `progressStore` singleton is constructed at module-load time.
globalThis.localStorage = createFakeStorage();
const { createProgressStore } = await import("../js/study/progress.js");

function freshStore() {
  return createProgressStore(createFakeStorage());
}

test("starts empty", () => {
  const store = freshStore();
  const summary = store.summary(10);

  assert.equal(summary.lessonsCompleted, 0);
  assert.equal(summary.questionsAnswered, 0);
  assert.equal(summary.correctAnswers, 0);
  assert.equal(summary.challengesCompleted, 0);
  assert.deepEqual(summary.topicsNeedingReview, []);
});

test("markLessonCompleted is idempotent and updates lastStudiedLessonId", () => {
  const store = freshStore();
  store.markLessonCompleted("create_matter");
  store.markLessonCompleted("create_matter");

  const progress = store.get();
  assert.deepEqual(progress.completedLessons, ["create_matter"]);
  assert.equal(progress.lastStudiedLessonId, "create_matter");
});

test("markChallengeCompleted is idempotent and independent of lesson completion", () => {
  const store = freshStore();
  store.markChallengeCompleted("create_document_version");
  store.markChallengeCompleted("create_document_version");

  assert.deepEqual(store.get().challengesCompleted, ["create_document_version"]);
  assert.equal(store.summary(10).lessonsCompleted, 0);
});

test("recordAnswer tracks per-topic correct/incorrect counts", () => {
  const store = freshStore();
  store.recordAnswer({
    lessonId: "create_document_version",
    questionId: "version-q1",
    kind: "mcq",
    correct: true,
    selfAssessment: null,
    topics: ["pessimistic-locking"],
  });
  store.recordAnswer({
    lessonId: "create_document_version",
    questionId: "version-q2",
    kind: "mcq",
    correct: false,
    selfAssessment: null,
    topics: ["pessimistic-locking"],
  });

  const progress = store.get();
  assert.equal(progress.topicStats["pessimistic-locking"].correct, 1);
  assert.equal(progress.topicStats["pessimistic-locking"].incorrect, 1);
});

test("a self-assessment of 'guessed' or 'review' counts toward needing review even when the answer was objectively correct", () => {
  const store = freshStore();
  store.recordAnswer({
    lessonId: "login",
    questionId: "login-q1",
    kind: "mcq",
    correct: true,
    selfAssessment: "guessed",
    topics: ["bcrypt"],
  });

  assert.deepEqual(store.topicsNeedingReview(), ["bcrypt"]);
});

test("topicsNeedingReview surfaces topics where incorrect/uncertain answers are at least as common as confident-correct ones", () => {
  const store = freshStore();
  store.recordAnswer({ lessonId: "l", questionId: "q1", kind: "mcq", correct: true, topics: ["jwt"] });
  store.recordAnswer({ lessonId: "l", questionId: "q2", kind: "mcq", correct: true, topics: ["jwt"] });
  store.recordAnswer({ lessonId: "l", questionId: "q3", kind: "mcq", correct: false, topics: ["jwt"] });

  // 2 confident-correct vs 1 incorrect -- not (yet) a review topic.
  assert.deepEqual(store.topicsNeedingReview(), []);

  store.recordAnswer({ lessonId: "l", questionId: "q4", kind: "mcq", correct: false, topics: ["jwt"] });
  // Now 2 confident-correct vs 2 incorrect -- ties count as needing review.
  assert.deepEqual(store.topicsNeedingReview(), ["jwt"]);
});

test("summary reflects a mix of activity across lessons, questions, and challenges", () => {
  const store = freshStore();
  store.markLessonCompleted("login");
  store.markLessonCompleted("create_matter");
  store.markChallengeCompleted("login");
  store.recordAnswer({ lessonId: "login", questionId: "q1", kind: "mcq", correct: true, topics: [] });
  store.recordAnswer({ lessonId: "login", questionId: "q2", kind: "free_text", correct: null, topics: [] });

  const summary = store.summary(10);
  assert.equal(summary.lessonsCompleted, 2);
  assert.equal(summary.totalLessons, 10);
  assert.equal(summary.questionsAnswered, 2);
  assert.equal(summary.correctAnswers, 1);
  assert.equal(summary.challengesCompleted, 1);
  assert.equal(summary.lastStudiedLessonId, "login");
});

test("reset clears everything back to empty", () => {
  const store = freshStore();
  store.markLessonCompleted("login");
  store.reset();

  assert.deepEqual(store.get().completedLessons, []);
  assert.equal(store.summary(10).lessonsCompleted, 0);
});

test("two independently-created stores over separate fake storages don't see each other's data", () => {
  const storeA = freshStore();
  const storeB = freshStore();

  storeA.markLessonCompleted("login");

  assert.deepEqual(storeA.get().completedLessons, ["login"]);
  assert.deepEqual(storeB.get().completedLessons, []);
});
