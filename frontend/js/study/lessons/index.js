// The lesson content registry. Each lessons/*.js file exports one `lesson`
// object shaped roughly like:
//
//   {
//     id, title, description, actionType,
//     difficulty: "foundation" | "intermediate" | "advanced",
//     topics: string[],
//     request: { method, endpoint, parameters?, headers? },
//     flow: { type, label, file? }[],          // default flow shown when no live backend study_trace is available
//     concurrencyVisual?: { withoutLocking, withLocking },  // Lesson 7 only
//     predictionQuestion?: { id, prompt, keyPoints, modelAnswer },
//     interviewQuestions: { id, kind: "mcq"|"free_text", prompt, topics,
//                            options?, correctIndex?,          // mcq
//                            keyPoints?, modelAnswer?,          // free_text
//                            explanation }[],
//     explanations: { title, body, alternative, whatCouldGoWrong }[],
//     failureScenarios?: { title, trigger, httpStatus, code, explanation }[],
//     challenge?: { title, instructions, relevantFiles },
//     relevantFiles: { frontend?: string[], backend?: string[] },
//     debugScenario?: { title, bugDescription, observedBehavior, expectedBehavior,
//                        relevantFiles, hints, investigationSteps, explanation, exampleFix },
//   }
//
// This file is the single place UI code should import lessons from -- never
// import an individual lessons/*.js file directly from a component, so the
// registry stays the one source of truth for "which lessons exist."
import { lesson as login } from "./login.js";
import { lesson as organizationSelection } from "./organization_selection.js";
import { lesson as createClient } from "./create_client.js";
import { lesson as createMatter } from "./create_matter.js";
import { lesson as addMatterMember } from "./add_matter_member.js";
import { lesson as uploadDocument } from "./upload_document.js";
import { lesson as createDocumentVersion } from "./create_document_version.js";
import { lesson as searchDocuments } from "./search_documents.js";
import { lesson as downloadDocument } from "./download_document.js";
import { lesson as checkoutCheckin } from "./checkout_checkin.js";

export const LESSONS = [
  login,
  organizationSelection,
  createClient,
  createMatter,
  addMatterMember,
  uploadDocument,
  createDocumentVersion,
  searchDocuments,
  downloadDocument,
  checkoutCheckin,
];

const BY_ID = new Map(LESSONS.map((lesson) => [lesson.id, lesson]));

export function getLesson(id) {
  return BY_ID.get(id) ?? null;
}

export function allLessons() {
  return LESSONS;
}
