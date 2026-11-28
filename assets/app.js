(function () {
  "use strict";
  var KEY = "bdmo-hs-solved";

  function loadSolved() {
    try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; }
  }
  function saveSolved(s) {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage unavailable */ }
  }
  var solved = loadSolved();

  // ---- mobile menu
  var menuBtn = document.getElementById("menuBtn");
  var sidebar = document.getElementById("sidebar");
  if (menuBtn && sidebar) {
    menuBtn.addEventListener("click", function () { sidebar.classList.toggle("open"); });
    document.addEventListener("click", function (ev) {
      if (sidebar.classList.contains("open") && !sidebar.contains(ev.target) && ev.target !== menuBtn) sidebar.classList.remove("open");
    });
    var act = sidebar.querySelector("a.active");
    if (act) act.scrollIntoView({ block: "center" });
  }

  // ---- toast + copy
  var toast = document.getElementById("toast");
  function showToast(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(showToast.t);
    showToast.t = setTimeout(function () { toast.classList.remove("show"); }, 1400);
  }
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
    }
    return legacyCopy(text);
  }
  function legacyCopy(text) {
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy") ? resolve() : reject(); } catch (e) { reject(e); }
      document.body.removeChild(ta);
    });
  }
  function textOf(el) { return el ? el.innerText.trim() : ""; }
  function questionText(card, mode) {
    var en = textOf(card.querySelector(".en")), bn = textOf(card.querySelector("p.bn"));
    if (mode === "en") return en;
    if (mode === "bn") return bn;
    return "English:\n" + en + "\n\nবাংলা:\n" + bn;
  }
  document.addEventListener("click", function (ev) {
    var b = ev.target.closest("button.copy");
    if (!b) return;
    var card = b.closest(".q, .r");
    copyText(questionText(card, b.getAttribute("data-copy"))).then(
      function () { showToast(b.getAttribute("data-copy") === "bn" ? "কপি হয়েছে" : "Copied"); },
      function () { showToast("Copy failed – select the text instead"); });
  });

  // ---- solved checkboxes, progress, filters (topic pages)
  var cards = Array.prototype.slice.call(document.querySelectorAll(".q"));
  var levelFilter = "all", yearFilter = "all", hideDone = false;
  function refresh() {
    var shown = 0, done = 0;
    cards.forEach(function (c) {
      var id = c.id, isDone = !!solved[id];
      c.classList.toggle("is-done", isDone);
      if (isDone) done++;
      var ok = (levelFilter === "all" || c.getAttribute("data-level") === levelFilter) &&
               (yearFilter === "all" || c.getAttribute("data-year") === yearFilter) &&
               !(hideDone && isDone);
      c.hidden = !ok;
      if (ok) shown++;
    });
    var empty = document.querySelector(".empty");
    if (empty) empty.hidden = shown > 0 || !cards.length;
    var prog = document.querySelector(".progress");
    if (prog && cards.length) {
      prog.querySelector("i").style.width = (100 * done / cards.length) + "%";
      prog.querySelector(".ptext").textContent = done + " / " + cards.length + " solved";
    }
  }
  cards.forEach(function (c) {
    var box = c.querySelector(".done input");
    if (!box) return;
    box.checked = !!solved[c.id];
    box.addEventListener("change", function () {
      if (box.checked) solved[c.id] = 1; else delete solved[c.id];
      saveSolved(solved); refresh(); markSidebar();
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll(".chip[data-level]"), function (chip) {
    chip.addEventListener("click", function () {
      document.querySelectorAll(".chip[data-level]").forEach(function (x) { x.classList.remove("active"); });
      chip.classList.add("active");
      levelFilter = chip.getAttribute("data-level"); refresh();
    });
  });
  var yearSel = document.getElementById("yearSel");
  if (yearSel) yearSel.addEventListener("change", function () { yearFilter = yearSel.value; refresh(); });
  var hd = document.getElementById("hideDone");
  if (hd) hd.addEventListener("change", function () { hideDone = hd.checked; refresh(); });
  if (cards.length) refresh();

  // ---- sidebar: tick topics where every question is solved (needs data from the search page or the current page)
  function markSidebar() {
    if (!window.QDATA && !cards.length) return;
    var all = window.QDATA || cards.map(function (c) { return { id: c.id, s: (document.querySelector(".progress") || {}).getAttribute ? document.querySelector(".progress").getAttribute("data-sec") : "" }; });
    var per = {};
    all.forEach(function (q) { per[q.s] = per[q.s] || [0, 0]; per[q.s][0]++; if (solved[q.id]) per[q.s][1]++; });
    Object.keys(per).forEach(function (s) {
      var a = sidebar && sidebar.querySelector('a[data-sec="' + s + '"]');
      if (a) a.classList.toggle("done-all", per[s][0] > 0 && per[s][0] === per[s][1]);
    });
  }
  markSidebar();

  // ---- search page
  var data = window.QDATA, qInput = document.getElementById("q");
  if (data && qInput) {
    var fType = document.getElementById("fType"), fYear = document.getElementById("fYear"), fLevel = document.getElementById("fLevel");
    var results = document.getElementById("results"), count = document.getElementById("resCount");
    var LV = { 1: "Easy · সহজ", 2: "Medium · মাঝারি", 3: "Hard · কঠিন" };
    function esc(s) { return s.replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
    function hi(s, term) {
      var e = esc(s).replace(/\n/g, "<br>");
      if (!term) return e;
      var t = esc(term).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return e.replace(new RegExp(t, "gi"), function (m) { return "<mark>" + m + "</mark>"; });
    }
    function run() {
      var term = qInput.value.trim(), tl = term.toLowerCase();
      var list = data.filter(function (q) {
        return (!fType.value || q.s === fType.value) && (!fYear.value || String(q.y) === fYear.value) &&
               (!fLevel.value || String(q.l) === fLevel.value) &&
               (!tl || q.en.toLowerCase().indexOf(tl) >= 0 || q.bn.indexOf(term) >= 0);
      });
      count.textContent = list.length + " question" + (list.length === 1 ? "" : "s") + (list.length > 100 ? " (showing first 100 — narrow the search)" : "");
      results.innerHTML = list.slice(0, 100).map(function (q) {
        return '<div class="r"><div class="r-head"><a href="' + q.s + '.html#' + q.id + '">' + esc(q.t) + " · Q" + q.n + "</a>" +
          '<span class="badge lv' + q.l + '">' + LV[q.l] + '</span><span class="badge year">BdMO ' + q.y + "</span><span>" + esc(q.src) +
          (solved[q.id] ? " · ✓ solved" : "") + "</span></div>" +
          '<p class="en">' + hi(q.en, term) + '</p><p class="bn">' + hi(q.bn, term) + "</p>" +
          '<div class="q-actions" style="padding:4px 0 0"><button class="btn copy" data-copy="both">Copy (English + বাংলা)</button></div></div>';
      }).join("");
    }
    [qInput, fType, fYear, fLevel].forEach(function (el) { el.addEventListener("input", run); });
    var params = new URLSearchParams(location.search);
    if (params.get("q")) qInput.value = params.get("q");
    run();
  }

  // ---- open a linked question
  if (location.hash) {
    var target = document.getElementById(location.hash.slice(1));
    if (target) { target.hidden = false; target.style.boxShadow = "0 0 0 3px #04aa6d"; }
  }
})();
