const $ = (s) => document.querySelector(s), esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]), KEY = globalThis.RailnoteExamContext?.localKey?.("railnote-study-v1") || "railnote-study-v1", REVIEW_KEY = globalThis.RailnoteExamContext?.localKey?.("railnote-confirmed-answers-v1") || "railnote-confirmed-answers-v1";
let confirmedAnswers;
try {
  confirmedAnswers = JSON.parse(localStorage.getItem(REVIEW_KEY) || "{}") || {};
} catch {
  confirmedAnswers = {};
}
let saved;
try {
  saved = JSON.parse(localStorage.getItem(KEY) || "{}");
} catch {
  saved = {};
}
globalThis.RailnoteCloud && (saved = RailnoteCloud.initial, confirmedAnswers = saved.confirmedAnswers || {});
let records = saved.records && typeof saved.records == "object" ? saved.records : {}, examDate = saved.examDate || "", questions = [], view = "home", filter = "all", related = null, currentId = null, selected = null, graded = !1, queue = [], ranks = /* @__PURE__ */ new Map(), choiceOrders = /* @__PURE__ */ new Map(), responses = /* @__PURE__ */ new Map();
function shuffle(items) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
function newSession() {
  ranks = new Map(shuffle(questions).map((q, i) => [q.id, i])), choiceOrders = /* @__PURE__ */ new Map(), responses = /* @__PURE__ */ new Map(), practiceDrafts = /* @__PURE__ */ new Map(), currentId = null, selected = null, graded = !1, activePracticeKey = null, activePracticeOwner = null;
}
function choicesFor(q) {
  return choiceOrders.has(q.id) || choiceOrders.set(q.id, related?.paper ? [...q.choices].sort((a, b) => a.number - b.number) : shuffle(q.choices)), choiceOrders.get(q.id);
}
function displayedNumber(q, number) {
  return choicesFor(q).findIndex((c) => c.number === number) + 1;
}
function restoreAnswer() {
  const response = responses.get(currentId);
  selected = response?.selected ?? practiceDrafts.get(currentId) ?? null, graded = !!response;
}
function startStudy(target = "practice", mode = "all") {
  if (target === "practice" && mode === "wrong") {
    openWrongReview();
    return;
  }
  if (target === "practice") {
    beginPracticeSession(mode);
    return;
  }
  saveActiveLearningSession(), target === "concepts" && (conceptLocation = null, conceptQuery = "", conceptExpandedParts.clear()), view = target, filter = mode, related = null, newSession(), rebuild(), $("main").scrollIntoView({ block: "start" });
}
const record = (q) => records[q.id] || { attempts: 0, correct: 0, everWrong: !1, difficulty: "easy" };
function persist() {
  if (!globalThis.RailnoteCloud) try {
    localStorage.setItem(KEY, JSON.stringify({ records, examDate, examId: globalThis.RailnoteExamContext?.id || "railway-safety" }));
  } catch {
    $("#context").textContent = "기록을 저장할 수 없습니다. 학습 기록 백업을 이용해 주세요.";
  }
}
function eligible(q) {
  return !q.needs_review && answerNumbers(q).length > 0;
}
function getQueue() {
  const sort = $("#sort").value, ids = related ? new Set(related.ids) : null;
  return uniquePracticeQuestions(questions.filter((q) => {
    const r = filter === "unseen" ? questionLearningRecord(q) : record(q);
    return (filter === "needs-review" ? q.needs_review : eligible(q)) && (view !== "review" || r.everWrong || r.difficulty === "hard" || r.difficulty === "medium") && (filter !== "wrong" || r.everWrong && !r.reviewExcluded) && (filter !== "unseen" || !r.attempts) && (filter !== "hard" || r.difficulty === "hard") && (filter !== "medium" || r.difficulty === "medium") && (!ids || ids.has(q.id)) && questionMatchesPracticeScope(q, related);
  })).sort((a, b) => sort === "random" ? (ranks.get(a.id) ?? 0) - (ranks.get(b.id) ?? 0) : sort === "number" ? a.original_question_number - b.original_question_number : (record(a).attempts || 0) - (record(b).attempts || 0) || (b.exam_year || 0) - (a.exam_year || 0) || (b.exact_question_frequency || 0) - (a.exact_question_frequency || 0) || a.original_question_number - b.original_question_number);
}
function rebuild() {
  if (view !== "practice" || !activePracticeKey) queue = getQueue();
  else {
    const byId = new Map(questions.map((q) => [q.id, q]));
    if (queue = sanitizeLearningPolicy({ items: queue, related, finished: !!related?.round?.finished || !related?.round && responses.size === queue.length, responses: [...responses], drafts: [...practiceDrafts], choiceOrders: [...choiceOrders] }).items.flatMap((old) => {
      const q = byId.get(old.id);
      return q && questionFingerprint(q) === questionFingerprint(old) && (filter !== "needs-review" || q.needs_review) ? [q] : (responses.delete(old.id), practiceDrafts.delete(old.id), choiceOrders.delete(old.id), []);
    }), !queue.length) {
      const index = learningIndex();
      try {
        localStorage.removeItem(learningPrefix() + activePracticeKey), delete index[activePracticeKey], localStorage.setItem(learningPrefix() + "index", JSON.stringify(index));
      } catch {
        examSaveError = !0;
      }
      activePracticeKey = null;
    }
  }
  const kept = new Set(queue.map((q) => q.id));
  if (view === "practice") for (const map of [responses, practiceDrafts, choiceOrders]) for (const id of map.keys()) kept.has(id) || map.delete(id);
  currentId = queue.some((q) => q.id === currentId) ? currentId : queue[0]?.id, restoreAnswer(), render();
}
function dateUpdate() {
  if (!examDate) {
    $("#dday").textContent = "D-day 설정";
    return;
  }
  const now = /* @__PURE__ */ new Date(), [y, m, d] = examDate.split("-").map(Number), days = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
  $("#dday").textContent = days === 0 ? "D-DAY" : days > 0 ? `D-${days}` : `D+${-days}`;
}
function studySummary() {
  const summary = { done: 0, wrong: 0, hard: 0, total: 0, correct: 0, reviewCount: 0, hardCount: 0, unseenCount: 0, concepts: /* @__PURE__ */ new Set() };
  for (const q of questions) {
    const r = record(q);
    if (summary.done += !!r.attempts, summary.wrong += !!r.everWrong && !r.reviewExcluded, summary.hard += r.difficulty === "hard", summary.total += r.attempts || 0, summary.correct += r.correct || 0, eligible(q)) {
      summary.reviewCount += !!r.everWrong && !r.reviewExcluded, summary.hardCount += r.difficulty === "hard", summary.unseenCount += !r.attempts;
      for (const tag of q.concept_tags || []) summary.concepts.add(tag);
    }
  }
  return summary;
}
function renderStats(summary = studySummary()) {
  const { done, wrong, hard, total, correct } = summary;
  $("#stats").innerHTML = [["학습한 문제", done, "/ " + questions.length], ["누적 정답률", total ? Math.round(correct / total * 100) : 0, "%"], ["오답 기록", wrong, "문항"], ["어려운 문제", hard, "문항"]].map(([label, n, unit]) => `<div class="stat"><label>${label}</label><strong>${n}<small>${unit}</small></strong></div>`).join("");
}
function render() {
  if (view === "practice") {
    renderQuestion();
    return;
  }
  if (setQuestionLayout(view === "exam" && !!exam?.items?.length && !exam.finished), view === "exam") {
    $("#dashboard").hidden = !1, $(".workspace").hidden = !0, document.querySelectorAll("[data-view]").forEach((b) => b.classList.remove("active")), renderExam();
    return;
  }
  const titles = { home: "홈", saved: "이어서 풀기", practice: "문제 풀기", review: "오답 · 복습", concepts: "개념 노트", weakness: "목차별 오답 · 어려운 문제", "weakness-summary": "나의 오답 요약" };
  if ($("#page-title").textContent = titles[view], document.querySelectorAll("[data-view]").forEach((b) => b.classList.toggle("active", b.dataset.view === (view.startsWith("weakness") ? "review" : view))), document.querySelectorAll("[data-filter]").forEach((b) => b.classList.toggle("active", b.dataset.filter === filter)), $(".tabs").style.display = view === "concepts" ? "none" : "flex", $("#context").innerHTML = related ? `${esc(related.label)} · ${queue.length}문제 <button id="clear-related">모아보기 해제</button>` : "", $("#clear-related")?.addEventListener("click", () => {
    beginPracticeSession();
  }), $("#dashboard").hidden = view !== "home", $(".workspace").hidden = view === "home", view === "home") {
    const summary = studySummary();
    renderStats(summary), renderDashboard(summary);
    return;
  }
  if (view === "review") {
    renderReviewHub();
    return;
  }
  if (view === "saved") {
    renderSavedLearning();
    return;
  }
  if (view === "concepts") {
    renderConcepts();
    return;
  }
  if (view === "weakness") {
    renderWeaknessMap();
    return;
  }
  if (view === "weakness-summary") {
    renderWeaknessSummary();
    return;
  }
  renderQuestion();
}
function renderQuestion() {
  if (related?.round) {
    renderConceptRound();
    return;
  }
  savePracticeSession();
  const index = queue.findIndex((q2) => q2.id === currentId), q = queue[index];
  renderQuestionScreen({ title: practiceLabel(), onRestart: restartPracticeSession, items: queue, index, selection: selected, locked: graded, result: q && (graded || q.needs_review) ? answerHTML(q, selected, graded) : "", onReviewConfirm: q?.needs_review ? () => saveReviewedAnswer(q, selected) : null, onSelect: (number) => {
    globalThis.RailnoteLearningSync && !RailnoteLearningSync.canEdit() || graded || (selected = toggleAnswer(q, selected, number), q.needs_review || isMultiple(q) ? renderQuestion() : submitAnswer(q));
  }, onConfirm: q && !q.needs_review && isMultiple(q) ? () => submitAnswer(q) : null, onMove: go, onBack: () => related?.returnTo ? returnToLearningScreen() : startStudy(["wrong", "hard", "medium", "needs-review"].includes(filter) ? "review" : "home"), onSimilar: q ? () => {
    const references = new Set(q.concept_refs || []), samePaper = /* @__PURE__ */ new Set([q.id, ...q.reprint_question_ids || [], ...q.related_variant_question_ids || []]), similar = questions.filter((item) => item.type_group_id === q.type_group_id);
    studyFromOutline(similar, "유사 유형", "home");
  } : null });
}
function submitAnswer(q) {
  globalThis.RailnoteLearningSync && !RailnoteLearningSync.canEdit() || graded || !q.needs_review && !hasSelection(selected) || (graded = !0, responses.set(q.id, { selected }), eligible(q) && (recordAnswer(q, isCorrectAnswer(q, selected), Date.now(), practiceGeneration ? practiceGeneration + ":" + q.id : null, null, related?.round?.mode), persist()), render());
}
function explanationText(q, value) {
  const circled = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳", number = (original) => {
    const index = displayedNumber(q, Number(original));
    return index > 0 ? index : Number(original);
  }, circle = (token) => circled[number(circled.indexOf(token) + 1) - 1] || token;
  let text = String(value ?? "");
  return text = text.replace(/[①-⑳](?:[\s,·ㆍ]*[①-⑳])*(?=[은는이가을를의와과도에로])/g, (group) => group.replace(/[①-⑳]/g, circle)), text.replace(/(?<![\d.])([1-9]|1\d|20)번(?!째|\s*(?:의\s*)?시험|\s*(?:이상|이하|씩))/g, (_, original) => number(original) + "번");
}
function explanationBlocksFor(q, value) {
  return typeof value == "string" ? explanationText(q, value) : Array.isArray(value) ? value.map((item) => explanationBlocksFor(q, item)) : value && typeof value == "object" ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, ["type", "id", "url"].includes(key) ? item : explanationBlocksFor(q, item)])) : value;
}
function textbookOptionAnalysisHTML(q) {
  const items = q.textbook_option_analysis || [], numbered = items.filter((item) => q.choices.some((choice) => choice.number === item.number)), other = items.filter((item) => !numbered.includes(item)), ordered = choicesFor(q).flatMap((choice) => numbered.filter((item) => item.number === choice.number).map((item) => `<section><h4>${displayedNumber(q, choice.number)}번 · ${esc(choice.text)}</h4><p>${esc(explanationText(q, item.text))}</p></section>`)).join(""), remaining = other.length && globalThis.RailnoteContent?.blocks([{ type: "list", items: explanationBlocksFor(q, other) }]) || "";
  return items.length ? `<div class="textbook-option-analysis"><h4>교재 선택지 해설</h4>${ordered}${remaining}</div>` : "";
}
function textbookAnswerHTML(q, chosen = selected) {
  return `<section class="answer ${q.needs_review ? "" : isCorrectAnswer(q, chosen) ? "correct" : "wrong"}"><h3>${q.needs_review ? "교재 원문 확인" : isCorrectAnswer(q, chosen) ? "정답" : "오답"} · ${answerNumbers(q).length ? `정답 ${answerLabel(q, answerNumbers(q))}` : `원문 표기 ${q.printed_answer_numbers.map((n) => displayedNumber(q, n)).join("·")}번`}</h3><div class="muted">해설의 선택지 번호는 현재 문제 순서입니다.</div><p>${esc(explanationText(q, q.explanation || "이 문제는 교재에 별도 해설이 없습니다."))}</p>${(q.assets || []).map((a) => `<img ${imageAttributes(q, a)} alt="교재 ${a.printed_page}페이지 과징금 해설 표" loading="lazy">`).join("")}</section>`;
}
function go(index) {
  globalThis.RailnoteLearningSync && !RailnoteLearningSync.canEdit() || (savePracticeSession(), queue[index] && (currentId = queue[index].id, restoreAnswer(), render()));
}
document.querySelectorAll("[data-view]").forEach((b) => b.onclick = () => {
  startStudy(b.dataset.view);
}), document.querySelectorAll("[data-filter]").forEach((b) => b.onclick = () => {
  beginPracticeSession(b.dataset.filter);
}), $("#sort").onchange = rebuild, $("#exam-date").value = examDate, $("#exam-date").onchange = (e) => {
  examDate = e.target.value, globalThis.RailnoteCloud?.emit("date", { value: examDate }), persist(), dateUpdate();
}, $("#export").onclick = () => {
  const examId = globalThis.RailnoteExamContext?.id || "railway-safety", blob = new Blob([JSON.stringify({ version: 2, examId, records, examDate, confirmedAnswers, sessions: readExamSessions(), learningRounds: globalThis.RailnoteLearningSync?.exportLocal() }, null, 2)], { type: "application/json" }), url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url, a.download = examId === "railway-safety" ? "railnote-progress.json" : "railnote-" + examId + "-progress.json", a.click(), setTimeout(() => URL.revokeObjectURL(url), 1e3);
}, dateUpdate(), globalThis.RailnoteData && initializeStudy(RailnoteData);
async function initializeStudy(data) {
  try {
    !globalThis.RailnoteCloud && (!globalThis.RailnoteExamContext || !0) && await migrateConfirmedAnswers(data.questions), questions = data.questions.map(normalizeQuestion), newSession(), rebuild(), migrateConceptReadingPosition(), globalThis.RailnoteLearningSync && await RailnoteLearningSync.init();
  } catch {
    $("#dashboard").hidden = !1, $("#dashboard").innerHTML = '<div class="empty">문제 데이터를 불러오지 못했습니다. 새로고침해 주세요.</div>';
  }
}
function renderDashboard(summary = studySummary()) {
  if (!questions.length) {
    $("#dashboard").innerHTML = '<section class="dashboard-info"><h2>학습 자료가 없습니다</h2><div class="exam-actions"><button data-open-import>자료 가져오기</button><button data-use-demo>가상 예제로 체험하기</button></div></section>';
    return;
  }
  const { reviewCount, hardCount, unseenCount } = summary, conceptCount = globalThis.RailnoteData?.concepts?.length || summary.concepts.size;
  $("#dashboard").innerHTML = examCards() + `<div class="dashboard-cards"><button class="dashboard-card" data-dashboard-view="review"><span class="card-icon">↺</span><h3>오답 · 복습</h3><strong>${reviewCount}<small>문항</small></strong><span class="card-arrow">→</span></button><button class="dashboard-card" data-dashboard-view="practice" data-mode="hard"><span class="card-icon">◇</span><h3>어려운 문제</h3><strong>${hardCount}<small>문항</small></strong><span class="card-arrow">→</span></button><button class="dashboard-card" data-dashboard-view="practice" data-mode="unseen"><span class="card-icon">▣</span><h3>미풀이 문제</h3><strong>${unseenCount}<small>문항</small></strong><span class="card-arrow">→</span></button><button class="dashboard-card" data-dashboard-view="concepts"><span class="card-icon">▧</span><h3>개념 노트</h3><strong>${conceptCount}<small>개념</small></strong><span class="card-arrow">→</span></button></div>`, document.querySelectorAll("[data-exam]").forEach((b) => b.onclick = () => openExam(b.dataset.exam)), document.querySelectorAll("[data-dashboard-view]").forEach((b) => b.onclick = () => startStudy(b.dataset.dashboardView, b.dataset.mode || "all"));
}
function recordAnswer(q, correct, now = Date.now(), eventId = null, examContext = null, mode = null) {
  const old = record(q);
  if (eventId && old.lastGradeEvent === eventId) return !1;
  const gradeId = eventId || crypto.randomUUID();
  return records[q.id] = RailnoteModel.grade(old, correct, now, gradeId, mode, examContext), globalThis.RailnoteCloud && RailnoteCloud.emit("answer", { id: q.id, correct, gradeId, ...mode ? { mode } : {}, ...examContext ? { exam: examContext } : {} }, "grade-" + gradeId), !0;
}
function isMultiple(q) { return q.selection_mode === "multiple" || (q.confirmed_answer_numbers || q.printed_answer_numbers || []).length > 1; }
function answerNumbers(q) {
  return !q.confirmed_answer_numbers && q.selection_mode === "single" && Array.isArray(q.accepted_answer_numbers) ? q.accepted_answer_numbers : q.confirmed_answer_numbers ? q.confirmed_answer_numbers : isMultiple(q) ? q.printed_answer_numbers : Number.isInteger(q.answer) ? [q.answer] : [];
}
function selectionNumbers(value) {
  return Array.isArray(value) ? value : value == null ? [] : [value];
}
function hasSelection(value) {
  return selectionNumbers(value).length > 0;
}
function validSelection(q, value) {
  const nums = selectionNumbers(value);
  return (isMultiple(q) || !Array.isArray(value)) && new Set(nums).size === nums.length && nums.every((n) => q.choices.some((c) => c.number === n));
}
function isCorrectAnswer(q, value) {
  const a = answerNumbers(q), s = selectionNumbers(value);
  return !isMultiple(q) && q.selection_mode === "single" && Array.isArray(q.accepted_answer_numbers) ? s.length === 1 && validSelection(q, value) && a.includes(s[0]) : a.length > 0 && a.length === s.length && new Set(s).size === s.length && a.every((n) => s.includes(n));
}
function toggleAnswer(q, value, n) {
  if (!isMultiple(q)) return n;
  const values = selectionNumbers(value);
  return values.includes(n) ? values.filter((x) => x !== n) : [...values, n];
}
function answerLabel(q, value) {
  const nums = selectionNumbers(value);
  return nums.length ? nums.map((n) => displayedNumber(q, n)).sort((a, b) => a - b).join("·") + "번" : "미응답";
}
function normalizeQuestion(q) {
  const override = confirmedAnswers[q.id];
  if (override && override.signature === reviewSignature(q) && hasSelection(override.selection) && validSelection(q, override.selection)) {
    const nums = selectionNumbers(override.selection);
    return { ...q, needs_review: !1, answer: nums.length === 1 ? nums[0] : null, confirmed_answer_numbers: nums };
  }
  return q;
}
function reviewSignature(q) {
  const values = q.passage ? [q.question, q.choices, q.passage] : [q.question, q.choices];
  return (q.passage_blocks?.length || q.choice_table) && values.push({ passage_blocks: q.passage_blocks, choice_table: q.choice_table }), JSON.stringify(values);
}
function confirmReviewedAnswer(q, value) {
  if (!q.needs_review || !hasSelection(value) || !validSelection(q, value)) return !1;
  const next = { ...confirmedAnswers, [q.id]: { selection: Array.isArray(value) ? [...value] : value, signature: reviewSignature(q) } };
  try {
    globalThis.RailnoteCloud ? RailnoteCloud.emit("review", { id: q.id, value: next[q.id] }) : localStorage.setItem(REVIEW_KEY, JSON.stringify(next));
  } catch {
    return $("#review-confirm-status").textContent = "정답을 저장하지 못했습니다. 다시 시도해 주세요.", !1;
  }
  return confirmedAnswers = next, questions = questions.map((item) => item.id === q.id ? normalizeQuestion(item) : item), responses.delete(q.id), selected = null, graded = !1, rebuild(), !0;
}
async function writeConfirmedAnswer(q, value) {
  throw Error("기기 내 정답 확정을 사용하세요.");
}
async function saveReviewedAnswer(q, value) {
  return confirmReviewedAnswer(q, value);
}
async function migrateConfirmedAnswers() {
}
function imageAttributes() {
  return "";
}
globalThis.RailnoteApplyState = async function(state) {
  if (globalThis.RailnoteCloud) {
    if (RailnoteCloud.initial = state, records = state.records, examDate = state.examDate, confirmedAnswers = state.confirmedAnswers, questions = RailnoteData.questions.map(normalizeQuestion), $("#exam-date").value = examDate, dateUpdate(), view === "exam" && exam && exam.kind !== "review") {
      const restored = loadExamSession(exam.kind);
      restored ? exam = restored : (exam = null, view = "home");
    }
    rebuild();
  }
};

