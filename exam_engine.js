/* exam_engine.js — пробный экзамен (ОГЭ / ЕГЭ профиль / ЕГЭ база) */
(function () {
  "use strict";

  const E = window.MTHX_EXAM = { state: null, timerId: null };
  const $ = (id) => document.getElementById(id);

  function collectQuestions(subject) {
    const C = window.MTHX_CURRICULUM || {};
    const src = subject === "oge" ? "oge" : (subject === "ege-base" ? "ege-base" : "ege");
    const grade = subject === "oge" ? 9 : 11;
    const lessons = (C[src] && C[src][grade]) || [];
    const qs = [];
    lessons.forEach(function (l) {
      if (l.isFinal) return;
      (l.test || []).forEach(function (q) { qs.push(q); });
    });
    return qs;
  }

  function openExamScreen() {
    if (!$("examScreen")) return;
    $("lessonScreen").classList.add("hidden");
    $("resultScreen").classList.add("hidden");
    $("diagScreen").classList.add("hidden");
    $("diagResultScreen").classList.add("hidden");
    $("gamesScreen").classList.add("hidden");
    $("examScreen").classList.remove("hidden");
    document.body.classList.add("no-scroll");
  }

  function closeExamScreen() {
    if (E.timerId) clearInterval(E.timerId);
    E.timerId = null;
    E.state = null;
    const s = $("examScreen");
    if (s) s.classList.add("hidden");
    document.body.classList.remove("no-scroll");
    if (window.MTHX_UPDATE_ALL) window.MTHX_UPDATE_ALL();
  }

  function startExam(subject) {
    const qs = collectQuestions(subject);
    if (!qs.length) { alert("В этом разделе пока нет заданий для пробника."); return; }
    E.state = { subject: subject, qs: qs, index: 0, answers: [], startedAt: Date.now(), timeLeft: 60 * 60, locked: false };
    openExamScreen();
    if (E.timerId) clearInterval(E.timerId);
    E.timerId = setInterval(function () {
      if (!E.state) return;
      E.state.timeLeft--;
      const t = $("examTimer"); if (t) t.textContent = formatTime(E.state.timeLeft);
      if (E.state.timeLeft <= 0) finishExam();
    }, 1000);
    renderExamQuestion();
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }

  function renderExamQuestion() {
    const st = E.state;
    if (!st) return;
    if (st.index >= st.qs.length) { finishExam(); return; }
    const q = st.qs[st.index];
    const body = $("examBody");
    const meta = $("examMeta");
    const timer = $("examTimer");
    if (timer) timer.textContent = formatTime(st.timeLeft);
    if (meta) meta.textContent = "Задание " + (st.index + 1) + " из " + st.qs.length;
    let html = '<div class="exam-q-title">' + (q.text || "") + "</div>";
    if (q.type === "choice") {
      html += '<div class="options">';
      (q.options || []).forEach(function (opt, i) {
        html += '<button class="option" data-i="' + i + '"><span class="opt-letter">' + String.fromCharCode(65 + i) + '</span><span>' + opt + '</span></button>';
      });
      html += "</div>";
    } else {
      html += '<div class="numeric-row"><input id="examInput" class="numeric-input" type="text" placeholder="ОТВЕТ..."><button id="examCheckBtn" class="btn btn-solid">ОТВЕТИТЬ</button></div>';
    }
    html += '<div id="examFeedback" class="feedback hidden"></div>';
    body.innerHTML = html;

    if (q.type === "choice") {
      body.querySelectorAll(".option").forEach(function (btn) {
        btn.addEventListener("click", function () {
          const idx = Number(btn.dataset.i);
          submitExamAnswer(idx === q.correct, q, idx);
        });
      });
    } else {
      const inp = $("examInput"), chk = $("examCheckBtn");
      if (inp) inp.focus();
      function go() {
        const val = inp.value.trim();
        if (!val) return;
        let ok = false;
        const u = parseFloat(String(val).replace(",", "."));
        const c = parseFloat(String(q.correct).replace(",", "."));
        if (!isNaN(u) && !isNaN(c)) ok = Math.abs(u - c) < 0.01;
        else ok = String(val).trim().toLowerCase() === String(q.correct).trim().toLowerCase();
        submitExamAnswer(ok, q, val);
      }
      if (chk) chk.addEventListener("click", go);
      if (inp) inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); go(); } });
    }
  }

  function submitExamAnswer(correct, q, userAnswer) {
    const st = E.state;
    if (!st || st.locked) return;
    st.locked = true;
    st.answers.push({ correct: correct, user: userAnswer, q: q });
    const fb = $("examFeedback");
    if (fb) {
      fb.classList.remove("hidden");
      fb.classList.add(correct ? "ok" : "bad");
      fb.innerHTML = '<div class="fb-title">' + (correct ? "✓ ВЕРНО" : "✕ НЕВЕРНО") + '</div>';
    }
    setTimeout(function () {
      st.locked = false;
      st.index++;
      renderExamQuestion();
    }, 700);
  }

  function finishExam() {
    const st = E.state;
    if (!st) return;
    if (E.timerId) clearInterval(E.timerId);
    E.timerId = null;
    const total = st.qs.length;
    const correct = st.answers.filter(function (a) { return a.correct; }).length;
    const pct = Math.round(correct / total * 100);
    let grade = "—";
    if (st.subject === "oge") {
      if (pct >= 80) grade = "5"; else if (pct >= 60) grade = "4"; else if (pct >= 35) grade = "3"; else grade = "2";
    } else {
      grade = Math.round(pct * 0.27) + " / 27";
    }
    $("examScreen").classList.add("hidden");
    const rs = $("resultScreen");
    if (!rs) return;
    rs.classList.remove("hidden");
    $("resultTitle").textContent = "ПРОБНЫЙ ЭКЗАМЕН ЗАВЕРШЁН";
    $("resultText").textContent = "Верно " + correct + " из " + total + " · " + pct + "% · Оценка: " + grade;
    $("resultStats").innerHTML =
      '<div class="rstat"><span>ВЕРНО</span><b>' + correct + " / " + total + "</b></div>" +
      '<div class="rstat"><span>ПРОЦЕНТ</span><b>' + pct + "%</b></div>" +
      '<div class="rstat"><span>ОЦЕНКА</span><b>' + grade + "</b></div>";
    $("resultActions").innerHTML = '<button id="examAgainBtn" class="btn btn-solid btn-lg btn-full">ЕЩЁ РАЗ</button><button id="toMainExamBtn" class="btn btn-line btn-lg btn-full">К КУРСУ</button>';
    $("examAgainBtn").addEventListener("click", function () { rs.classList.add("hidden"); startExam(st.subject); });
    $("toMainExamBtn").addEventListener("click", function () { rs.classList.add("hidden"); document.body.classList.remove("no-scroll"); if (window.MTHX_UPDATE_ALL) window.MTHX_UPDATE_ALL(); });
  }

  window.MTHX_EXAM.start = startExam;
  window.MTHX_EXAM.close = closeExamScreen;
})();