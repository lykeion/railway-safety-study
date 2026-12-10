(function(g) {
  "use strict";
  const empty = () => ({ records: {}, examDate: "", sessions: {}, confirmedAnswers: {} }), clone = (x) => JSON.parse(JSON.stringify(x));
  function summaryLegacy(old = {}) {
    const attempts = Math.max(0, Number(old.summaryLegacyAttempts ?? (Number(old.attempts) || 0) - (Number(old.examAttempts) || 0)) || 0), correct = Math.min(attempts, Math.max(0, Number(old.summaryLegacyCorrect ?? (Number(old.correct) || 0) - (Number(old.examCorrect) || 0)) || 0));
    return { summaryLegacyAttempts: attempts, summaryLegacyCorrect: correct };
  }
  function summaryPerformance(old = {}) {
    const legacy = summaryLegacy(old), attempts = Math.max(0, Number(old.examAttempts) || 0);
    return { attempts: legacy.summaryLegacyAttempts + attempts, correct: legacy.summaryLegacyCorrect + Math.min(attempts, Math.max(0, Number(old.examCorrect) || 0)) };
  }
  function grade(old = {}, correct, now, eventId, mode, examContext = null) {
    old = { ...old, ...summaryLegacy(old) };
    const lastTime = Date.parse(old.lastAnsweredAt || ""), delayed = Number.isFinite(lastTime) && now - lastTime >= 864e5;
    if (mode === "immediate" || mode === "review" && !delayed) return { ...old, lastAnsweredAt: new Date(now).toISOString(), reviewAttempts: (old.reviewAttempts || 0) + 1, lastGradeEvent: eventId || old.lastGradeEvent };
    const retry = !!old.everWrong, last = Date.parse(old.lastAnsweredAt || ""), spaced = retry && Number.isFinite(last) && now - last >= 864e5;
    return { ...old, ...["mini", "full"].includes(examContext?.kind) && mode !== "review" ? { examAttempts: (old.examAttempts || 0) + 1, examCorrect: (old.examCorrect || 0) + (correct ? 1 : 0) } : {}, attempts: (old.attempts || 0) + 1, correct: (old.correct || 0) + (correct ? 1 : 0), everWrong: old.everWrong || !correct, reviewExcluded: correct ? !!old.reviewExcluded : !1, lastCorrect: correct, lastAnsweredAt: new Date(now).toISOString(), reviewAttempts: (old.reviewAttempts || 0) + (retry ? 1 : 0), reviewCorrect: (old.reviewCorrect || 0) + (retry && correct ? 1 : 0), reviewStreak: retry && correct ? (old.reviewStreak || 0) + 1 : 0, spacedAttempts: (old.spacedAttempts || 0) + (spaced ? 1 : 0), spacedCorrect: (old.spacedCorrect || 0) + (spaced && correct ? 1 : 0), spacedStreak: correct ? spaced ? (old.spacedStreak || 0) + 1 : old.spacedStreak || 0 : 0, lastGradeEvent: eventId || old.lastGradeEvent };
  }
  function compactSession(s, version) {
    return { version: 1, bookVersion: s.bookVersion || version, generationId: s.generationId || `${s.kind}:${s.startedAt}:legacy`, kind: s.kind, samplingVersion: s.samplingVersion || 1, ...s.feedbackMode ? { feedbackMode: s.feedbackMode } : {}, gradedIds: s.gradedIds || [], ...s.deleted ? { deleted: !0 } : {}, itemIds: s.itemIds || s.items.map((q) => q.id), overrides: s.overrides || Object.fromEntries((s.items || []).filter((q) => q.confirmed_answer_numbers).map((q) => [q.id, { confirmed_answer_numbers: q.confirmed_answer_numbers, answer: q.answer, needs_review: q.needs_review }])), answers: s.answers || [], index: s.index || 0, finished: !!s.finished, startedAt: s.startedAt, choiceOrders: s.choiceOrders || [] };
  }
  function replay(events, initial, allowImport = initial === void 0) {
    let state = initial ? clone(initial) : empty();
    const seen = /* @__PURE__ */ new Set(), grades = /* @__PURE__ */ new Set(), ordered = [...events].sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
    for (const e of ordered) {
      if (seen.has(e.id)) continue;
      seen.add(e.id);
      const p = e.payload;
      switch (e.type) {
        case "import":
          seen.size === 1 && allowImport && (state = clone(p));
          break;
        case "answer": {
          if (grades.has(p.gradeId)) break;
          if (grades.add(p.gradeId), state.records[p.id] = grade(state.records[p.id], p.correct, e.at, p.gradeId, p.mode, p.exam), p.exam) {
            const s = state.sessions[p.exam.kind];
            if (s?.generationId === p.exam.generationId) {
              const a = new Map(s.answers);
              p.exam.selection !== void 0 && a.set(p.id, p.exam.selection), s.answers = [...a], s.gradedIds = [.../* @__PURE__ */ new Set([...s.gradedIds, p.id])];
            }
          }
          break;
        }
        case "review-exclude":
          state.records[p.id] = { ...state.records[p.id] || {}, reviewExcluded: !!p.value };
          break;
        case "difficulty":
          state.records[p.id] = { ...state.records[p.id] || {}, difficulty: p.value };
          break;
        case "date":
          state.examDate = p.value;
          break;
        case "concept-reading":
          e.at >= (state.conceptReading?.at || 0) && (state.conceptReading = { position: clone(p), at: e.at });
          break;
        case "review":
          state.confirmedAnswers[p.id] = p.value;
          break;
        case "reset-wrong":
          for (const r of Object.values(state.records)) Object.assign(r, { everWrong: !1, reviewExcluded: !1, reviewAttempts: 0, reviewCorrect: 0, reviewStreak: 0, spacedAttempts: 0, spacedCorrect: 0, spacedStreak: 0 });
          break;
        case "reset-study":
          state.records = {}, state.sessions = {}, grades.clear();
          break;
        case "exam-start": {
          const s = clone(p), history = state.sessions._history || (state.sessions._history = { questions: {}, registered: {}, sequence: 0 });
          if (history.registered[s.kind] !== s.generationId) {
            const seq = ++history.sequence;
            for (const id of s.itemIds) {
              const r = history.questions[id] || { count: 0 };
              history.questions[id] = { count: r.count + 1, last: seq };
            }
            history.registered[s.kind] = s.generationId;
          }
          state.sessions[s.kind] = s;
          break;
        }
        case "exam-update": {
          const s = state.sessions[p.kind];
          if (!s || s.generationId !== p.generationId) break;
          if (p.deleted === !0) {
            s.deleted = !0;
            break;
          }
          if (s.deleted) break;
          const answers = new Map(s.answers);
          for (const [id, value] of p.answers || []) s.gradedIds.includes(id) || answers.set(id, value);
          s.answers = [...answers], s.gradedIds = [.../* @__PURE__ */ new Set([...s.gradedIds, ...p.gradedIds || []])], p.index !== void 0 && (s.index = p.index), s.finished = s.finished || !!p.finished;
          break;
        }
      }
    }
    return state;
  }
  async function pack(state) {
    const json = JSON.stringify(state);
    if (typeof CompressionStream > "u") return { encoding: "json", payload: json };
    const bytes = new Uint8Array(await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return { encoding: "gzip", payload: btoa(binary) };
  }
  async function unpack(value) {
    let json = value.payload;
    if (value.encoding === "gzip") {
      const bytes = Uint8Array.from(atob(json), (c) => c.charCodeAt(0));
      json = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
    }
    const state = JSON.parse(json);
    if (!state?.records || !state.sessions || !state.confirmedAnswers) throw Error("학습 요약 데이터가 올바르지 않습니다.");
    return state;
  }
  function parts(state) {
    const out = /* @__PURE__ */ new Map(), history = state.sessions._history?.questions || {};
    for (const id of /* @__PURE__ */ new Set([...Object.keys(state.records), ...Object.keys(state.confirmedAnswers), ...Object.keys(history)])) out.set("q~" + encodeURIComponent(id), { kind: "question", id, payload: JSON.stringify({ ...state.records[id] ? { record: state.records[id] } : {}, ...state.confirmedAnswers[id] ? { confirmation: state.confirmedAnswers[id] } : {}, ...history[id] ? { history: history[id] } : {} }) });
    for (const kind of ["mini", "full"]) state.sessions[kind] && out.set("s~" + kind, { kind: "session", id: kind, payload: JSON.stringify(state.sessions[kind]) });
    return out;
  }
  function restore(documents, meta) {
    const state = empty();
    state.examDate = meta.examDate || "", meta.conceptReading && (state.conceptReading = clone(meta.conceptReading));
    const history = meta.history ? { ...clone(meta.history), questions: {} } : null;
    for (const doc of documents.values()) {
      const value = JSON.parse(doc.payload);
      if (doc.kind === "question") {
        if (value.confirmation && (state.confirmedAnswers[doc.id] = value.confirmation), doc.epoch !== meta.epoch) continue;
        if (value.record) {
          const r = clone(value.record);
          doc.wrongEpoch !== meta.wrongEpoch && Object.assign(r, { everWrong: !1, reviewExcluded: !1, reviewAttempts: 0, reviewCorrect: 0, reviewStreak: 0, spacedAttempts: 0, spacedCorrect: 0, spacedStreak: 0 }), state.records[doc.id] = r;
        }
        history && value.history && (history.questions[doc.id] = value.history);
      } else doc.kind === "session" && doc.epoch === meta.epoch && (state.sessions[doc.id] = value);
    }
    return history && (state.sessions._history = history), state;
  }
  const api = { empty, grade, summaryPerformance, compactSession, replay, pack, unpack, parts, restore, historyMeta: (state) => {
    const h = state.sessions._history;
    return h ? { sequence: h.sequence, registered: h.registered } : null;
  } };
  g.RailnoteModel = api, typeof module < "u" && (module.exports = api);
})(globalThis);
