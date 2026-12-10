function wrongReviewPool() {
  return uniquePracticeQuestions(questions.filter((q) => eligible(q) && record(q).everWrong && !record(q).reviewExcluded));
}
function sampleWrongReview(pool, count = 20) {
  const priority = (q) => {
    const r = record(q);
    return r.reviewAttempts > 0 ? r.spacedAttempts > 0 ? [1, (r.spacedCorrect || 0) / r.spacedAttempts] : [0, 0] : [-1, 0];
  }, chosen = shuffle(pool).sort((a, b) => {
    const x = priority(a), y = priority(b);
    return x[0] - y[0] || x[1] - y[1];
  }).slice(0, count);
  return shuffle(chosen);
}
function reviewSessionKey() {
  return "railnote-review-round-v1:" + learningOwner();
}
function saveReviewSession() {
  !exam || exam.kind !== "review" || exam.owner && exam.owner !== learningOwner() || (exam.sessionKey ||= reviewRoundKey(null, exam.reviewMode, exam.source), writeLearningSession(exam.sessionKey, { kind: "review", label: exam.source + " · 오답 복습", source: exam.source, reviewMode: exam.reviewMode, sessionKey: exam.sessionKey, ...exam.returnExam ? { returnExam: exam.returnExam } : {}, ...sessionQuestionData(exam.items), answers: [...exam.answers], gradedIds: [...exam.gradedIds], index: exam.index, finished: exam.finished, startedAt: exam.startedAt, generationId: exam.generationId, excludedCount: exam.excludedCount || 0 }));
}
function reviewRoundKey(items, mode, source, returnExam = null) {
  return returnExam ? "review:exam:" + JSON.stringify([returnExam.kind, returnExam.generationId]) : "review:" + (source === "오답 목록 · 전체" ? "all" : !items && source === "오답 목록" ? "sample" : JSON.stringify([mode, source, smallHash((items || []).map((q) => q.id).sort().join(`
`))]));
}
function readReviewSession(key = null) {
  try {
    const latest = key || Object.entries(learningIndex()).filter(([, s2]) => s2.kind === "review").sort((a, b) => b[1].updatedAt - a[1].updatedAt)[0]?.[0];
    if (latest) {
      const data = readLearningSession(latest);
      if (data?.kind === "review") return { ...data, owner: learningOwner(), sessionKey: latest, answers: new Map(data.answers), gradedIds: new Set(data.gradedIds), index: Math.max(0, Math.min(data.items.length - 1, Number(data.index) || 0)) };
    }
    let s = JSON.parse(localStorage.getItem(reviewSessionKey()) || "null");
    if (s && (s = sanitizeLearningPolicy(s)), !s || s.kind !== "review" || !["immediate", "review"].includes(s.reviewMode) || !s.items?.length || new Set(s.items.map((q) => q.id)).size !== s.items.length) return null;
    const answers = new Map(s.answers), orders = new Map(s.choiceOrders);
    if (!s.items.every((q) => eligible(q) && orders.get(q.id)?.length === q.choices.length && new Set(orders.get(q.id)).size === q.choices.length && orders.get(q.id).every((n) => q.choices.some((c) => c.number === n)) && (!answers.has(q.id) || validSelection(q, answers.get(q.id))))) return null;
    const sessionKey = reviewRoundKey(s.source === "오답 목록" ? null : s.items, s.reviewMode, s.source);
    return key && key !== sessionKey ? null : { ...s, owner: learningOwner(), sessionKey, answers, gradedIds: new Set(s.gradedIds), index: Math.max(0, Math.min(s.items.length - 1, s.index || 0)) };
  } catch {
    return null;
  }
}
function resumeWrongReview(key = null) {
  if (globalThis.RailnoteLearningSync && !RailnoteLearningSync.canEdit()) return !1;
  const s = readReviewSession(typeof key == "string" ? key : null);
  return s ? (saveActiveLearningSession(), exam = s, restoreChoiceOrders(s), view = "exam", render(), $("main").scrollIntoView({ block: "start" }), !0) : !1;
}
function returnFromWrongReview() {
  saveReviewSession();
  const origin = exam.returnExam;
  if (!origin) {
    startStudy("review");
    return;
  }
  let restored = loadExamSession(origin.kind);
  if (!restored || examGeneration(restored) !== origin.generationId) {
    const byId = new Map(questions.map((q) => [q.id, q])), signatures = new Map(origin.signatures), items = origin.itemIds.map((id) => byId.get(id));
    restored = items.every((q) => q && signatures.get(q.id) === questionFingerprint(q)) ? loadExamSession(origin.kind, { ...origin, items }) : null;
  }
  exam = restored || { kind: origin.kind, items: [], answers: /* @__PURE__ */ new Map(), finished: !1 }, view = "exam", render(), $("main").scrollIntoView({ block: "start" });
}
function openWrongReview(items = null, mode = "review", source = "오답 목록", fresh = !1, returnExam = null) {
  if (globalThis.RailnoteLearningSync && !RailnoteLearningSync.canEdit()) return;
  const sessionKey = reviewRoundKey(items, mode, source, returnExam);
  if (returnExam && readReviewSession(sessionKey)?.finished && (fresh = !0), !fresh && resumeWrongReview(sessionKey)) return;
  saveActiveLearningSession();
  const chosen = items ? uniquePracticeQuestions(items.filter((q) => !record(q).reviewExcluded)) : sampleWrongReview(wrongReviewPool());
  if (!chosen.length) {
    startStudy("review");
    return;
  }
  const now = Date.now();
  exam = { kind: "review", owner: learningOwner(), sessionKey, reviewMode: mode, source, returnExam, items: chosen, answers: /* @__PURE__ */ new Map(), gradedIds: /* @__PURE__ */ new Set(), index: 0, finished: !1, startedAt: now, generationId: "review:" + now + ":" + crypto.randomUUID() }, choiceOrders = /* @__PURE__ */ new Map(), view = "exam", render(), $("main").scrollIntoView({ block: "start" });
}
function openAllWrongReview() {
  openWrongReview(shuffle(wrongReviewPool()), "review", "오답 목록 · 전체");
}
function restartWrongReview() {
  if (exam.answers.size && !globalThis.confirm?.("현재 복습을 새 회차로 바꿀까요? 누적 학습 기록은 유지됩니다.")) return;
  const items = exam.sessionKey === "review:sample" ? null : exam.sessionKey === "review:all" ? shuffle(wrongReviewPool()) : exam.items;
  openWrongReview(items, exam.reviewMode, exam.source, !0, exam.returnExam);
}
function setReviewExcluded(id, value) {
  if (globalThis.RailnoteLearningSync && !RailnoteLearningSync.canEdit()) return !1;
  const next = { ...records[id], reviewExcluded: !!value };
  try {
    if (globalThis.RailnoteCloud) {
      if (RailnoteCloud.emit("review-exclude", { id, value: !!value }) === !1) return !1;
    } else
      localStorage.setItem(KEY, JSON.stringify({
        records: { ...records, [id]: next },
        examDate,
        examId: globalThis.RailnoteExamContext?.id || "railway-safety"
      }));
    return records[id] = next, !0;
  } catch {
    return !1;
  }
}
function updateWrongRetryActions() {
  if (view === "exam" && exam?.finished) {
    const count = wrongRetryItems(exam.items, exam.answers).length, button = $(exam.kind === "review" ? "#review-result-retry" : "#result-wrong");
    button && (button.disabled = !count);
  }
  if (view === "practice" && related?.round?.finished) {
    const count = wrongRetryItems(queue, new Map(queue.map((q) => [q.id, responses.get(q.id)?.selected]))).length, button = $("#concept-result-wrong");
    if (button) {
      button.disabled = !count;
      const countLabel = button.querySelector?.("small");
      countLabel && (countLabel.textContent = `${count}문항`);
    }
  }
}
function renderWrongReview() {
  if (saveReviewSession(), exam.finished) {
    renderWrongReviewResult();
    return;
  }
  $("#page-title").textContent = "오답 복습";
  const q = exam.items[exam.index], locked = exam.gradedIds.has(q.id), grade = () => {
    globalThis.RailnoteLearningSync && !RailnoteLearningSync.canEdit() || exam.gradedIds.has(q.id) || !hasSelection(exam.answers.get(q.id)) || (recordAnswer(q, isCorrectAnswer(q, exam.answers.get(q.id)), Date.now(), exam.generationId + ":" + q.id, null, exam.reviewMode), exam.gradedIds.add(q.id), persist(), renderWrongReview());
  };
  renderQuestionScreen({ title: exam.source + " · 오답 복습", items: exam.items, index: exam.index, selection: exam.answers.get(q.id), locked, result: locked ? answerHTML(q, exam.answers.get(q.id), !0) : "", onSelect: (n) => {
    globalThis.RailnoteLearningSync && !RailnoteLearningSync.canEdit() || locked || (exam.answers.set(q.id, toggleAnswer(q, exam.answers.get(q.id), n)), isMultiple(q) ? renderWrongReview() : grade());
  }, onConfirm: isMultiple(q) ? grade : null, onMove: (i) => {
    globalThis.RailnoteLearningSync && !RailnoteLearningSync.canEdit() || (exam.index = i, renderWrongReview());
  }, onBack: returnFromWrongReview, onRestart: restartWrongReview, onExclude: () => {
    if (globalThis.RailnoteLearningSync && !RailnoteLearningSync.canEdit()) return;
    const exclude = !record(q).reviewExcluded;
    setReviewExcluded(q.id, exclude) && (exclude && !locked && (exam.items.splice(exam.index, 1), exam.answers.delete(q.id), exam.excludedCount = (exam.excludedCount || 0) + 1, exam.index = Math.min(exam.index, Math.max(0, exam.items.length - 1)), exam.items.length || (exam.finished = !0)), saveReviewSession(), renderWrongReview());
  }, onSubmit: () => {
    if (globalThis.RailnoteLearningSync && !RailnoteLearningSync.canEdit()) return;
    const missing = exam.items.findIndex((q2) => !exam.gradedIds.has(q2.id));
    if (missing >= 0) {
      exam.index = missing, renderWrongReview();
      return;
    }
    exam.finished = !0, saveReviewSession(), renderWrongReviewResult();
  } });
}
function bindResultExclusions() {
  document.querySelectorAll("[data-result-exclude]").forEach((button) => {
    button.onclick = () => {
      const id = button.dataset.resultExclude;
      setReviewExcluded(id, !records[id]?.reviewExcluded) && (button.textContent = records[id].reviewExcluded ? "오답 목록에 복원" : "오답 목록에서 제외", updateWrongRetryActions());
    };
  });
}
function renderWrongReviewResult() {
  if (exam.returnExam) {
    returnFromWrongReview();
    return;
  }
  setResultLayout(), $("#page-title").textContent = "오답 복습 결과";
  const total = exam.items.length, wrong = exam.items.filter((q) => !isCorrectAnswer(q, exam.answers.get(q.id))), correct = total - wrong.length, retry = wrongRetryItems(exam.items, exam.answers);
  $("#dashboard").innerHTML = `${resultHero({ title: "오답 복습 결과", score: total ? correct / total * 100 : 0, total, correct, status: total ? wrong.length ? "복습 완료" : "모두 정답" : "채점할 문항 없음", note: exam.source })}<section class="dashboard-info result-details">
    ${exam.excludedCount ? `<p>이번 회차에서 제외한 미풀이 문항: ${exam.excludedCount}개 · 채점 제외</p>` : ""}
    <div class="exam-actions"><button id="review-result-home">오답 · 복습</button>
    <button id="review-result-retry" ${retry.length ? "" : "disabled"}>이번 회차 오답만 다시 풀기</button>
    <button id="review-result-new" class="primary" ${wrongReviewPool().length ? "" : "disabled"}>새 오답 최대 20문항 풀기</button></div>
    </section>${exam.items.map((q, i) => `<details class="concept"><summary>${i + 1}. ${isCorrectAnswer(q, exam.answers.get(q.id)) ? "정답" : "오답"} · ${esc(q.question)}</summary>
    <button data-result-exclude="${esc(q.id)}">${record(q).reviewExcluded ? "오답 목록에 복원" : "오답 목록에서 제외"}</button>
    <p>내 선택: ${answerLabel(q, exam.answers.get(q.id))} / 정답: ${answerLabel(q, answerNumbers(q))}</p>
    ${answerHTML(q, exam.answers.get(q.id))}</details>`).join("")}`, $("#review-result-home").onclick = () => startStudy("review"), $("#review-result-retry").onclick = () => {
    const items = wrongRetryItems(exam.items, exam.answers);
    items.length && openWrongReview(items, "immediate", "직전 복습", !0);
  }, $("#review-result-new").onclick = () => openWrongReview(null, "review", "오답 목록", !0), bindResultExclusions(), globalThis.RailnoteContent?.bind?.();
}
function reviewHubCards(counts) {
  const summary = weaknessCounts(questions.filter(eligible));
  return `<div class="review-card-grid"><div class="exam-cards review-main-cards">
    <section class="dashboard-card wrong-review-card" aria-label="오답 문제">
      <div class="review-card-heading"><span class="card-icon">↺</span><h3>오답 문제</h3><strong>${counts.wrong}<small>문항</small></strong></div>
      <div class="wrong-review-actions"><button type="button" id="wrong-review-twenty" ${counts.wrong ? "" : "disabled"}>20문항 풀기</button><button type="button" id="wrong-review-all" ${counts.wrong ? "" : "disabled"}>전체 풀기</button></div>
    </section>
    <section class="dashboard-card hard-review-card" aria-label="어려운 문제">
      <div class="review-card-heading"><span class="card-icon">◇</span><h3>어려운 문제</h3><strong>${counts.hard}<small>문항</small></strong></div>
      <div class="hard-review-actions"><label for="review-sort">순서<select id="review-sort" aria-label="어려운 문제 순서"><option value="random">무작위 순서</option><option value="smart">추천 순서</option><option value="number">교재 순서</option></select></label><button type="button" data-review-mode="hard">풀기 →</button></div>
    </section></div><div class="exam-cards review-summary-cards"><button class="dashboard-card" id="weakness-summary-entry"><div class="review-card-heading"><span class="card-icon">▥</span><h3>나의 오답 요약</h3></div><span class="card-arrow">→</span></button><button class="dashboard-card" id="weakness-map"><div class="review-card-heading"><span class="card-icon">▤</span><h3>목차별 오답 · 어려운 문제</h3></div><strong>${summary.total}<small>문항</small></strong><span class="card-arrow">→</span></button></div></div>`;
}
function reviewExcludedHTML() {
  const excluded = questions.filter((q) => eligible(q) && record(q).everWrong && record(q).reviewExcluded);
  return `<details class="review-excluded"><summary>오답 목록에서 제외한 문항 · ${excluded.length}개</summary>${excluded.map((q) => `<div class="excluded-row"><span>${esc(q.question)}</span><button data-review-restore="${esc(q.id)}">복원</button></div>`).join("") || "<p>제외한 문항이 없습니다.</p>"}</details>`;
}
function bindReviewHub() {
  $("#weakness-summary-entry")?.addEventListener("click", openWeaknessSummary), $("#weakness-map")?.addEventListener("click", openWeaknessMap), $("#wrong-review-twenty")?.addEventListener("click", () => openWrongReview()), $("#wrong-review-all")?.addEventListener("click", openAllWrongReview), document.querySelectorAll("[data-review-restore]").forEach((b) => b.onclick = () => {
    setReviewExcluded(b.dataset.reviewRestore, !1), render();
  });
}
