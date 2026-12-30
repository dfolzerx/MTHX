(function () {
  "use strict";

  const PASS_RATIO = 0.66;
  const SUBJECTS = ["algebra", "geometry", "probability", "oge", "ege-profile", "ege-base"];
  const EXAM_GRADE = { oge: 9, "ege-profile": 11, "ege-base": 11 };
  const THEMES = ["dark", "light-green", "light-yellow", "light-red", "light-blue"];
  const THEME_STORAGE_KEY = "mthx_theme";
  const GUEST_MODE_KEY = "mthx_guest_mode";

  let currentUid = null;
  let appInited = false;
  let guestModeEntered = false;
  let state = { completed: {}, subject: "algebra", grade: 7, theme: "dark", diagnostic: null, gamesXp: 0 };
  let session = null;
  let diagSession = null;
  let lastSchoolGrade = 7;
  let currentStepKeyHandler = null;
  let blitzState = null;
  let matchGameState = null;
  let confirmAction = null;

  const BASE_CURRICULUM = window.MTHX_CURRICULUM || { algebra: {}, geometry: {}, probability: {}, oge: {}, ege: {} };
  const GLOSSARY = window.MTHX_GLOSSARY || {};
  const DIAG = window.MTHX_DIAGNOSTIC || [];

  const SUP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
  function toSup(n) {
    return String(n).split("").map(function (c) { return SUP[c] || c; }).join("");
  }

  function isExamSubject(subject) {
  return subject === "oge" || subject === "ege-profile" || subject === "ege-base";
}
  function effectiveGrade() { return isExamSubject(state.subject) ? EXAM_GRADE[state.subject] : state.grade; }

  function normalizeTheme(t) {
    if (THEMES.indexOf(t) !== -1) return t;
    if (t === "light") return "light-blue";
    return "dark";
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderMarkup(text) {
    if (text === null || text === undefined) return "";
    const str = String(text);
    let out = "";
    let last = 0;
    const re = /\[\[(.+?)\]\]/g;
    let m;
    while ((m = re.exec(str)) !== null) {
      out += escapeHtml(str.slice(last, m.index));
      const raw = m[1].trim();
      const esc = escapeHtml(raw);
      out += '<span class="term-link" data-term="' + esc + '" role="button" tabindex="0">' + esc + "</span>";
      last = re.lastIndex;
    }
    out += escapeHtml(str.slice(last));
    return out;
  }

  function extractTermsFromText(text) {
    if (!text) return [];
    const res = [];
    const re = /\[\[(.+?)\]\]/g;
    let m;
    while ((m = re.exec(String(text))) !== null) {
      const t = m[1].trim();
      if (t && res.indexOf(t) === -1) res.push(t);
    }
    return res;
  }

  function collectTermsFromItems(items) {
    const out = [];
    function add(t) { if (t && out.indexOf(t) === -1) out.push(t); }
    (items || []).forEach(function (item) {
      if (!item) return;
      if (typeof item === "string") { extractTermsFromText(item).forEach(add); return; }
      ["h", "f", "p", "text", "hint", "exp"].forEach(function (k) {
        if (typeof item[k] === "string") extractTermsFromText(item[k]).forEach(add);
      });
      if (Array.isArray(item.options)) item.options.forEach(function (o) { extractTermsFromText(o).forEach(add); });
    });
    return out;
  }

  function parseNumericValue(input) {
    if (input === null || input === undefined) return NaN;
    let raw = String(input).trim().replace(/,/g, ".");
    if (!raw) return NaN;

    const mixedMatch = raw.match(/^(-?\d+)\s+(\d+)\s*\/\s*(\d+)$/);
    if (mixedMatch) {
      const whole = parseInt(mixedMatch[1], 10);
      const num = parseInt(mixedMatch[2], 10);
      const den = parseInt(mixedMatch[3], 10);
      if (den === 0) return NaN;
      return whole >= 0 ? whole + num / den : whole - num / den;
    }

    const s = raw.replace(/\s+/g, "");
    const fracMatch = s.match(/^(-?\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/);
    if (fracMatch) {
      const num = parseFloat(fracMatch[1]);
      const den = parseFloat(fracMatch[2]);
      if (isNaN(num) || isNaN(den) || den === 0) return NaN;
      return num / den;
    }

    const val = parseFloat(s);
    return isNaN(val) ? NaN : val;
  }

  function numericEqual(user, correct) {
    const u = parseNumericValue(user);
    const c = parseNumericValue(correct);
    if (isNaN(u) || isNaN(c)) return false;
    return Math.abs(u - c) < 0.01;
  }

  function makeRng(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function hashSeed(str, idx, attempt) {
    let h = (2166136261 ^ ((attempt + 1) * 374761393)) >>> 0;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    h ^= ((idx + 1) * 2654435761) >>> 0;
    return (h >>> 0) || 1;
  }

  function cloneQ(q) {
    if (!q || typeof q !== "object") return q;
    const c = {};
    Object.keys(q).forEach(function (k) { c[k] = q[k]; });
    if (Array.isArray(q.options)) c.options = q.options.slice();
    if (Array.isArray(q.pairs)) c.pairs = q.pairs.map(function (p) { return p.slice(); });
    return c;
  }

  function resolveQuestionVariant(q, seed) {
    if (seed > 0) {
      if (typeof q.gen === "function") {
        try {
          const generated = q.gen(seed);
          if (generated) {
            const merged = cloneQ(q);
            Object.keys(generated).forEach(function (k) { merged[k] = generated[k]; });
            if (Array.isArray(generated.options)) merged.options = generated.options.slice();
            if (Array.isArray(generated.pairs)) merged.pairs = generated.pairs.map(function (p) { return p.slice(); });
            return merged;
          }
        } catch (e) { console.warn("Variant gen failed:", e); }
      }
      if (q.type === "choice" && Array.isArray(q.options) && q.options.length > 1) {
        const rng = makeRng(seed);
        const pairs = q.options.map(function (opt, idx) { return { opt: opt, idx: idx }; });
        for (let i = pairs.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          const t = pairs[i]; pairs[i] = pairs[j]; pairs[j] = t;
        }
        const copy = cloneQ(q);
        copy.options = pairs.map(function (p) { return p.opt; });
        copy.correct = pairs.findIndex(function (p) { return p.idx === q.correct; });
        return copy;
      }
    }
    return cloneQ(q);
  }

  let termPopoverEl = null;

  function ensureTermPopover() {
    if (termPopoverEl) return termPopoverEl;
    const el = document.createElement("div");
    el.id = "termPopover";
    el.className = "term-popover hidden";
    el.innerHTML =
      '<div class="term-popover-head">' +
        '<div class="term-popover-title"></div>' +
        '<button type="button" class="icon-btn term-popover-close" aria-label="Закрыть">✕</button>' +
      "</div>" +
      '<div class="term-popover-def"></div>' +
      '<div class="term-popover-ex"></div>';
    document.body.appendChild(el);
    termPopoverEl = el;

    el.querySelector(".term-popover-close").addEventListener("click", hideTermPopover);

    document.addEventListener("click", function (e) {
      if (!termPopoverEl || termPopoverEl.classList.contains("hidden")) return;
      if (termPopoverEl.contains(e.target)) return;
      if (e.target.closest && e.target.closest(".term-link")) return;
      hideTermPopover();
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") hideTermPopover(); });
    return el;
  }

  function hideTermPopover() {
    if (!termPopoverEl) return;
    termPopoverEl.classList.add("hidden");
  }

  function showTermPopover(term, anchorEl) {
    const data = GLOSSARY[term];
    if (!data) return;
    const el = ensureTermPopover();
    el.querySelector(".term-popover-title").textContent = data.title || term;
    el.querySelector(".term-popover-def").textContent = data.def || "";
    el.querySelector(".term-popover-ex").textContent = data.ex || "";
    el.classList.remove("hidden");

    const rect = anchorEl.getBoundingClientRect();
    const popRect = el.getBoundingClientRect();
    const margin = 12;
    let left = rect.left + window.scrollX;
    let top = rect.bottom + window.scrollY + 8;
    if (left + popRect.width > window.innerWidth - margin) left = window.innerWidth - popRect.width - margin + window.scrollX;
    if (left < margin + window.scrollX) left = margin + window.scrollX;
    if (rect.bottom + popRect.height + 16 > window.innerHeight) {
      top = rect.top + window.scrollY - popRect.height - 8;
      if (top < window.scrollY + margin) top = window.scrollY + margin;
    }
    el.style.left = left + "px";
    el.style.top = top + "px";
  }

  document.addEventListener("click", function (e) {
    const link = e.target.closest && e.target.closest(".term-link");
    if (!link) return;
    e.preventDefault();
    e.stopPropagation();
    showTermPopover(link.dataset.term, link);
  });

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    const link = document.activeElement && document.activeElement.closest && document.activeElement.closest(".term-link");
    if (!link) return;
    e.preventDefault();
    showTermPopover(link.dataset.term, link);
  });

  function asPractice(q) {
    const c = cloneQ(q);
    if (!c.hint) c.hint = c.exp ? ("Подсказка: " + c.exp) : "Вспомни правило и нажми на выделенные термины.";
    return c;
  }
  function asTest(q) {
    const c = cloneQ(q);
    delete c.hint;
    return c;
  }
  function ensureThree(arr, fallbackArr) {
    const out = arr.slice();
    let i = 0;
    while (out.length < 3 && fallbackArr.length) { out.push(fallbackArr[i % fallbackArr.length]); i++; }
    return out;
  }

  function splitLesson(L) {
  const theory = L.theory || [];
  const practice = L.practice || [];
  const test = L.test || [];

  if (theory.length < 2 || practice.length < 2 || test.length < 2) {
    return [{
      id: L.id,
      title: L.title,
      tag: L.tag,
      theory: theory.slice(),
      practice: practice.map(asPractice),
      test: test.map(asTest)
    }];
  }

  const tMid = Math.ceil(theory.length / 2);
  const pMid = Math.ceil(practice.length / 2);
  const qMid = Math.ceil(test.length / 2);

  return [{
    id: L.id + "-1",
    title: L.title + " · часть 1",
    tag: L.tag,
    theory: theory.slice(0, tMid),
    practice: practice.slice(0, pMid).map(asPractice),
    test: ensureThree(test.slice(0, qMid).map(asTest), test.map(asTest))
  }, {
    id: L.id + "-2",
    title: L.title + " · часть 2",
    tag: L.tag,
    theory: theory.slice(tMid).length ? theory.slice(tMid) : theory.slice(0, tMid),
    practice: practice.slice(pMid).length ? practice.slice(pMid).map(asPractice) : practice.slice(0, pMid).map(asPractice),
    test: ensureThree(test.slice(qMid).map(asTest), test.map(asTest).reverse())
  }];
}

function groupLessons(list) {
  const map = {};
  const order = [];
  list.forEach(function (l) {
    const baseId = l.id.replace(/-[12]$/, "");
    if (!map[baseId]) { map[baseId] = []; order.push(baseId); }
    map[baseId].push(l);
  });
  return order.map(function (baseId) {
    const parts = map[baseId];
    return {
      baseId: baseId,
      parts: parts,
      title: parts[0].title.replace(/ · часть [12]$/, ""),
      tag: parts[0].tag,
      isFinal: !!parts[0].isFinal,
      isExam: !!parts[0].isExam
    };
  });
};

  function buildFinalExam(subject, grade, expandedLessons) {
    const seen = new Set();
    const unique = [];
    expandedLessons.forEach(function (l) {
      (l.test || []).forEach(function (q) {
        if (!seen.has(q.text)) { seen.add(q.text); unique.push(cloneQ(q)); }
      });
    });
    const count = Math.min(6, unique.length);
    const picked = [];
    for (let i = 0; i < count; i++) picked.push(unique[Math.floor(i * unique.length / count)]);
    const finalQs = picked.map(function (q) {
      const c = cloneQ(q);
      delete c.hint;
      if (c.type === "choice" && Array.isArray(c.options)) {
        const oldC = c.correct;
        c.options = c.options.slice().reverse();
        c.correct = c.options.length - 1 - oldC;
      }
      return c;
    });
        const isExam = isExamSubject(subject);
    let finalTitle, finalTag;
    if (subject === "oge") { finalTitle = "ПРОБНЫЙ ОГЭ"; finalTag = "ОГЭ · все темы"; }
    else if (subject === "ege-profile") { finalTitle = "ПРОБНЫЙ ЕГЭ · ПРОФИЛЬ"; finalTag = "ЕГЭ профиль · все темы"; }
    else if (subject === "ege-base") { finalTitle = "ПРОБНЫЙ ЕГЭ · БАЗА"; finalTag = "ЕГЭ база · все темы"; }
    else { finalTitle = "ИТОГОВАЯ КОНТРОЛЬНАЯ"; finalTag = grade + " класс · все темы"; }
    return {
      id: "final-" + subject + "-" + grade,
      title: finalTitle,
      tag: finalTag,
      isFinal: true,
      isExam: isExam,
      theory: [],
      practice: [],
      test: finalQs
    };
  }

    const CURRICULUM = { algebra: {}, geometry: {}, probability: {}, oge: {}, "ege-profile": {}, "ege-base": {} };
  const SUBJECT_DATA_KEY = {
    "algebra": "algebra",
    "geometry": "geometry",
    "probability": "probability",
    "oge": "oge",
    "ege-profile": "ege",
    "ege-base": "ege-base"
  };
  SUBJECTS.forEach(function (subj) {
    const srcKey = SUBJECT_DATA_KEY[subj] || subj;
    const grades = isExamSubject(subj) ? [EXAM_GRADE[subj]] : [7, 8, 9, 10, 11];
    grades.forEach(function (g) {
      const baseList = (BASE_CURRICULUM[srcKey] && BASE_CURRICULUM[srcKey][g]) || [];
      let expanded = [];
      baseList.forEach(function (L) { expanded = expanded.concat(splitLesson(L)); });
      if (expanded.length) expanded.push(buildFinalExam(subj, g, expanded));
      CURRICULUM[subj][g] = expanded;
    });
  });

  const $ = (id) => document.getElementById(id);
function centerTab(btn) {
  if (!btn) return;
  const group = btn.closest(".tab-group");
  if (!group) return;
  const target = btn.offsetLeft - (group.clientWidth - btn.offsetWidth) / 2;
  try { group.scrollTo({ left: Math.max(0, target), behavior: "smooth" }); } catch (e) {}
}

  const authScreen = $("authScreen");
  const app = $("app");
  const headerProgress = $("headerProgress");

  const courseTitle = $("courseTitle");
  const courseSubtitle = $("courseSubtitle");
  const courseProgressText = $("courseProgressText");
  const courseProgressFill = $("courseProgressFill");
  const levelMap = $("levelMap");
  const retakeDiagBtn = $("retakeDiagBtn");
const examBtn = $("examBtn");

  const statDone = $("statDone");
  const statTotal = $("statTotal");

  const gamesBtn = $("gamesBtn");
  const gamesScreen = $("gamesScreen");
  const closeGamesBtn = $("closeGamesBtn");
  const gamesXpLabel = $("gamesXpLabel");

  const blitzScreen = $("blitzScreen");
  const closeBlitzBtn = $("closeBlitzBtn");
  const blitzProgressFill = $("blitzProgressFill");
  const blitzTimer = $("blitzTimer");
  const blitzBody = $("blitzBody");
  const blitzFooter = $("blitzFooter");

  const matchGameScreen = $("matchGameScreen");
  const closeMatchGameBtn = $("closeMatchGameBtn");
  const matchGameProgressFill = $("matchGameProgressFill");
  const matchGameTimer = $("matchGameTimer");
  const matchGameBody = $("matchGameBody");
  const matchGameFooter = $("matchGameFooter");

  const lessonScreen = $("lessonScreen");
  const closeLessonBtn = $("closeLessonBtn");
  const lessonProgressFill = $("lessonProgressFill");
  const phasePill = $("phasePill");
  const stepCounter = $("stepCounter");
  const lessonBody = $("lessonBody");
  const lessonFooter = $("lessonFooter");

  const resultScreen = $("resultScreen");
  const resultIcon = $("resultIcon");
  const resultTitle = $("resultTitle");
  const resultText = $("resultText");
  const resultStats = $("resultStats");
  const resultActions = $("resultActions");

  const diagScreen = $("diagScreen");
  const diagProgressFill = $("diagProgressFill");
  const diagCounter = $("diagCounter");
  const diagBody = $("diagBody");
  const diagFooter = $("diagFooter");

  const diagResultScreen = $("diagResultScreen");
  const diagResultTitle = $("diagResultTitle");
  const diagResultText = $("diagResultText");
  const diagResultStats = $("diagResultStats");
  const diagStartBtn = $("diagStartBtn");

  const profileBtn = $("profileBtn");
  const profileModal = $("profileModal");
  const closeProfileBtn = $("closeProfileBtn");
  const profileAvatar = $("profileAvatar");
  const profileName = $("profileName");
  const profileEmail = $("profileEmail");
  const profileProvider = $("profileProvider");
  const profileStats = $("profileStats");
  const profileDiagBtn = $("profileDiagBtn");
  const profileResetSectionBtn = $("profileResetSectionBtn");
  const profileResetAllBtn = $("profileResetAllBtn");
  const profileLogoutBtn = $("profileLogoutBtn");
  const profileChipAvatar = $("profileChipAvatar");
  const profileChipEmail = $("profileChipEmail");

  const confirmModal = $("confirmModal");
  const confirmTitle = $("confirmTitle");
  const confirmText = $("confirmText");
  const confirmCloseBtn = $("confirmCloseBtn");
  const confirmCancelBtn = $("confirmCancelBtn");
  const confirmOkBtn = $("confirmOkBtn");

  let audioCtx = null;
  function tone(freq, dur, type) {
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        audioCtx = new Ctx();
      }
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type || "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.06, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + dur);
    } catch (e) {}
  }

  function finishTyping(el, text) {
    if (el._typeTimer) { clearTimeout(el._typeTimer); el._typeTimer = null; }
    el.innerHTML = renderMarkup(text);
    el.classList.remove("typing");
  }

  function typeText(el, text, speed) {
    if (!el) return;
    if (el._typeTimer) { clearTimeout(el._typeTimer); el._typeTimer = null; }
    el.dataset.fullText = text;

    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const plain = String(text).replace(/\[\[(.+?)\]\]/g, "$1");
    if (reduced) {
      el.innerHTML = renderMarkup(text);
      el.classList.remove("typing");
      return;
    }

    el.textContent = "";
    el.classList.add("typing");

    let i = 0;
    function step() {
      if (i < plain.length) {
        el.textContent += plain[i++];
        el._typeTimer = setTimeout(step, speed);
      } else {
        el._typeTimer = null;
        el.classList.remove("typing");
        el.innerHTML = renderMarkup(text);
      }
    }

    if (!el._skipBound) {
      el._skipBound = true;
      el.addEventListener("click", function () {
        if (el._typeTimer) finishTyping(el, el.dataset.fullText || "");
      });
    }
    step();
  }

  /* ============ GUEST MODE ============ */

  function isGuestMode() {
    try { return localStorage.getItem(GUEST_MODE_KEY) === "1"; } catch (e) { return false; }
  }

  function setGuestMode(on) {
    try {
      if (on) localStorage.setItem(GUEST_MODE_KEY, "1");
      else localStorage.removeItem(GUEST_MODE_KEY);
    } catch (e) {}
  }

  function guestUserObject() {
    return {
      uid: "__guest__",
      email: "Гость",
      displayName: "Гость",
      providerData: []
    };
  }

  function enterGuestMode() {
    setGuestMode(true);
    if (guestModeEntered) { updateAll(); return; }
    guestModeEntered = true;
    currentUid = null;
    updateProfileChip(guestUserObject());

    const local = normalizeLoaded(readLocalStateByKey("mthx_state_guest"));
    if (local) {
      state = local;
      if (!isExamSubject(state.subject)) lastSchoolGrade = state.grade;
    } else {
      state = {
        completed: {},
        subject: "algebra",
        grade: 7,
        theme: state.theme || "dark",
        diagnostic: null,
        gamesXp: 0
      };
    }
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved) state.theme = normalizeTheme(saved);
    } catch (e) {}
    applyTheme();
    showApp();
  }

  function exitGuestMode() {
    setGuestMode(false);
    guestModeEntered = false;
    currentUid = null;
    updateProfileChip(null);
    showAuth();
  }

  const guestBtn = $("guestBtn");
  if (guestBtn) {
    guestBtn.addEventListener("click", function () {
      enterGuestMode();
    });
  }

  /* ============ STATE ============ */

function migrateCompleted(completed) {
  const out = {};
  if (!completed || typeof completed !== "object") return out;
  Object.keys(completed).forEach(function (k) {
    out[k] = completed[k];
    if (!/-[12]$/.test(k) && !k.startsWith("final-")) {
      out[k + "-1"] = completed[k];
      out[k + "-2"] = completed[k];
    }
  });
  const renamed = {};
  Object.keys(out).forEach(function (k) {
    if (k.indexOf("ege-11-") === 0) {
      renamed["ege-profile-11-" + k.slice("ege-11-".length)] = out[k];
    } else {
      renamed[k] = out[k];
    }
  });
  return renamed;
}

    function normalizeLoaded(p) {
    if (!p || typeof p !== "object") return null;
    const subj = p.subject === "ege" ? "ege-profile" : p.subject;
    return {
      completed: migrateCompleted(p.completed),
      subject: SUBJECTS.includes(subj) ? subj : "algebra",
      grade: [7, 8, 9, 10, 11].includes(Number(p.grade)) ? Number(p.grade) : 7,
      theme: normalizeTheme(p.theme),
      diagnostic: p.diagnostic && typeof p.diagnostic === "object" ? p.diagnostic : null,
      gamesXp: typeof p.gamesXp === "number" ? p.gamesXp : 0
    };
  }

  function stateStorageKey() { return currentUid ? "mthx_state_" + currentUid : "mthx_state_guest"; }
  function readLocalStateByKey(key) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }

  function loadState() {
    const local = normalizeLoaded(readLocalStateByKey(stateStorageKey()));
    if (local) {
      state = local;
      if (!isExamSubject(state.subject)) lastSchoolGrade = state.grade;
    }
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved) state.theme = normalizeTheme(saved);
    } catch (e) {}
    state.theme = normalizeTheme(state.theme);
    if (typeof state.gamesXp !== "number") state.gamesXp = 0;
  }

  function saveState() {
    try { localStorage.setItem(stateStorageKey(), JSON.stringify(state)); } catch (e) {}
    if (currentUid && window.MTHX_AUTH && window.MTHX_AUTH.pushState) {
      window.MTHX_AUTH.pushState(currentUid, {
        completed: state.completed,
        subject: state.subject,
        grade: state.grade,
        theme: state.theme,
        diagnostic: state.diagnostic || null,
        gamesXp: state.gamesXp || 0,
        updatedAt: new Date().toISOString()
      }).catch(function () {});
    }
  }

  /* ============ THEME ============ */

  function applyTheme() {
    const t = normalizeTheme(state.theme);
    document.documentElement.setAttribute("data-theme", t);
    try { localStorage.setItem(THEME_STORAGE_KEY, t); } catch (e) {}
    document.querySelectorAll(".theme-swatch").forEach(function (b) {
      b.classList.toggle("active", b.dataset.theme === t);
    });
  }

  function setTheme(t) {
    state.theme = normalizeTheme(t);
    applyTheme();
    saveState();
  }

  document.querySelectorAll(".theme-swatch").forEach(function (btn) {
    btn.addEventListener("click", function () { setTheme(btn.dataset.theme); });
  });

  /* ============ REVEAL / TYPING ============ */

  let revealObserver = null;
  function prepareTypeOnView() {
    document.querySelectorAll(".type-on-view").forEach(function (el) {
      if (!el.dataset.fullText) el.dataset.fullText = el.textContent.trim();
    });
  }
  function typeOnViewElement(el) {
    if (!el || !el.dataset.fullText) return;
    if (el.dataset.typedDone === "1") return;
    el.dataset.typedDone = "1";
    typeText(el, el.dataset.fullText, 16);
  }
  function initReveal() {
    prepareTypeOnView();
    if (!("IntersectionObserver" in window)) {
      document.querySelectorAll(".reveal").forEach(function (el) { el.classList.add("visible"); });
      document.querySelectorAll(".type-on-view").forEach(typeOnViewElement);
      return;
    }
    if (!revealObserver) {
      revealObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          const target = entry.target;
          target.classList.add("visible");
          revealObserver.unobserve(target);
          if (target.classList.contains("type-on-view")) typeOnViewElement(target);
          target.querySelectorAll(".type-on-view").forEach(typeOnViewElement);
          const lessonName = target.querySelector(".lesson-name");
          if (lessonName && lessonName.dataset.fullText && lessonName.dataset.typedDone !== "1") {
            lessonName.dataset.typedDone = "1";
            typeText(lessonName, lessonName.dataset.fullText, 14);
          }
        });
      }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    }
    observeReveals();
  }
  function observeReveals() {
    if (!revealObserver) return;
    document.querySelectorAll(".reveal:not(.visible)").forEach(function (el) { revealObserver.observe(el); });
  }

  let typingRunId = 0;
  function runHeroTyping() {
    const titleLines = Array.from(document.querySelectorAll(".hero-title .type-line"));
    const typedText = document.querySelector(".hero-text .typed-text");
    if (!titleLines.length || !typedText) return;

    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const runId = ++typingRunId;
    const fullLines = titleLines.map(function (el) { return el.dataset.text || ""; });
    const paragraph = typedText.dataset.text || "";

    titleLines.forEach(function (el) { el.textContent = ""; el.classList.remove("typing"); });
    typedText.textContent = "";
    typedText.classList.remove("typing");

    if (reduced) {
      titleLines.forEach(function (el, i) { el.textContent = fullLines[i]; });
      typedText.textContent = paragraph;
      return;
    }

    let lineIndex = 0, charIndex = 0;
    function stepTitle() {
      if (runId !== typingRunId) return;
      if (lineIndex >= titleLines.length) { startParagraph(); return; }
      const lineEl = titleLines[lineIndex];
      const full = fullLines[lineIndex];
      if (charIndex === 0) lineEl.classList.add("typing");
      if (charIndex < full.length) {
        lineEl.textContent += full[charIndex++];
        setTimeout(stepTitle, 68);
      } else {
        lineEl.classList.remove("typing");
        lineIndex++; charIndex = 0;
        setTimeout(stepTitle, 140);
      }
    }
    function startParagraph() {
      if (runId !== typingRunId) return;
      typedText.classList.add("typing");
      let pIndex = 0;
      function stepParagraph() {
        if (runId !== typingRunId) return;
        if (pIndex < paragraph.length) { typedText.textContent += paragraph[pIndex++]; setTimeout(stepParagraph, 16); }
        else typedText.classList.remove("typing");
      }
      setTimeout(stepParagraph, 200);
    }
    setTimeout(stepTitle, 150);
  }

  let parallaxStarted = false;
  function initParallax() {
    if (parallaxStarted) return;
    parallaxStarted = true;
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    const layers = Array.from(document.querySelectorAll("[data-parallax]"));
    if (!layers.length) return;

    const heroSection = document.querySelector(".hero");
    const target = { x: 0, y: 0 }, current = { x: 0, y: 0 };
    let lastTime = performance.now();

    function frame(now) {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const k = 1 - Math.pow(0.0005, dt);
      current.x += (target.x - current.x) * k;
      current.y += (target.y - current.y) * k;
      const sy = window.scrollY || window.pageYOffset || 0;
      layers.forEach(function (el) {
        const speed = parseFloat(el.dataset.parallax) || 0;
        const mf = parseFloat(el.dataset.mouse) || 0;
        const phase = parseFloat(el.dataset.phase) || 0;
        const rotSpeed = parseFloat(el.dataset.rot) || 0;
        const baseY = -sy * speed;
        const waveX = Math.sin(sy * 0.003 + phase) * (10 + speed * 28);
        const x = waveX + current.x * mf * 18;
        const y = baseY + current.y * mf * 14;
        const rot = sy * rotSpeed + current.x * mf * 2.5;
        el.style.transform = "translate(" + x.toFixed(2) + "px, " + y.toFixed(2) + "px) rotate(" + rot.toFixed(2) + "deg)";
      });
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    if (heroSection) {
      heroSection.addEventListener("mousemove", function (e) {
        const rect = heroSection.getBoundingClientRect();
        const mx = (e.clientX - rect.left) / rect.width - 0.5;
        const my = (e.clientY - rect.top) / rect.height - 0.5;
        target.x = Math.max(-1, Math.min(1, mx * 2));
        target.y = Math.max(-1, Math.min(1, my * 2));
      });
    }
  }

  /* ============ PROFILE ============ */

  function updateProfileChip(user) {
    if (!profileChipAvatar || !profileChipEmail) return;
    if (!user) { profileChipAvatar.textContent = "U"; profileChipEmail.textContent = ""; return; }
    const email = user.email || "";
    const name = user.displayName || (email ? email.split("@")[0] : "U");
    profileChipAvatar.textContent = (name[0] || "U").toUpperCase();
    profileChipEmail.textContent = email;
  }

  function openProfile() {
    const user = (window.MTHX_AUTH && window.MTHX_AUTH.currentUser) || null;
    const isGuest = isGuestMode();
    const email = isGuest ? "Гость (без регистрации)" : (user && user.email ? user.email : "гость");
    const name = isGuest ? "Гость" : (user && user.displayName ? user.displayName : (email.split("@")[0] || "Пользователь"));

    let providerLabel = "—";
    if (isGuest) providerLabel = "ЛОКАЛЬНЫЙ РЕЖИМ";
    else if (user && user.providerData && user.providerData.length) {
      const pid = user.providerData[0].providerId;
      if (pid === "google.com") providerLabel = "GOOGLE";
      else if (pid === "password") providerLabel = "EMAIL";
      else if (pid === "emailLink") providerLabel = "EMAIL LINK";
      else providerLabel = pid;
    }

    if (profileAvatar) profileAvatar.textContent = (name[0] || "U").toUpperCase();
    if (profileName) profileName.textContent = name.toUpperCase();
    if (profileEmail) profileEmail.textContent = email;
    if (profileProvider) profileProvider.textContent = "СПОСОБ ВХОДА: " + providerLabel;

    const done = Object.keys(state.completed).length;
    const total = totalLessons();
    const pct = total ? Math.round(done / total * 100) : 0;
    let diagText = "не пройден";
    if (state.diagnostic) diagText = state.diagnostic.score + " / " + state.diagnostic.total + " → " + state.diagnostic.grade + " кл.";

    if (profileStats) {
      profileStats.innerHTML =
        '<div class="pstat"><span>ПРОЙДЕНО</span><b>' + done + " / " + total + "</b></div>" +
        '<div class="pstat"><span>ПРОГРЕСС</span><b>' + pct + "%</b></div>" +
        '<div class="pstat"><span>КЛАСС</span><b>' + state.grade + "</b></div>" +
        '<div class="pstat"><span>ТЕСТ УРОВНЯ</span><b>' + diagText + "</b></div>" +
        '<div class="pstat"><span>ОПЫТ В ИГРАХ</span><b>' + (state.gamesXp || 0) + "</b></div>" +
        '<div class="pstat"><span>РЕЖИМ</span><b>' + (isGuest ? "ГОСТЬ" : "АККАУНТ") + "</b></div>";
    }
    if (profileModal) profileModal.classList.remove("hidden");
    document.body.classList.add("no-scroll");
  }

  function closeProfile() {
    if (profileModal) profileModal.classList.add("hidden");
    document.body.classList.remove("no-scroll");
  }

  if (profileBtn) profileBtn.addEventListener("click", openProfile);
  if (closeProfileBtn) closeProfileBtn.addEventListener("click", closeProfile);
  if (profileModal) profileModal.addEventListener("click", function (e) { if (e.target === profileModal) closeProfile(); });
  if (profileDiagBtn) profileDiagBtn.addEventListener("click", function () { closeProfile(); openDiagnostic(); });
  if (profileLogoutBtn) profileLogoutBtn.addEventListener("click", function () {
    closeProfile();
    if (isGuestMode()) { exitGuestMode(); return; }
    if (window.MTHX_AUTH) window.MTHX_AUTH.logout();
  });

  /* ============ CONFIRM MODAL ============ */

  function openConfirm(title, text, okLabel, action) {
    if (!confirmModal) return;
    if (confirmTitle) confirmTitle.textContent = title;
    if (confirmText) confirmText.textContent = text;
    if (confirmOkBtn) confirmOkBtn.textContent = okLabel || "ДА";
    confirmAction = action;
    confirmModal.classList.remove("hidden");
    document.body.classList.add("no-scroll");
  }

  function closeConfirm() {
    if (confirmModal) confirmModal.classList.add("hidden");
    confirmAction = null;
  }

  if (confirmCloseBtn) confirmCloseBtn.addEventListener("click", closeConfirm);
  if (confirmCancelBtn) confirmCancelBtn.addEventListener("click", closeConfirm);
  if (confirmOkBtn) confirmOkBtn.addEventListener("click", function () {
    const a = confirmAction;
    closeConfirm();
    if (typeof a === "function") a();
  });

  /* ============ RESET PROGRESS ============ */

  function resetSectionProgress() {
    const grade = effectiveGrade();
    const prefix = state.subject + "-" + grade + "-";
    const newCompleted = {};
    Object.keys(state.completed).forEach(function (k) {
      if (k.indexOf(prefix) !== 0) newCompleted[k] = state.completed[k];
    });
    state.completed = newCompleted;
    saveState();
    updateAll();
  }

  function resetAllProgress() {
    state.completed = {};
    state.diagnostic = null;
    state.gamesXp = 0;
    saveState();
    updateAll();
  }

  if (profileResetSectionBtn) profileResetSectionBtn.addEventListener("click", function () {
    const grade = effectiveGrade();
    const subjectName = subjectLabel(state.subject);
    openConfirm(
      "СБРОСИТЬ РАЗДЕЛ",
      "Очистить прогресс по разделу «" + subjectName + " · " + grade + " класс»? Остальные разделы останутся без изменений.",
      "ДА, СБРОСИТЬ",
      function () {
        closeProfile();
        resetSectionProgress();
      }
    );
  });

  if (profileResetAllBtn) profileResetAllBtn.addEventListener("click", function () {
    openConfirm(
      "СБРОСИТЬ ВЕСЬ ПРОГРЕСС",
      "Полностью удалить весь прогресс: пройденные уроки, результаты теста уровня, опыт в играх. Это действие нельзя отменить.",
      "ДА, СБРОСИТЬ ВСЁ",
      function () {
        closeProfile();
        resetAllProgress();
      }
    );
  });

  /* ============ SCREENS ============ */

  function showAuth() {
    app.classList.add("hidden");
    authScreen.classList.remove("hidden");
  }

  function showApp() {
  authScreen.classList.add("hidden");
  app.classList.remove("hidden");
  if (!appInited) {
    appInited = true;
    try { initReveal(); } catch (e) { console.error("initReveal:", e); }
    try { initParallax(); } catch (e) { console.error("initParallax:", e); }
  }
  try { updateAll(); } catch (e) { console.error("updateAll:", e); }
  try { runHeroTyping(); } catch (e) { console.error("runHeroTyping:", e); }
  try { if (!state.diagnostic) openDiagnostic(); } catch (e) { console.error("openDiagnostic:", e); }
}

  /* ============ COURSE ============ */

  function lessonKey(subject, grade, lessonId) { return subject + "-" + grade + "-" + lessonId; }
  function lessonsOf(subject, grade) { return (CURRICULUM[subject] && CURRICULUM[subject][grade]) || []; }

function totalLessons() {
  let total = 0;
  SUBJECTS.forEach(function (s) {
    const grades = isExamSubject(s) ? [EXAM_GRADE[s]] : [7, 8, 9, 10, 11];
    grades.forEach(function (g) {
      total += groupLessons(lessonsOf(s, g)).length;
    });
  });
  return total;
}


function updateAll() {
    const total = totalLessons();
    let done = 0;
    SUBJECTS.forEach(function (s) {
      const grades = isExamSubject(s) ? [EXAM_GRADE[s]] : [7, 8, 9, 10, 11];
      grades.forEach(function (g) {
        groupLessons(lessonsOf(s, g)).forEach(function (grp) {
          if (grp.parts.every(function (p) { return !!state.completed[lessonKey(s, g, p.id)]; })) done++;
        });
      });
    });
    statDone.textContent = done;
    statTotal.textContent = total;
    headerProgress.textContent = done + " / " + total;
    renderCourse();
if (examBtn) {
  const show = isExamSubject(state.subject);
  examBtn.classList.toggle("hidden", !show);
}
setTimeout(function () {
  const a = document.querySelector("#subjectTabs .tab.active"); if (a) centerTab(a);
  const b = document.querySelector("#gradeTabs .tab.active"); if (b) centerTab(b);
}, 0);
}

function updateAll() {
    const total = totalLessons();
    let done = 0;
    SUBJECTS.forEach(function (s) {
      const grades = isExamSubject(s) ? [EXAM_GRADE[s]] : [7, 8, 9, 10, 11];
      grades.forEach(function (g) {
        groupLessons(lessonsOf(s, g)).forEach(function (grp) {
          if (grp.parts.every(function (p) { return !!state.completed[lessonKey(s, g, p.id)]; })) done++;
        });
      });
    });
    statDone.textContent = done;
    statTotal.textContent = total;
    headerProgress.textContent = done + " / " + total;
    renderCourse();
}

    function subjectLabel(subject) {
    if (subject === "algebra") return "АЛГЕБРА";
    if (subject === "geometry") return "ГЕОМЕТРИЯ";
    if (subject === "probability") return "ТЕОРИЯ ВЕРОЯТНОСТЕЙ И СТАТИСТИКА";
    if (subject === "oge") return "ПОДГОТОВКА К ОГЭ";
    if (subject === "ege-profile") return "ПОДГОТОВКА К ЕГЭ · ПРОФИЛЬ";
    if (subject === "ege-base") return "ПОДГОТОВКА К ЕГЭ · БАЗА";
    return "КУРС";
  }

  function renderCourse() {
    const grade = effectiveGrade();
    const subjectName = subjectLabel(state.subject);
    const titleText = isExamSubject(state.subject) ? subjectName : (subjectName + " · " + state.grade + " КЛАСС");
    typeText(courseTitle, titleText, 18);

    const list = lessonsOf(state.subject, grade);
    let done = 0;
    list.forEach(function (l) { if (state.completed[lessonKey(state.subject, grade, l.id)]) done++; });
    const regularCount = groupLessons(list).filter(function (g) { return !g.isFinal; }).length;
    courseSubtitle.textContent = regularCount + (isExamSubject(state.subject) ? " заданий + пробный экзамен" : " уроков + итоговая контрольная");
    courseProgressText.textContent = done + " / " + list.length;
    courseProgressFill.style.width = (list.length ? (done / list.length) * 100 : 0) + "%";

    document.querySelectorAll("#subjectTabs .tab").forEach(function (b) { b.classList.toggle("active", b.dataset.subject === state.subject); });
    const gradeTabsEl = document.getElementById("gradeTabs");
    if (gradeTabsEl) gradeTabsEl.classList.toggle("hidden", isExamSubject(state.subject));
    document.querySelectorAll("#gradeTabs .tab").forEach(function (b) { b.classList.toggle("active", Number(b.dataset.grade) === state.grade); });

    renderMap(list);
  }

  function renderMap(list) {
  const grade = effectiveGrade();
  levelMap.innerHTML = "";
  const groups = groupLessons(list);
  const regular = groups.filter(function (g) { return !g.isFinal; });
  const allRegularDone = regular.length > 0 && regular.every(function (grp) {
    return grp.parts.every(function (p) { return !!state.completed[lessonKey(state.subject, grade, p.id)]; });
  });

  groups.forEach(function (grp, i) {
    const parts = grp.parts;
    const doneCount = parts.filter(function (p) {
      return !!state.completed[lessonKey(state.subject, grade, p.id)];
    }).length;
    const allDone = doneCount === parts.length;

    let status = "current";
    if (allDone) status = "done";
    else if (grp.isFinal && !allRegularDone) status = "locked";

    const row = document.createElement("div");
    row.className = "lesson-row reveal " + status + (grp.isFinal ? " final-row" : "");
    row.style.transitionDelay = Math.min(i * 55, 440) + "ms";

    const num = grp.isFinal ? "★" : String(i + 1).padStart(2, "0");
    const side = status === "done" ? "✓" : status === "current" ? "↗" : "🔒";
    const pills = grp.isFinal
      ? '<span class="final-pill">' + (grp.isExam ? "ПРОБНЫЙ" : "ИТОГОВАЯ") + "</span>"
      : '<span>ТЕОРИЯ</span><span>ПРАКТИКА</span><span>КОНТРОЛЬНАЯ</span>';
    const partsInfo = parts.length > 1
      ? '<span class="parts-pill">' + doneCount + " / " + parts.length + " частей</span>"
      : "";
    const progressHtml = parts.length > 1
      ? '<div class="parts-progress"><div class="parts-progress-bar" style="width:' + Math.round(doneCount / parts.length * 100) + '%"></div></div>'
      : "";

    row.innerHTML =
      '<div class="lesson-node">' + num + "</div>" +
      '<div class="lesson-info">' +
        '<div class="lesson-name" data-full-text="' + escapeHtml(grp.title) + '"></div>' +
        '<div class="lesson-tagline">' + renderMarkup(grp.tag) + "</div>" +
        '<div class="lesson-pills">' + pills + partsInfo + "</div>" +
        progressHtml +
      "</div>" +
      '<div class="lesson-side">' + side + "</div>";

    if (status !== "locked") {
      row.tabIndex = 0;
      row.setAttribute("role", "button");
      const openIt = function () {
        let partToOpen = parts[0];
        for (let k = 0; k < parts.length; k++) {
          if (!state.completed[lessonKey(state.subject, grade, parts[k].id)]) {
            partToOpen = parts[k];
            break;
          }
        }
        openLesson(partToOpen);
      };
      row.addEventListener("click", openIt);
      row.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openIt(); }
      });
    }
    levelMap.appendChild(row);
  });
  observeReveals();
}

  document.querySelectorAll("#subjectTabs .tab").forEach(function (btn) {
    btn.addEventListener("click", function () {
      const prevSubject = state.subject;
      state.subject = btn.dataset.subject;
      if (isExamSubject(state.subject)) {
        if (!isExamSubject(prevSubject)) lastSchoolGrade = state.grade;
        state.grade = EXAM_GRADE[state.subject];
      } else {
        if (isExamSubject(prevSubject)) state.grade = lastSchoolGrade;
        lastSchoolGrade = state.grade;
      }
      saveState();
      renderCourse();
    });
  });

  document.querySelectorAll("#gradeTabs .tab").forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.grade = Number(btn.dataset.grade);
      lastSchoolGrade = state.grade;
      saveState();
      renderCourse();
    });
  });

  /* ============ KEYBOARD ============ */

  function clearStepKeyboard() {
    if (currentStepKeyHandler) {
      document.removeEventListener("keydown", currentStepKeyHandler);
      currentStepKeyHandler = null;
    }
  }
  function setStepKeyboard(handler) {
    clearStepKeyboard();
    if (!handler) return;
    currentStepKeyHandler = handler;
    document.addEventListener("keydown", handler);
  }

  /* ============ QUESTION FLOW ============ */

  function renderQuestionFlow(body, footer, q, opts) {
    let locked = false;
    let figureHtml = "";
if (q.svg) {
  const raw = (window.MTHX_SVG && window.MTHX_SVG[q.svg]) || q.svg;
  if (typeof raw === "string" && raw.indexOf("<svg") !== -1) {
    figureHtml = '<div class="q-figure">' + raw + '</div>';
  }
}
let html = figureHtml + '<h2 class="q-title"></h2>';

    if (q.type === "choice") {
      html += '<div class="options">';
      q.options.forEach(function (opt, i) {
        html +=
          '<button class="option" data-i="' + i + '">' +
            '<span class="opt-letter">' + String.fromCharCode(65 + i) + "</span>" +
            "<span>" + renderMarkup(opt) + "</span>" +
          "</button>";
      });
      html += "</div>";
    } else if (q.type === "numeric") {
      html +=
        '<div class="numeric-row">' +
          '<input id="numericInput" class="numeric-input" type="text" inputmode="decimal" placeholder="ОТВЕТ..." autocomplete="off">' +
          '<button id="checkBtn" class="btn btn-solid">ПРОВЕРИТЬ</button>' +
        "</div>";
    } else if (q.type === "fill") {
      html +=
        '<div class="fill-row">' +
          '<input id="fillInput" class="fill-input" type="text" placeholder="ВВЕДИТЕ ОТВЕТ..." autocomplete="off">' +
          '<button id="checkFillBtn" class="btn btn-solid">ПРОВЕРИТЬ</button>' +
        "</div>";
    } else if (q.type === "match") {
      html += '<div class="match-container">';
      html += '<div class="match-col" id="matchLeft">';
      q.pairs.forEach(function (p, i) {
        html += '<button class="match-item" data-side="left" data-idx="' + i + '">' + renderMarkup(p[0]) + "</button>";
      });
      html += "</div>";
      html += '<div class="match-col" id="matchRight">';
      const rightOrder = q.pairs.map(function (p, i) { return i; });
      for (let i = rightOrder.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = rightOrder[i]; rightOrder[i] = rightOrder[j]; rightOrder[j] = t;
      }
      rightOrder.forEach(function (idx) {
        html += '<button class="match-item" data-side="right" data-idx="' + idx + '">' + renderMarkup(q.pairs[idx][1]) + "</button>";
      });
      html += "</div>";
      html += "</div>";
    }

    html += '<div id="feedback" class="feedback hidden"></div>';

    if (opts.allowHint && q.hint) {
      html +=
        '<div class="hint-row"><button id="hintBtn" class="btn btn-line btn-xs">ПОДСКАЗКА</button></div>' +
        '<div id="hintBox" class="hint-box hidden"></div>';
    }

    body.innerHTML = html;
    typeText(body.querySelector(".q-title"), q.text, 16);

    function normalizeFill(str) { return String(str).trim().toLowerCase().replace(/\s+/g, ""); }

    function finish(correct) {
      locked = true;
      if (correct) { tone(660, 0.08); setTimeout(function () { tone(880, 0.12); }, 80); }
      else tone(180, 0.18, "sawtooth");

      const fb = $("feedback");
      fb.classList.remove("hidden");
      fb.classList.add(correct ? "ok" : "bad");

      let answerText;
      if (q.type === "choice") answerText = q.options[q.correct];
      else if (q.type === "match") {
        answerText = q.pairs.map(function (p) { return p[0] + " — " + p[1]; }).join("; ");
      } else {
        answerText = q.correct;
      }

      let fbBody = "";
      if (!correct) fbBody += "ПРАВИЛЬНЫЙ ОТВЕТ: <b>" + renderMarkup(answerText) + "</b><br>";
      fbBody += renderMarkup(q.exp || "");
      fb.innerHTML = '<div class="fb-title">' + (correct ? "✓ ВЕРНО" : "✕ НЕВЕРНО") + "</div>" + '<div class="fb-body">' + fbBody + "</div>";

      footer.innerHTML = '<button id="flowNextBtn" class="btn btn-solid btn-lg btn-full">' + opts.nextLabel + "</button>";
      $("flowNextBtn").addEventListener("click", function () { opts.onNext(correct); });
    }

    if (q.type === "choice") {
      body.querySelectorAll(".option").forEach(function (btn) {
        btn.addEventListener("click", function () {
          if (locked) return;
          body.querySelectorAll(".option").forEach(function (b) { b.disabled = true; });
          const index = Number(btn.dataset.i);
          const correct = index === q.correct;
          if (correct) btn.classList.add("correct");
          else {
            btn.classList.add("wrong");
            const right = body.querySelector('.option[data-i="' + q.correct + '"]');
            if (right) right.classList.add("correct");
          }
          finish(correct);
        });
      });
    } else if (q.type === "numeric") {
      const input = $("numericInput"), check = $("checkBtn");
      if (input) input.focus();
      function submit() {
        if (locked) return;
        const val = input.value.trim();
        if (!val) { input.focus(); return; }
        const correct = numericEqual(val, q.correct);
        const row = body.querySelector(".numeric-row");
        if (row) row.classList.add(correct ? "ok" : "bad");
        input.disabled = true; check.disabled = true;
        finish(correct);
      }
      if (check) check.addEventListener("click", submit);
      if (input) input.addEventListener("keydown", function (e) {
        if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); submit(); }
      });
    } else if (q.type === "fill") {
      const input = $("fillInput"), check = $("checkFillBtn");
      if (input) input.focus();
      function submitFill() {
        if (locked) return;
        const val = normalizeFill(input.value);
        const correct = normalizeFill(q.correct);
        if (!val) { input.focus(); return; }
        const isCorrect = val === correct;
        const row = body.querySelector(".fill-row");
        if (row) row.classList.add(isCorrect ? "ok" : "bad");
        input.disabled = true; check.disabled = true;
        finish(isCorrect);
      }
      if (check) check.addEventListener("click", submitFill);
      if (input) input.addEventListener("keydown", function (e) {
        if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); submitFill(); }
      });
    } else if (q.type === "match") {
      let selectedLeft = null;
      let mistakes = 0;
      const leftItems = body.querySelectorAll('#matchLeft .match-item');
      const rightItems = body.querySelectorAll('#matchRight .match-item');
      const matched = new Set();

      leftItems.forEach(function (btn) {
        btn.addEventListener("click", function () {
          if (locked || btn.classList.contains("matched")) return;
          if (selectedLeft !== null) selectedLeft.classList.remove("selected");
          selectedLeft = btn;
          btn.classList.add("selected");
        });
      });

      rightItems.forEach(function (btn) {
        btn.addEventListener("click", function () {
          if (locked || btn.classList.contains("matched") || selectedLeft === null) return;
          const leftIdx = Number(selectedLeft.dataset.idx);
          const rightIdx = Number(btn.dataset.idx);
          if (leftIdx === rightIdx) {
            selectedLeft.classList.remove("selected");
            selectedLeft.classList.add("matched");
            btn.classList.add("matched");
            matched.add(leftIdx);
            selectedLeft = null;
            if (matched.size === q.pairs.length) finish(mistakes <= 1);
          } else {
            mistakes++;
            selectedLeft.classList.add("wrong");
            btn.classList.add("wrong");
            tone(180, 0.18, "sawtooth");
            setTimeout(function () {
              selectedLeft.classList.remove("wrong");
              btn.classList.remove("wrong");
            }, 600);
            selectedLeft.classList.remove("selected");
            selectedLeft = null;
          }
        });
      });
    }

    function onKeyDown(e) {
      if (locked) {
        if (e.key === "Enter") {
          const nextBtn = document.getElementById("flowNextBtn");
          if (nextBtn && !nextBtn.disabled) { e.preventDefault(); nextBtn.click(); }
        }
        return;
      }

      if (q.type === "choice") {
        const key = e.key;
        let idx = -1;
        if (key === "1") idx = 0;
        else if (key === "2") idx = 1;
        else if (key === "3") idx = 2;
        else if (key === "4") idx = 3;
        else if (/^[aAbBcCdD]$/.test(key)) idx = "abcd".indexOf(key.toLowerCase());
        else if (key === "ф" || key === "Ф") idx = 0;
        else if (key === "и" || key === "И") idx = 1;
        else if (key === "с" || key === "С") idx = 2;
        else if (key === "в" || key === "В") idx = 3;

        if (idx >= 0 && idx < q.options.length) {
          e.preventDefault();
          const btn = body.querySelector('.option[data-i="' + idx + '"]');
          if (btn && !btn.disabled) btn.click();
        }
      }

      if (e.key === "Enter") {
        const active = document.activeElement;
        const isInput = active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA");
        if (!isInput) {
          const checkBtn = document.getElementById("checkBtn") || document.getElementById("checkFillBtn");
          const flowNext = document.getElementById("flowNextBtn");
          if (flowNext && !flowNext.disabled) { e.preventDefault(); flowNext.click(); }
          else if (checkBtn && !checkBtn.disabled) { e.preventDefault(); checkBtn.click(); }
        }
      }
    }

    setStepKeyboard(onKeyDown);

    const hintBtn = $("hintBtn");
    if (hintBtn) {
      hintBtn.addEventListener("click", function () {
        const box = $("hintBox");
        box.classList.remove("hidden");
        box.innerHTML = renderMarkup(q.hint);
        hintBtn.disabled = true;
      });
    }
  }

  /* ============ LESSON ============ */

  function buildSteps(lesson, testAttempt) {
    const steps = [];
    lesson.theory.forEach(function (t, i) { steps.push({ kind: "theory", data: t, n: i + 1, total: lesson.theory.length }); });

    const usedTerms = collectTermsFromItems([
      ...(lesson.theory || []), ...(lesson.practice || []), ...(lesson.test || [])
    ]).filter(function (t) { return !!GLOSSARY[t]; });

    if (usedTerms.length) {
      const rows = usedTerms.slice(0, 6).map(function (t) { return "• [[" + t + "]] — " + GLOSSARY[t].def; });
      steps.push({
        kind: "theory",
        data: { h: "РАЗБОР ОБОЗНАЧЕНИЙ", f: usedTerms.join("   ·   "), p: rows.join("\n") },
        n: lesson.theory.length + 1, total: lesson.theory.length + 1, isGlossary: true
      });
    }

    (lesson.practice || []).forEach(function (q, idx) {
      const seed = testAttempt > 0 ? hashSeed(lesson.id, idx + 1000, testAttempt) : 0;
      steps.push({ kind: "practice", data: resolveQuestionVariant(q, seed) });
    });

    (lesson.test || []).forEach(function (q, idx) {
      const seed = testAttempt > 0 ? hashSeed(lesson.id, idx, testAttempt) : 0;
      steps.push({ kind: "test", data: resolveQuestionVariant(q, seed) });
    });

    return steps;
  }

  function openLesson(lesson) {
if (lesson.isFinal) {
  const allowed = (function () {
    const grade = effectiveGrade();
    const regular = lessonsOf(state.subject, grade).filter(function (l) { return !l.isFinal; });
    return regular.length > 0 && regular.every(function (l) {
      return !!state.completed[lessonKey(state.subject, grade, l.id)];
    });
  })();
  if (!allowed) {
    alert("Сначала пройдите все уроки этого класса/раздела, потом откроется итоговая.");
    return;
  }
}
    clearStepKeyboard();
    const grade = effectiveGrade();
    const key = lessonKey(state.subject, grade, lesson.id);
    const alreadyDone = !!state.completed[key];

    session = {
      subject: state.subject,
      grade: grade,
      lesson: lesson,
      testAttempt: alreadyDone ? 1 : 0,
      steps: buildSteps(lesson, alreadyDone ? 1 : 0),
      index: 0,
      testCorrect: 0,
      testTotal: 0
    };

    resultScreen.classList.add("hidden");
    lessonScreen.classList.remove("hidden");
    document.body.classList.add("no-scroll");
    lessonScreen.scrollTop = 0;
    renderStep();
  }

  function closeLesson() {
    clearStepKeyboard();
    hideTermPopover();
    lessonScreen.classList.add("hidden");
    resultScreen.classList.add("hidden");
    document.body.classList.remove("no-scroll");
    session = null;
    updateAll();
  }

  closeLessonBtn.addEventListener("click", closeLesson);

  function renderStep() {
    clearStepKeyboard();
    hideTermPopover();
    const step = session.steps[session.index];
    lessonProgressFill.style.width = (session.index / session.steps.length * 100) + "%";
    stepCounter.textContent = (session.index + 1) + " / " + session.steps.length;

    let pillText = step.kind === "theory" ? "ТЕОРИЯ" : step.kind === "practice" ? "ПРАКТИКА" : "КОНТРОЛЬНАЯ";
    if (step.kind === "test" && session.lesson && session.lesson.isFinal) pillText = session.lesson.isExam ? "ПРОБНЫЙ" : "ИТОГОВАЯ";
    phasePill.className = "phase-pill " + step.kind;
    phasePill.textContent = pillText;

    lessonBody.innerHTML = "";
    lessonFooter.innerHTML = "";

    if (step.kind === "theory") { renderTheory(step); return; }

    const isLast = session.index === session.steps.length - 1;
    renderQuestionFlow(lessonBody, lessonFooter, step.data, {
      allowHint: step.kind === "practice",
      nextLabel: isLast ? "ЗАВЕРШИТЬ →" : "ДАЛЕЕ →",
      onNext: function (correct) {
        if (step.kind === "test") { session.testTotal++; if (correct) session.testCorrect++; }
        if (isLast) finishLesson();
        else { session.index++; renderStep(); }
      }
    });
  }

  function renderTheory(step) {
  clearStepKeyboard();
  const t = step.data;
 let figureHtml = "";
if (t.svg) {
  const raw = (window.MTHX_SVG && window.MTHX_SVG[t.svg]) || t.svg;
  if (typeof raw === "string" && raw.indexOf("<svg") !== -1) {
    figureHtml = '<div class="theory-figure">' + raw + '</div>';
  }
}
lessonBody.innerHTML =
  '<div class="theory-num">ТЕОРИЯ · ' + step.n + " / " + step.total + "</div>" +
  figureHtml +
    '<h2 class="theory-title"></h2>' +
    '<div class="formula">' + renderMarkup(t.f) + "</div>" +
    '<div class="theory-text" style="white-space:pre-line">' + renderMarkup(t.p) + "</div>";

  typeText(lessonBody.querySelector(".theory-title"), t.h, 16);

  lessonFooter.innerHTML = '<button id="nextBtn" class="btn btn-solid btn-lg btn-full">ПОНЯТНО →</button>';
  const nextBtn = $("nextBtn");
  nextBtn.addEventListener("click", function () { session.index++; renderStep(); });

  setStepKeyboard(function (e) {
    if (e.key === "Enter" || e.key === " ") {
      const btn = document.getElementById("nextBtn");
      if (btn) { e.preventDefault(); btn.click(); }
    }
  });
}

  function finishLesson() {
    const total = session.testTotal;
    const correct = session.testCorrect;
    const passed = total > 0 && (correct / total) >= PASS_RATIO;
    if (!passed) { showResult("test-fail"); return; }

    const key = lessonKey(session.subject, session.grade, session.lesson.id);
    const firstPass = !state.completed[key];
    if (firstPass) {
      state.completed[key] = { best: correct, total: total, date: new Date().toISOString() };
      saveState();
      updateAll();
    }
    session.firstPass = firstPass;
    showResult("pass");
  }

  function showResult(kind) {
    clearStepKeyboard();
    lessonScreen.classList.add("hidden");
    resultScreen.classList.remove("hidden");
    resultScreen.scrollTop = 0;
    resultIcon.className = "result-icon";
    const isFinal = session.lesson && session.lesson.isFinal;
    const isExam = session.lesson && session.lesson.isExam;
    let actionsHtml = "", title = "";

    if (kind === "pass") {
      resultIcon.classList.add("ok");
      resultIcon.textContent = "✓";
      if (isFinal) {
        title = isExam
          ? (session.firstPass ? "ПРОБНЫЙ ЭКЗАМЕН СДАН" : "ПРОБНЫЙ ЭКЗАМЕН ПОВТОРЁН")
          : (session.firstPass ? "ИТОГОВАЯ СДАНА" : "ИТОГОВАЯ ПОВТОРЕНА");
        resultText.textContent = isExam ? "Отличная работа! Экзаменационные темы закреплены." : "Курс класса завершён. Отличная работа!";
        resultStats.innerHTML =
          '<div class="rstat"><span>КОНТРОЛЬНАЯ</span><b>' + session.testCorrect + " / " + session.testTotal + "</b></div>" +
          '<div class="rstat"><span>СТАТУС</span><b>' + (isExam ? "ЭКЗАМЕН СДАН" : "КЛАСС ЗАВЕРШЁН") + "</b></div>";
      } else {
        title = session.firstPass ? "УРОК ПРОЙДЕН" : "УРОК ПОВТОРЁН";
        resultText.textContent = "Контрольная сдана. Следующий уровень открыт.";
        resultStats.innerHTML =
          '<div class="rstat"><span>КОНТРОЛЬНАЯ</span><b>' + session.testCorrect + " / " + session.testTotal + "</b></div>" +
          '<div class="rstat"><span>СЛЕДУЮЩИЙ УРОК</span><b>ОТКРЫТ</b></div>';
      }
      actionsHtml = '<button id="toMapBtn" class="btn btn-solid btn-lg btn-full">К КАРТЕ КУРСА →</button>';
      tone(523, 0.1); setTimeout(function () { tone(659, 0.1); }, 110); setTimeout(function () { tone(784, 0.18); }, 220);
    } else {
      resultIcon.classList.add("bad");
      resultIcon.textContent = "✕";
      const minCorrect = Math.ceil(session.testTotal * PASS_RATIO);
      if (isFinal) {
        title = isExam ? "ПРОБНЫЙ ЭКЗАМЕН НЕ СДАН" : "ИТОГОВАЯ НЕ СДАНА";
        resultText.textContent = "Нужно ответить правильно минимум на " + minCorrect + " из " + session.testTotal + " вопросов.";
        resultStats.innerHTML =
          '<div class="rstat"><span>КОНТРОЛЬНАЯ</span><b>' + session.testCorrect + " / " + session.testTotal + "</b></div>" +
          '<div class="rstat"><span>СТАТУС</span><b>НЕ СДАНА</b></div>';
      } else {
        title = "КОНТРОЛЬНАЯ НЕ СДАНА";
        resultText.textContent = "Нужно ответить правильно минимум на " + minCorrect + " из " + session.testTotal + " вопросов.";
        resultStats.innerHTML =
          '<div class="rstat"><span>КОНТРОЛЬНАЯ</span><b>' + session.testCorrect + " / " + session.testTotal + "</b></div>" +
          '<div class="rstat"><span>СЛЕДУЮЩИЙ УРОК</span><b>ЗАКРЫТ</b></div>';
      }
      actionsHtml =
        '<button id="retryTestBtn" class="btn btn-solid btn-lg btn-full">ПОВТОРИТЬ КОНТРОЛЬНУЮ →</button>' +
        '<button id="toMapBtn" class="btn btn-line btn-lg btn-full">К КАРТЕ</button>';
    }

    typeText(resultTitle, title, 16);
    resultActions.innerHTML = actionsHtml;

    const toMap = $("toMapBtn");
    if (toMap) toMap.addEventListener("click", closeLesson);

    const retry = $("retryTestBtn");
    if (retry) {
      retry.addEventListener("click", function () {
        session.testAttempt = (session.testAttempt || 0) + 1;
        const firstTest = session.steps.findIndex(function (s) { return s.kind === "test"; });
        const newTestSteps = (session.lesson.test || []).map(function (q, idx) {
          const seed = hashSeed(session.lesson.id, idx, session.testAttempt);
          return { kind: "test", data: resolveQuestionVariant(q, seed) };
        });
        session.steps = session.steps.slice(0, firstTest >= 0 ? firstTest : 0).concat(newTestSteps);
        session.index = firstTest >= 0 ? firstTest : 0;
        session.testCorrect = 0;
        session.testTotal = 0;
        resultScreen.classList.add("hidden");
        lessonScreen.classList.remove("hidden");
        renderStep();
      });
    }
  }

  /* ============ DIAGNOSTIC ============ */

  function recommendedGrade(score) {
    if (score <= 2) return 7;
    if (score <= 4) return 8;
    if (score <= 6) return 9;
    if (score <= 8) return 10;
    return 11;
  }

  function openDiagnostic() {
    clearStepKeyboard();
    if (!DIAG.length) return;
    diagSession = { index: 0, score: 0, total: DIAG.length };
    lessonScreen.classList.add("hidden");
    resultScreen.classList.add("hidden");
    diagResultScreen.classList.add("hidden");
    gamesScreen.classList.add("hidden");
    blitzScreen.classList.add("hidden");
    matchGameScreen.classList.add("hidden");
    diagScreen.classList.remove("hidden");
    document.body.classList.add("no-scroll");
    diagScreen.scrollTop = 0;
    renderDiagQuestion();
  }

  function renderDiagQuestion() {
    clearStepKeyboard();
    hideTermPopover();
    const q = DIAG[diagSession.index];
    const isLast = diagSession.index === diagSession.total - 1;
    diagProgressFill.style.width = (diagSession.index / diagSession.total * 100) + "%";
    diagCounter.textContent = (diagSession.index + 1) + " / " + diagSession.total;
    diagBody.innerHTML = "";
    diagFooter.innerHTML = "";

    renderQuestionFlow(diagBody, diagFooter, q, {
      allowHint: false,
      nextLabel: isLast ? "РЕЗУЛЬТАТ →" : "ДАЛЕЕ →",
      onNext: function (correct) {
        if (correct) diagSession.score++;
        if (isLast) finishDiagnostic();
        else { diagSession.index++; renderDiagQuestion(); }
      }
    });
  }

  function finishDiagnostic() {
    const score = diagSession.score, total = diagSession.total, grade = recommendedGrade(score);
    state.diagnostic = { score: score, total: total, grade: grade, date: new Date().toISOString() };
    state.grade = grade;
    lastSchoolGrade = grade;
    saveState();
    diagScreen.classList.add("hidden");
    diagResultScreen.classList.remove("hidden");
    diagResultScreen.scrollTop = 0;
    typeText(diagResultTitle, "РЕКОМЕНДУЕМ " + grade + " КЛАСС", 16);
    diagResultText.textContent = "Верно " + score + " из " + total + ". Начать лучше с " + grade + " класса.";
    diagResultStats.innerHTML =
      '<div class="rstat"><span>ВЕРНО</span><b>' + score + " / " + total + "</b></div>" +
      '<div class="rstat"><span>КЛАСС</span><b>' + grade + "</b></div>";
  }

  diagStartBtn.addEventListener("click", function () {
    clearStepKeyboard();
    diagResultScreen.classList.add("hidden");
    document.body.classList.remove("no-scroll");
    updateAll();
  });

  retakeDiagBtn.addEventListener("click", function () { openDiagnostic(); });

  /* ============ GAMES: LIST ============ */

    function openGamesScreen() {
    stopBlitz(); stopMatchGame(); stopTrueFalse(); stopFormula();
    lessonScreen.classList.add("hidden");
    resultScreen.classList.add("hidden");
    diagScreen.classList.add("hidden");
    diagResultScreen.classList.add("hidden");
    blitzScreen.classList.add("hidden");
    matchGameScreen.classList.add("hidden");
    tfScreen.classList.add("hidden");
    formulaScreen.classList.add("hidden");
    gamesScreen.classList.remove("hidden");
    document.body.classList.add("no-scroll");
    if (gamesXpLabel) gamesXpLabel.textContent = (state.gamesXp || 0) + " XP";
  }

  function closeGamesScreen() {
    stopBlitz(); stopMatchGame(); stopTrueFalse(); stopFormula();
    gamesScreen.classList.add("hidden");
    blitzScreen.classList.add("hidden");
    matchGameScreen.classList.add("hidden");
    tfScreen.classList.add("hidden");
    formulaScreen.classList.add("hidden");
    document.body.classList.remove("no-scroll");
    updateAll();
  }

  if (gamesBtn) gamesBtn.addEventListener("click", openGamesScreen);
  if (closeGamesBtn) closeGamesBtn.addEventListener("click", closeGamesScreen);

    document.querySelectorAll(".game-card").forEach(function (card) {
    card.addEventListener("click", function () {
      const game = card.dataset.game;
      if (game === "blitz") startBlitz();
      else if (game === "match") startMatchGame();
      else if (game === "truefalse") startTrueFalse();
      else if (game === "formula") startFormula();
    });
  });

  /* ============ GAME: BLITZ ============ */

  function genBlitzProblem() {
    const types = ["add", "sub", "mul", "div", "sq", "pow"];
    const t = types[Math.floor(Math.random() * types.length)];
    let a, b, answer, text;
    if (t === "add") {
      a = 10 + Math.floor(Math.random() * 90);
      b = 10 + Math.floor(Math.random() * 90);
      answer = a + b;
      text = a + " + " + b;
    } else if (t === "sub") {
      a = 30 + Math.floor(Math.random() * 70);
      b = 2 + Math.floor(Math.random() * (a - 5));
      answer = a - b;
      text = a + " − " + b;
    } else if (t === "mul") {
      a = 2 + Math.floor(Math.random() * 11);
      b = 2 + Math.floor(Math.random() * 11);
      answer = a * b;
      text = a + " · " + b;
    } else if (t === "div") {
      b = 2 + Math.floor(Math.random() * 10);
      answer = 2 + Math.floor(Math.random() * 11);
      a = b * answer;
      text = a + " : " + b;
    } else if (t === "sq") {
      a = 2 + Math.floor(Math.random() * 14);
      answer = a * a;
      text = a + "²";
    } else {
      a = 2 + Math.floor(Math.random() * 5);
      answer = Math.pow(2, a);
      text = "2" + toSup(a);
    }
    return { text: text, answer: answer };
  }

  function stopBlitz() {
    if (blitzState) {
      if (blitzState.timerId) clearInterval(blitzState.timerId);
      blitzState = null;
    }
  }

  function startBlitz() {
    stopBlitz();
    gamesScreen.classList.add("hidden");
    blitzScreen.classList.remove("hidden");
    document.body.classList.add("no-scroll");

    blitzState = {
      timeLeft: 60,
      score: 0,
      combo: 0,
      correct: 0,
      wrong: 0,
      current: genBlitzProblem(),
      timerId: null,
      locked: false
    };

    renderBlitz();
    updateBlitzTimer();

    blitzState.timerId = setInterval(function () {
      if (!blitzState) return;
      blitzState.timeLeft--;
      updateBlitzTimer();
      if (blitzState.timeLeft <= 0) finishBlitz();
    }, 1000);
  }

  function updateBlitzTimer() {
    if (!blitzState) {
      if (blitzTimer) blitzTimer.textContent = "0";
      if (blitzProgressFill) blitzProgressFill.style.width = "0%";
      return;
    }
    if (blitzTimer) blitzTimer.textContent = blitzState.timeLeft;
    if (blitzProgressFill) blitzProgressFill.style.width = (blitzState.timeLeft / 60 * 100) + "%";
  }

  function renderBlitz() {
    if (!blitzBody || !blitzState) return;
    const st = blitzState;
    blitzBody.innerHTML =
      '<div class="blitz-stats">' +
        '<div class="blitz-stat"><span>СЧЁТ</span><b id="blitzScore">' + st.score + "</b></div>" +
        '<div class="blitz-stat"><span>КОМБО</span><b id="blitzCombo">×' + Math.max(1, st.combo) + "</b></div>" +
        '<div class="blitz-stat"><span>ВЕРНО</span><b id="blitzCorrect">' + st.correct + "</b></div>" +
      "</div>" +
      '<h2 class="q-title blitz-question" id="blitzQuestion">' + st.current.text + " = ?</h2>" +
      '<div class="numeric-row">' +
        '<input id="blitzInput" class="numeric-input" type="text" inputmode="decimal" placeholder="ОТВЕТ..." autocomplete="off">' +
        '<button id="blitzCheckBtn" class="btn btn-solid">ОТВЕТИТЬ</button>' +
      "</div>" +
      '<div id="blitzFeedback" class="feedback hidden"></div>';

    const input = document.getElementById("blitzInput");
    const check = document.getElementById("blitzCheckBtn");
    if (input) {
      input.focus();
      input.addEventListener("keydown", function (e) {
        if (e.key === "Enter") { e.preventDefault(); submitBlitz(); }
      });
    }
    if (check) check.addEventListener("click", submitBlitz);
  }

  function updateBlitzStats() {
    if (!blitzState) return;
    const qEl = document.getElementById("blitzQuestion");
    const sEl = document.getElementById("blitzScore");
    const cEl = document.getElementById("blitzCombo");
    const corEl = document.getElementById("blitzCorrect");
    if (qEl) qEl.textContent = blitzState.current.text + " = ?";
    if (sEl) sEl.textContent = blitzState.score;
    if (cEl) cEl.textContent = "×" + Math.max(1, blitzState.combo);
    if (corEl) corEl.textContent = blitzState.correct;
  }

  function submitBlitz() {
    const st = blitzState;
    if (!st) return;
    const input = document.getElementById("blitzInput");
    if (!input) return;
    const val = input.value.trim();
    if (!val) return;

    const correct = numericEqual(val, st.current.answer);
    const fb = document.getElementById("blitzFeedback");

    if (correct) {
      st.combo++;
      const mult = 1 + Math.floor(st.combo / 3);
      st.score += 10 * mult;
      st.correct++;
      tone(660, 0.05);
      if (fb) {
        fb.classList.remove("hidden", "bad");
        fb.classList.add("ok");
        fb.innerHTML = '<div class="fb-title">✓ +' + (10 * mult) + " (×" + mult + ")</div>";
      }
    } else {
      st.combo = 0;
      st.wrong++;
      tone(180, 0.12, "sawtooth");
      if (fb) {
        fb.classList.remove("hidden", "ok");
        fb.classList.add("bad");
        fb.innerHTML = '<div class="fb-title">✕ ' + st.current.text + " = " + st.current.answer + "</div>";
      }
    }

    st.current = genBlitzProblem();
    input.value = "";
    updateBlitzStats();
    input.focus();
    setTimeout(function () {
      if (fb && blitzState === st) fb.classList.add("hidden");
    }, correct ? 400 : 700);
  }

  function finishBlitz() {
    const st = blitzState;
    if (!st) return;
    if (st.timerId) clearInterval(st.timerId);
    blitzState = null;

    const xp = Math.floor(st.score / 5);
    if (xp > 0) {
      state.gamesXp = (state.gamesXp || 0) + xp;
      saveState();
    }

    blitzScreen.classList.add("hidden");
    showGameResult(
      "БЛИЦ ЗАВЕРШЁН",
      "Счёт: " + st.score + " · Верно: " + st.correct + " · Ошибок: " + st.wrong,
      xp,
      "blitz"
    );
  }

  if (closeBlitzBtn) closeBlitzBtn.addEventListener("click", function () {
    stopBlitz();
    blitzScreen.classList.add("hidden");
    document.body.classList.remove("no-scroll");
    updateAll();
  });

  /* ============ GAME: MATCH MADNESS ============ */

  function genMatchPairs() {
    const pool = [
      { q: "x + 3 = 7", a: "x = 4" },
      { q: "2x = 10", a: "x = 5" },
      { q: "x − 2 = 5", a: "x = 7" },
      { q: "x² = 16", a: "x = ±4" },
      { q: "√25", a: "5" },
      { q: "3!", a: "6" },
      { q: "2x + 1 = 9", a: "x = 4" },
      { q: "√49", a: "7" },
      { q: "x − 1 = 0", a: "x = 1" },
      { q: "x + x = 8", a: "x = 4" },
      { q: "x² = 9", a: "x = ±3" },
      { q: "x / 2 = 4", a: "x = 8" },
      { q: "√16", a: "4" },
      { q: "2³", a: "8" },
      { q: "5 · 0", a: "0" },
      { q: "10 : 2", a: "5" }
    ];
    const shuffled = pool.slice().sort(function () { return Math.random() - 0.5; });
    const usedQ = new Set();
    const usedA = new Set();
    const picked = [];
    for (let i = 0; i < shuffled.length && picked.length < 6; i++) {
      const p = shuffled[i];
      if (!usedQ.has(p.q) && !usedA.has(p.a)) {
        usedQ.add(p.q);
        usedA.add(p.a);
        picked.push(p);
      }
    }
    return picked;
  }

  function stopMatchGame() {
    if (matchGameState) {
      if (matchGameState.timerId) clearInterval(matchGameState.timerId);
      matchGameState = null;
    }
  }

  function startMatchGame() {
    stopMatchGame();
    gamesScreen.classList.add("hidden");
    matchGameScreen.classList.remove("hidden");
    document.body.classList.add("no-scroll");

    matchGameState = {
      timeLeft: 90,
      pairs: genMatchPairs(),
      selected: null,
      matched: new Set(),
      mistakes: 0,
      timerId: null,
      locked: false
    };

    renderMatchGame();
    updateMatchTimer();

    matchGameState.timerId = setInterval(function () {
      if (!matchGameState) return;
      matchGameState.timeLeft--;
      updateMatchTimer();
      if (matchGameState.timeLeft <= 0) finishMatchGame(false);
    }, 1000);
  }

  function updateMatchTimer() {
    if (!matchGameState) {
      if (matchGameTimer) matchGameTimer.textContent = "0";
      if (matchGameProgressFill) matchGameProgressFill.style.width = "0%";
      return;
    }
    if (matchGameTimer) matchGameTimer.textContent = matchGameState.timeLeft;
    if (matchGameProgressFill) matchGameProgressFill.style.width = (matchGameState.timeLeft / 90 * 100) + "%";
  }

  function renderMatchGame() {
    if (!matchGameBody || !matchGameState) return;
    const st = matchGameState;
    const cards = [];
    st.pairs.forEach(function (p, i) {
      cards.push({ id: "q" + i, pairIdx: i, type: "q", text: p.q });
      cards.push({ id: "a" + i, pairIdx: i, type: "a", text: p.a });
    });
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = cards[i]; cards[i] = cards[j]; cards[j] = t;
    }

    let html = '<div class="match-game-grid">';
    cards.forEach(function (c) {
      const matched = st.matched.has(c.pairIdx) ? " matched" : "";
      html += '<button class="match-game-card' + matched + '" data-id="' + c.id + '" data-pair="' + c.pairIdx + '" data-type="' + c.type + '">' + escapeHtml(c.text) + "</button>";
    });
    html += "</div>";
    html += '<div id="matchGameFeedback" class="feedback hidden"></div>';
    matchGameBody.innerHTML = html;

    matchGameBody.querySelectorAll(".match-game-card").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (!matchGameState) return;
        if (btn.classList.contains("matched")) return;

        if (!matchGameState.selected) {
          btn.classList.add("selected");
          matchGameState.selected = btn;
          return;
        }
        if (matchGameState.selected === btn) {
          btn.classList.remove("selected");
          matchGameState.selected = null;
          return;
        }

        const a = matchGameState.selected;
        const b = btn;

        if (a.dataset.pair === b.dataset.pair && a.dataset.type !== b.dataset.type) {
          a.classList.remove("selected");
          a.classList.add("matched");
          b.classList.add("matched");
          matchGameState.matched.add(Number(a.dataset.pair));
          matchGameState.selected = null;
          tone(660, 0.05);
          if (matchGameState.matched.size === matchGameState.pairs.length) {
            finishMatchGame(true);
          }
        } else {
          matchGameState.mistakes++;
          a.classList.add("wrong");
          b.classList.add("wrong");
          tone(180, 0.12, "sawtooth");
          setTimeout(function () {
            a.classList.remove("wrong");
            b.classList.remove("wrong");
          }, 500);
          a.classList.remove("selected");
          matchGameState.selected = null;
        }
      });
    });
  }

  function finishMatchGame(win) {
    const st = matchGameState;
    if (!st) return;
    if (st.timerId) clearInterval(st.timerId);
    matchGameState = null;

    let xp = 0;
    if (win) {
      xp = Math.max(5, 25 - st.mistakes * 3);
      state.gamesXp = (state.gamesXp || 0) + xp;
      saveState();
    }

    matchGameScreen.classList.add("hidden");
    showGameResult(
      win ? "ПОБЕДА!" : "ВРЕМЯ ВЫШЛО",
      "Найдено пар: " + st.matched.size + " / " + st.pairs.length + " · Ошибок: " + st.mistakes,
      xp,
      "match"
    );
  }

  if (closeMatchGameBtn) closeMatchGameBtn.addEventListener("click", function () {
    stopMatchGame();
    matchGameScreen.classList.add("hidden");
    document.body.classList.remove("no-scroll");
    updateAll();
  });

  /* ============ GAME RESULT ============ */

  function showGameResult(title, subtitle, xp, gameType) {
    clearStepKeyboard();
    lessonScreen.classList.add("hidden");
    diagScreen.classList.add("hidden");
    diagResultScreen.classList.add("hidden");
    gamesScreen.classList.add("hidden");
    blitzScreen.classList.add("hidden");
    matchGameScreen.classList.add("hidden");
    resultScreen.classList.remove("hidden");
    resultScreen.scrollTop = 0;

    resultIcon.className = "result-icon " + (xp > 0 ? "ok" : "bad");
    resultIcon.textContent = xp > 0 ? "✓" : "✕";
    typeText(resultTitle, title, 16);
    resultText.textContent = subtitle;

    resultStats.innerHTML =
      '<div class="rstat"><span>ОПЫТ В ИГРАХ</span><b>' + (state.gamesXp || 0) + "</b></div>" +
      '<div class="rstat"><span>ЗА ЭТУ ИГРУ</span><b>+' + xp + " XP</b></div>";

    resultActions.innerHTML =
      '<button id="replayGameBtn" class="btn btn-solid btn-lg btn-full">ИГРАТЬ ЕЩЁ →</button>' +
      '<button id="toMainBtn" class="btn btn-line btn-lg btn-full">К КУРСУ</button>';

        const replay = $("replayGameBtn");
    if (replay) replay.addEventListener("click", function () {
      resultScreen.classList.add("hidden");
      if (gameType === "blitz") startBlitz();
      else if (gameType === "match") startMatchGame();
      else if (gameType === "truefalse") startTrueFalse();
      else if (gameType === "formula") startFormula();
    });

    const toMain = $("toMainBtn");
    if (toMain) toMain.addEventListener("click", function () {
      resultScreen.classList.add("hidden");
      document.body.classList.remove("no-scroll");
      updateAll();
    });
  }

  /* ============ GAME: TRUE / FALSE ============ */

  const TF_BANK = [
    { text: "2 — простое число", answer: true },
    { text: "Сумма углов треугольника 180°", answer: true },
    { text: "√16 = 4", answer: true },
    { text: "sin 30° = 1/2", answer: true },
    { text: "cos 60° = 1/2", answer: true },
    { text: "5! = 120", answer: true },
    { text: "2⁵ = 32", answer: true },
    { text: "√25 = 5", answer: true },
    { text: "Площадь квадрата a²", answer: true },
    { text: "sin 90° = 1", answer: true },
    { text: "Длина окружности 2πR", answer: true },
    { text: "0 — натуральное число", answer: false },
    { text: "sin 30° = 1", answer: false },
    { text: "√16 = 8", answer: false },
    { text: "2 — составное число", answer: false },
    { text: "Сумма углов треугольника 360°", answer: false },
    { text: "cos 60° = 1", answer: false },
    { text: "Площадь круга 2πR", answer: false },
    { text: "5! = 25", answer: false },
    { text: "2⁵ = 25", answer: false },
    { text: "√25 = ±5", answer: false },
    { text: "sin 90° = 0", answer: false },
    { text: "Длина окружности πR", answer: false },
    { text: "0 — простое число", answer: false }
  ];

  const tfScreen = $("tfScreen");
  const closeTfBtn = $("closeTfBtn");
  const tfProgressFill = $("tfProgressFill");
  const tfTimer = $("tfTimer");
  const tfBody = $("tfBody");
  let tfState = null;

  function stopTrueFalse() {
    if (tfState) {
      if (tfState.timerId) clearInterval(tfState.timerId);
      tfState = null;
    }
  }

  function pickTfStatement(used) {
    const pool = TF_BANK.filter(function (s) { return used.indexOf(s.text) === -1; });
    const src = pool.length ? pool : TF_BANK;
    return src[Math.floor(Math.random() * src.length)];
  }

  function updateTfTimer() {
    if (!tfState) return;
    if (tfTimer) tfTimer.textContent = tfState.timeLeft;
    if (tfProgressFill) tfProgressFill.style.width = (tfState.timeLeft / 45 * 100) + "%";
  }

  function startTrueFalse() {
    stopTrueFalse();
    gamesScreen.classList.add("hidden");
    tfScreen.classList.remove("hidden");
    document.body.classList.add("no-scroll");
    tfState = {
      timeLeft: 45, score: 0, correct: 0, wrong: 0, combo: 0,
      used: [], statement: null, timerId: null, locked: false
    };
    tfState.statement = pickTfStatement([]);
    tfState.used.push(tfState.statement.text);
    renderTf();
    updateTfTimer();
    tfState.timerId = setInterval(function () {
      if (!tfState) return;
      tfState.timeLeft--;
      updateTfTimer();
      if (tfState.timeLeft <= 0) finishTf();
    }, 1000);
  }

  function renderTf() {
    const st = tfState;
    if (!st) return;
    const mult = 1 + Math.floor(st.combo / 3);
    tfBody.innerHTML =
      '<div class="blitz-stats">' +
        '<div class="blitz-stat"><span>СЧЁТ</span><b>' + st.score + '</b></div>' +
        '<div class="blitz-stat"><span>КОМБО</span><b>×' + mult + '</b></div>' +
        '<div class="blitz-stat"><span>ВЕРНО</span><b>' + st.correct + '</b></div>' +
      '</div>' +
      '<div class="tf-statement">' + escapeHtml(st.statement.text) + '</div>' +
      '<div class="tf-buttons">' +
        '<button class="btn btn-solid btn-lg tf-btn" id="tfTrueBtn" type="button">ВЕРНО</button>' +
        '<button class="btn btn-line btn-lg tf-btn" id="tfFalseBtn" type="button">ЛОЖЬ</button>' +
      '</div>' +
      '<div id="tfFeedback" class="feedback hidden"></div>';

    $("tfTrueBtn").addEventListener("click", function () { submitTf(true); });
    $("tfFalseBtn").addEventListener("click", function () { submitTf(false); });
  }

  function submitTf(answer) {
    const st = tfState;
    if (!st || st.locked) return;
    st.locked = true;
    const correct = st.statement.answer === answer;
    const fb = $("tfFeedback");
    if (correct) {
      st.combo++;
      const mult = 1 + Math.floor(st.combo / 3);
      st.score += 5 * mult;
      st.correct++;
      tone(660, 0.05);
      fb.classList.remove("hidden", "bad");
      fb.classList.add("ok");
      fb.innerHTML = '<div class="fb-title">✓ +' + (5 * mult) + '</div>';
    } else {
      st.combo = 0;
      st.wrong++;
      tone(180, 0.12, "sawtooth");
      fb.classList.remove("hidden", "ok");
      fb.classList.add("bad");
      fb.innerHTML = '<div class="fb-title">✕ ' + (st.statement.answer ? "ВЕРНО" : "ЛОЖЬ") + '</div>';
    }
    setTimeout(function () {
      if (!tfState || tfState !== st) return;
      st.statement = pickTfStatement(st.used);
      st.used.push(st.statement.text);
      if (st.used.length > TF_BANK.length) st.used = [st.statement.text];
      st.locked = false;
      renderTf();
    }, 600);
  }

  function finishTf() {
    const st = tfState;
    if (!st) return;
    if (st.timerId) clearInterval(st.timerId);
    tfState = null;
    const xp = Math.floor(st.score / 5);
    if (xp > 0) { state.gamesXp = (state.gamesXp || 0) + xp; saveState(); }
    tfScreen.classList.add("hidden");
    showGameResult("ВЕРНО / ЛОЖЬ", "Счёт: " + st.score + " · Верно: " + st.correct + " · Ошибок: " + st.wrong, xp, "truefalse");
  }

  if (closeTfBtn) closeTfBtn.addEventListener("click", function () {
    stopTrueFalse();
    tfScreen.classList.add("hidden");
    document.body.classList.remove("no-scroll");
    updateAll();
  });

  /* ============ GAME: FORMULAS ============ */

  const FORMULA_BANK = [
    { q: "(a + b)² = a² + ___ab + b²", options: ["1", "2", "3", "4"], correct: 1, exp: "2ab — удвоенное произведение." },
    { q: "(a − b)² = a² − ___ab + b²", options: ["1", "2", "3", "4"], correct: 1, exp: "2ab." },
    { q: "a² − b² = (a − b)(a + ___)", options: ["b", "2b", "b²", "a"], correct: 0, exp: "Разность квадратов." },
    { q: "sin²α + cos²α = ___", options: ["0", "1", "2", "0,5"], correct: 1, exp: "Основное тождество." },
    { q: "S круга = π · ___", options: ["R", "R²", "2R", "πR"], correct: 1, exp: "πR²." },
    { q: "C окружности = ___", options: ["πR", "2πR", "πR²", "4πR"], correct: 1, exp: "2πR." },
    { q: "Сумма углов треугольника = ___°", options: ["90", "180", "270", "360"], correct: 1, exp: "180°." },
    { q: "V куба = ___", options: ["a²", "a³", "6a²", "4a"], correct: 1, exp: "a³." },
    { q: "S треугольника = ___", options: ["a·h", "½·a·h", "2a·h", "a + h"], correct: 1, exp: "½a·h." },
    { q: "V цилиндра = ___", options: ["πR²h", "2πRh", "⅓πR²h", "4/3πR³"], correct: 0, exp: "πR²h." },
    { q: "V конуса = ___", options: ["πR²h", "⅓πR²h", "2πR²h", "4/3πR³"], correct: 1, exp: "⅓πR²h." },
    { q: "V шара = ___", options: ["πR³", "4/3πR³", "2πR²", "⅓πR³"], correct: 1, exp: "4/3πR³." },
    { q: "x² + px + q = 0: x₁ + x₂ = ___", options: ["p", "−p", "q", "−q"], correct: 1, exp: "Виет." },
    { q: "x² + px + q = 0: x₁ · x₂ = ___", options: ["p", "−p", "q", "−q"], correct: 2, exp: "Виет." },
    { q: "logₐ(bc) = logₐb ___ logₐc", options: ["+", "−", "·", ":"], correct: 0, exp: "Сумма логарифмов." },
    { q: "sin 30° = ___", options: ["1", "1/2", "√2/2", "√3/2"], correct: 1, exp: "1/2." },
    { q: "cos 60° = ___", options: ["1", "1/2", "√2/2", "√3/2"], correct: 1, exp: "1/2." },
    { q: "Пифагор: c² = a² + ___", options: ["b", "b²", "2b", "ab"], correct: 1, exp: "a² + b²." },
    { q: "S квадрата = ___", options: ["a", "a²", "4a", "2a"], correct: 1, exp: "a²." },
    { q: "Площадь ромба = ½ · d₁ · ___", options: ["d₁", "d₂", "2d₂", "h"], correct: 1, exp: "½d₁d₂." }
  ];

  const formulaScreen = $("formulaScreen");
  const closeFormulaBtn = $("closeFormulaBtn");
  const formulaProgressFill = $("formulaProgressFill");
  const formulaTimer = $("formulaTimer");
  const formulaBody = $("formulaBody");
  let formulaState = null;

  function stopFormula() {
    if (formulaState) {
      if (formulaState.timerId) clearInterval(formulaState.timerId);
      formulaState = null;
    }
  }

  function pickFormula(used) {
    const pool = FORMULA_BANK.filter(function (f) { return used.indexOf(f.q) === -1; });
    const src = pool.length ? pool : FORMULA_BANK;
    return src[Math.floor(Math.random() * src.length)];
  }

  function updateFormulaTimer() {
    if (!formulaState) return;
    if (formulaTimer) formulaTimer.textContent = formulaState.timeLeft;
    if (formulaProgressFill) formulaProgressFill.style.width = (formulaState.timeLeft / 60 * 100) + "%";
  }

  function startFormula() {
    stopFormula();
    gamesScreen.classList.add("hidden");
    formulaScreen.classList.remove("hidden");
    document.body.classList.add("no-scroll");
    formulaState = {
      timeLeft: 60, score: 0, correct: 0, wrong: 0, combo: 0,
      used: [], current: null, timerId: null, locked: false
    };
    formulaState.current = pickFormula([]);
    formulaState.used.push(formulaState.current.q);
    renderFormula();
    updateFormulaTimer();
    formulaState.timerId = setInterval(function () {
      if (!formulaState) return;
      formulaState.timeLeft--;
      updateFormulaTimer();
      if (formulaState.timeLeft <= 0) finishFormula();
    }, 1000);
  }

  function renderFormula() {
    const st = formulaState;
    if (!st) return;
    const mult = 1 + Math.floor(st.combo / 3);
    const f = st.current;
    let html =
      '<div class="blitz-stats">' +
        '<div class="blitz-stat"><span>СЧЁТ</span><b>' + st.score + '</b></div>' +
        '<div class="blitz-stat"><span>КОМБО</span><b>×' + mult + '</b></div>' +
        '<div class="blitz-stat"><span>ВЕРНО</span><b>' + st.correct + '</b></div>' +
      '</div>' +
      '<div class="formula-q">' + escapeHtml(f.q) + '</div>' +
      '<div class="options">';
    f.options.forEach(function (opt, i) {
      html += '<button class="option" data-i="' + i + '">' +
        '<span class="opt-letter">' + String.fromCharCode(65 + i) + '</span>' +
        '<span>' + escapeHtml(opt) + '</span>' +
      '</button>';
    });
    html += '</div>';
    html += '<div id="formulaFeedback" class="feedback hidden"></div>';
    formulaBody.innerHTML = html;

    formulaBody.querySelectorAll(".option").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (!formulaState || formulaState.locked) return;
        submitFormula(Number(btn.dataset.i), btn);
      });
    });
  }

  function submitFormula(index, btn) {
    const st = formulaState;
    if (!st || st.locked) return;
    st.locked = true;
    formulaBody.querySelectorAll(".option").forEach(function (b) { b.disabled = true; });
    const correct = index === st.current.correct;
    const fb = $("formulaFeedback");
    if (correct) {
      btn.classList.add("correct");
      st.combo++;
      const mult = 1 + Math.floor(st.combo / 3);
      st.score += 10 * mult;
      st.correct++;
      tone(660, 0.05);
      fb.classList.remove("hidden", "bad");
      fb.classList.add("ok");
      fb.innerHTML = '<div class="fb-title">✓ +' + (10 * mult) + '</div>';
    } else {
      btn.classList.add("wrong");
      const right = formulaBody.querySelector('.option[data-i="' + st.current.correct + '"]');
      if (right) right.classList.add("correct");
      st.combo = 0;
      st.wrong++;
      tone(180, 0.12, "sawtooth");
      fb.classList.remove("hidden", "ok");
      fb.classList.add("bad");
      fb.innerHTML = '<div class="fb-title">✕ ' + escapeHtml(st.current.options[st.current.correct]) + '</div><div class="fb-body">' + escapeHtml(st.current.exp || "") + '</div>';
    }
    setTimeout(function () {
      if (!formulaState || formulaState !== st) return;
      st.current = pickFormula(st.used);
      st.used.push(st.current.q);
      if (st.used.length > FORMULA_BANK.length) st.used = [st.current.q];
      st.locked = false;
      renderFormula();
    }, correct ? 500 : 900);
  }

  function finishFormula() {
    const st = formulaState;
    if (!st) return;
    if (st.timerId) clearInterval(st.timerId);
    formulaState = null;
    const xp = Math.floor(st.score / 5);
    if (xp > 0) { state.gamesXp = (state.gamesXp || 0) + xp; saveState(); }
    formulaScreen.classList.add("hidden");
    showGameResult("ФОРМУЛЫ", "Счёт: " + st.score + " · Верно: " + st.correct + " · Ошибок: " + st.wrong, xp, "formula");
  }

  if (closeFormulaBtn) closeFormulaBtn.addEventListener("click", function () {
    stopFormula();
    formulaScreen.classList.add("hidden");
    document.body.classList.remove("no-scroll");
    updateAll();
  });

  /* ============ AUTH CALLBACK ============ */

  window.MTHX_ON_AUTH = function (isLoggedIn, user, remote) {
    if (!isLoggedIn) {
      if (isGuestMode()) {
        if (!guestModeEntered) enterGuestMode();
        return;
      }
      currentUid = null;
      updateProfileChip(null);
      showAuth();
      return;
    }

    if (guestModeEntered) guestModeEntered = false;
    setGuestMode(false);

    currentUid = user.uid;
    updateProfileChip(user);

    const uidLocal = normalizeLoaded(readLocalStateByKey("mthx_state_" + currentUid));
    const guestLocal = normalizeLoaded(readLocalStateByKey("mthx_state_guest"));
    const baseLocal = uidLocal || guestLocal || null;
    const remoteNorm = remote ? normalizeLoaded(remote) : null;

    if (remoteNorm) {
      const mergedCompleted = Object.assign({}, baseLocal ? baseLocal.completed : {}, remoteNorm.completed || {});
      state.completed = mergedCompleted;
            let normSubject = remoteNorm.subject === "ege" ? "ege-profile" : remoteNorm.subject;
      state.subject = SUBJECTS.includes(normSubject) ? normSubject : (baseLocal ? baseLocal.subject : "algebra");
      state.grade = [7, 8, 9, 10, 11].includes(Number(remoteNorm.grade)) ? Number(remoteNorm.grade) : (baseLocal ? baseLocal.grade : 7);
      state.theme = normalizeTheme(remoteNorm.theme || (baseLocal ? baseLocal.theme : "dark"));
      state.diagnostic = remoteNorm.diagnostic || (baseLocal ? baseLocal.diagnostic : null);
      state.gamesXp = typeof remoteNorm.gamesXp === "number" ? remoteNorm.gamesXp : (baseLocal && typeof baseLocal.gamesXp === "number" ? baseLocal.gamesXp : 0);
    } else if (baseLocal) {
      state = baseLocal;
    }

    if (!isExamSubject(state.subject)) lastSchoolGrade = state.grade;

    saveState();
    applyTheme();
    if (!uidLocal && guestLocal) saveState();
    showApp();
  };

  if (window._pendingAuthCall) {
    const call = window._pendingAuthCall;
    window._pendingAuthCall = null;
    window.MTHX_ON_AUTH(call[0], call[1], call[2]);
if (examBtn) examBtn.addEventListener("click", function () {
  if (!isExamSubject(state.subject)) return;
  window.MTHX_EXAM.start(state.subject);
});
const closeExamBtn = $("closeExamBtn");
if (closeExamBtn) closeExamBtn.addEventListener("click", function () { window.MTHX_EXAM.close(); });
  }

  /* ============ INIT ============ */

  loadState();
  applyTheme();
  if (isGuestMode()) {
    enterGuestMode();
  } else {
    showAuth();
  }
})();