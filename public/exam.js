const SUBJECTS = [...globalThis.RailnoteExamContext?.subjects || ["교통법규", "교통안전관리론", "철도공학", "열차운전"]];
let exam = null;
function subjectKey(name) {
  return String(name || "").replace(/[\s·ㆍ]/g, "");
}
function questionSubjectKey(q) {
  return subjectKey(q.subject_name);
}
function examDescription(kind) {
  const quotas = examQuotas(kind);
  return examQuestionCount(kind) + "문항 · " + (kind === "mini" && quotas.every((n) => n === quotas[0]) ? "과목별 " + quotas[0] + "문항" : quotas.join(" / "));
}
function examPools() {
  const pools = new Map(SUBJECTS.map((name) => [subjectKey(name), []]));
  for (const q of questions) {
    const pool = pools.get(questionSubjectKey(q));
    pool && eligible(q) && answerNumbers(q).every((n) => q.choices.some((c) => c.number === n)) && pool.push(q);
  }
  return pools;
}
function examPlan(kind, pools = examPools()) {
  const quotas = examQuotas(kind);
  return SUBJECTS.map((name, index) => ({ name, required: quotas[index], pool: pools.get(subjectKey(name)) }));
}
function examCards() {
  const pools = examPools(), sessions = readExamSessions();
  return '<div class="exam-cards">' + [["mini", "실력확인"], ["full", "실전 모의고사"]].map(([kind, title]) => {
    const status = savedExamLabel(kind, sessions[kind] || null) || (examPlan(kind, pools).every((p) => p.pool.length >= p.required) ? "" : "과목 데이터 준비 필요");
    return '<button class="dashboard-card" data-exam="' + kind + '"><span class="card-icon">' + (kind === "mini" ? "◷" : "▤") + "</span><h3>" + title + "</h3><p>" + examDescription(kind) + "</p>" + (status ? "<p>" + esc(status) + "</p>" : "") + '<span class="card-arrow">→</span></button>';
  }).join("") + "</div>";
}
function openExam(kind, fresh = !1) {
  const stored = fresh === !0 ? null : readExamSessions()[kind], saved = stored?.deleted ? null : stored;
  if (fresh !== !0) {
    const restored = loadExamSession(kind, saved || null);
    if (restored) {
      exam = restored, view = "exam", render(), $("main").scrollIntoView({ block: "start" });
      return;
    }
  }
  exam = { kind, items: [], answers: /* @__PURE__ */ new Map(), index: 0, finished: !1, startedAt: null }, view = "exam";
  const plan = saved ? null : examPlan(kind);
  plan?.every((p) => p.pool.length >= p.required) ? startExam(plan) : render(), $("main").scrollIntoView({ block: "start" });
}
function startExam(plan = examPlan(exam.kind)) {
  if (plan.some((p) => p.pool.length < p.required)) return;
  const history = generationHistory(), now = Date.now();
  exam.items = shuffle(plan.flatMap((p) => sampleChapters(p.pool, p.required, exam.kind, history, now))), exam.answers = /* @__PURE__ */ new Map(), exam.gradedIds = /* @__PURE__ */ new Set(), exam.samplingVersion = 5, exam.feedbackMode = "immediate", exam.index = 0, exam.finished = !1, exam.startedAt = Date.now(), exam.generationId = exam.kind + ":" + exam.startedAt + ":" + Math.random().toString(36).slice(2), choiceOrders = /* @__PURE__ */ new Map(), renderExam();
}
function renderExam() {
  if (exam.kind === "review") {
    renderWrongReview();
    return;
  }
  const kind = exam.kind, title = kind === "mini" ? "실력확인 · 간이 모의고사" : "실전 모의고사";
  if ($("#page-title").textContent = title, !exam.items.length) {
    renderExamUnavailable();
    return;
  }
  if (exam.finished) {
    renderExamResult();
    return;
  }
  saveExamSession();
  const q = exam.items[exam.index], answered = isMultiple(q) ? exam.gradedIds?.has(q.id) : exam.answers.has(q.id), instant = usesImmediateExamFeedback();
  renderQuestionScreen({ title, items: exam.items, index: exam.index, selection: exam.answers.get(q.id), locked: instant && answered, result: instant && answered ? answerHTML(q, exam.answers.get(q.id), !0) : "", onSelect: selectExamAnswer, onConfirm: instant && isMultiple(q) ? confirmExamAnswer : null, onMove: (index) => {
    exam.index = index, renderExam();
  }, onBack: () => startStudy("home"), onSubmit: completeExamFromScreen });
}
function finishExam() {
  if (!exam.finished) {
    exam.finished = !0;
    for (const q of exam.items) creditExamAnswer(q);
    persist(), saveExamSession(), renderExamResult();
  }
}
function renderExamResult() {
  if (exam.kind === "review") {
    renderWrongReviewResult();
    return;
  }
  setResultLayout();
  const rows = SUBJECTS.map((name) => {
    const items = exam.items.filter((q) => questionSubjectKey(q) === subjectKey(name)), correct = items.filter((q) => isCorrectAnswer(q, exam.answers.get(q.id))).length;
    return { name, total: items.length, correct, score: items.length ? correct / items.length * 100 : 0 };
  }), average = rows.reduce((n, r) => n + r.score, 0) / (rows.filter((r) => r.total).length || 1);
  $("#dashboard").innerHTML = `${resultHero({ title: exam.kind === "full" ? "실전 모의고사 결과" : "실력확인 결과", score: average, total: exam.items.length, correct: rows.reduce((n, r) => n + r.correct, 0), status: exam.kind === "full" ? rows.every((r) => r.score >= 40) && average >= 60 ? "합격 기준 충족" : "합격 기준 미달" : "실력확인 완료", note: examResultNote() })}<section class="dashboard-info result-details"><h3>과목별 점수</h3><div class="exam-table"><table><tr><th>과목</th><th>정답 / 문항</th><th>점수</th></tr>${rows.map((r) => `<tr><td>${r.name}</td><td>${r.correct} / ${r.total}</td><td>${r.total ? r.score.toFixed(0) : "—"}</td></tr>`).join("")}</table></div>${examResultSaveNotice()}<div class="exam-actions"><button id="result-home">홈</button><button id="result-wrong" ${wrongRetryItems(exam.items, exam.answers).length ? "" : "disabled"}>이 시험 오답 문항만 다시 풀기</button><button id="result-retry" class="primary">새 회차 시작</button></div></section>${exam.items.map((q, i) => `<details class="concept"><summary>${i + 1}. ${isCorrectAnswer(q, exam.answers.get(q.id)) ? "정답" : "오답"} · ${esc(q.question)}</summary>${isCorrectAnswer(q, exam.answers.get(q.id)) ? "" : `<button data-result-exclude="${esc(q.id)}">${record(q).reviewExcluded ? "오답 목록에 복원" : "오답 목록에서 제외"}</button>`}<p>내 선택: ${answerLabel(q, exam.answers.get(q.id))} / 정답: ${answerLabel(q, answerNumbers(q))}</p>${answerHTML(q, exam.answers.get(q.id))}</details>`).join("")}`, $("#result-wrong").onclick = openExamWrongReview, $("#result-home").onclick = () => startStudy("home"), $("#result-retry").onclick = () => openExam(exam.kind, !0), bindResultExclusions(), bindExamResultSave(), globalThis.RailnoteContent?.bind?.();
}
function completeExamFromScreen() {
  const missing = exam.items.findIndex((q) => !hasSelection(exam.answers.get(q.id)) || usesImmediateExamFeedback() && isMultiple(q) && !exam.gradedIds?.has(q.id));
  if (missing >= 0) {
    exam.index = missing, renderExam();
    return;
  }
  finishExam();
}
function creditExamAnswer(q) {
  exam.gradedIds || (exam.gradedIds = /* @__PURE__ */ new Set()), !exam.gradedIds.has(q.id) && (recordAnswer(q, isCorrectAnswer(q, exam.answers.get(q.id)), Date.now(), examGeneration(exam) + ":" + q.id, { kind: exam.kind, generationId: examGeneration(exam), selection: exam.answers.get(q.id) ?? null }), exam.gradedIds.add(q.id));
}
function selectExamAnswer(number) {
  const q = exam.items[exam.index];
  !q.choices.some((c) => c.number === number) || exam.finished || usesImmediateExamFeedback() && (isMultiple(q) ? exam.gradedIds?.has(q.id) : exam.answers.has(q.id)) || (exam.answers.set(q.id, toggleAnswer(q, exam.answers.get(q.id), number)), usesImmediateExamFeedback() && !isMultiple(q) && (creditExamAnswer(q), persist()), renderExam());
}
function confirmExamAnswer() {
  const q = exam.items[exam.index];
  exam.finished || !usesImmediateExamFeedback() || !isMultiple(q) || !hasSelection(exam.answers.get(q.id)) || (creditExamAnswer(q), persist(), renderExam());
}
function usesImmediateExamFeedback(session = exam) {
  return session?.kind === "mini" || session?.kind === "full" && session.feedbackMode === "immediate";
}
function examResultNote() {
  return exam.kind !== "full" ? "" : "과목별 40점 이상 · 전 과목 평균 60점 이상";
}
function examResultSaveNotice() {
  return examSaveError ? '<p class="warning" role="status">시험 결과를 저장하지 못했습니다. 이 화면을 닫기 전에 다시 저장해 주세요.</p><button id="result-save">결과 다시 저장</button>' : "";
}
function openExamWrongReview() {
  const origin = { version: 1, kind: exam.kind, generationId: examGeneration(exam), bookVersion: exam.bookVersion, samplingVersion: exam.samplingVersion, feedbackMode: exam.feedbackMode, ...sessionQuestionData(exam.items), answers: [...exam.answers], gradedIds: [...exam.gradedIds || []], index: exam.index, finished: !0, startedAt: exam.startedAt }, items = wrongRetryItems(exam.items, exam.answers);
  items.length && openWrongReview(items, "immediate", exam.kind === "mini" ? "실력확인" : "실전 모의고사", !1, origin);
}
function bindExamResultSave() {
  examSaveError && ($("#result-save").onclick = () => {
    saveExamSession(), renderExamResult();
  });
}
function renderExamUnavailable() {
  setResultLayout();
  const title = exam.kind === "full" ? "실전 모의고사 결과" : "실력확인 결과";
  $("#page-title").textContent = title;
  const missing = examPlan(exam.kind).filter((p) => p.pool.length < p.required), saved = readExamSessions()[exam.kind];
  $("#dashboard").innerHTML = `<section class="dashboard-info result-details"><h2>${title}</h2>
    <p role="status">${saved?.missingBookVersion ? "이전 시험 결과를 보려면 해당 회차의 학습 데이터가 필요합니다." : saved ? "저장된 시험 결과를 불러오지 못했습니다. 기존 기록은 유지됩니다." : "아직 완료한 시험이 없습니다."}</p>
    ${saved?.missingBookVersion ? '<button id="exam-download-data">이전 학습 데이터 다운로드</button><p id="exam-download-message" role="status"></p>' : ""}
    ${missing.length ? `<p class="warning" role="status">새 회차에 필요한 과목 데이터가 부족합니다.</p>${missing.map((p) => `<p>${esc(p.name)}: ${p.required - p.pool.length}문항 필요</p>`).join("")}` : ""}
    <div class="exam-actions"><button id="result-home">홈</button><button id="result-wrong" disabled>이 시험 오답 문항만 다시 풀기</button><button id="result-retry" class="primary" ${missing.length ? "disabled" : ""}>새 회차 시작</button></div>
    </section>`, $("#result-home").onclick = () => startStudy("home"), missing.length || ($("#result-retry").onclick = () => openExam(exam.kind, !0)), saved?.missingBookVersion && ($("#exam-download-data").onclick = async (e) => {
    const button = e.currentTarget;
    button.disabled = !0;
    try {
      await RailnoteCloud.downloadExamBook(exam.kind) && openExam(exam.kind);
    } catch (error) {
      $("#exam-download-message").textContent = error.message;
    } finally {
      button.disabled = !1;
    }
  });
}
function setResultLayout() {
  setQuestionLayout(!1), $("#stats").hidden = !0, $("#dashboard").hidden = !1, $(".workspace").hidden = !0;
}
function resultHero({ title, score, total, correct, status, note = "", session = exam }) {
  const subjects = /* @__PURE__ */ new Map();
  for (const q of session.items) {
    const name = questionSubjectKey(q), subject = subjects.get(name) || { total: 0, correct: 0 };
    subject.total++, subject.correct += isCorrectAnswer(q, session.answers.get(q.id)) ? 1 : 0, subjects.set(name, subject);
  }
  const tone = total > 0 && score >= 60 && [...subjects.values()].every((s) => s.correct / s.total * 100 >= 40) ? "pass" : "retry";
  return $("#page-title").textContent = title, `<section class="result-hero ${tone}" aria-label="${esc(title)}">
    <div class="result-heading"><h2>${esc(title)}</h2><span class="result-status">${esc(status)}</span></div>
    <div class="result-overview"><div class="result-score"><span>${["review", "concept"].includes(session.kind) ? "이번 회차 점수" : "평균 점수"}</span><div><strong>${total ? score.toFixed(1) : "—"}</strong><b>점</b><small>/ 100점</small></div></div>
    <dl class="result-counts"><div><dt>총 문항</dt><dd>${total}<small>문항</small></dd></div><div><dt>정답</dt><dd>${correct}<small>문항</small></dd></div><div><dt>오답</dt><dd>${total - correct}<small>문항</small></dd></div></dl></div>
    ${note ? `<p class="result-note">${esc(note)}</p>` : ""}
  </section>`;
}
