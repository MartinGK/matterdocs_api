// Client-side learning progress. No backend table for this on purpose (see
// README "Study Mode" section) -- it's per-browser study bookkeeping, not
// application data, so it belongs in localStorage the same way session and
// Study Mode's own on/off state do.
//
// `storage` is an injectable dependency (defaults to `localStorage`) so
// this module is unit testable in plain Node without a browser/DOM --
// see frontend/test/study_progress.test.js, which injects a small
// in-memory fake.
const STORAGE_KEY = "matterdocs.study_progress";

function emptyProgress() {
  return {
    completedLessons: [],
    challengesCompleted: [],
    answers: [], // { lessonId, questionId, kind: "mcq"|"free_text", correct, selfAssessment, answeredAt }
    topicStats: {}, // { [topic]: { correct: n, incorrect: n } }
    lastStudiedLessonId: null,
  };
}

export function createProgressStore(storage = globalThis.localStorage) {
  function load() {
    try {
      const raw = storage?.getItem(STORAGE_KEY);
      if (!raw) return emptyProgress();
      return { ...emptyProgress(), ...JSON.parse(raw) };
    } catch {
      return emptyProgress();
    }
  }

  function save(progress) {
    try {
      storage?.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Best-effort; a full quota shouldn't break studying.
    }
    return progress;
  }

  return {
    get: load,

    markLessonCompleted(lessonId) {
      const progress = load();
      if (!progress.completedLessons.includes(lessonId)) {
        progress.completedLessons.push(lessonId);
      }
      progress.lastStudiedLessonId = lessonId;
      return save(progress);
    },

    markChallengeCompleted(lessonId) {
      const progress = load();
      if (!progress.challengesCompleted.includes(lessonId)) {
        progress.challengesCompleted.push(lessonId);
      }
      return save(progress);
    },

    recordAnswer({ lessonId, questionId, kind, correct, selfAssessment, topics = [] }) {
      const progress = load();
      progress.answers.push({
        lessonId,
        questionId,
        kind,
        correct: correct ?? null,
        selfAssessment: selfAssessment ?? null,
        answeredAt: new Date().toISOString(),
      });
      progress.lastStudiedLessonId = lessonId;

      for (const topic of topics) {
        const stats = progress.topicStats[topic] ?? { correct: 0, incorrect: 0 };
        // "I guessed" and "needs review" count toward the same
        // needs-review bucket as an outright wrong answer -- self-reported
        // uncertainty is exactly the signal a review dashboard should
        // surface, not just objectively-wrong MCQ answers.
        const countsAsCorrect = correct === true && selfAssessment !== "guessed" && selfAssessment !== "review";
        if (countsAsCorrect) stats.correct += 1;
        else stats.incorrect += 1;
        progress.topicStats[topic] = stats;
      }

      return save(progress);
    },

    // Topics where incorrect/uncertain answers outnumber confident-correct
    // ones -- used by the LearningProgress dashboard's "needs review" list.
    topicsNeedingReview() {
      const progress = load();
      return Object.entries(progress.topicStats)
        .filter(([, stats]) => stats.incorrect > 0 && stats.incorrect >= stats.correct)
        .map(([topic]) => topic);
    },

    summary(totalLessonCount) {
      const progress = load();
      const answered = progress.answers.length;
      const correct = progress.answers.filter((a) => a.correct === true).length;
      return {
        lessonsCompleted: progress.completedLessons.length,
        totalLessons: totalLessonCount,
        questionsAnswered: answered,
        correctAnswers: correct,
        challengesCompleted: progress.challengesCompleted.length,
        topicsNeedingReview: this.topicsNeedingReview(),
        lastStudiedLessonId: progress.lastStudiedLessonId,
      };
    },

    reset() {
      return save(emptyProgress());
    },
  };
}

// The app's single shared instance, backed by the real localStorage.
export const progressStore = createProgressStore();
