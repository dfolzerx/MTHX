(function () {
  "use strict";

  const PASS_RATIO = 0.66;
  const SUBJECTS = ["algebra", "geometry", "probability", "oge", "ege"];

const BASE_CURRICULUM = window.MTHX_CURRICULUM || { algebra: {}, geometry: {}, probability: {} };
  const GLOSSARY = window.MTHX_GLOSSARY || {};
  const DIAG = window.MTHX_DIAGNOSTIC || [];

  // ===== ЭКРАНИРОВАНИЕ (ИСПРАВЛЕНО: БЕЗ ДВОЙНОГО ЭСКЕЙПА) =====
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

  // ===== SEEDED RNG =====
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

  // ===== КЛОНИРОВАНИЕ С СОХРАНЕНИЕМ ФУНКЦИЙ =====
  function cloneQ(q) {
    if (!q || typeof q !== "object") return q;
    const c = {};
    Object.keys(q).forEach(function (k) { c[k] = q[k]; });
    if (Array.isArray(q.options)) c.options = q.options.slice();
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

  // ===== ВСПЛЫВАЮЩЕЕ ОКНО ТЕРМИНА =====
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

  // ===== ДЕЛЕНИЕ УРОКА =====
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
    const tMid = Math.ceil(theory.length / 2);
    const pMid = Math.ceil(practice.length / 2);
    const qMid = Math.ceil(test.length / 2);

    const part1 = {
      id: L.id + "-1",
      title: L.title + " · часть 1",
      tag: L.tag,
      theory: theory.slice(0, tMid),
      practice: practice.slice(0, pMid).map(asPractice),
      test: ensureThree(test.slice(0, qMid).map(asTest), test.map(asTest))
    };
    const part2 = {
      id: L.id + "-2",
      title: L.title + " · часть 2",
      tag: L.tag,
      theory: theory.slice(tMid).length ? theory.slice(tMid) : theory.slice(0, tMid),
      practice: practice.slice(pMid).length ? practice.slice(pMid).map(asPractice) : practice.slice(0, pMid).map(asPractice),
      test: ensureThree(test.slice(qMid).map(asTest), test.map(asTest).reverse())
    };
    return [part1, part2];
  }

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
    return {
      id: "final-" + subject + "-" + grade,
      title: "ИТОГОВАЯ КОНТРОЛЬНАЯ",
      tag: grade + " класс · все темы",
      isFinal: true,
      theory: [],
      practice: [],
      test: finalQs
    };
  }

  const CURRICULUM = { algebra: {}, geometry: {}, probability: {} };
  SUBJECTS.forEach(function (subj) {
    [7, 8, 9, 10, 11].forEach(function (g) {
      const baseList = (BASE_CURRICULUM[subj] && BASE_CURRICULUM[subj][g]) || [];
      let expanded = [];
      baseList.forEach(function (L) { expanded = expanded.concat(splitLesson(L)); });
      if (expanded.length) expanded.push(buildFinalExam(subj, g, expanded));
      CURRICULUM[subj][g] = expanded;
    });
  });

  // ===== СОСТОЯНИЕ =====
  let currentUid = null;
  let appInited = false;
  let state = { completed: {}, subject: "algebra", grade: 7, theme: "dark", diagnostic: null };
  let session = null;
  let diagSession = null;

  const $ = (id) => document.getElementById(id);

  const authScreen = $("authScreen");
  const app = $("app");
  const themeToggle = $("themeToggle");
  const headerProgress = $("headerProgress");

  const courseTitle = $("courseTitle");
  const courseSubtitle = $("courseSubtitle");
  const courseProgressText = $("courseProgressText");
  const courseProgressFill = $("courseProgressFill");
  const levelMap = $("levelMap");
  const retakeDiagBtn = $("retakeDiagBtn");

  const statDone = $("statDone");
  const statTotal = $("statTotal");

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
  const profileThemeBtn = $("profileThemeBtn");
  const profileDiagBtn = $("profileDiagBtn");
  const profileLogoutBtn = $("profileLogoutBtn");
  const profileChipAvatar = $("profileChipAvatar");
  const profileChipEmail = $("profileChipEmail");

  // ===== ЗВУК =====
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

  // ===== ТАЙПИНГ =====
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

  // ===== ХРАНИЛИЩЕ =====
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
    return out;
  }

  function normalizeLoaded(p) {
    if (!p || typeof p !== "object") return null;
    return {
      completed: migrateCompleted(p.completed),
      subject: SUBJECTS.includes(p.subject) ? p.subject : "algebra",
      grade: [7, 8, 9, 10, 11].includes(Number(p.grade)) ? Number(p.grade) : 7,
      theme: p.theme === "light" ? "light" : "dark",
      diagnostic: p.diagnostic && typeof p.diagnostic === "object" ? p.diagnostic : null
    };
  }

  function stateStorageKey() { return currentUid ? "mthx_state_" + currentUid : "mthx_state_guest"; }
  function readLocalStateByKey(key) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }

  function loadState() {
    const local = normalizeLoaded(readLocalStateByKey(stateStorageKey()));
    if (local) state = local;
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
        updatedAt: new Date().toISOString()
      }).catch(function () {});
    }
  }

  // ===== ТЕМА =====
  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.theme);
    if (themeToggle) {
      themeToggle.textContent = state.theme === "dark" ? "☀" : "☾";
      themeToggle.title = state.theme === "dark" ? "Светлая тема" : "Тёмная тема";
    }
  }

  themeToggle.addEventListener("click", function () {
    state.theme = state.theme === "dark" ? "light" : "dark";
    saveState();
    applyTheme();
  });

  // ===== REVEAL / TYPE ON VIEW =====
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

  // ===== HERO ТАЙПИНГ =====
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

  // ===== ПАРАЛЛАКС =====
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

  // ===== ПРОФИЛЬ =====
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
    const email = user && user.email ? user.email : "гость";
    const name = user && user.displayName ? user.displayName : (email.split("@")[0] || "Пользователь");
    let providerLabel = "—";
    if (user && user.providerData && user.providerData.length) {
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
        '<div class="pstat"><span>ТЕСТ УРОВНЯ</span><b>' + diagText + "</b></div>";
    }
    if (profileThemeBtn) profileThemeBtn.textContent = state.theme === "dark" ? "СВЕТЛАЯ ТЕМА" : "ТЁМНАЯ ТЕМА";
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
  if (profileThemeBtn) profileThemeBtn.addEventListener("click", function () {
    state.theme = state.theme === "dark" ? "light" : "dark";
    saveState(); applyTheme();
    profileThemeBtn.textContent = state.theme === "dark" ? "СВЕТЛАЯ ТЕМА" : "ТЁМНАЯ ТЕМА";
  });
  if (profileDiagBtn) profileDiagBtn.addEventListener("click", function () { closeProfile(); openDiagnostic(); });
  if (profileLogoutBtn) profileLogoutBtn.addEventListener("click", function () { closeProfile(); if (window.MTHX_AUTH) window.MTHX_AUTH.logout(); });

  // ===== ЭКРАНЫ =====
  function showAuth() { app.classList.add("hidden"); authScreen.classList.remove("hidden"); }
  function showApp() {
    authScreen.classList.add("hidden");
    app.classList.remove("hidden");
    if (!appInited) { appInited = true; initReveal(); initParallax(); }
    updateAll();
    runHeroTyping();
    if (!state.diagnostic) openDiagnostic();
  }

  // ===== СЧЁТЧИКИ =====
  function lessonKey(subject, grade, lessonId) { return subject + "-" + grade + "-" + lessonId; }
  function lessonsOf(subject, grade) { return (CURRICULUM[subject] && CURRICULUM[subject][grade]) || []; }
  function totalLessons() {
    let total = 0;
    SUBJECTS.forEach(function (s) { [7, 8, 9, 10, 11].forEach(function (g) { total += lessonsOf(s, g).length; }); });
    return total;
  }

  function updateAll() {
    const done = Object.keys(state.completed).length;
    const total = totalLessons();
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
  if (subject === "ege") return "ПОДГОТОВКА К ЕГЭ";
}

  function renderCourse() {
    const subjectName = subjectLabel(state.subject);
    typeText(courseTitle, subjectName + " · " + state.grade + " КЛАСС", 18);
    const list = lessonsOf(state.subject, state.grade);
    let done = 0;
    list.forEach(function (l) { if (state.completed[lessonKey(state.subject, state.grade, l.id)]) done++; });
    const regularCount = list.filter(function (l) { return !l.isFinal; }).length;
    courseSubtitle.textContent = regularCount + " уроков + итоговая контрольная";
    courseProgressText.textContent = done + " / " + list.length;
    courseProgressFill.style.width = (list.length ? (done / list.length) * 100 : 0) + "%";

    document.querySelectorAll("#subjectTabs .tab").forEach(function (b) { b.classList.toggle("active", b.dataset.subject === state.subject); });
    document.querySelectorAll("#gradeTabs .tab").forEach(function (b) { b.classList.toggle("active", Number(b.dataset.grade) === state.grade); });
    renderMap(list);
  }

  function renderMap(list) {
    levelMap.innerHTML = "";
    const regular = list.filter(function (l) { return !l.isFinal; });
    const allRegularDone = regular.length > 0 && regular.every(function (l) {
      return !!state.completed[lessonKey(state.subject, state.grade, l.id)];
    });
    let currentFound = false;

    list.forEach(function (lesson, i) {
      const key = lessonKey(state.subject, state.grade, lesson.id);
      const done = !!state.completed[key];
      const isFinal = !!lesson.isFinal;
      let status = "locked";
      if (done) status = "done";
      else if (isFinal) { if (allRegularDone) { status = "current"; currentFound = true; } }
      else if (!currentFound) { status = "current"; currentFound = true; }

      const row = document.createElement("div");
      row.className = "lesson-row reveal " + status + (isFinal ? " final-row" : "");
      row.style.transitionDelay = Math.min(i * 55, 440) + "ms";

      const num = isFinal ? "★" : String(i + 1).padStart(2, "0");
      const side = status === "done" ? "✓" : status === "current" ? "↗" : "×";
      const pills = isFinal ? '<span class="final-pill">ИТОГОВАЯ</span>' : '<span>ТЕОРИЯ</span><span>ПРАКТИКА</span><span>КОНТРОЛЬНАЯ</span>';

      row.innerHTML =
        '<div class="lesson-node">' + num + "</div>" +
        '<div class="lesson-info">' +
          '<div class="lesson-name" data-full-text="' + escapeHtml(lesson.title) + '"></div>' +
          '<div class="lesson-tagline">' + renderMarkup(lesson.tag) + "</div>" +
          '<div class="lesson-pills">' + pills + "</div>" +
        "</div>" +
        '<div class="lesson-side">' + side + "</div>";

      if (status !== "locked") {
        row.tabIndex = 0;
        row.setAttribute("role", "button");
        row.addEventListener("click", function () { openLesson(lesson); });
        row.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openLesson(lesson); } });
      }
      levelMap.appendChild(row);
    });
    observeReveals();
  }

  document.querySelectorAll("#subjectTabs .tab").forEach(function (btn) {
    btn.addEventListener("click", function () { state.subject = btn.dataset.subject; saveState(); renderCourse(); });
  });
  document.querySelectorAll("#gradeTabs .tab").forEach(function (btn) {
    btn.addEventListener("click", function () { state.grade = Number(btn.dataset.grade); saveState(); renderCourse(); });
  });

  // ===== ВОПРОСЫ =====
  function renderQuestionFlow(body, footer, q, opts) {
  let locked = false;
  let html = '<h2 class="q-title"></h2>';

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
    // Ввод пропущенного
    html +=
      '<div class="fill-row">' +
        '<input id="fillInput" class="fill-input" type="text" placeholder="ВВЕДИТЕ ОТВЕТ..." autocomplete="off">' +
        '<button id="checkFillBtn" class="btn btn-solid">ПРОВЕРИТЬ</button>' +
      "</div>";
  } else if (q.type === "match") {
    // Сопоставление пар
    html += '<div class="match-container">';
    html += '<div class="match-col" id="matchLeft">';
    q.pairs.forEach(function (p, i) {
      html += '<button class="match-item" data-side="left" data-idx="' + i + '">' + renderMarkup(p[0]) + "</button>";
    });
    html += "</div>";
    html += '<div class="match-col" id="matchRight">';
    // Правые части перемешиваем
    const rightOrder = q.pairs.map(function (p, i) { return i; });
    for (let i = rightOrder.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [rightOrder[i], rightOrder[j]] = [rightOrder[j], rightOrder[i]];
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

  function normalize(str) { return String(str).trim().toLowerCase().replace(/\s+/g, ""); }
  function numericEqual(user, correct) {
    const u = parseFloat(String(user).replace(",", "."));
    const c = parseFloat(String(correct).replace(",", "."));
    if (isNaN(u) || isNaN(c)) return false;
    return Math.abs(u - c) < 0.01;
  }

  function finish(correct) {
    locked = true;
    if (correct) { tone(660, 0.08); setTimeout(function () { tone(880, 0.12); }, 80); }
    else tone(180, 0.18, "sawtooth");

    const fb = $("feedback");
    fb.classList.remove("hidden");
    fb.classList.add(correct ? "ok" : "bad");

    const answerText = q.type === "choice" ? q.options[q.correct] : (q.type === "match" ? "см. пары" : q.correct);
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
    if (input) input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); submit(); } });
  } else if (q.type === "fill") {
    const input = $("fillInput"), check = $("checkFillBtn");
    if (input) input.focus();
    function submitFill() {
      if (locked) return;
      const val = normalize(input.value);
      const correct = normalize(q.correct);
      if (!val) { input.focus(); return; }
      const isCorrect = val === correct;
      const row = body.querySelector(".fill-row");
      if (row) row.classList.add(isCorrect ? "ok" : "bad");
      input.disabled = true; check.disabled = true;
      finish(isCorrect);
    }
    if (check) check.addEventListener("click", submitFill);
    if (input) input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); submitFill(); } });
  } else if (q.type === "match") {
    // Логика сопоставления пар
    let selectedLeft = null;
    const leftItems = body.querySelectorAll('#matchLeft .match-item');
    const rightItems = body.querySelectorAll('#matchRight .match-item');
    const matched = new Set();

    function checkMatch() {
      if (matched.size === q.pairs.length) {
        finish(true);
      } else if (selectedLeft !== null) {
        // Если все пары выбраны, но не все верны — ошибка
      }
    }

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
          // Верная пара
          selectedLeft.classList.remove("selected");
          selectedLeft.classList.add("matched");
          btn.classList.add("matched");
          matched.add(leftIdx);
          selectedLeft = null;
          if (matched.size === q.pairs.length) {
            finish(true);
          }
        } else {
          // Неверная пара
          selectedLeft.classList.add("wrong");
          btn.classList.add("wrong");
          setTimeout(function () {
            selectedLeft.classList.remove("wrong");
            btn.classList.remove("wrong");
          }, 600);
          selectedLeft.classList.remove("selected");
          selectedLeft = null;
          // Считаем ошибкой, но не блокируем
          tone(180, 0.18, "sawtooth");
        }
      });
    });
  }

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

  // ===== УРОК =====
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
    const key = lessonKey(state.subject, state.grade, lesson.id);
    const alreadyDone = !!state.completed[key];

    session = {
      subject: state.subject,
      grade: state.grade,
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
    hideTermPopover();
    lessonScreen.classList.add("hidden");
    resultScreen.classList.add("hidden");
    document.body.classList.remove("no-scroll");
    session = null;
    updateAll();
  }

  closeLessonBtn.addEventListener("click", closeLesson);

  function renderStep() {
    hideTermPopover();
    const step = session.steps[session.index];
    lessonProgressFill.style.width = (session.index / session.steps.length * 100) + "%";
    stepCounter.textContent = (session.index + 1) + " / " + session.steps.length;

    let pillText = step.kind === "theory" ? "ТЕОРИЯ" : step.kind === "practice" ? "ПРАКТИКА" : "КОНТРОЛЬНАЯ";
    if (step.kind === "test" && session.lesson && session.lesson.isFinal) pillText = "ИТОГОВАЯ";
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
    const t = step.data;
    lessonBody.innerHTML =
      '<div class="theory-num">ТЕОРИЯ · ' + step.n + " / " + step.total + "</div>" +
      '<h2 class="theory-title"></h2>' +
      '<div class="formula">' + renderMarkup(t.f) + "</div>" +
      '<div class="theory-text" style="white-space:pre-line">' + renderMarkup(t.p) + "</div>";

    typeText(lessonBody.querySelector(".theory-title"), t.h, 16);
    lessonFooter.innerHTML = '<button id="nextBtn" class="btn btn-solid btn-lg btn-full">ПОНЯТНО →</button>';
    $("nextBtn").addEventListener("click", function () { session.index++; renderStep(); });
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
    lessonScreen.classList.add("hidden");
    resultScreen.classList.remove("hidden");
    resultScreen.scrollTop = 0;
    resultIcon.className = "result-icon";
    const isFinal = session.lesson && session.lesson.isFinal;
    let actionsHtml = "", title = "";

    if (kind === "pass") {
      resultIcon.classList.add("ok");
      resultIcon.textContent = "✓";
      if (isFinal) {
        title = session.firstPass ? "ИТОГОВАЯ СДАНА" : "ИТОГОВАЯ ПОВТОРЕНА";
        resultText.textContent = "Курс класса завершён. Отличная работа!";
        resultStats.innerHTML =
          '<div class="rstat"><span>КОНТРОЛЬНАЯ</span><b>' + session.testCorrect + " / " + session.testTotal + "</b></div>" +
          '<div class="rstat"><span>СТАТУС</span><b>КЛАСС ЗАВЕРШЁН</b></div>';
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
        title = "ИТОГОВАЯ НЕ СДАНА";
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

  // ===== ТЕСТ УРОВНЯ =====
  function recommendedGrade(score) {
    if (score <= 2) return 7;
    if (score <= 4) return 8;
    if (score <= 6) return 9;
    if (score <= 8) return 10;
    return 11;
  }

  function openDiagnostic() {
    if (!DIAG.length) return;
    diagSession = { index: 0, score: 0, total: DIAG.length };
    lessonScreen.classList.add("hidden");
    resultScreen.classList.add("hidden");
    diagResultScreen.classList.add("hidden");
    diagScreen.classList.remove("hidden");
    document.body.classList.add("no-scroll");
    diagScreen.scrollTop = 0;
    renderDiagQuestion();
  }

  function renderDiagQuestion() {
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
    diagResultScreen.classList.add("hidden");
    document.body.classList.remove("no-scroll");
    updateAll();
  });

  retakeDiagBtn.addEventListener("click", function () { openDiagnostic(); });

  // ===== АВТОРИЗАЦИЯ =====
  window.MTHX_ON_AUTH = function (isLoggedIn, user, remote) {
    if (!isLoggedIn) { currentUid = null; updateProfileChip(null); showAuth(); return; }
    currentUid = user.uid;
    updateProfileChip(user);

    const uidLocal = normalizeLoaded(readLocalStateByKey("mthx_state_" + currentUid));
    const guestLocal = normalizeLoaded(readLocalStateByKey("mthx_state_guest"));
    const baseLocal = uidLocal || guestLocal || null;
    const remoteNorm = remote ? normalizeLoaded(remote) : null;

    if (remoteNorm) {
      const mergedCompleted = Object.assign({}, baseLocal ? baseLocal.completed : {}, remoteNorm.completed || {});
      state.completed = mergedCompleted;
      state.subject = SUBJECTS.includes(remoteNorm.subject) ? remoteNorm.subject : (baseLocal ? baseLocal.subject : "algebra");
      state.grade = [7, 8, 9, 10, 11].includes(Number(remoteNorm.grade)) ? Number(remoteNorm.grade) : (baseLocal ? baseLocal.grade : 7);
      state.theme = remoteNorm.theme || (baseLocal ? baseLocal.theme : "dark");
      state.diagnostic = remoteNorm.diagnostic || (baseLocal ? baseLocal.diagnostic : null);
    } else if (baseLocal) {
      state = baseLocal;
    }

    saveState();
    applyTheme();
    if (!uidLocal && guestLocal) saveState();
    showApp();
  };

  if (window._pendingAuthCall) {
    const call = window._pendingAuthCall;
    window._pendingAuthCall = null;
    window.MTHX_ON_AUTH(call[0], call[1], call[2]);
  }

  // ===== СТАРТ =====
  loadState();
  applyTheme();
  showAuth();
})();