import { escapeHtml } from "../../format.js";

export function renderTopicBadge(topic) {
  return `<span class="topic-badge">${escapeHtml(topic.replaceAll("-", " "))}</span>`;
}

export function renderTopicBadges(topics = []) {
  if (!topics.length) return "";
  return `<div class="topic-badges">${topics.map(renderTopicBadge).join("")}</div>`;
}
