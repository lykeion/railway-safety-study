(function() {
  const clock = document.querySelector("#page-clock");
  if (!clock) return;
  const hour = document.createElement("span"), separator = document.createElement("span"), minute = document.createElement("span");
  separator.className = "clock-separator", separator.textContent = ":", separator.setAttribute("aria-hidden", "true"), clock.replaceChildren(hour, separator, minute);
  let timer;
  function refresh() {
    clearTimeout(timer);
    const now = /* @__PURE__ */ new Date(), pad = (value) => String(value).padStart(2, "0");
    hour.textContent = pad(now.getHours()), minute.textContent = pad(now.getMinutes()), clock.setAttribute("aria-label", "현재 시간 " + hour.textContent + "시 " + minute.textContent + "분"), clock.dateTime = now.toISOString(), document.visibilityState !== "hidden" && (timer = setTimeout(refresh, 6e4 - now.getSeconds() * 1e3 - now.getMilliseconds()));
  }
  document.addEventListener("visibilitychange", refresh), addEventListener("pagehide", () => clearTimeout(timer)), addEventListener("pageshow", refresh), refresh();
})();
