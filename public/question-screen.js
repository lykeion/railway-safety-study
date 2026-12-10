let questionModeActive = !1, pendingQuestionFullscreen = null, questionNavigation = null, releaseQuestionMetadata = () => {
};
function requestQuestionFullscreen() {
  const root = document.documentElement, requestFullscreen = root?.requestFullscreen || root?.webkitRequestFullscreen;
  if (!(pendingQuestionFullscreen || document.fullscreenElement || document.webkitFullscreenElement || !requestFullscreen))
    try {
      const request = requestFullscreen.call(root, { navigationUI: "hide" }), pending = pendingQuestionFullscreen = { cancelled: !1 };
      Promise.resolve(request).then(() => {
        pendingQuestionFullscreen = null, (pending.cancelled || !questionModeActive) && exitRailnoteFullscreen();
      }, () => {
        pendingQuestionFullscreen = null;
      });
    } catch {
    }
}
function exitRailnoteFullscreen() {
  if (pendingQuestionFullscreen && (pendingQuestionFullscreen.cancelled = !0), document.fullscreenElement || document.webkitFullscreenElement) {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    try {
      Promise.resolve(exit?.call(document)).catch(() => {
      });
    } catch {
    }
  }
}
globalThis.RailnoteExitFullscreen = exitRailnoteFullscreen;
for (const type of ["fullscreenchange", "webkitfullscreenchange"])
  document.addEventListener?.(type, () => {
    pendingQuestionFullscreen?.cancelled && exitRailnoteFullscreen();
  });
function questionShortcutAvailable(event) {
  return !questionModeActive || event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])') ? !1 : !event.target?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])');
}
document.addEventListener?.("keydown", (event) => {
  if (!questionShortcutAvailable(event)) return;
  const control = event.target?.closest?.('button, a, summary, [role="tab"], [role="button"]');
  if (control && !control.matches("[data-solver-choice], #solver-next")) return;
  const choices = [...document.querySelectorAll("[data-solver-choice]")], digit = /^Numpad([1-9])$/.exec(event.code || "")?.[1] || /^[1-9]$/.exec(event.key || "")?.[0];
  if (digit) {
    const choice = choices[Number(digit) - 1];
    if (!choice || choice.disabled) return;
    event.preventDefault(), event.repeat || choice.click();
    return;
  }
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
    const available = choices.filter((choice) => !choice.disabled);
    if (!available.length) return;
    event.preventDefault();
    const current = available.indexOf(document.activeElement), forward = event.key === "ArrowDown" || event.key === "ArrowRight", index = current < 0 ? forward ? 0 : available.length - 1 : (current + (forward ? 1 : -1) + available.length) % available.length;
    available[index].focus({ preventScroll: !0 }), available[index].scrollIntoView({ block: "nearest", inline: "nearest" });
    return;
  }
  if (event.key !== "Enter" && event.code !== "NumpadEnter") return;
  const confirm = document.querySelector("#solver-confirm"), next = document.querySelector("#solver-next"), focusedChoice = choices.includes(document.activeElement) && !document.activeElement.disabled ? document.activeElement : null, action = focusedChoice && focusedChoice.getAttribute("aria-pressed") !== "true" ? focusedChoice : confirm && !confirm.disabled ? confirm : next && !next.disabled ? next : focusedChoice;
  action && (event.preventDefault(), event.repeat || action.click());
}), document.addEventListener?.("contextmenu", (event) => {
  if (!questionShortcutAvailable(event) || event.target?.closest?.('a, input, textarea, select, summary, img, [role="tab"]')) return;
  const control = event.target?.closest?.('button, [role="button"]');
  if (control && !control.matches("[data-solver-choice], #solver-next") || globalThis.getSelection?.()?.toString().trim()) return;
  const next = document.querySelector("#solver-next");
  !next || next.disabled || (event.preventDefault(), next.click());
});
function setQuestionLayout(active) {
  active || (questionNavigation?.remove(), questionNavigation = null), releaseQuestionMetadata(), releaseQuestionMetadata = () => {
  }, globalThis.RailnoteContent?.cleanup?.(), document.body?.classList.toggle("concept-page", !active && typeof view < "u" && view === "concepts"), document.body?.classList.toggle("home-page", !active && typeof view < "u" && view === "home"), $(".toolbar").hidden = !1, $(".filterbar").hidden = !1, $(".sidebar").hidden = active, $(".intro").hidden = active, $("#stats").hidden = active;
  const main = $("main");
  main.style.marginLeft = main.style.marginRight = active ? "auto" : "", main.style.maxWidth = active ? "940px" : "", globalThis.RailnoteSidebar?.setQuestionMode(active), document.body?.classList.toggle("question-page", active);
  const wasActive = questionModeActive;
  questionModeActive = active, active && !wasActive ? requestQuestionFullscreen() : active || exitRailnoteFullscreen();
  const clock = document.querySelector("#page-clock");
  clock && clock.parentElement !== document.body && document.body?.append?.(clock);
}
function bindQuestionNavigation() {
  bindQuestionMetadata();
}
function preserveQuestionNavigation() {
  const replacement = document.querySelector("#dashboard .question-navigation");
  if (replacement) {
    if (!questionNavigation) {
      questionNavigation = replacement, document.body.append(questionNavigation);
      return;
    }
    for (const id of ["solver-prev", "solver-next"]) {
      const button = questionNavigation.querySelector("#" + id), next = replacement.querySelector("#" + id);
      button.disabled = next.disabled, button.setAttribute("aria-label", next.getAttribute("aria-label")), button.title = next.title, button.firstElementChild.textContent = next.firstElementChild.textContent;
    }
    replacement.remove();
  }
}
function questionMetadataLabel(q, title) {
  const parts = [], add = (value) => {
    value && !parts.includes(value) && parts.push(value);
  };
  add([q.subject_number ? `${q.subject_number}과목` : "", q.subject_name].filter(Boolean).join(" ")), add([q.part_number ? `${q.part_number}편` : "", q.part_name].filter(Boolean).join(" ")), add([q.chapter_number ? `${q.chapter_number}장` : "", q.chapter_name].filter(Boolean).join(" "));
  const year = q.exam_year ?? q.year, session = q.exam_session ?? q.session, source = year ? `${year}년${session ? ` ${session}회` : ""} 기출` : q.source_kind === "frequent" ? "최빈출 문제" : "교재 수록 문제";
  add(source + (q.original_question_number ? ` ${q.original_question_number}번` : ""));
  const label = parts.join(" · "), repeatsPaper = year && title?.includes(`${year}년`) && (!session || title.includes(`${session}회`));
  return title && !label.includes(title) && !repeatsPaper && add(title), parts.join(" · ");
}
function questionMetadataHTML(q, title) {
  const label = esc(questionMetadataLabel(q, title));
  return `<div class="muted question-meta" title="${label}" aria-label="${label}"><div class="question-meta-track"><span class="question-meta-copy">${label}</span><span class="question-meta-repeat" aria-hidden="true" hidden>${label}</span></div></div>`;
}
function bindQuestionMetadata() {
  const meta = document.querySelector(".question-meta"), copy = document.querySelector(".question-meta-copy"), repeat = document.querySelector(".question-meta-repeat");
  if (!meta?.getBoundingClientRect || !copy?.getBoundingClientRect || !repeat) return;
  const reducedMotion = globalThis.matchMedia?.("(prefers-reduced-motion:reduce)");
  let paused = !1, moving = !1;
  const update = () => {
    const width = copy.getBoundingClientRect().width, overflow = width > meta.clientWidth + 1;
    moving = overflow && !reducedMotion?.matches, meta.classList.toggle("meta-overflow", moving), meta.classList.toggle("meta-paused", moving && paused), meta.classList.toggle("meta-static-scroll", overflow && !moving), repeat.hidden = !moving || paused, meta.style.setProperty("--meta-distance", `${width + 32}px`), meta.style.setProperty("--meta-duration", `${Math.max(16, (width + 32) / 24 + 4)}s`), overflow ? meta.setAttribute("tabindex", "0") : meta.removeAttribute("tabindex"), moving ? (meta.setAttribute("role", "button"), meta.setAttribute("aria-pressed", String(paused)), meta.setAttribute("aria-label", `${meta.title} · ${paused ? "자동 흐름 다시 시작" : "자동 흐름 일시정지"}`)) : (meta.removeAttribute("role"), meta.removeAttribute("aria-pressed"), meta.setAttribute("aria-label", meta.title));
  };
  meta.onclick = () => {
    moving && (paused = !paused, meta.scrollLeft = 0, update());
  }, meta.onkeydown = (event) => {
    moving && ["Enter", " "].includes(event.key) && (event.preventDefault(), meta.onclick());
  };
  const observer = globalThis.ResizeObserver ? new ResizeObserver(update) : null;
  observer?.observe(meta), observer?.observe(copy), globalThis.addEventListener?.("resize", update), reducedMotion?.addEventListener?.("change", update), update(), releaseQuestionMetadata = () => {
    observer?.disconnect(), globalThis.removeEventListener?.("resize", update), reducedMotion?.removeEventListener?.("change", update), meta.onclick = meta.onkeydown = null;
  };
}
function renderQuestionScreen({ title, items, index, selection, locked = !1, result = "", onSelect, onMove, onBack, onSubmit, onSimilar, onConfirm, onReviewConfirm, onExclude, onRestart }) {
  const q = items[index];
  if (setQuestionLayout(!!q), $("#dashboard").hidden = !1, $(".workspace").hidden = !0, !q) {
    $("#dashboard").innerHTML = `<div class="solver-top"><div class="solver-heading"><button id="solver-back">← 돌아가기</button><b>${esc(title)}</b></div><span class="solver-progress">${items.length ? index + 1 : 0} / ${items.length}</span><span id="solver-clock"></span></div><div class="empty">해당하는 문제가 없습니다.</div>`, $("#solver-back").onclick = onBack, bindQuestionNavigation();
    return;
  }
  const picked = selectionNumbers(selection), answers = locked && !q.needs_review ? answerNumbers(q) : [], difficulty = record(q).difficulty || "easy", difficultyControls = hasSelection(selection) ? `<div class="difficulty">난이도 ${[["easy", "쉬움"], ["medium", "보통"], ["hard", "어려움"]].map(([value, label]) => `<button data-solver-difficulty="${value}" class="${difficulty === value ? "active" : ""}">${label}</button>`).join("")}</div>` : "", questionActions = hasSelection(selection) ? `<div class="question-actions">${difficultyControls}${onSimilar ? '<button id="solver-similar">유사 유형</button>' : ""}</div>` : "", canDismissMistake = locked && eligible(q) && hasSelection(selection) && !isCorrectAnswer(q, selection), dismissed = !!record(q).reviewExcluded, mistakeAction = canDismissMistake ? `<div class="mistake-dismiss"><button id="solver-dismiss-wrong" type="button" aria-pressed="${dismissed}">${dismissed ? "오답 다시 등록" : "오답 처리 해제"}</button><span id="mistake-dismiss-status" role="status">${dismissed ? "오답 다시풀기에서 제외했습니다. 답안과 점수는 유지됩니다." : ""}</span></div>` : "", feedback = mistakeAction ? result.includes("</h3>") ? result.replace("</h3>", "</h3>" + mistakeAction) : mistakeAction + result : result, saveMessage = examSaveError ? '<p class="warning save-warning" role="status">진행 상황을 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.</p>' : "";
  if ($("#dashboard").innerHTML = `<div class="solver-top"><div class="solver-heading"><button id="solver-back">← 돌아가기</button></div><span class="solver-progress">${items.length ? index + 1 : 0} / ${items.length}</span><span id="solver-clock"></span></div>${saveMessage}<article class="question">${questionMetadataHTML(q, title)}${q.needs_review ? `<div class="warning">검토 필요 · ${q.review_reasons.map(esc).join(" ")} · 채점 제외</div>` : ""}<h2>${esc(q.question)}</h2>${globalThis.RailnoteContent?.passage(q) || ""}${isMultiple(q) ? '<p class="muted">복수 선택</p>' : ""}<div class="choices">${choicesFor(q).map((c, i) => `<button class="choice ${picked.includes(c.number) ? "selected " : ""}${locked && !q.needs_review ? answers.includes(c.number) ? "correct" : picked.includes(c.number) ? "wrong" : "" : ""}" data-solver-choice="${c.number}" aria-pressed="${picked.includes(c.number)}" ${locked ? "disabled" : ""}><span>${i + 1}</span>${esc(c.text)}</button>`).join("")}</div>${onReviewConfirm ? `<div class="review-confirm"><button id="review-confirm" class="primary" ${hasSelection(selection) ? "" : "disabled"}>선택한 답으로 정답 확정</button><p id="review-confirm-status" role="status"></p></div>` : ""}${onConfirm && !locked ? `<button id="solver-confirm" class="primary" ${hasSelection(selection) ? "" : "disabled"}>정답 확인</button>` : ""}${questionActions}${onExclude && !canDismissMistake ? `<button id="solver-exclude" class="review-exclude">${record(q).reviewExcluded ? "오답 목록에 복원" : "오답 목록에서 제외"}</button>` : ""}${feedback}</article><nav class="question-navigation" aria-label="문제 이동"><button id="solver-prev" aria-label="이전 문제" title="이전 문제" ${index === 0 ? "disabled" : ""}><span>이전</span></button><button id="solver-next" ${!hasSelection(selection) || onConfirm && !locked || index === items.length - 1 && !onSubmit ? "disabled" : ""} aria-label="${index === items.length - 1 && onSubmit ? "결과 보기" : "다음 문제"}" title="${index === items.length - 1 && onSubmit ? "결과 보기" : "다음 문제"}"><span>${index === items.length - 1 && onSubmit ? "결과 보기" : "다음"}</span></button></nav>`, preserveQuestionNavigation(), document.querySelectorAll("[data-solver-choice]").forEach((b) => b.onclick = () => onSelect(Number(b.dataset.solverChoice))), document.querySelectorAll("[data-solver-difficulty]").forEach((b) => b.onclick = () => {
    const value = b.dataset.solverDifficulty;
    (record(q).difficulty || "easy") !== value && (records[q.id] = { ...record(q), difficulty: value }, globalThis.RailnoteCloud?.emit("difficulty", { id: q.id, value }), persist(), document.querySelectorAll("[data-solver-difficulty]").forEach((button) => {
      button.classList.toggle("active", button.dataset.solverDifficulty === value);
    }));
  }), onExclude && !canDismissMistake && ($("#solver-exclude").onclick = onExclude), canDismissMistake) {
    const button = $("#solver-dismiss-wrong"), status = $("#mistake-dismiss-status");
    button.onclick = () => {
      const value = !record(q).reviewExcluded;
      if (!setReviewExcluded(q.id, value)) {
        status.textContent = "변경을 저장하지 못했습니다. 다시 시도해 주세요.";
        return;
      }
      button.textContent = value ? "오답 다시 등록" : "오답 처리 해제", button.setAttribute("aria-pressed", String(value)), status.textContent = value ? "오답 다시풀기에서 제외했습니다. 답안과 점수는 유지됩니다." : "오답 다시풀기에 다시 등록했습니다.";
    };
  }
  const move = (index2) => {
    onMove(index2), $("main").scrollIntoView({ behavior: "instant", block: "start" });
  };
  $("#solver-back").onclick = onBack, $("#solver-prev").onclick = () => move(index - 1), $("#solver-next").onclick = () => {
    !hasSelection(selection) || onConfirm && !locked || (index === items.length - 1 ? onSubmit && (onSubmit(), $("main").scrollIntoView({ behavior: "instant", block: "start" })) : move(index + 1));
  }, onSimilar && hasSelection(selection) && ($("#solver-similar").onclick = onSimilar), onReviewConfirm && ($("#review-confirm").onclick = () => {
    hasSelection(selection) && onReviewConfirm();
  }), onConfirm && !locked && ($("#solver-confirm").onclick = () => {
    hasSelection(selection) && onConfirm();
  }), globalThis.RailnoteContent?.bind?.(), bindQuestionNavigation();
}
function renderReviewHub() {
  const counts = { wrong: 0, hard: 0 };
  for (const q of questions) {
    if (!eligible(q)) continue;
    const r = record(q);
    counts.wrong += !!r.everWrong && !r.reviewExcluded, counts.hard += r.difficulty === "hard";
  }
  $("#stats").hidden = !0, $("#dashboard").hidden = !0, $(".workspace").hidden = !1, $(".toolbar").hidden = !0, $(".filterbar").hidden = !0, $("#content").innerHTML = reviewHubCards(counts) + reviewExcludedHTML() + '<details class="reset-wrong"><summary>오답 이력 초기화</summary><p>오답 목록과 재풀이 성적을 초기화합니다. 누적 풀이·정답률, 난이도, 진행 중인 시험은 유지됩니다.</p><button id="reset-wrong-confirm">오답 이력 초기화하기</button></details><details class="reset-wrong"><summary>학습 이력 삭제</summary><p>풀이 횟수·정답률·오답·재풀이 성적·난이도 표시·출제 이력과 저장된 모든 문제풀이 진행을 모두 삭제합니다. 시험 날짜와 원본 문제 데이터는 유지됩니다.</p><label><input type="checkbox" id="reset-study-agree"> 학습 이력 전체 삭제를 확인했습니다.</label><p><button id="reset-study-confirm" disabled>학습 이력 모두 삭제</button></p><p id="reset-study-status" role="status"></p></details>', bindReviewHub(), $("#reset-study-agree").onchange = (e) => {
    $("#reset-study-confirm").disabled = !e.target.checked;
  }, $("#reset-study-confirm").onclick = () => {
    $("#reset-study-agree").checked && (resetStudyHistory() ? (startStudy("review"), $("#context").textContent = "학습 이력을 삭제했습니다.") : $("#reset-study-status").textContent = "삭제를 저장하지 못했습니다. 저장 공간 설정을 확인해 주세요.");
  }, $("#review-sort").value = $("#sort").value, $("#review-sort").onchange = (e) => {
    $("#sort").value = e.target.value, rebuild();
  }, $("#reset-wrong-confirm").onclick = () => {
    resetWrongHistory(), rebuild();
  }, document.querySelectorAll("[data-review-mode]").forEach((b) => b.onclick = () => startStudy("practice", b.dataset.reviewMode));
}
function resetWrongHistory() {
  const next = Object.fromEntries(Object.entries(records).map(([id, r]) => [id, { ...r, everWrong: !1, reviewExcluded: !1, reviewAttempts: 0, reviewCorrect: 0, reviewStreak: 0, spacedAttempts: 0, spacedCorrect: 0, spacedStreak: 0 }]));
  try {
    clearLearningSessions(!0), globalThis.RailnoteCloud ? RailnoteCloud.emit("reset-wrong", {}) : localStorage.setItem(KEY, JSON.stringify({ records: next, examDate })), records = next;
  } catch {
    $("#context").textContent = "초기화를 저장하지 못했습니다. 기존 기록을 유지합니다.";
  }
}
function resetStudyHistory() {
  try {
    clearLearningSessions();
  } catch {
    return !1;
  }
  if (globalThis.RailnoteCloud) return RailnoteCloud.emit("reset-study", {}), RailnoteCloud.initial.sessions = {}, records = {}, exam = null, examSaveError = !1, related = null, selected = null, graded = !1, filter = "all", newSession(), !0;
  let oldStudy, oldExams;
  try {
    oldStudy = localStorage.getItem(KEY), oldExams = localStorage.getItem(EXAM_SESSION_KEY), localStorage.setItem(EXAM_SESSION_KEY, "{}"), localStorage.setItem(KEY, JSON.stringify({ records: {}, examDate }));
  } catch {
    try {
      oldExams !== void 0 && localStorage.setItem(EXAM_SESSION_KEY, oldExams || "{}"), oldStudy !== void 0 && localStorage.setItem(KEY, oldStudy || "{}");
    } catch {
    }
    return !1;
  }
  return records = {}, exam = null, examSaveError = !1, related = null, selected = null, graded = !1, filter = "all", newSession(), !0;
}
