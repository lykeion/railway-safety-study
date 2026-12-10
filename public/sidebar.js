(function(g) {
  const leaveFullscreen = (event) => {
    if (event.key !== "Escape" && event.key !== "Esc" && event.code !== "Escape" && event.keyCode !== 27) return;
    if (typeof g.RailnoteExitFullscreen == "function") {
      g.RailnoteExitFullscreen();
      return;
    }
    if (!document.fullscreenElement && !document.webkitFullscreenElement) return;
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    try {
      Promise.resolve(exit?.call(document)).catch(() => {
      });
    } catch {
    }
  };
  g.addEventListener("keydown", leaveFullscreen, { capture: !0 }), g.addEventListener("keyup", leaveFullscreen, { capture: !0 });
  const sidebar = document.querySelector("#study-sidebar"), toggle = document.querySelector("#sidebar-toggle"), main = document.querySelector("main");
  if (!sidebar || !toggle || !main) return;
  const key = "railnote-sidebar-hidden-v1", desktop = g.matchMedia("(min-width:601px)");
  let collapsed = !1, questionMode = !1, questionCollapsed = !0, returnToTypes = null;
  try {
    const saved = localStorage.getItem(key);
    collapsed = (saved === null ? localStorage.getItem("railnote-concept-sidebar-hidden-v1") : saved) === "1";
  } catch {
  }
  function apply() {
    const hidden = questionMode ? questionCollapsed : collapsed;
    sidebar.hidden = desktop.matches ? hidden : questionMode, toggle.hidden = !desktop.matches, document.body.classList.toggle("sidebar-collapsed", desktop.matches && hidden), document.body.classList.toggle("question-page", questionMode), document.body.classList.toggle("question-sidebar-open", desktop.matches && questionMode && !hidden);
    const label = returnToTypes ? "유형 선택으로 돌아가기" : hidden ? "사이드바 펼치기" : "사이드바 접기";
    toggle.classList.toggle("sidebar-return-to-types", !!returnToTypes), toggle.setAttribute("aria-label", label), toggle.setAttribute("title", label), returnToTypes ? (toggle.removeAttribute("aria-controls"), toggle.removeAttribute("aria-expanded")) : (toggle.setAttribute("aria-controls", sidebar.id), toggle.setAttribute("aria-expanded", String(!hidden)));
    const centeredQuestion = questionMode;
    main.style.marginLeft = main.style.marginRight = centeredQuestion ? "auto" : "", main.style.maxWidth = questionMode ? "940px" : "";
  }
  toggle.onclick = () => {
    if (returnToTypes) {
      returnToTypes();
      return;
    }
    if (questionMode) questionCollapsed = !questionCollapsed;
    else {
      collapsed = !collapsed;
      try {
        localStorage.setItem(key, collapsed ? "1" : "0");
      } catch {
      }
    }
    apply();
  }, desktop.addEventListener("change", apply), g.RailnoteSidebar = Object.freeze({ setQuestionMode(active, { onReturn = null, openSidebar = !1 } = {}) {
    active && !questionMode && (questionCollapsed = !0), questionMode = !!active, returnToTypes = questionMode ? onReturn : null, !questionMode && openSidebar && (collapsed = !1), apply();
  } }), apply();
})(globalThis);
