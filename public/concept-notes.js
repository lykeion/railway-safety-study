function conceptTree() {
  const bySource = /* @__PURE__ */ new Map(), byChapter = /* @__PURE__ */ new Map(), tree = conceptCatalog().map((part) => ({ ...part, chapters: part.chapters.map((chapter) => {
    const items = [];
    return chapter.source && bySource.set(chapter.source.replace(/\\/g, "/"), items), byChapter.set(part.number + ":" + chapter.number, items), { ...chapter, questions: items };
  }) }));
  for (const q of questions) {
    if (!eligible(q)) continue;
    const scope = conceptQuestionScope(q);
    ((q.source_relative_path ? bySource.get(q.source_relative_path.replace(/\\/g, "/")) : null) || byChapter.get(scope.part + ":" + scope.chapter))?.push(q);
  }
  return tree;
}
function conceptChapterLabel(chapter) {
  return chapter.displayLabel || `${chapter.number}장 · ${chapter.title}`;
}
function conceptUniqueQuestions(items) {
  return uniquePracticeQuestions(items);
}
let conceptLocation = null, conceptQuery = "";
const CONCEPT_SEARCH_PAGE_SIZE = 10;
let conceptSearchPage = 1, conceptSearchKey = "";
const conceptExpandedParts = /* @__PURE__ */ new Set();
let weaknessLocation = null, weaknessOrigin = "weakness";
function conceptReaderStorageKey() {
  const key = "railnote-concept-reader-v1:" + learningOwner();
  return globalThis.RailnoteExamContext?.localKey?.(key) || `${globalThis.RailnoteExamContext?.id || "railway-safety"}:${key}`;
}
const conceptReadingVisits = /* @__PURE__ */ new Map();
function cacheConceptReadingPosition(position) {
  try {
    const key = conceptReaderStorageKey(), value = JSON.stringify(position);
    localStorage.getItem(key) !== value && localStorage.setItem(key, value);
  } catch {
  }
}
function readConceptReadingPosition() {
  const state = globalThis.RailnoteCloud?.state?.() || globalThis.RailnoteCloud?.initial;
  if (state?.conceptReading?.position) return cacheConceptReadingPosition(state.conceptReading.position), state.conceptReading.position;
  try {
    return JSON.parse(localStorage.getItem(conceptReaderStorageKey()) || "null");
  } catch {
    return null;
  }
}
function saveConceptReadingPosition(page) {
  if (!conceptLocation || !page) return;
  const location = conceptLocation, saved = { part: location.part, chapter: location.chapter, index: location.index, tag: page.tag, pageChapter: page.chapter.number }, key = conceptReaderStorageKey(), signature = JSON.stringify(saved);
  if (conceptReadingVisits.get(key) === signature) return;
  conceptReadingVisits.set(key, signature), cacheConceptReadingPosition(saved);
  const cloud = globalThis.RailnoteCloud, current = cloud?.state?.()?.conceptReading || cloud?.initial?.conceptReading;
  cloud && !Object.keys(saved).every((field) => current?.position?.[field] === saved[field]) && cloud.emit?.("concept-reading", saved);
}
function conceptReadingTarget(saved = readConceptReadingPosition()) {
  try {
    if (!saved || !Number.isInteger(saved.index) || saved.index < 0) return null;
    const scopeNumber = (value) => value === null || Number.isInteger(value) && value > 0;
    if (!Number.isInteger(saved.part) || saved.part < 1 || !scopeNumber(saved.chapter)) return null;
    const part = conceptTree().find((part2) => part2.number === saved.part);
    if (!part) return null;
    const pages = conceptPages(part, saved.chapter), index = saved.tag ? pages.findIndex((page2) => page2.tag === saved.tag && page2.chapter.number === saved.pageChapter) : saved.index, page = pages[index], location = { part: saved.part, chapter: saved.chapter, index };
    return page ? { location, position: { ...location, tag: page.tag, pageChapter: page.chapter.number }, label: `${page.tag} · ${part.title} ${page.chapter.number}장` } : null;
  } catch {
    return null;
  }
}
async function migrateConceptReadingPosition() {
  const cloud = globalThis.RailnoteCloud, key = conceptReaderStorageKey();
  if (!cloud || await cloud.ready !== !0 || cloud !== globalThis.RailnoteCloud || key !== conceptReaderStorageKey() || cloud.state?.()?.conceptReading) return;
  const target = conceptReadingTarget();
  target && cloud.emit?.("concept-reading", target.position);
}
function conceptContinueHTML() {
  const target = conceptReadingTarget();
  return target ? `<button type="button" id="concept-continue" class="concept-continue" aria-label="이어 공부하기 · ${esc(target.label)}" title="${esc(target.label)}"><strong>이어 공부하기</strong><span class="concept-continue-location">${esc(target.label)}</span><span aria-hidden="true">→</span></button>` : "";
}
function bindConceptContinue() {
  $("#concept-continue")?.addEventListener("click", () => {
    const target = conceptReadingTarget();
    target && (conceptLocation = target.location, view = "concepts", related = null, render(), $("main").scrollIntoView({ block: "start" }));
  });
}
function conceptOutlineToolsHTML(searchLabel) {
  const resume = conceptContinueHTML();
  return `<div class="concept-outline-tools"><div id="concept-continue-slot"${resume ? "" : " hidden"}>${resume}</div><div class="concept-concept-search"><input class="search" id="concept-search" type="search" placeholder="개념 검색" aria-label="${esc(searchLabel)}" value="${esc(conceptQuery)}"><button type="button" id="concept-search-clear" aria-label="검색어 지우기"${conceptQuery ? "" : " hidden"}>지우기</button></div></div>${conceptProgressStatusHTML()}`;
}
let conceptProgressStore = null, conceptProgressLoading = !1, conceptProgressState = { completed: {}, ready: !1, saving: !1, message: "" };
function localConceptProgressStore() {
  const storageKey = globalThis.RailnoteExamContext?.localKey?.("railnote-concept-checks-v1") || "railnote-concept-checks-v1";
  let completed;
  try {
    completed = JSON.parse(localStorage.getItem(storageKey) || "{}");
  } catch {
    completed = {};
  }
  (!completed || typeof completed != "object" || Array.isArray(completed)) && (completed = {});
  let notify = () => {
  }, message = "";
  const state = () => ({ completed: { ...completed }, ready: !0, saving: !1, message });
  return { state, subscribe(fn) {
    notify = fn, fn(state());
  }, async set(chapters, value) {
    const next = { ...completed };
    for (const { part, chapter } of chapters) next[`${part}-${chapter}`] = !!value;
    try {
      localStorage.setItem(storageKey, JSON.stringify(next)), completed = next, message = "";
    } catch (error) {
      throw message = "공부 체크를 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.", notify(state()), error;
    }
    notify(state());
  }, close() {
    notify = () => {
    };
  } };
}
function conceptCheckHTML(part, chapter = null, sourcePart = null) {
  const scope = chapter === null ? `${part}편 전체` : `${part}편 ${chapter}장`;
  return `<label class="concept-study-check"><input type="checkbox" data-concept-check="${part}" ${chapter === null ? "" : `data-concept-chapter="${chapter}"`} aria-label="${scope} 공부 완료" disabled><span>${chapter === null ? "편 전체 공부 완료" : "공부 완료"}</span></label>`;
}
function conceptProgressStatusHTML() {
  return '<p class="concept-progress-status" data-concept-status role="status" aria-live="polite" hidden></p><button type="button" data-concept-retry hidden>공부 체크 다시 연결</button>';
}
function conceptScopeChapters(part, chapter = null, sourcePart = null, catalog = conceptCatalog()) {
  return catalog.find((p) => p.number === part)?.chapters.filter((c) => (chapter === null || c.number === chapter) && (sourcePart === null || c.sourcePart === sourcePart)) || [];
}
function conceptScopeProgress(part, chapter = null, sourcePart = null, catalog = conceptCatalog()) {
  const chapters = conceptScopeChapters(part, chapter, sourcePart, catalog), count = chapters.filter((c) => conceptProgressState.completed[`${part}-${c.number}`]).length;
  return { count, total: chapters.length, checked: chapters.length > 0 && count === chapters.length };
}
function updateConceptProgressUI() {
  let catalog;
  const scopes = /* @__PURE__ */ new Map(), progressFor = (part, chapter = null, sourcePart = null) => {
    const key = `${part}:${chapter}:${sourcePart}`;
    return scopes.has(key) || scopes.set(key, conceptScopeProgress(part, chapter, sourcePart, catalog ||= conceptCatalog())), scopes.get(key);
  }, hasProgress = conceptProgressState.ready || Object.keys(conceptProgressState.completed).length > 0;
  document.querySelectorAll("[data-concept-check]").forEach((input) => {
    const progress = progressFor(Number(input.dataset.conceptCheck), input.dataset.conceptChapter ? Number(input.dataset.conceptChapter) : null, input.dataset.conceptSourcePart ? Number(input.dataset.conceptSourcePart) : null);
    input.checked = progress.checked, input.indeterminate = progress.count > 0 && !progress.checked, input.disabled = !conceptProgressState.ready || conceptProgressState.saving;
  }), document.querySelectorAll("[data-concept-scope]").forEach((row) => {
    const progress = progressFor(Number(row.dataset.conceptScope), row.dataset.conceptChapter ? Number(row.dataset.conceptChapter) : null, row.dataset.conceptSourcePart ? Number(row.dataset.conceptSourcePart) : null);
    row.classList.toggle("concept-studied", progress.checked);
  }), document.querySelectorAll("[data-concept-count]").forEach((label) => {
    const progress = progressFor(Number(label.dataset.conceptCount), null, label.dataset.conceptSourcePart ? Number(label.dataset.conceptSourcePart) : null);
    label.textContent = hasProgress ? `${progress.count} / ${progress.total}장 공부 완료` : "", label.hidden = !label.textContent;
  });
  const message = String(conceptProgressState.message || ""), failure = /못|실패|오류|연결 대기|failed|error/i.test(message);
  document.querySelectorAll("[data-concept-status]").forEach((label) => {
    label.textContent = failure ? message : "", label.hidden = !failure;
  }), document.querySelectorAll("[data-concept-retry]").forEach((button) => {
    button.hidden = !!conceptProgressStore || conceptProgressLoading || !globalThis.RailnoteCloud?.openConceptProgress, button.onclick = ensureConceptProgress;
  });
}
async function ensureConceptProgress() {
  if (!(conceptProgressStore || conceptProgressLoading)) {
    if (!globalThis.RailnoteCloud?.openConceptProgress) {
      conceptProgressStore = localConceptProgressStore(), conceptProgressStore.subscribe((state) => {
        conceptProgressState = state, updateConceptProgressUI();
      }), updateConceptProgressUI();
      return;
    }
    conceptProgressLoading = !0, conceptProgressState.message = "", updateConceptProgressUI();
    try {
      conceptProgressStore = await RailnoteCloud.openConceptProgress(), conceptProgressStore.subscribe((state) => {
        conceptProgressState = state, updateConceptProgressUI();
      });
    } catch {
      conceptProgressState.message = "공부 체크에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 연결해 주세요.";
    } finally {
      conceptProgressLoading = !1, updateConceptProgressUI();
    }
  }
}
function bindConceptProgress() {
  document.querySelectorAll("[data-concept-check]").forEach((input) => {
    input.onchange = async () => {
      const value = input.checked, part = Number(input.dataset.conceptCheck), chapter = input.dataset.conceptChapter ? Number(input.dataset.conceptChapter) : null, sourcePart = input.dataset.conceptSourcePart ? Number(input.dataset.conceptSourcePart) : null, chapters = conceptScopeChapters(part, chapter, sourcePart).map((c) => ({ part, chapter: c.number }));
      updateConceptProgressUI();
      try {
        await conceptProgressStore?.set(chapters, value);
      } catch {
      }
    };
  }), updateConceptProgressUI(), ensureConceptProgress();
}
function conceptPages(part, chapterNumber = null) {
  return part.chapters.filter((c) => chapterNumber === null || c.number === chapterNumber).flatMap((chapter) => {
    const groups = /* @__PURE__ */ new Map();
    for (const q of chapter.questions) for (const tag of new Set(q.concept_tags?.length ? q.concept_tags : ["기타"])) groups.has(tag) || groups.set(tag, []), groups.get(tag).push(q);
    return [...groups].map(([tag, questions2]) => ({ part, chapter, tag, questions: questions2 }));
  });
}
function prepareLearningScreen(title) {
  setQuestionLayout(!1), $("#page-title").textContent = title, $("#stats").hidden = !0, $("#dashboard").hidden = !0, $(".workspace").hidden = !1, $(".toolbar").hidden = !0, $(".filterbar").hidden = !0;
}
function studyFromOutline(items, label, returnTo, round = null, fresh = !1) {
  return beginPracticeSession("all", { label, ids: items.map((q) => q.id), returnTo, round, policyScope: null }, fresh);
}
function returnToLearningScreen() {
  const target = related?.returnTo;
  target && (savePracticeSession(), view = target, related = null, render(), $("main").scrollIntoView({ block: "start" }));
}
function openConceptChapter(part, chapter = null, index = 0) {
  conceptLocation = { part, chapter, index }, view = "concepts", render(), $("main").scrollIntoView({ block: "start" });
}
function practiceConceptScope(partNumber, chapterNumber = null) {
  const part = conceptTree().find((p) => p.number === partNumber);
  if (!part) return;
  const chapters = part.chapters.filter((c) => chapterNumber === null || c.number === chapterNumber), items = [...new Map(chapters.flatMap((c) => c.questions).map((q) => [q.id, q])).values()], label = chapterNumber === null ? part.title : `${part.title} · ${chapterNumber}장 ${chapters[0]?.title || ""}`;
  items.length && (conceptLocation = null, startConceptRound(items, label));
}
function startConceptRound(items, label, mode = null) {
  return studyFromOutline(items, label, "concepts", { mode, finished: !1 }, mode === "immediate");
}
function renderConceptRound() {
  if (savePracticeSession(), related.round.finished) {
    renderConceptRoundResult();
    return;
  }
  const index = queue.findIndex((q2) => q2.id === currentId), q = queue[index];
  renderQuestionScreen({ title: related.label + (related.round.mode === "immediate" ? " · 오답 다시 풀기" : ""), items: queue, index, selection: selected, locked: graded, result: q && graded ? answerHTML(q, selected, !0) : "", onSelect: (n) => {
    graded || !q || (selected = toggleAnswer(q, selected, n), isMultiple(q) ? renderConceptRound() : submitAnswer(q));
  }, onConfirm: q && isMultiple(q) ? () => submitAnswer(q) : null, onMove: go, onBack: returnToLearningScreen, onRestart: restartPracticeSession, onSubmit: finishConceptRound });
}
function finishConceptRound() {
  if (!related?.round || !queue.length) return;
  const missing = queue.findIndex((q) => !responses.has(q.id));
  if (missing >= 0) {
    go(missing);
    return;
  }
  related.round.finished = !0, savePracticeSession(), renderConceptRoundResult();
}
function conceptRoundReadingTargets() {
  const origin = conceptLocation || null;
  if (!origin || !Number.isInteger(origin.index) || origin.index < 0) return { previous: null, next: null };
  let pages;
  {
    const part = conceptTree().find((p) => p.number === origin.part);
    pages = part ? conceptPages(part, origin.chapter) : [];
  }
  if (!pages[origin.index]) return { previous: null, next: null };
  const next = origin.index + 1 < pages.length ? { ...origin, index: origin.index + 1 } : null;
  return { previous: { ...origin }, next };
}
function openConceptRoundReading(next = !1) {
  const targets = conceptRoundReadingTargets(), target = next ? targets.next : targets.previous;
  if (!target) {
    next || returnToLearningScreen();
    return;
  }
  savePracticeSession(), conceptLocation = target, view = "concepts", related = null, render(), $("main").scrollIntoView({ block: "start" });
}
function renderConceptRoundResult() {
  setResultLayout();
  const label = related.label, answers = new Map(queue.map((q) => [q.id, responses.get(q.id)?.selected])), wrong = queue.filter((q) => !isCorrectAnswer(q, answers.get(q.id))), total = queue.length, correct = total - wrong.length, reading = conceptRoundReadingTargets(), title = related.round.mode === "immediate" ? "오답 다시 풀기 결과" : "개념 노트 문제 풀이 결과", retry = wrongRetryItems(queue, answers);
  $("#dashboard").innerHTML = `${resultHero({ title, score: total ? correct / total * 100 : 0, total, correct, status: wrong.length ? "풀이 완료" : "모두 정답", note: label, session: { kind: "concept", items: queue, answers } })}<section class="dashboard-info result-details"><div class="exam-actions concept-result-actions">
    <button id="concept-result-back"><span aria-hidden="true">←</span><span>${reading.previous ? "이전 개념 다시보기" : "개념 목차로 돌아가기"}</span></button>
    <button id="concept-result-wrong" class="primary" ${retry.length ? "" : "disabled"}><span>이번 회차 오답만 다시 풀기</span><small>${retry.length}문항</small></button>
    <button id="concept-result-next"${reading.next ? "" : " disabled"}><span>다음 개념 보기</span><span aria-hidden="true">→</span></button>
    </div></section>${queue.map((q, i) => `<details class="concept"><summary>${i + 1}. ${isCorrectAnswer(q, answers.get(q.id)) ? "정답" : "오답"} · ${esc(q.question)}</summary>
    <p>내 선택: ${answerLabel(q, answers.get(q.id))} / 정답: ${answerLabel(q, answerNumbers(q))}</p>
    ${answerHTML(q, answers.get(q.id))}</details>`).join("")}`, $("#concept-result-back").onclick = () => openConceptRoundReading(), $("#concept-result-next").onclick = () => openConceptRoundReading(!0), $("#concept-result-wrong").onclick = () => {
    const items = wrongRetryItems(queue, answers);
    items.length && startConceptRound(items, label, "immediate");
  }, globalThis.RailnoteContent?.bind?.();
}
function conceptSearchHighlight(text, query) {
  const value = String(text || ""), needle = String(query || "").toLowerCase();
  if (!needle) return esc(value);
  let cursor = 0, html = "", hit;
  const lower = value.toLowerCase();
  for (; (hit = lower.indexOf(needle, cursor)) !== -1; ) html += esc(value.slice(cursor, hit)) + `<mark>${esc(value.slice(hit, hit + needle.length))}</mark>`, cursor = hit + needle.length;
  return html + esc(value.slice(cursor));
}
function conceptSearchGroups(tree, query) {
  const needle = query.trim().toLowerCase(), matches = (text) => String(text || "").toLowerCase().includes(needle);
  return needle ? tree.flatMap((part) => part.chapters.flatMap((chapter) => {
    const pages = conceptPages(part, chapter.number).map((page, index) => {
      const body = page.questions.map((q) => `${q.question || ""} ${q.explanation || ""}`).join(" ").replace(/\s+/g, " ").trim(), hit = body.toLowerCase().indexOf(needle), start = Math.max(0, hit - 36), end = Math.min(body.length, hit + needle.length + 90);
      return { ...page, index, body, snippet: hit < 0 ? "" : `${start ? "…" : ""}${body.slice(start, end)}${end < body.length ? "…" : ""}` };
    }).filter((page) => matches(page.tag) || matches(page.body));
    return pages.length ? [{ part, chapter, pages }] : [];
  })) : [];
}
function resetConceptSearchPage() {
  conceptSearchPage = 1, conceptSearchKey = "";
}
function pageConceptSearchGroups(groups, field, query) {
  const key = `${globalThis.RailnoteExamContext?.id || "railway-safety"}:${query.trim().toLocaleLowerCase()}`;
  key !== conceptSearchKey && (conceptSearchPage = 1, conceptSearchKey = key);
  const total = groups.reduce((count, group) => count + group[field].length, 0), pages = Math.max(1, Math.ceil(total / CONCEPT_SEARCH_PAGE_SIZE));
  conceptSearchPage = Math.max(1, Math.min(pages, Math.trunc(Number(conceptSearchPage)) || 1));
  const start = (conceptSearchPage - 1) * CONCEPT_SEARCH_PAGE_SIZE, end = Math.min(total, start + CONCEPT_SEARCH_PAGE_SIZE);
  let offset = 0;
  const visible = [];
  for (const group of groups) {
    const items = group[field].slice(Math.max(0, start - offset), Math.max(0, end - offset));
    if (items.length && visible.push({ ...group, [field]: items }), offset += group[field].length, offset >= end) break;
  }
  return { groups: visible, total, start: total ? start + 1 : 0, end, page: conceptSearchPage, pages };
}
function renderConceptSearchPagination(result, refresh) {
  const root = $("#concept-search-pagination");
  if (root.hidden = result.pages <= 1, root.hidden) {
    root.innerHTML = "";
    return;
  }
  const windowStart = (count) => Math.max(1, Math.min(result.page - Math.floor(count / 2), result.pages - count + 1)), first = windowStart(5), compactFirst = windowStart(3), numbers = Array.from({ length: Math.min(5, result.pages) }, (_, i) => first + i);
  root.innerHTML = `<nav class="concept-search-pagination" aria-label="개념 검색 결과 페이지"><span class="concept-page-range" role="status">총 ${result.total}개 중 ${result.start}–${result.end}개</span><div class="concept-page-controls"><button type="button" class="concept-page-button concept-page-direction" data-search-page="${result.page - 1}" aria-controls="concept-list" aria-label="이전 검색 결과 페이지"${result.page === 1 ? " disabled" : ""}><span aria-hidden="true">←</span><span class="concept-page-direction-label">이전</span></button>${numbers.map((page) => `<button type="button" class="concept-page-button${page < compactFirst || page > compactFirst + 2 ? " is-wide-page" : ""}" data-search-page="${page}" aria-controls="concept-list" aria-label="검색 결과 ${page}페이지"${page === result.page ? ' aria-current="page"' : ""}>${page}</button>`).join("")}<button type="button" class="concept-page-button concept-page-direction" data-search-page="${result.page + 1}" aria-controls="concept-list" aria-label="다음 검색 결과 페이지"${result.page === result.pages ? " disabled" : ""}><span class="concept-page-direction-label">다음</span><span aria-hidden="true">→</span></button></div></nav>`, document.querySelectorAll("[data-search-page]").forEach((button) => {
    button.onclick = () => {
      const page = Number(button.dataset.searchPage);
      if (page < 1 || page > result.pages || page === result.page) return;
      conceptSearchPage = page, refresh();
      const list = $("#concept-list");
      list.focus?.({ preventScroll: !0 }), list.scrollIntoView({ block: "start" });
    };
  });
}
function clearConceptSearchPagination() {
  resetConceptSearchPage(), $("#concept-search-pagination").hidden = !0, $("#concept-search-pagination").innerHTML = "";
}
function renderConceptSearch(tree, query) {
  const result = pageConceptSearchGroups(conceptSearchGroups(tree, query), "pages", query), groups = result.groups, found = result.total;
  $("#concept-list").innerHTML = groups.map(({ part, chapter, pages }) => `<section class="concept-search-group"><header><p class="concept-search-path">${conceptSearchHighlight(part.title, query)}</p><h3><span class="concept-search-title">${conceptSearchHighlight(`${chapter.number}장 ${chapter.title}`, query)}</span><span class="concept-search-count">${pages.length}개념</span></h3></header><ol class="concept-concept-hits">${pages.map((page) => `<li><button type="button" data-concept-page="${page.index}" data-concept-page-part="${part.number}" data-concept-page-chapter="${chapter.number}" aria-label="${esc(`${part.title} ${chapter.number}장 ${page.index + 1}. ${page.tag} 열기`)}"><span class="concept-hit-number">${page.index + 1}</span><span class="concept-hit-copy"><strong>${conceptSearchHighlight(page.tag, query)}</strong>${page.snippet ? `<span class="concept-hit-snippet">${conceptSearchHighlight(page.snippet, query)}</span>` : ""}</span><span class="concept-hit-arrow" aria-hidden="true">→</span></button></li>`).join("")}</ol></section>`).join("") || '<div class="empty">검색 결과가 없습니다.</div>', $("#concept-search-status").textContent = `검색된 개념 ${found}개`, $("#concept-search-status").hidden = !1, renderConceptSearchPagination(result, () => renderConceptSearch(tree, query)), document.querySelectorAll("[data-concept-page]").forEach((button) => {
    button.onclick = () => openConceptChapter(Number(button.dataset.conceptPagePart), Number(button.dataset.conceptPageChapter), Number(button.dataset.conceptPage));
  });
}
function renderConcepts() {
  prepareLearningScreen("개념 노트");
  const tree = conceptTree();
  if (conceptLocation) {
    const part = tree.find((p) => p.number === conceptLocation.part), pages = part ? conceptPages(part, conceptLocation.chapter) : [];
    if (pages.length) {
      renderConceptReader(pages);
      return;
    }
    conceptLocation = null;
  }
  $("#content").innerHTML = conceptOutlineToolsHTML("개념 검색") + '<p class="muted" id="concept-search-status" role="status" hidden></p><div id="concept-list" class="concept-concept-outline" tabindex="-1" aria-label="개념 검색 결과와 목차"></div><div id="concept-search-pagination" hidden></div>';
  const list = () => {
    const query = conceptQuery.trim().toLowerCase();
    if (query) {
      renderConceptSearch(tree, query);
      return;
    }
    clearConceptSearchPagination(), $("#concept-search-status").textContent = "", $("#concept-search-status").hidden = !0, $("#concept-list").innerHTML = tree.map((part) => {
      const chapters = part.chapters;
      if (!chapters.length) return "";
      const expanded = conceptExpandedParts.has(part.number), total = part.chapters.reduce((n, c) => n + c.questions.length, 0);
      return `<section class="outline-part"><div class="outline-heading" data-concept-scope="${part.number}"><div class="concept-part-title"><h2><button class="concept-part-toggle" data-toggle-part="${part.number}" aria-expanded="${expanded}" aria-controls="concept-chapters-${part.number}">${esc(part.title)} <span>${expanded ? "접기 ▴" : "펼치기 ▾"}</span></button></h2><small class="concept-completion-count" data-concept-count="${part.number}"></small></div><div class="concept-scope-actions">${conceptCheckHTML(part.number)}<button data-learn-part="${part.number}" ${total ? "" : "disabled"}>이 편 순서대로 학습 →</button><button data-practice-part="${part.number}" ${total ? "" : "disabled"}>이 편 전체 ${total}문항 풀기 →</button></div></div><div class="outline-chapters" id="concept-chapters-${part.number}" ${expanded ? "" : "hidden"}>${chapters.map((chapter) => {
        const count = conceptPages(part, chapter.number).length;
        return `<div class="outline-chapter concept-chapter-row" data-concept-scope="${part.number}" data-concept-chapter="${chapter.number}"><div class="concept-chapter-title"><span><b>${chapter.number}장 · ${esc(chapter.title)}</b><small>${count ? `${count}개념 · ${chapter.questions.length}문항` : "데이터 준비 중"}</small></span>${conceptCheckHTML(part.number, chapter.number)}</div><div class="concept-scope-actions"><button data-learn-part="${part.number}" data-learn-chapter="${chapter.number}" ${count ? "" : "disabled"}>개념학습 →</button><button data-practice-part="${part.number}" data-practice-chapter="${chapter.number}" ${chapter.questions.length ? "" : "disabled"}>이 장 전체 ${chapter.questions.length}문항 풀기 →</button></div></div>`;
      }).join("")}</div></section>`;
    }).join("") || '<div class="empty">검색 결과가 없습니다.</div>', document.querySelectorAll("[data-learn-part]").forEach((b) => b.onclick = () => openConceptChapter(Number(b.dataset.learnPart), b.dataset.learnChapter ? Number(b.dataset.learnChapter) : null)), document.querySelectorAll("[data-toggle-part]").forEach((b) => b.onclick = () => {
      const part = Number(b.dataset.togglePart), expanded = !conceptExpandedParts.has(part);
      expanded ? conceptExpandedParts.add(part) : conceptExpandedParts.delete(part), b.setAttribute("aria-expanded", String(expanded)), b.querySelector("span").textContent = expanded ? "접기 ▴" : "펼치기 ▾", $(`#concept-chapters-${part}`).hidden = !expanded;
    }), document.querySelectorAll("[data-practice-part]").forEach((b) => b.onclick = () => practiceConceptScope(Number(b.dataset.practicePart), b.dataset.practiceChapter ? Number(b.dataset.practiceChapter) : null)), bindConceptProgress();
  };
  list(), bindConceptContinue(), $("#concept-search").oninput = (e) => {
    conceptQuery = e.target.value, resetConceptSearchPage(), $("#concept-search-clear").hidden = !conceptQuery, list();
  }, $("#concept-search-clear").onclick = () => {
    conceptQuery = "", $("#concept-search").value = "", $("#concept-search-clear").hidden = !0, list(), $("#concept-search").focus?.();
  };
}
function renderConceptReader(pages) {
  conceptLocation.index = Math.max(0, Math.min(pages.length - 1, conceptLocation.index));
  const index = conceptLocation.index, page = pages[index];
  saveConceptReadingPosition(page);
  const label = `${page.part.title} · ${page.chapter.number}장 ${page.chapter.title}`;
  $("#content").innerHTML = `<div class="learning-top"><button id="concept-back">← ${conceptQuery.trim() ? "검색 결과" : "개념 목차"}</button><span>${index + 1} / ${pages.length}개념</span></div>
    <section class="concept-reader" data-concept-scope="${page.part.number}" data-concept-chapter="${page.chapter.number}"><div class="concept-chapter-title"><p class="muted">${esc(label)}</p>${conceptCheckHTML(page.part.number, page.chapter.number)}</div>${conceptProgressStatusHTML()}<h2>${esc(page.tag)}</h2>
    <label class="concept-jump">내용 이동 <select id="concept-jump" aria-label="학습할 개념 선택">${pages.map((p, i) => `<option value="${i}" ${i === index ? "selected" : ""}>${i + 1}. ${p.chapter.number}장 · ${esc(p.tag)}</option>`).join("")}</select></label>
    ${page.questions.map((q) => `<article class="concept-body"><p class="muted">문제 ${q.original_question_number} · p.${(q.printed_pages || []).join(", ")}</p><h3>${esc(q.question)}</h3>${renderExplanationTabs(q, null, `<p>${esc(q.explanation || "별도 해설 없음")}</p>${(q.assets || []).map((a) => `<img class="exam-asset" ${imageAttributes(q, a)} alt="교재 해설 표" loading="lazy">`).join("")}`)}</article>`).join("")}
    <button id="concept-practice">이 개념 관련 문제 ${page.questions.length}문항 풀기 →</button></section>
    <div class="learning-navigation"><button id="concept-prev" ${index ? "" : "disabled"}>← 이전 개념</button><span>${index + 1} / ${pages.length}</span><button id="concept-next" class="primary">${index === pages.length - 1 ? "학습 마치기 →" : "다음 개념 →"}</button></div>`;
  const back = () => {
    conceptLocation = null, renderConcepts(), $("main").scrollIntoView({ block: "start" });
  }, move = (i) => {
    conceptLocation.index = i, renderConcepts(), $("main").scrollIntoView({ block: "start" });
  };
  $("#concept-back").onclick = back, $("#concept-prev").onclick = () => {
    index > 0 && move(index - 1);
  }, $("#concept-next").onclick = () => index === pages.length - 1 ? back() : move(index + 1), $("#concept-jump").onchange = (e) => move(Number(e.target.value)), $("#concept-practice").onclick = () => studyFromOutline(page.questions, `${label} · ${page.tag}`, "concepts"), globalThis.RailnoteContent?.bind?.(), bindConceptProgress();
}
function weaknessCounts(items) {
  let wrong = 0, hard = 0, total = 0;
  for (const q of conceptUniqueQuestions(items)) {
    const r = record(q), w = !!r.everWrong, h = r.difficulty === "hard";
    wrong += w, hard += h, total += w || h;
  }
  return { wrong, hard, total };
}
function openWeaknessMap() {
  weaknessOrigin = "weakness", weaknessLocation = null, view = "weakness", related = null, render(), $("main").scrollIntoView({ block: "start" });
}
function renderWeaknessMap() {
  prepareLearningScreen("목차별 오답 · 어려운 문제");
  const tree = conceptTree();
  if (weaknessLocation) {
    const part = tree.find((p) => p.number === weaknessLocation.part), chapter = part?.chapters.find((c) => c.number === weaknessLocation.chapter);
    if (chapter) {
      renderWeaknessChapter(part, chapter);
      return;
    }
    weaknessLocation = null;
  }
  const all = tree.flatMap((p) => p.chapters.flatMap((c) => c.questions)), totals = weaknessCounts(all);
  $("#content").innerHTML = `<div class="learning-top"><button id="weakness-back">← 오답 · 복습</button><button id="weakness-summary">나의 오답 요약 →</button><span>전체 ${totals.total}문항</span></div>
    <div class="learning-intro"><h2>목차별 복습 현황</h2><p>오답 이력 ${totals.wrong}문항 · 어려움 ${totals.hard}문항</p></div>
    ${tree.map((part) => {
    const counts = weaknessCounts(part.chapters.flatMap((c) => c.questions));
    return `<section class="outline-part"><div class="outline-heading"><h2>${esc(part.title)}</h2><span>오답 ${counts.wrong} · 어려움 ${counts.hard}</span></div><div class="outline-chapters">${part.chapters.map((chapter) => {
      const c = weaknessCounts(chapter.questions);
      return `<button class="outline-chapter" data-weak-part="${part.number}" data-weak-chapter="${chapter.number}" ${c.total ? "" : "disabled"}><span><b>${esc(conceptChapterLabel(chapter))}</b><small>전체 ${c.total}문항</small></span><span class="weakness-badges"><span class="wrong-badge">오답 ${c.wrong}</span><span class="hard-badge">어려움 ${c.hard}</span><span aria-hidden="true">→</span></span></button>`;
    }).join("")}</div></section>`;
  }).join("")}`, $("#weakness-back").onclick = () => startStudy("review"), $("#weakness-summary").onclick = openWeaknessSummary, document.querySelectorAll("[data-weak-part]").forEach((b) => b.onclick = () => {
    weaknessLocation = { part: Number(b.dataset.weakPart), chapter: Number(b.dataset.weakChapter), mode: "all" }, renderWeaknessMap(), $("main").scrollIntoView({ block: "start" });
  });
}
function renderWeaknessChapter(part, chapter) {
  const counts = weaknessCounts(chapter.questions), mode = weaknessLocation.mode, items = chapter.questions.filter((q) => {
    const r = record(q);
    return mode === "wrong" ? r.everWrong : mode === "hard" ? r.difficulty === "hard" : r.everWrong || r.difficulty === "hard";
  }), label = `${part.title} · ${conceptChapterLabel(chapter)}`;
  $("#content").innerHTML = `<div class="learning-top"><button id="weakness-toc">← ${weaknessOrigin === "weakness-summary" ? "나의 오답 요약" : "목차별 현황"}</button><span>${items.length}문항</span></div>
    <section class="learning-intro"><p class="muted">${esc(part.title)}</p><h2>${esc(conceptChapterLabel(chapter))}</h2>
    <div class="weakness-filters">${[["all", "전체", counts.total], ["wrong", "오답 이력", counts.wrong], ["hard", "어려움", counts.hard]].map(([value, title, count]) => `<button data-weak-filter="${value}" aria-pressed="${mode === value}">${title} ${count}</button>`).join("")}</div>
    <div class="exam-actions"><button id="weakness-practice" class="primary" ${items.length ? "" : "disabled"}>선택한 ${items.length}문항 풀기 →</button><button id="weakness-concepts">이 장 개념학습 →</button></div></section>
    <div class="weakness-questions">${items.map((q, i) => {
    const r = record(q);
    return `<article class="weakness-question"><div><p class="muted">문제 ${q.original_question_number} · p.${(q.printed_pages || []).join(", ")}</p><h3>${esc(q.question)}</h3><div class="weakness-badges">${r.everWrong ? '<span class="wrong-badge">오답 이력</span>' : ""}${r.difficulty === "hard" ? '<span class="hard-badge">어려움</span>' : ""}${r.reviewExcluded ? '<span class="muted">오답 목록에서 제외됨</span>' : ""}</div></div><button data-weak-question="${i}">문제 풀기</button></article>`;
  }).join("") || '<div class="empty">해당하는 문제가 없습니다.</div>'}</div>`, $("#weakness-toc").onclick = () => {
    if (weaknessOrigin === "weakness-summary") {
      openWeaknessSummary();
      return;
    }
    weaknessLocation = null, renderWeaknessMap(), $("main").scrollIntoView({ block: "start" });
  }, document.querySelectorAll("[data-weak-filter]").forEach((b) => b.onclick = () => {
    weaknessLocation.mode = b.dataset.weakFilter, renderWeaknessMap();
  }), $("#weakness-practice").onclick = () => studyFromOutline(items, label, "weakness"), $("#weakness-concepts").onclick = () => openConceptChapter(part.number, chapter.number), document.querySelectorAll("[data-weak-question]").forEach((b) => b.onclick = () => studyFromOutline([items[Number(b.dataset.weakQuestion)]], label, "weakness"));
}
function weaknessPerformance(items) {
  let attempts = 0, correct = 0, studied = 0;
  items = conceptUniqueQuestions(items);
  for (const q of items) {
    const r = record(q), performance = RailnoteModel.summaryPerformance(r), a = performance.attempts;
    attempts += a, correct += performance.correct, studied += a > 0;
  }
  const mistakes = attempts - correct;
  return { ...weaknessCounts(items), attempts, correct, studied, mistakes, rate: attempts ? mistakes / attempts * 100 : null };
}
function weaknessAnalysis(tree = conceptTree()) {
  const parts = tree.map((part) => ({ ...part, ...weaknessPerformance(part.chapters.flatMap((c) => c.questions)) })), chapters = tree.flatMap((part) => part.chapters.map((chapter) => ({ part: part.number, partTitle: part.title, chapter: chapter.number, title: chapter.title, displayLabel: conceptChapterLabel(chapter), ...weaknessPerformance(chapter.questions) }))), ranked = chapters.filter((c) => c.mistakes > 0).sort((a, b) => b.mistakes - a.mistakes || b.rate - a.rate || a.part - b.part || a.chapter - b.chapter), byRate = chapters.filter((c) => c.studied >= 5 && c.mistakes > 0).sort((a, b) => b.rate - a.rate || b.mistakes - a.mistakes || a.part - b.part || a.chapter - b.chapter);
  return { parts, chapters, ranked, byRate, totals: weaknessPerformance(tree.flatMap((p) => p.chapters.flatMap((c) => c.questions))) };
}
function openWeaknessSummary() {
  view = "weakness-summary", related = null, weaknessLocation = null, render(), $("main").scrollIntoView({ block: "start" });
}
function openSummaryChapter(part, chapter) {
  weaknessOrigin = "weakness-summary", weaknessLocation = { part, chapter, mode: "all" }, view = "weakness", render(), $("main").scrollIntoView({ block: "start" });
}
function renderWeaknessSummary() {
  prepareLearningScreen("나의 오답 요약");
  const tree = conceptTree(), { parts, ranked, byRate, totals } = weaknessAnalysis(tree), unit = "편", percent = (n) => n === null ? "—" : `${n.toFixed(1)}%`, label = (c) => `${c.partTitle} · ${c.displayLabel || c.chapter + "장 " + c.title}`, maxPart = Math.max(0, ...parts.map((p) => p.mistakes)), leadingParts = parts.filter((p) => p.mistakes === maxPart && maxPart > 0), rateLeaders = byRate.filter((c) => c.rate === byRate[0]?.rate), top = ranked.slice(0, 3), topItems = tree.flatMap((p) => p.chapters.filter((c) => top.some((item) => item.part === p.number && item.chapter === c.number)).flatMap((c) => c.questions)), share = totals.mistakes ? weaknessPerformance(topItems).mistakes / totals.mistakes * 100 : 0;
  $("#content").innerHTML = `<div class="learning-top"><button id="summary-back">← 오답 · 복습</button><button id="summary-map">전체 목차 보기 →</button></div>
    <section class="weakness-summary-hero"><h2>${totals.mistakes ? "나의 오답 요약" : totals.attempts ? "아직 누적 오답이 없습니다" : "누적 풀이 기록 없음"}</h2>
    ${totals.mistakes ? `<p>우선 복습 ${top.length}개 장 · 전체 오답의 <strong>${share.toFixed(1)}%</strong></p>` : ""}
    <dl class="summary-metrics"><div><dt>누적 풀이</dt><dd>${totals.attempts}<small>회</small></dd></div><div><dt>누적 오답</dt><dd>${totals.mistakes}<small>회</small></dd></div><div><dt>전체 오답률</dt><dd>${percent(totals.rate)}</dd></div></dl></section>
    ${totals.mistakes ? `<div class="summary-insights"><section><span class="summary-eyebrow">오답이 가장 많은 ${unit}${leadingParts.length > 1 ? " · 공동" : ""}</span><h3>${leadingParts.map((p) => esc(p.title)).join(" · ")}</h3><p>${leadingParts.length > 1 ? "각 " : ""}${maxPart}회 오답 · ${leadingParts.length > 1 ? "각각 " : ""}전체 오답의 ${(maxPart / totals.mistakes * 100).toFixed(1)}%</p></section>
    <section><span class="summary-eyebrow">풀이 대비 오답률이 가장 높은 장${rateLeaders.length > 1 ? " · 공동" : ""}</span><h3>${byRate.length ? rateLeaders.map((c) => esc(label(c))).join("<br>") : "비교 대상 없음"}</h3>${byRate.length ? `<p>오답률 ${percent(byRate[0].rate)}</p>` : ""}</section></div>` : ""}
    <section class="summary-section"><h2>${unit}별 오답 분포</h2><div class="summary-parts">${parts.map((p) => {
    const portion = totals.mistakes ? p.mistakes / totals.mistakes * 100 : 0;
    return `<div class="summary-part"><div><b>${esc(p.title)}</b><span>${p.mistakes}회 · ${portion.toFixed(1)}%</span></div><div class="summary-bar" role="img" aria-label="${esc(p.title)}: 전체 오답의 ${portion.toFixed(1)}%"><span style="width:${portion}%"></span></div><small>풀이 ${p.attempts}회 · 오답률 ${percent(p.rate)} · 학습한 문제 ${p.studied}문항</small></div>`;
  }).join("")}</div></section>
    <section class="summary-section"><h2>우선 복습할 장 ${top.length ? top.length + "곳" : ""}</h2>
    <div class="summary-priorities">${top.map((c, i) => `<article class="summary-priority"><div class="summary-priority-heading"><span class="summary-rank">${i + 1}</span><div><p>${esc(c.partTitle)}</p><h3>${esc(c.displayLabel || c.chapter + "장 · " + c.title)}</h3></div></div><p class="summary-chapter-score"><strong>${c.mistakes}회 오답</strong><span>오답률 ${percent(c.rate)}</span></p><p class="muted">풀이 ${c.attempts}회 · 학습한 문제 ${c.studied}문항</p><p class="muted">현재 오답 이력 ${c.wrong}문항 · 어려움 ${c.hard}문항</p><div class="summary-actions"><button data-summary-part="${c.part}" data-summary-chapter="${c.chapter}" ${c.total ? "" : "disabled"}>복습 문제 보기 →</button><button data-summary-concept-part="${c.part}" data-summary-concept-chapter="${c.chapter}">이 장 개념학습 →</button></div></article>`).join("") || '<div class="empty">복습할 장 없음</div>'}</div></section>
`, $("#summary-back").onclick = () => startStudy("review"), $("#summary-map").onclick = openWeaknessMap, document.querySelectorAll("[data-summary-part]").forEach((b) => b.onclick = () => openSummaryChapter(Number(b.dataset.summaryPart), Number(b.dataset.summaryChapter))), document.querySelectorAll("[data-summary-concept-part]").forEach((b) => b.onclick = () => openConceptChapter(Number(b.dataset.summaryConceptPart), Number(b.dataset.summaryConceptChapter)));
}
