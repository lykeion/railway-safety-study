(function(g) {
  "use strict";
  let connection;
  function open() {
    return g.indexedDB ? (connection || (connection = new Promise((resolve, reject) => {
      const request = indexedDB.open("railnote-v2", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("entries"), request.onerror = () => {
        connection = null, reject(request.error);
      }, request.onblocked = () => {
        connection = null, reject(Error("다른 RAILNOTE 탭을 닫고 다시 시도해 주세요."));
      }, request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close(), connection = null;
        }, resolve(db);
      };
    })), connection) : Promise.reject(Error("이 브라우저에서 기기 저장소를 사용할 수 없습니다. 일반 브라우징과 저장 공간을 확인해 주세요."));
  }
  async function access(mode, operation) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("entries", mode);
      let result;
      tx.oncomplete = () => resolve(result), tx.onerror = tx.onabort = () => reject(tx.error || Error("기기에 저장하지 못했습니다."));
      const request = operation(tx.objectStore("entries"));
      request.onsuccess = () => {
        result = request.result;
      };
    });
  }
  const get = (key) => access("readonly", (store) => store.get(key)), put = (key, value) => access("readwrite", (store) => store.put(value, key)), keys = () => access("readonly", (store) => store.getAllKeys());
  async function digest(bytes) {
    return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((x) => x.toString(16).padStart(2, "0")).join("");
  }
  async function fetchChecked(url, hash) {
    const response = await fetch(url, { cache: "no-cache" });
    if (!response.ok) throw Error("데이터 다운로드 실패 (" + response.status + ")");
    const bytes = await response.arrayBuffer();
    if (hash && await digest(bytes) !== hash) throw Error("다운로드 검증에 실패했습니다. 다시 시도해 주세요.");
    return bytes;
  }
  async function decrypt(bytes, keyText) {
    const raw = Uint8Array.from(atob(keyText), (c) => c.charCodeAt(0)), key = await crypto.subtle.importKey("raw", raw, "AES-GCM", !1, ["decrypt"]);
    return crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, key, bytes.slice(12));
  }
  async function loadBook({ scope = "local", manifestURL = "/api/book-manifest", examId, key, status = () => {
  }, checkUpdates = !0, expectedVersion, download = !1, manifest } = {}) {
    let current = await get(scope + ":book:current");
    if (!current && expectedVersion && (current = await get(scope + ":book:" + expectedVersion)), current && examId && (current.examId || "railway-safety") !== examId) throw Error("선택한 시험과 저장된 학습 데이터가 다릅니다.");
    if (!download || current && !checkUpdates)
      return current && status("기기에 저장된 문제집 사용"), current || null;
    if (!manifest)
      try {
        const response = await fetch(manifestURL, { cache: "no-store" });
        if (!response.ok) throw Error("문제 버전을 확인하지 못했습니다.");
        manifest = await response.json();
      } catch (error) {
        if (current)
          return status("저장된 문제집 사용 · 업데이트 확인 대기"), current;
        throw error;
      }
    if (!manifest || typeof manifest.version != "string" || !manifest.version || typeof manifest.url != "string" || !manifest.url) throw Error("학습 데이터 다운로드 정보가 올바르지 않습니다.");
    if (current?.version === manifest.version)
      return status("기기에 저장된 문제집 사용"), current;
    if (manifest.encrypted && !key) throw Error("문제집 접근 권한이 필요합니다.");
    status("문제집 다운로드 중…");
    let bytes = await fetchChecked(manifest.url, manifest.sha256);
    if (manifest.encrypted && (bytes = await decrypt(bytes, key)), manifest.compression) {
      if (manifest.compression !== "gzip" || typeof DecompressionStream != "function") throw Error("압축된 학습 데이터를 열 수 없습니다. 브라우저를 최신 버전으로 업데이트해 주세요.");
      bytes = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    }
    const payload = JSON.parse(new TextDecoder().decode(bytes));
    if (examId && (payload.examId || "railway-safety") !== examId) throw Error("선택한 시험과 다운로드한 학습 데이터가 다릅니다.");
    if (!Array.isArray(payload.questions) || !payload.questions.length || payload.questions.some((q) => !q || typeof q.id != "string" || !q.id) || new Set(payload.questions.map((q) => q.id)).size !== payload.questions.length) throw Error("문제 데이터 형식이 올바르지 않습니다.");
    const book = { ...payload, version: manifest.version, resources: manifest.resources || {}, savedAt: Date.now() };
    return await put(scope + ":book:" + book.version, book), await put(scope + ":book:current", book), status("문제집 기기 저장 완료"), book;
  }
  g.RailnoteCache = { get, put, keys, loadBook, fetchChecked, decrypt, digest };
})(globalThis);
