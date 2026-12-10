let explanationTabSequence = 0, explanationQuestionSource, explanationQuestionsById = /* @__PURE__ */ new Map();
function researchedExplanationFor(q) {
  const source = typeof questions < "u" ? questions : null;
  source !== explanationQuestionSource && (explanationQuestionSource = source, explanationQuestionsById = new Map((source || []).map((item) => [item.id, item])));
  const value = explanationQuestionsById.get(q.id)?.researched_explanation || q.researched_explanation;
  return !value || value.question_signature !== JSON.stringify([q.question, q.choices]) ? null : value;
}
function researchExplanationHTML(q, chosen) {
  const r = researchedExplanationFor(q);
  if (!r) return '<p class="muted">이 문항의 보충 해설은 아직 준비되지 않았습니다.</p>';
  const answers = answerNumbers(q), selectedNumbers = selectionNumbers(chosen), pickedWrong = r.choices.filter((c) => selectedNumbers.includes(c.number) && !answers.includes(c.number)), missed = r.choices.filter((c) => answers.includes(c.number) && !selectedNumbers.includes(c.number)), choiceLabel = (c) => `${displayedNumber(q, c.number)}번 · ${q.choices.find((item) => item.number === c.number)?.text || ""}`, optionText = (c) => `<p>${esc(explanationText(q, c.explanation))}</p>${c.related_concept ? `<p class="related-concept"><b>연결 개념</b> ${esc(c.related_concept)}</p>` : ""}`, focused = pickedWrong.length ? `<section class="selected-option-analysis"><h4>내가 고른 오답</h4>${pickedWrong.map((c) => `<div><b>${esc(choiceLabel(c))}</b>${optionText(c)}</div>`).join("")}</section>` : "", missedHTML = selectedNumbers.length && missed.length ? `<section class="missed-option-analysis"><h4>놓친 정답 선택지</h4>${missed.map((c) => `<div><b>${esc(choiceLabel(c))}</b>${optionText(c)}</div>`).join("")}</section>` : "", sources = r.sources.filter((source) => /^https:\/\//i.test(source.url));
  return `<div class="researched-explanation"><h4>핵심 해설</h4>${(r.term_explanations || []).map((item) => `<p class="term-explanation">${esc(item.definition)}</p>`).join("")}<p>${esc(explanationText(q, r.summary))}</p>
    ${r.note ? `<p class="research-note">${esc(explanationText(q, r.note))}</p>` : ""}${focused}${missedHTML}
    <details class="option-analysis" ${pickedWrong.length ? "" : "open"}><summary>선택지별 설명</summary>
      ${[...r.choices].sort((a, b) => displayedNumber(q, a.number) - displayedNumber(q, b.number)).map((c) => `<section><h4>${esc(choiceLabel(c))}${selectedNumbers.includes(c.number) ? ' <span class="my-selection">내 선택</span>' : ""}</h4>${optionText(c)}</section>`).join("")}
    </details>
    ${r.related_concepts?.length ? `<p class="related-concept"><b>함께 기억할 개념</b> ${r.related_concepts.map(esc).join(" · ")}</p>` : ""}
    <details class="research-sources"><summary>근거 자료 · 확인일 ${esc(r.checked_at)}</summary><ul>${sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>${s.basis ? `<small>${esc(s.basis)}</small>` : ""}</li>`).join("")}</ul></details>
    </div>`;
}
function renderExplanationTabs(q, chosen, textbookHTML, showNotices = !0, gpt) {
  const id = "explanation-" + ++explanationTabSequence, notices = showNotices && globalThis.RailnoteContent?.warnings(q) || "";
  return `<div class="explanation-tabs" data-explanation-tabs>
    <div class="explanation-controls">
      <div class="explanation-tablist" role="tablist" aria-label="해설 종류">
        <button type="button" role="tab" id="${id}-book-tab" aria-selected="true" aria-controls="${id}-book" data-explanation-tab="book">교재 해설</button>
        <button type="button" role="tab" id="${id}-research-tab" aria-selected="false" aria-controls="${id}-research" tabindex="-1" data-explanation-tab="research">보충 해설</button>
        ${notices ? `<button type="button" role="tab" id="${id}-notices-tab" aria-selected="false" aria-controls="${id}-notices" tabindex="-1" data-explanation-tab="notices">확인사항</button>` : ""}
      </div>
      ${gpt?.action || ""}
    </div>
    ${gpt?.feedback || ""}
    <div role="tabpanel" id="${id}-book" aria-labelledby="${id}-book-tab" data-explanation-panel="book">${textbookHTML}</div>
    <div role="tabpanel" id="${id}-research" aria-labelledby="${id}-research-tab" data-explanation-panel="research" hidden>${researchExplanationHTML(q, chosen)}</div>
    ${notices ? `<div role="tabpanel" id="${id}-notices" aria-labelledby="${id}-notices-tab" data-explanation-panel="notices" hidden>${notices}</div>` : ""}
  </div>`;
}
function answerHTML(q, chosen = selected, inQuestion = !1) {
  const original = textbookAnswerHTML(q, chosen), start = original.indexOf('<div class="muted">'), end = original.lastIndexOf("</section>");
  return original.slice(0, start) + renderExplanationTabs(q, chosen, original.slice(start, end), hasSelection(chosen), void 0) + original.slice(end);
}
function activateExplanationTab(button, focus = !1) {
  const group = button.closest("[data-explanation-tabs]");
  group && (group.querySelectorAll("[data-explanation-tab]").forEach((tab) => {
    const active = tab === button;
    tab.setAttribute("aria-selected", String(active)), tab.tabIndex = active ? 0 : -1;
  }), group.querySelectorAll("[data-explanation-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.explanationPanel !== button.dataset.explanationTab;
  }), focus && button.focus());
}
document.addEventListener("click", (event) => {
  const button = event.target.closest?.("[data-explanation-tab]");
  button && activateExplanationTab(button);
}), document.addEventListener("keydown", (event) => {
  const button = event.target.closest?.("[data-explanation-tab]");
  if (!button || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const buttons = [...button.closest('[role="tablist"]').querySelectorAll('[role="tab"]')], next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (buttons.indexOf(button) + (event.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
  activateExplanationTab(buttons[next], !0);
});
