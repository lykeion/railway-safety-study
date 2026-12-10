const EXAM_SESSION_KEY = globalThis.RailnoteExamContext?.localKey?.("railnote-exams-v1") || "railnote-exams-v1";
function wrongRetryItems(items, answers) {
  return items.filter((q) => eligible(q) && !record(q).reviewExcluded && !isCorrectAnswer(q, answers.get(q.id)));
}
function examQuotas(kind) {
  const subjectCount = globalThis.RailnoteExamContext?.subjects?.length || 4, configured = globalThis.RailnoteExamContext?.[kind === "mini" ? "miniQuotas" : "fullQuotas"];
  return Array.isArray(configured) && configured.length === subjectCount && configured.every((n) => Number.isInteger(n) && n > 0) ? configured : Array.from({ length: subjectCount }, (_, index) => kind === "mini" ? 5 : index === 0 ? 50 : 25);
}
function examQuestionCount(kind) {
  return examQuotas(kind).reduce((total, count) => total + count, 0);
}
const LEARNING_SESSION_KEY = "railnote-learning-rounds-v1:";
let activePracticeKey = null, activePracticeOwner = null, practiceGeneration = null, practiceDrafts = /* @__PURE__ */ new Map();
const questionFingerprints = /* @__PURE__ */ new WeakMap();
function learningOwner() {
  return globalThis.RailnoteCloud?.reviewScope || globalThis.RailnoteExamContext?.localScope || "local";
}
function learningPrefix() {
  return LEARNING_SESSION_KEY + learningOwner() + ":";
}
function smallHash(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(36);
}
function questionFingerprint(q) {
  if (!questionFingerprints.has(q)) {
    const values = [q.question, q.choices, answerNumbers(q), q.needs_review];
    q.passage && values.push(q.passage), (q.passage_blocks?.length || q.choice_table) && values.push({ passage_blocks: q.passage_blocks, choice_table: q.choice_table }), questionFingerprints.set(q, smallHash(JSON.stringify(values)));
  }
  return questionFingerprints.get(q);
}
function learningIndex() {
  try {
    const value = JSON.parse(localStorage.getItem(learningPrefix() + "index") || "{}");
    return value && typeof value == "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}
function writeLearningSession(key, data) {
  if (globalThis.RailnoteLearningSync?.applying) return !0;
  try {
    const prefix = learningPrefix(), index = learningIndex(), previous = JSON.parse(localStorage.getItem(prefix + key) || "null"), clean = (value) => {
      if (!value) return value;
      const { updatedAt, ...fields } = value;
      return fields;
    }, candidate = { ...data, version: 1 }, changed = JSON.stringify(clean(previous)) !== JSON.stringify(clean(candidate)), saved = changed ? { ...candidate, updatedAt: Date.now() } : previous, summary = { kind: data.kind, label: data.label, returnTo: data.related?.returnTo, total: data.itemIds.length, done: data.responses?.length ?? data.gradedIds?.length ?? 0, finished: !!data.finished };
    changed && localStorage.setItem(prefix + key, JSON.stringify(saved));
    const removed = [];
    if (changed || !index[key] || Object.keys(summary).some((k) => index[key][k] !== summary[k])) {
      index[key] = { ...summary, updatedAt: Number(saved.updatedAt) || Date.now() };
      const completed = Object.entries(index).filter(([id, s]) => id !== key && s.finished).sort((a, b) => b[1].updatedAt - a[1].updatedAt);
      for (const [oldKey] of completed.slice(data.finished ? 11 : 12)) localStorage.removeItem(prefix + oldKey), delete index[oldKey], removed.push(oldKey);
      localStorage.setItem(prefix + "index", JSON.stringify(index));
    }
    return changed && globalThis.RailnoteLearningSync?.save(key, saved), removed.length && globalThis.RailnoteLearningSync?.remove(removed), examSaveError = !1, !0;
  } catch {
    return examSaveError = !0, !1;
  }
}
function readLearningSession(key) {
  try {
    const data = JSON.parse(localStorage.getItem(learningPrefix() + key) || "null");
    if (!data || data.version !== 1 || !["practice", "review"].includes(data.kind) || !Array.isArray(data.itemIds) || !data.itemIds.length && !data.finished || new Set(data.itemIds).size !== data.itemIds.length) return null;
    const byId = new Map(questions.map((q) => [q.id, q])), items = data.itemIds.map((id) => byId.get(id)), orders = new Map(data.choiceOrders), signatures = new Map(data.signatures), answers = new Map(data.answers || data.responses?.map(([id, r]) => [id, r.selected])), drafts = new Map(data.drafts || []), ids = new Set(data.itemIds);
    return [...answers.keys(), ...drafts.keys(), ...data.gradedIds || []].some((id) => !ids.has(id)) || !items.every((q) => q && signatures.get(q.id) === questionFingerprint(q) && Array.isArray(orders.get(q.id)) && orders.get(q.id).length === q.choices.length && new Set(orders.get(q.id)).size === q.choices.length && orders.get(q.id).every((n) => q.choices.some((c) => c.number === n)) && (!answers.has(q.id) || validSelection(q, answers.get(q.id))) && (!drafts.has(q.id) || validSelection(q, drafts.get(q.id)))) || data.kind === "practice" && (!["all", "hard", "medium", "unseen", "wrong", "needs-review"].includes(data.filter) || data.related && (!Array.isArray(data.related.ids) || !["concepts", "weakness", "review", "home"].includes(data.related.returnTo))) || data.kind === "review" && (!["review", "immediate"].includes(data.reviewMode) || (data.gradedIds || []).some((id) => !hasSelection(answers.get(id)))) ? null : sanitizeLearningPolicy({ ...data, items });
  } catch {
    return null;
  }
}
function sessionQuestionData(items) {
  return { itemIds: items.map((q) => q.id), signatures: items.map((q) => [q.id, questionFingerprint(q)]), choiceOrders: items.map((q) => [q.id, choicesFor(q).map((c) => c.number)]) };
}
function restoreChoiceOrders(data) {
  const orders = new Map(data.choiceOrders);
  choiceOrders = new Map(data.items.map((q) => [q.id, orders.get(q.id).map((n) => q.choices.find((c) => c.number === n))]));
}
function practiceScope(mode, context) {
  return "practice:" + JSON.stringify([mode, context?.returnTo || "", context?.label || "", context?.round?.mode || "", context?.scope || "", context ? smallHash([...context.ids].sort().join(`
`)) : ""]);
}
function practiceSessionIdentity(mode, context) {
  return null;
}
function savedPracticeSessionKey(mode, context) {
  const exact = practiceScope(mode, context), exactData = readLearningSession(exact);
  if (exactData && !exactData.finished) return exact;
  const identity = practiceSessionIdentity(mode, context);
  if (!identity) return exactData ? exact : null;
  const candidates = Object.entries(learningIndex()).filter(([, value]) => value.kind === "practice").sort((a, b) => +!!a[1].finished - +!!b[1].finished || (Number(b[1].updatedAt) || 0) - (Number(a[1].updatedAt) || 0));
  let completed = null;
  for (const [key] of candidates) {
    const saved = readLearningSession(key);
    if (saved && practiceSessionIdentity(saved.filter, saved.related) === identity) {
      if (!saved.finished) return key;
      completed ||= key;
    }
  }
  return exactData ? exact : completed;
}
function practiceLabel() {
  return related?.label || { hard: "어려운 문제", medium: "보통 문제", unseen: "미풀이 문제", wrong: "오답 문제", "needs-review": "검토 필요" }[filter] || "전체 문제";
}
function savePracticeSession() {
  view !== "practice" || !activePracticeKey || activePracticeOwner !== learningOwner() || !queue.length || (currentId && !graded && practiceDrafts.set(currentId, selected), writeLearningSession(activePracticeKey, { kind: "practice", label: practiceLabel(), filter, related, ...sessionQuestionData(queue), responses: [...responses], drafts: [...practiceDrafts], currentId, generationId: practiceGeneration, sort: $("#sort").value, finished: !!related?.round?.finished || !related?.round && responses.size === queue.length, conceptLocation, weaknessLocation, weaknessOrigin }));
}
function saveActiveLearningSession() {
  view === "practice" ? savePracticeSession() : view === "exam" && exam?.kind === "review" && saveReviewSession();
}
function resumePracticeSession(key) {
  if (globalThis.RailnoteLearningSync && !RailnoteLearningSync.canEdit()) return !1;
  const data = readLearningSession(key);
  return !data || data.kind !== "practice" ? !1 : (saveActiveLearningSession(), activePracticeKey = key, activePracticeOwner = learningOwner(), practiceGeneration = data.generationId, view = "practice", filter = data.filter, related = data.related, queue = data.items, responses = new Map(data.responses), practiceDrafts = new Map(data.drafts), restoreChoiceOrders(data), currentId = queue.some((q) => q.id === data.currentId) ? data.currentId : queue[0]?.id, $("#sort").value = data.sort || "random", conceptLocation = data.conceptLocation, weaknessLocation = data.weaknessLocation, weaknessOrigin = data.weaknessOrigin || "weakness", restoreAnswer(), render(), $("main").scrollIntoView({ block: "start" }), !0);
}
function beginPracticeSession(mode = "all", context = null, fresh = !1) {
  if (globalThis.RailnoteLearningSync && !RailnoteLearningSync.canEdit()) return !1;
  saveActiveLearningSession();
  const savedKey = fresh ? null : savedPracticeSessionKey(mode, context);
  if (savedKey && resumePracticeSession(savedKey)) return "resumed";
  if (context && !context.ids.length) return !1;
  const key = practiceScope(mode, context);
  return view = "practice", filter = mode, related = context, newSession(), activePracticeKey = key, activePracticeOwner = learningOwner(), practiceGeneration = crypto.randomUUID(), queue = getQueue(), currentId = queue[0]?.id, restoreAnswer(), render(), $("main").scrollIntoView({ block: "start" }), "started";
}
function restartPracticeSession() {
  if (view !== "practice" || responses.size && !globalThis.confirm?.("현재 회차를 새 회차로 바꿀까요? 누적 학습 기록은 유지됩니다.")) return;
  const context = related ? { ...related, round: related.round ? { ...related.round, finished: !1 } : null } : null;
  beginPracticeSession(filter, context, !0);
}
function savedLearningEntries() {
  const entries = Object.entries(learningIndex()).map(([key, s]) => ({ ...s, key })), sessions = readExamSessions();
  for (const kind of ["mini", "full"]) {
    const s = sessions[kind], total = s?.itemIds?.length || s?.items?.length || 0;
    !s || s.deleted || !total || entries.push({ key: "exam:" + kind, kind, label: kind === "mini" ? "실력확인" : "실전 모의고사", finished: !!s.finished, total, done: s.finished ? total : Array.isArray(s.answers) ? s.answers.filter((pair) => Array.isArray(pair) && hasSelection(pair[1])).length : 0, updatedAt: Number(s.startedAt) || 0 });
  }
  if (!entries.some((s) => s.kind === "review")) {
    const legacy = readReviewSession();
    legacy && entries.push({ key: "legacy-review", label: legacy.source + " · 오답 복습", finished: !!legacy.finished, total: legacy.items.length, done: legacy.gradedIds.size, updatedAt: Number(legacy.startedAt) || 0 });
  }
  return entries.sort((a, b) => +!!a.finished - +!!b.finished || (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
}
function savedLearningRow(s) {
  const total = Math.max(0, Number(s.total) || 0), done = Math.min(total, Math.max(0, Number(s.done) || 0)), action = s.finished ? s.kind === "practice" ? "풀이 보기" : "결과 보기" : "이어서 풀기", row = `<button type="button" class="saved-learning-row" data-saved-learning="${esc(s.key)}" aria-label="${esc(s.label)} · ${action} · ${done} / ${total}"><span class="saved-learning-copy"><strong>${esc(s.label)}</strong><span>${done} / ${total}문항</span></span><span class="saved-learning-action">${action}<span aria-hidden="true"> →</span></span></button>`;
  return s.finished ? row : `<div class="saved-learning-swipe" role="group" aria-label="${esc(s.label)} · 왼쪽으로 밀어 삭제"><div class="saved-learning-swipe-item">${row}</div><button type="button" class="saved-learning-delete" data-delete-learning="${esc(s.key)}" aria-label="${esc(s.label)} 진행 중 풀이 삭제">삭제</button></div>`;
}
async function deleteSavedLearning(key) {
  if (globalThis.RailnoteLearningSync && !RailnoteLearningSync.canEdit()) throw Error("동기화가 준비된 뒤 다시 시도해 주세요.");
  const entry = savedLearningEntries().find((item) => item.key === key);
  if (!entry || entry.finished) return !1;
  const owner = learningOwner();
  if (key.startsWith("exam:")) {
    const kind = key.slice(5), sessions = readExamSessions(), saved = sessions[kind];
    if (!saved || saved.deleted) return !1;
    if (globalThis.RailnoteCloud) {
      if (!RailnoteCloud.removeExam) throw Error("화면을 새로고침한 뒤 다시 시도해 주세요.");
      await RailnoteCloud.removeExam(kind, saved.generationId || examGeneration({ ...saved, kind }));
    } else sessions[kind] = { ...saved, deleted: !0 }, localStorage.setItem(EXAM_SESSION_KEY, JSON.stringify(sessions));
    owner === learningOwner() && exam?.kind === kind && (exam = null);
  } else {
    const data = key === "legacy-review" ? readReviewSession() : null, keys = key === "legacy-review" ? data?.sessionKey ? [data.sessionKey] : [] : [key];
    if (keys.length && await globalThis.RailnoteLearningSync?.remove(keys), owner !== learningOwner()) return !0;
    const prefix = learningPrefix(), index = learningIndex();
    for (const removed of keys) localStorage.removeItem(prefix + removed), delete index[removed];
    localStorage.setItem(prefix + "index", JSON.stringify(index)), (key === "legacy-review" || key.startsWith("review:")) && (localStorage.removeItem(reviewSessionKey()), exam?.kind === "review" && (key === "legacy-review" || keys.includes(exam.sessionKey)) && (exam = null)), keys.includes(activePracticeKey) && (activePracticeKey = null, activePracticeOwner = null);
  }
  return !0;
}
function renderSavedLearning() {
  $("#stats").hidden = !0, $("#dashboard").hidden = !1, $(".workspace").hidden = !0;
  const entries = savedLearningEntries(), pending = entries.filter((s) => !s.finished), completed = entries.filter((s) => s.finished);
  $("#dashboard").innerHTML = '<p id="saved-learning-status" class="warning" role="status" hidden></p>' + (entries.length ? `<section class="saved-learning-section"><h2>진행 중 <span>${pending.length}</span></h2>${pending.length ? `<div class="saved-learning-list">${pending.map(savedLearningRow).join("")}</div>` : '<p class="muted">진행 중인 풀이가 없습니다.</p>'}</section>` + (completed.length ? `<details class="saved-learning-completed"><summary>완료한 풀이 <span>${completed.length}</span></summary><div class="saved-learning-list">${completed.map(savedLearningRow).join("")}</div></details>` : "") : '<div class="empty saved-learning-empty"><p>저장된 문제풀이가 없습니다.</p><button id="saved-learning-home">홈으로</button></div>'), $("#saved-learning-home")?.addEventListener("click", () => startStudy("home")), document.querySelectorAll("[data-delete-learning]").forEach((button) => button.onclick = async () => {
    const owner = learningOwner();
    button.disabled = !0;
    try {
      await deleteSavedLearning(button.dataset.deleteLearning), view === "saved" && owner === learningOwner() && renderSavedLearning();
    } catch (error) {
      if (view !== "saved" || owner !== learningOwner()) return;
      const status = $("#saved-learning-status");
      status.textContent = "풀이를 삭제하지 못했습니다. " + error.message, status.hidden = !1, button.disabled = !1;
    }
  }), document.querySelectorAll("[data-saved-learning]").forEach((button) => button.onclick = () => {
    const key = button.dataset.savedLearning;
    if (key.startsWith("exam:")) {
      openExam(key.slice(5));
      return;
    }
    if (!(key === "legacy-review" ? resumeWrongReview() : key.startsWith("practice:") ? resumePracticeSession(key) : resumeWrongReview(key))) {
      const status = $("#saved-learning-status");
      status.textContent = "저장된 풀이를 불러올 수 없습니다. 학습 데이터가 변경되었거나 저장 내용이 손상되었습니다.", status.hidden = !1;
    }
  });
}
function clearLearningSessions(onlyWrong = !1) {
  const index = learningIndex(), prefix = learningPrefix(), removed = [];
  for (const [key, data] of Object.entries(index)) onlyWrong && data.kind !== "review" && data.returnTo !== "weakness" || (localStorage.removeItem(prefix + key), delete index[key], removed.push(key));
  localStorage.setItem(prefix + "index", JSON.stringify(index)), localStorage.removeItem(reviewSessionKey()), removed.length && globalThis.RailnoteLearningSync?.remove(removed), activePracticeKey = null, onlyWrong && exam?.kind === "review" && (exam = null);
}
globalThis.addEventListener?.("pagehide", saveActiveLearningSession), globalThis.document?.addEventListener?.("visibilitychange", () => {
  document.visibilityState === "hidden" && saveActiveLearningSession();
});
let examSaveError = !1;
function examGeneration(session) {
  return session.generationId || `legacy:${session.kind}:${session.startedAt}:${session.items.map((q) => q.id).join(",")}`;
}
function registerGeneration(history, session) {
  if (!session?.items?.length) return;
  const generation = examGeneration(session);
  if (history.registered[session.kind] === generation) return;
  const sequence = ++history.sequence;
  for (const q of session.items) {
    const old = history.questions[q.id] || { count: 0, last: 0 };
    history.questions[q.id] = { count: old.count + 1, last: sequence };
  }
  history.registered[session.kind] = generation;
}
function generationHistory(sessions = readExamSessions()) {
  const history = sessions._history || { questions: {}, registered: {}, sequence: 0 };
  for (const kind of ["mini", "full"]) sessions[kind] && registerGeneration(history, { ...sessions[kind], kind });
  return history;
}
function readExamSessions() {
  if (globalThis.RailnoteCloud) {
    const sessions = RailnoteCloud.initial.sessions || {}, history = sessions._history;
    return { ...sessions, ...history ? { _history: { ...history, questions: { ...history.questions }, registered: { ...history.registered } } } : {} };
  }
  try {
    const data = JSON.parse(localStorage.getItem(EXAM_SESSION_KEY) || "{}");
    return data && typeof data == "object" ? data : {};
  } catch {
    return {};
  }
}
function saveExamSession() {
  if (exam?.kind === "review") {
    saveReviewSession();
    return;
  }
  if (exam?.items.length) try {
    const sessions = readExamSessions(), history = generationHistory(sessions);
    registerGeneration(history, exam), sessions._history = history, sessions[exam.kind] = { version: 1, bookVersion: exam.bookVersion || globalThis.RailnoteData?.version, generationId: examGeneration(exam), kind: exam.kind, samplingVersion: exam.samplingVersion || 1, ...exam.feedbackMode ? { feedbackMode: exam.feedbackMode } : {}, gradedIds: [...exam.gradedIds || []], items: exam.items, answers: [...exam.answers], index: exam.index, finished: exam.finished, startedAt: exam.startedAt, choiceOrders: exam.items.map((q) => [q.id, choicesFor(q).map((c) => c.number)]) }, globalThis.RailnoteCloud ? (RailnoteCloud.saveExam(sessions[exam.kind]), RailnoteCloud.initial.sessions = sessions) : localStorage.setItem(EXAM_SESSION_KEY, JSON.stringify(sessions)), examSaveError = !1;
  } catch {
    examSaveError = !0;
  }
}
function loadExamSession(kind, data = readExamSessions()[kind]) {
  try {
    if (!data || data.deleted || data.version !== 1 || data.kind !== kind || !Array.isArray(data.items) || !data.items.length || new Set(data.items.map((q) => q.id)).size !== data.items.length || (data = sanitizeLearningPolicy(data), !data.items.length)) return null;
    const orders = new Map(data.choiceOrders), answers = new Map(data.answers);
    for (const q of data.items) {
      const order = orders.get(q.id);
      if (!Array.isArray(order) || order.length !== q.choices.length || new Set(order).size !== order.length || !order.every((n) => q.choices.some((c) => c.number === n)) || answers.has(q.id) && !validSelection(q, answers.get(q.id))) return null;
    }
    return choiceOrders = new Map(data.items.map((q) => [q.id, orders.get(q.id).map((n) => q.choices.find((c) => c.number === n))])), { kind, bookVersion: data.bookVersion, samplingVersion: data.samplingVersion || 1, ...data.feedbackMode ? { feedbackMode: data.feedbackMode } : {}, gradedIds: new Set(data.gradedIds || []), generationId: examGeneration(data), items: data.items, answers, index: Math.max(0, Math.min(data.items.length - 1, Number(data.index) || 0)), finished: !!data.finished, startedAt: data.startedAt };
  } catch {
    return null;
  }
}
function savedExamLabel(kind, saved = readExamSessions()[kind]) {
  return saved?.deleted ? null : saved?.missingBookVersion ? "저장된 시험 · 이전 학습 데이터 필요" : saved?.items?.length ? saved.finished ? "직전 시험 결과 보기" : `이어서 풀기 · ${saved.answers?.filter(([, value]) => hasSelection(value)).length || 0} / ${saved.items.length}` : null;
}
function reviewPriority(q) {
  const r = questionLearningRecord(q), spaced = (r.spacedAttempts || 0) > 0, attempts = spaced ? r.spacedAttempts : r.reviewAttempts || 0;
  return 0.2 + (attempts ? (attempts - (spaced ? r.spacedCorrect || 0 : r.reviewCorrect || 0) + 1) / (attempts + 2) : r.attempts ? Math.max(0, (r.attempts - (r.correct || 0)) / r.attempts) : 0) * 3 + (r.lastCorrect === !1 ? 1 : 0);
}
function chapterAllocation(pool, count) {
  if (pool.length < count) throw Error("Insufficient questions");
  const groups = /* @__PURE__ */ new Map();
  for (const q of pool) {
    const key = String(q.chapter_number ?? q.chapter_name ?? q.source_file);
    groups.has(key) || groups.set(key, []), groups.get(key).push(q);
  }
  const chapters = shuffle([...groups.values()]).map((items) => ({ items, quota: 0 })), rootTotal = chapters.reduce((n, c) => n + Math.sqrt(c.items.length), 0);
  for (const c of chapters) c.target = count * (0.5 / chapters.length + 0.5 * Math.sqrt(c.items.length) / rootTotal);
  if (count < chapters.length) {
    let left = [...chapters];
    for (let i = 0; i < count; i++) {
      let r = Math.random() * left.reduce((n, c) => n + c.target, 0), chosen = left[left.length - 1];
      for (const c of left) if (r -= c.target, r <= 0) {
        chosen = c;
        break;
      }
      chosen.quota = 1, left = left.filter((c) => c !== chosen);
    }
    return chapters;
  }
  chapters.forEach((c) => c.quota = 1);
  for (let n = chapters.length; n < count; n++) {
    const available = chapters.filter((c) => c.quota < c.items.length).sort((a, b) => b.target - b.quota - (a.target - a.quota));
    available[0].quota++;
  }
  return chapters;
}
function examSamplingGroup(q) {
  const r = questionLearningRecord(q);
  return r.reviewExcluded || r.lastCorrect === !0 ? "correct" : r.lastCorrect === !1 || r.everWrong ? "wrong" : r.attempts > 0 ? "correct" : "unseen";
}
function correctRecallWeight(q, now) {
  const answeredAt = Date.parse(questionLearningRecord(q).lastAnsweredAt || ""), days = Number.isFinite(answeredAt) ? Math.max(0, (now - answeredAt) / 864e5) : 90;
  return 1 + Math.min(90, days) / 7;
}
function examDifficultyWeight(q, kind = "mini") {
  const difficulty = questionLearningRecord(q).difficulty;
  return difficulty === "hard" ? kind === "full" ? 1.4 : 2 : difficulty === "medium" ? kind === "full" ? 1.2 : 1.4 : 1;
}
function examCategoryAllocation(chapters, targets) {
  const types = ["wrong", "correct", "unseen"], sink = chapters.length + 4, graph = Array.from({ length: sink + 1 }, () => []);
  function edge(from, to, capacity) {
    const forward = { to, capacity, reverse: graph[to].length };
    return graph[from].push(forward), graph[to].push({ to: from, capacity: 0, reverse: graph[from].length - 1 }), forward;
  }
  const sources = types.map((type, i) => edge(0, i + 1, targets[type])), links = chapters.map((c, i) => (edge(i + 4, sink, c.quota), types.map((type, j) => edge(j + 1, i + 4, c.groups[type].length))));
  function fill() {
    for (; ; ) {
      const parent = Array(graph.length).fill(null), queue2 = [0];
      parent[0] = { from: -1 };
      for (let i = 0; i < queue2.length && !parent[sink]; i++) {
        const from = queue2[i];
        graph[from].forEach((e, index) => {
          e.capacity > 0 && !parent[e.to] && (parent[e.to] = { from, index }, queue2.push(e.to));
        });
      }
      if (!parent[sink]) return;
      let amount = 1 / 0;
      for (let to = sink; to !== 0; to = parent[to].from) {
        const { from, index } = parent[to];
        amount = Math.min(amount, graph[from][index].capacity);
      }
      for (let to = sink; to !== 0; to = parent[to].from) {
        const { from, index } = parent[to], e = graph[from][index];
        e.capacity -= amount, graph[to][e.reverse].capacity += amount;
      }
    }
  }
  fill();
  const total = chapters.reduce((n, c) => n + c.quota, 0);
  for (const type of ["correct", "unseen", "wrong"]) sources[types.indexOf(type)].capacity += total, fill();
  return links.map((row) => Object.fromEntries(types.map((type, i) => [type, graph[row[i].to][row[i].reverse].capacity])));
}
function drawExamGroup(items, count, type, history, now, kind = "mini") {
  if (!count) return [];
  const usage = (q) => questionGenerationUsage(q, history);
  if (type === "unseen") return items.map((q) => ({ q, ticket: -Math.log(1 - Math.random()) / examDifficultyWeight(q, kind) })).sort((a, b) => usage(a.q).count - usage(b.q).count || usage(a.q).last - usage(b.q).last || a.ticket - b.ticket).slice(0, count).map((entry) => entry.q);
  const leastUsed = Math.min(...items.map((q) => usage(q).count)), remaining = items.map((q) => {
    const used = usage(q), rotation = 1 / (1 + Math.min(4, Math.max(0, used.count - leastUsed)) * 0.25), recent = used.last > 0 && history.sequence - used.last < 2 ? 0.3 : 1;
    return { q, weight: (type === "correct" ? correctRecallWeight(q, now) : reviewPriority(q)) * rotation * recent * examDifficultyWeight(q, kind) };
  }), drawn = [];
  for (; drawn.length < count && remaining.length; ) {
    let ticket = Math.random() * remaining.reduce((n, entry) => n + entry.weight, 0), index = remaining.length - 1;
    for (let i = 0; i < remaining.length; i++) if (ticket -= remaining[i].weight, ticket <= 0) {
      index = i;
      break;
    }
    drawn.push(remaining.splice(index, 1)[0].q);
  }
  return drawn;
}
function sampleChapters(pool, count, kind = "mini", history = generationHistory(), now = Date.now()) {
  const chapters = chapterAllocation(pool, count), targets = { wrong: Math.floor(count * (kind === "full" ? 0.2 : 0.4)), unseen: Math.floor(count * 0.2) };
  targets.correct = count - targets.wrong - targets.unseen;
  for (const c of chapters) c.groups = { wrong: [], correct: [], unseen: [] }, c.items.forEach((q) => c.groups[examSamplingGroup(q)].push(q));
  const allocations = examCategoryAllocation(chapters, targets);
  return shuffle(chapters.flatMap((c, i) => ["wrong", "correct", "unseen"].flatMap((type) => drawExamGroup(c.groups[type], allocations[i][type], type, history, now, kind))));
}
