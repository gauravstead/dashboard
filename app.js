/* ============================================================
   GATE CS · PYQ Topic Intelligence
   Data-driven dashboard, no dependencies
   ============================================================ */
(function () {
  "use strict";

  const DATA = window.GATE_DATA;
  if (!DATA || !Array.isArray(DATA.questions)) {
    document.getElementById("app").innerHTML =
      '<div class="empty" style="margin:40px auto;max-width:640px"><span class="big">Data not found</span><p>Make sure <code>data.js</code> sits next to <code>index.html</code>, then reload.</p></div>';
    return;
  }

  const Q = DATA.questions;
  const SUBJECTS = DATA.subjects;
  const PAPERS = DATA.meta.papers;
  const YEARS = DATA.meta.years.slice().sort((a, b) => a - b);
  const TYPES = ["MCQ", "MSQ", "NAT"];
  const TYPE_COLOR = { MCQ: "#38bdf8", MSQ: "#a78bfa", NAT: "#fbbf24" };

  const SUBJECT_COLOR = {
    em: "#f2b84b",
    dl: "#f87171",
    coa: "#d879f0",
    pds: "#9f8cf5",
    algo: "#5b9cf8",
    toc: "#2fc3dd",
    cd: "#2dd4bf",
    os: "#43cf7c",
    db: "#a3cf45",
    cn: "#f472b6",
    ga: "#94a3b8"
  };

  const STORAGE_THEME = "gate-pyq-theme-v1";
  const STORAGE_KNOWN = "gate-pyq-known-v1";

  /* ---------------- helpers ---------------- */

  const ESC_MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ESC_MAP[c]);
  const fmt = (n) => (Number.isInteger(n) ? String(n) : Number(n).toFixed(1));
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const sum = (arr, key) => arr.reduce((t, x) => t + (key ? x[key] : x), 0);
  const uniq = (arr) => Array.from(new Set(arr));

  function safeGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function safeSet(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* file:// storage can be blocked */ }
  }

  function blankAgg() {
    const byYear = {};
    YEARS.forEach((y) => { byYear[y] = { q: 0, m: 0 }; });
    return { q: 0, m: 0, byYear, byPaper: {}, types: { MCQ: 0, MSQ: 0, NAT: 0 } };
  }
  function addToAgg(agg, q) {
    agg.q += 1;
    agg.m += q.marks;
    agg.types[q.type] = (agg.types[q.type] || 0) + 1;
    if (!agg.byYear[q.year]) agg.byYear[q.year] = { q: 0, m: 0 };
    agg.byYear[q.year].q += 1;
    agg.byYear[q.year].m += q.marks;
    if (!agg.byPaper[q.paperId]) agg.byPaper[q.paperId] = { q: 0, m: 0 };
    agg.byPaper[q.paperId].q += 1;
    agg.byPaper[q.paperId].m += q.marks;
  }

  const PAPER_BY_ID = new Map(PAPERS.map((p) => [p.id, p]));
  const SUBJECT_BY_ID = new Map(SUBJECTS.map((s) => [s.id, s]));
  const TOPIC_MAP = new Map();
  SUBJECTS.forEach((sub) => {
    sub.groups.forEach((group) => {
      group.topics.forEach((t) => {
        TOPIC_MAP.set(t.id, {
          ...t,
          subjectId: sub.id,
          subjectName: sub.name,
          subjectShort: sub.short,
          color: SUBJECT_COLOR[sub.id] || "#f2b84b",
          groupId: group.id,
          groupName: group.name
        });
      });
    });
  });

  const TOPIC_STATS = new Map();
  TOPIC_MAP.forEach((_, id) => TOPIC_STATS.set(id, blankAgg()));
  const SUBJECT_STATS = new Map();
  SUBJECTS.forEach((s) => SUBJECT_STATS.set(s.id, blankAgg()));
  const PAPER_STATS = new Map();
  PAPERS.forEach((p) => PAPER_STATS.set(p.id, blankAgg()));
  const YEAR_STATS = {};
  YEARS.forEach((y) => { YEAR_STATS[y] = blankAgg(); });

  Q.forEach((q) => {
    if (TOPIC_STATS.has(q.topicId)) addToAgg(TOPIC_STATS.get(q.topicId), q);
    if (SUBJECT_STATS.has(q.subjectId)) addToAgg(SUBJECT_STATS.get(q.subjectId), q);
    if (PAPER_STATS.has(q.paperId)) addToAgg(PAPER_STATS.get(q.paperId), q);
    if (YEAR_STATS[q.year]) addToAgg(YEAR_STATS[q.year], q);
  });

  const ALL_TOPICS = Array.from(TOPIC_MAP.values());
  const paperShort = (p) => `${String(p.year).slice(2)}·S${p.set}`;
  const paperFull = (p) => `${p.year} · Set ${p.set}`;
  const typeTitle = { MCQ: "Multiple choice", MSQ: "Multiple select", NAT: "Numerical answer" };

  function topicStats(id) { return TOPIC_STATS.get(id) || blankAgg(); }
  function subjectStats(id) { return SUBJECT_STATS.get(id) || blankAgg(); }
  function papersCount(agg) { return Object.keys(agg.byPaper).length; }
  function askedTopics(subjectId) {
    return ALL_TOPICS.filter((t) => (!subjectId || t.subjectId === subjectId) && topicStats(t.id).q > 0);
  }

  function typeChip(type) {
    return `<span class="chip ${type.toLowerCase()}" title="${typeTitle[type] || type}">${type}</span>`;
  }
  function subjectChip(sid, extra) {
    const s = SUBJECT_BY_ID.get(sid);
    if (!s) return "";
    return `<span class="chip subject" style="--c:${SUBJECT_COLOR[sid]}"${extra ? ` title="${esc(extra)}"` : ""}><span class="dot"></span>${esc(s.short)}</span>`;
  }
  function stackBar(types, total) {
    const parts = TYPES.filter((t) => types[t] > 0).map(
      (t) => `<i style="width:${(types[t] / total) * 100}%;background:${TYPE_COLOR[t]}" title="${t}: ${types[t]}"></i>`
    );
    return `<div class="stack-bar">${parts.join("")}</div>`;
  }
  function yearBars(stats, color) {
    const vals = YEARS.map((y) => (stats.byYear[y] ? stats.byYear[y].m : 0));
    const max = Math.max(1, ...vals);
    return `<div class="year-bars" style="--c:${color}">${
      vals.map((v, i) => `<i class="${v ? "" : "zero"}" style="height:${v ? Math.max(3, Math.round((v / max) * 22)) : 2}px" title="${YEARS[i]}: ${fmt(v)} marks"></i>`).join("")
    }</div>`;
  }
  function presenceDots(stats, color) {
    const on = new Set(Object.keys(stats.byPaper));
    const dots = PAPERS.map((p) => `<i class="${on.has(p.id) ? "on" : ""}" title="${paperFull(p)}: ${on.has(p.id) ? "present" : "absent"}" style="--c:${color}"></i>`).join("");
    return `<span class="presence" title="Present in ${on.size} of 6 papers">${dots}</span>`;
  }
  function stars(n) { return "★".repeat(n) + "☆".repeat(3 - n); }

  /* ---------------- theme, storage, routing ---------------- */

  function loadTheme() {
    const stored = safeGet(STORAGE_THEME);
    if (stored === "light" || stored === "dark") return stored;
    return "dark";
  }
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const btn = document.getElementById("theme-btn");
    if (btn) btn.textContent = theme === "dark" ? "☀" : "☾";
  }
  function loadKnown() {
    try {
      const arr = JSON.parse(safeGet(STORAGE_KNOWN) || "[]");
      if (Array.isArray(arr)) return new Set(arr.filter((id) => TOPIC_MAP.has(id)));
    } catch (e) { /* ignore malformed storage */ }
    return new Set();
  }
  function saveKnown() {
    safeSet(STORAGE_KNOWN, JSON.stringify(Array.from(state.known)));
  }

  const TABS = [
    { id: "overview", label: "Overview" },
    { id: "syllabus", label: "Syllabus map" },
    { id: "heatmap", label: "Heatmap" },
    { id: "bank", label: "Question bank" },
    { id: "planner", label: "Coverage" }
  ];
  const TAB_IDS = new Set(TABS.map((t) => t.id));

  function tabFromHash() {
    const raw = String(location.hash || "").replace(/^#\/?/, "").split("?")[0];
    const alias = { coverage: "planner", questions: "bank", topics: "syllabus" };
    const id = alias[raw] || raw;
    return TAB_IDS.has(id) ? id : "overview";
  }

  const state = {
    tab: tabFromHash(),
    theme: loadTheme(),
    syllabusSubject: "em",
    showZeroTopics: true,
    heatSubject: "cs",
    heatMetric: "marks",
    heatSort: "syllabus",
    includeGA: false,
    bank: { q: "", subject: "all", topic: "all", year: "all", paper: "all", marks: "all", type: "all", sort: "paper", limit: 60 },
    known: loadKnown(),
    bankResults: [],
    modal: null
  };

  const app = document.getElementById("app");
  const nav = document.getElementById("main-nav");
  const modalRoot = document.getElementById("modal-root");
  let lastFocus = null;

  nav.innerHTML = TABS.map(
    (t) => `<button type="button" class="nav-btn" data-tab="${t.id}">${t.label}</button>`
  ).join("");
  nav.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-tab]");
    if (btn) navigate(btn.dataset.tab);
  });
  document.getElementById("theme-btn").addEventListener("click", () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    safeSet(STORAGE_THEME, state.theme);
    applyTheme(state.theme);
    render();
  });

  function navigate(tab) {
    if (!TAB_IDS.has(tab)) tab = "overview";
    state.tab = tab;
    closeModal();
    try { history.replaceState(null, "", "#" + tab); } catch (e) { /* ignore */ }
    render();
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", () => {
    const tab = tabFromHash();
    if (tab !== state.tab) {
      state.tab = tab;
      closeModal();
      render();
      window.scrollTo(0, 0);
    }
  });

  function renderNav() {
    nav.querySelectorAll("[data-tab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === state.tab);
      b.setAttribute("aria-current", b.dataset.tab === state.tab ? "page" : "false");
    });
  }

  /* ---------------- root render ---------------- */

  function render() {
    applyTheme(state.theme);
    renderNav();
    let body = "";
    if (state.tab === "overview") body = renderOverview();
    else if (state.tab === "syllabus") body = renderSyllabus();
    else if (state.tab === "heatmap") body = renderHeatmap();
    else if (state.tab === "bank") body = renderBank();
    else body = renderPlanner();
    app.innerHTML = body + renderFoot();
    if (state.tab === "bank") updateBankResults();
    if (state.tab === "planner") refreshPlannerUI();
  }

  function renderFoot() {
    return `<footer class="foot">
      <p>Built from the official GATE CS question papers and final answer keys for 2024, 2025 and 2026. Source page crops remain the authoritative view for figures, tables and formulas.</p>
      <span>390 questions · 600 marks · 84 topics · generated ${esc(DATA.meta.generated)}</span>
    </footer>`;
  }

  /* ---------------- overview ---------------- */

  function renderOverview() {
    const totalCs = DATA.meta.csMarks;
    const subjectRows = SUBJECTS.map((s) => ({ sub: s, stats: subjectStats(s.id) })).sort((a, b) => b.stats.m - a.stats.m);
    const maxSubject = Math.max(...subjectRows.map((r) => r.stats.m));
    const csRows = subjectRows.filter((r) => r.sub.id !== "ga");

    const donutTotal = sum(csRows.map((r) => r.stats.m));
    const gradient = (() => {
      let acc = 0;
      const parts = csRows.map((r) => {
        const start = acc;
        acc += (r.stats.m / donutTotal) * 100;
        return `${SUBJECT_COLOR[r.sub.id]} ${start.toFixed(2)}% ${acc.toFixed(2)}%`;
      });
      return `conic-gradient(from -90deg, ${parts.join(", ")})`;
    })();

    const yearCards = YEARS.map((y) => {
      const ys = YEAR_STATS[y];
      const cs = Q.filter((q) => q.year === y && q.section === "CS");
      const ga = Q.filter((q) => q.year === y && q.section === "GA");
      return `<button type="button" class="card year-card" data-open-year="${y}">
        <div class="year-top"><span class="year-label">${y}</span><span class="year-marks">${fmt(ys.m)} marks</span></div>
        <div class="year-meta">2 sets · ${ys.q} questions</div>
        <div class="year-split"><span>CS <b>${sum(cs, "marks")}</b> · ${cs.length} q</span><span>GA <b>${sum(ga, "marks")}</b> · ${ga.length} q</span></div>
        <div style="margin-top:9px">${stackBar(ys.types, ys.q)}</div>
        <div class="row" style="margin-top:7px;gap:10px;font-size:10px;color:var(--faint)">
          ${TYPES.map((t) => `<span><b style="color:${TYPE_COLOR[t]};font-weight:700">${ys.types[t]}</b> ${t}</span>`).join("")}
        </div>
      </button>`;
    }).join("");

    const subjectList = subjectRows.map(({ sub, stats }) => {
      const color = SUBJECT_COLOR[sub.id];
      return `<button type="button" class="subject-row" data-open-subject="${sub.id}" style="--c:${color}" title="Open ${esc(sub.name)} in the syllabus map">
        <span class="subject-name"><span class="dot"></span><span class="label">${esc(sub.name)}</span></span>
        ${yearBars(stats, color)}
        <span class="subject-total">${fmt(stats.m)}<small> m</small></span>
        <span class="subject-years">${YEARS.map((y) => `<span title="${y}">${fmt(stats.byYear[y].m)}</span>`).join("")}</span>
      </button>`;
    }).join("");

    const donutLegend = csRows.map((r) => `<button type="button" class="legend-row" data-open-subject="${r.sub.id}" style="--c:${SUBJECT_COLOR[r.sub.id]}" title="Open ${esc(r.sub.name)}">
      <span class="dot"></span><span class="name">${esc(r.sub.short)}</span><span class="val">${fmt(r.stats.m)}</span><span class="pct">${pct(r.stats.m, donutTotal)}%</span>
    </button>`).join("");

    const typeRows = PAPERS.map((p) => {
      const s = PAPER_STATS.get(p.id);
      return `<div class="type-row">
        <span class="type-name">${p.year} · S${p.set}</span>
        ${stackBar(s.types, s.q)}
        <span class="type-counts">${TYPES.map((t) => `<span><b>${s.types[t]}</b> ${t}</span>`).join("")}</span>
      </div>`;
    }).join("");

    const recurring = ALL_TOPICS
      .filter((t) => topicStats(t.id).q > 0 && papersCount(topicStats(t.id)) === 6)
      .sort((a, b) => topicStats(b.id).m - topicStats(a.id).m)
      .slice(0, 8);
    const recurringRows = recurring.map((t) => {
      const s = topicStats(t.id);
      return `<tr>
        <td><button type="button" class="linkish" data-open-topic="${t.id}"><span class="dot" style="display:inline-block;width:6px;height:6px;border-radius:2px;background:${t.color};margin-right:7px"></span>${esc(t.name)}</button></td>
        <td class="r"><b>${fmt(s.m)}</b><span class="faint"> m</span></td>
        <td class="r faint">${YEARS.map((y) => fmt(s.byYear[y].m)).join(" · ")}</td>
      </tr>`;
    }).join("");

    const movers = ALL_TOPICS
      .filter((t) => t.subjectId !== "ga")
      .map((t) => {
        const s = topicStats(t.id);
        const a = s.byYear[2024].m / 2;
        const b = s.byYear[2026].m / 2;
        return { t, a, b, delta: b - a };
      })
      .filter((x) => x.delta !== 0);
    const up = movers.slice().sort((a, b) => b.delta - a.delta).slice(0, 5);
    const down = movers.slice().sort((a, b) => a.delta - b.delta).slice(0, 5);
    const maxMove = Math.max(1, ...up.concat(down).map((x) => Math.abs(x.delta)));

    function moverRows(items) {
      return items.map((x) => {
        const width = Math.max(3, (Math.abs(x.delta) / maxMove) * 46);
        const bar = x.delta > 0
          ? `<i class="mover-bar up" style="margin-left:50%;width:${width}%"></i>`
          : `<i class="mover-bar" style="margin-left:${50 - width}%;width:${width}%"></i>`;
        return `<div class="mover">
          <div class="mover-name"><strong>${esc(x.t.name)}</strong><span>${esc(x.t.subjectShort)} · ${fmt(x.a)} → ${fmt(x.b)} marks per paper</span></div>
          <div class="mover-track">${bar}</div>
          <div class="mover-delta ${x.delta > 0 ? "up" : "down"}">${x.delta > 0 ? "+" : ""}${fmt(x.delta)}</div>
        </div>`;
      }).join("");
    }

    const otherCount = Q.filter((q) => q.topicId.endsWith("-other")).length;
    const topSubject = subjectRows[0];
    const topTopic = ALL_TOPICS.slice().sort((a, b) => topicStats(b.id).m - topicStats(a.id).m)[0];
    const topTopicStats = topicStats(topTopic.id);

    return `<div class="page">
      <section class="hero">
        <div>
          <p class="eyebrow">GATE Computer Science · 2024–2026</p>
          <h1>The syllabus behind<br>six papers.</h1>
          <p class="lede">All 390 questions from both sets of GATE CS 2024, 2025 and 2026, mapped question by question to 84 syllabus topics. Official answer keys, source-page crops and yearwise marks — in one local dashboard.</p>
        </div>
        <div class="hero-side">
          <span class="stamp">10 + 1</span>
          <span class="stamp-label">syllabus areas · 10 CS + GA</span>
        </div>
      </section>

      <div class="stat-grid">
        <div class="stat-card"><div class="stat-label">Questions mapped</div><div class="stat-value">${DATA.meta.totalQuestions}</div><div class="stat-foot">65 per paper · every question classified</div></div>
        <div class="stat-card"><div class="stat-label">Marks accounted</div><div class="stat-value">${DATA.meta.totalMarks}</div><div class="stat-foot">${DATA.meta.csMarks} CS · ${DATA.meta.gaMarks} GA</div></div>
        <div class="stat-card"><div class="stat-label">Syllabus topics</div><div class="stat-value">${TOPIC_MAP.size}</div><div class="stat-foot">${askedTopics().length} asked at least once · ${otherCount} in Other buckets</div></div>
        <div class="stat-card"><div class="stat-label">Papers</div><div class="stat-value">6</div><div class="stat-foot">2024, 2025, 2026 · two sets each</div></div>
      </div>

      <div class="section-head">
        <div><h2>Year by year</h2><p class="section-sub">Each year carries two 100-mark papers. Type mix uses the official question types.</p></div>
        <div class="actions"><a class="btn sm" href="questions.csv" download>Download question CSV</a></div>
      </div>
      <div class="grid grid-3">${yearCards}</div>

      <div class="section-head">
        <div><h2>Where the marks sit</h2><p class="section-sub">Total marks across six papers. The donut excludes GA because it is outside the 10 CS syllabus sections.</p></div>
        <div class="actions"><a class="btn sm" href="#syllabus" data-tab-jump="syllabus">Open syllabus map →</a></div>
      </div>
      <div class="grid grid-12">
        <div class="card span-7">
          <div class="row spread" style="margin-bottom:5px"><h3 style="margin:0">Marks by syllabus area</h3><span class="small faint">2024 / 2025 / 2026</span></div>
          <div class="subject-list">${subjectList}</div>
          <p class="small" style="margin:12px 0 0">General Aptitude contributes a fixed 30 marks per paper and is shown for completeness.</p>
        </div>
        <div class="card span-5">
          <h3>Share of CS marks</h3>
          <p class="small" style="margin-bottom:14px">${donutTotal} marks across the 10 CS syllabus areas.</p>
          <div class="donut-wrap">
            <div class="donut" style="background:${gradient}">
              <div class="donut-center"><strong>${donutTotal}</strong><span>CS marks</span></div>
            </div>
            <div class="legend">${donutLegend}</div>
          </div>
        </div>
      </div>

      <div class="section-head">
        <div><h2>Recurrence and movement</h2><p class="section-sub">Presence is measured across all six papers; movement compares marks per paper in 2024 versus 2026.</p></div>
      </div>
      <div class="grid grid-12">
        <div class="card span-5">
          <h3>Question types by paper</h3>
          <p class="small" style="margin-bottom:10px">MCQ / MSQ / NAT split; 65 questions per paper.</p>
          ${typeRows}
        </div>
        <div class="card span-7">
          <div class="row spread" style="margin-bottom:4px"><h3 style="margin:0">Present in all six papers</h3><span class="chip subtle">6 / 6</span></div>
          <p class="small" style="margin-bottom:10px">Highest-mark topics that appear in every set. Year columns show marks across both sets.</p>
          <div class="table-wrap"><table class="table">
            <thead><tr><th>Topic</th><th class="r">Total</th><th class="r">2024 · 2025 · 2026</th></tr></thead>
            <tbody>${recurringRows}</tbody>
          </table></div>
          <a class="btn sm" href="#heatmap" data-tab-jump="heatmap" style="margin-top:12px">See every topic in the heatmap →</a>
        </div>
      </div>

      <div class="grid grid-2" style="margin-top:16px">
        <div class="card">
          <div class="row spread"><h3 style="margin:0">Largest increases</h3><span class="chip good">2024 → 2026</span></div>
          <p class="small" style="margin:4px 0 10px">Change in average marks per paper, CS topics only.</p>
          ${moverRows(up)}
        </div>
        <div class="card">
          <div class="row spread"><h3 style="margin:0">Largest decreases</h3><span class="chip bad">2024 → 2026</span></div>
          <p class="small" style="margin:4px 0 10px">Change in average marks per paper, CS topics only.</p>
          ${moverRows(down)}
        </div>
      </div>

      <div class="section-head">
        <div><h2>Reading the dataset</h2><p class="section-sub">Scope, method and source files behind every number on this page.</p></div>
      </div>
      <div class="grid grid-12">
        <div class="card span-6">
          <h3>Method</h3>
          <div class="insight"><span class="insight-icon">1</span><p>Every question was read and assigned <b>exactly one primary syllabus topic</b>. Cross-topic questions go to the concept being tested most directly.</p></div>
          <div class="insight"><span class="insight-icon">2</span><p>Topic names follow the <b>10 subject sections in the official GATE CS syllabus</b>. Each subject also has an <b>Other</b> bucket for questions no listed topic covers.</p></div>
          <div class="insight"><span class="insight-icon">3</span><p>Marks, question types and answers come from the <b>official final answer keys</b>. Answer text is shown only after a click in the question view.</p></div>
          <div class="insight"><span class="insight-icon">4</span><p>Figures, tables and formulas are preserved as <b>source-page image crops</b>, so the PDF layout remains the authority for visual questions.</p></div>
        </div>
        <div class="card span-6">
          <h3>Sources &amp; exports</h3>
          <p class="small">Question-level data and the topic summary are available as CSV. Each paper and its key open from the local PDFs.</p>
          <div class="row wrap" style="margin:12px 0 14px">
            <a class="btn sm" href="questions.csv" download>questions.csv</a>
            <a class="btn sm" href="topic_summary.csv" download>topic_summary.csv</a>
            <a class="btn sm" href="#bank" data-tab-jump="bank">Question bank →</a>
          </div>
          <div class="stack">
            ${PAPERS.map((p) => `<div class="row spread small" style="gap:10px;border-top:1px solid var(--line);padding-top:7px">
              <span>${paperFull(p)}</span>
              <span><a class="textlink" href="${esc(p.pdf)}" target="_blank" rel="noopener">paper PDF ↗</a> <span class="faint">·</span> <a class="textlink" href="${esc(p.key)}" target="_blank" rel="noopener">key ↗</a></span>
            </div>`).join("")}
          </div>
        </div>
      </div>
    </div>`;
  }

  /* ---------------- syllabus map ---------------- */

  function renderSyllabus() {
    const sub = SUBJECT_BY_ID.get(state.syllabusSubject) || SUBJECT_BY_ID.get("em");
    const stats = subjectStats(sub.id);
    const color = SUBJECT_COLOR[sub.id];
    const asked = askedTopics(sub.id);
    const totalTopics = sub.groups.reduce((n, g) => n + g.topics.length, 0);
    const knownAsked = asked.filter((t) => state.known.has(t.id)).length;

    const rail = SUBJECTS.map((s, i) => {
      const ss = subjectStats(s.id);
      const sep = s.id === "ga" ? '<div class="rail-sep"></div>' : "";
      return `${sep}<button type="button" class="rail-btn ${s.id === sub.id ? "active" : ""}" data-rail-subject="${s.id}" style="--c:${SUBJECT_COLOR[s.id]}" title="${esc(s.name)}">
        <span class="dot"></span><span class="rail-name">${esc(s.short)}</span><span class="rail-marks">${fmt(ss.m)}m</span>
      </button>`;
    }).join("");

    const groups = sub.groups.map((g) => {
      const shown = g.topics.filter((t) => state.showZeroTopics || topicStats(t.id).q > 0);
      if (!shown.length) return "";
      const gMarks = sum(shown.map((t) => topicStats(t.id).m));
      const rows = shown.map((t) => {
        const ts = topicStats(t.id);
        const zero = ts.q === 0;
        const isKnown = state.known.has(t.id);
        return `<div class="topic-row ${zero ? "is-zero" : ""} ${isKnown ? "is-known" : ""}" data-topic-row="${t.id}">
          <label class="tick" title="Mark ${esc(t.name)} as known">
            <input type="checkbox" data-known-topic="${t.id}" ${isKnown ? "checked" : ""} aria-label="Mark ${esc(t.name)} as known">
          </label>
          <button type="button" class="topic-main" data-open-topic="${t.id}" ${zero ? "disabled" : ""} title="${zero ? "No question mapped to this topic" : "Open all questions on this topic"}">
            <span class="topic-name">${esc(t.name)} <span class="arrow">→</span>${zero ? '<span class="chip subtle">not asked</span>' : ""}${t.id.endsWith("-other") ? '<span class="chip subtle">Other</span>' : ""}</span>
            <span class="topic-syllabus">${esc(t.syllabus)}</span>
          </button>
          <span class="topic-figs">
            <span class="topic-count"><b>${ts.q}</b> q · <b>${fmt(ts.m)}</b> m</span>
            ${yearBars(ts, color)}
            ${presenceDots(ts, color)}
          </span>
        </div>`;
      }).join("");
      return `<div class="group-block">
        <div class="group-head"><span>${esc(g.name)}</span><span class="line"></span><span class="group-marks">${fmt(gMarks)} marks</span></div>
        ${rows}
      </div>`;
    }).join("");

    return `<div class="page">
      <div class="page-top">
        <div>
          <p class="eyebrow">Syllabus map</p>
          <h1>Ten subjects,<br>84 topics.</h1>
          <p class="lede">Every question sits under one primary syllabus topic. Tick a topic to mark it as known; the coverage tab recomputes what is left. Click a topic name to open its questions.</p>
        </div>
        <div class="actions">
          <a class="btn sm" href="questions.csv" download>Question CSV</a>
          <a class="btn sm" href="#coverage" data-tab-jump="planner">Coverage view →</a>
        </div>
      </div>

      <div class="subject-layout">
        <aside class="subject-rail" aria-label="Syllabus areas">
          <div class="rail-title">Syllabus areas</div>
          ${rail}
        </aside>

        <section>
          <div class="card" style="--c:${color}">
            <div class="subject-hero">
              <div>
                <p class="eyebrow" style="margin-bottom:7px">${sub.section === 0 ? "General Aptitude · outside the 10 CS sections" : `Syllabus section ${sub.section} of 10`}</p>
                <h2><span class="dot" style="background:${color}"></span>${esc(sub.name)}</h2>
                <p class="subject-desc">${esc(sub.note || sub.groups.map((g) => g.name).join(" · "))}</p>
              </div>
              <div class="subject-kpis">
                <div class="kpi"><div class="kpi-val">${fmt(stats.m)}</div><div class="kpi-label">marks</div></div>
                <div class="kpi"><div class="kpi-val">${stats.q}</div><div class="kpi-label">questions</div></div>
                <div class="kpi"><div class="kpi-val">${papersCount(stats)}<span class="faint" style="font-size:16px">/6</span></div><div class="kpi-label">papers</div></div>
                <div class="kpi"><div class="kpi-val">${asked.length}<span class="faint" style="font-size:16px">/${totalTopics}</span></div><div class="kpi-label">topics asked</div></div>
              </div>
            </div>
            <div class="row wrap" style="margin-top:17px;padding-top:14px;border-top:1px solid var(--line);gap:14px">
              <button type="button" class="btn primary sm" data-open-subject-bank="${sub.id}">Browse ${stats.q} questions →</button>
              <label class="check-inline"><input type="checkbox" id="show-zero" ${state.showZeroTopics ? "checked" : ""}> Show unasked topics</label>
              <span class="small" id="syllabus-known-kpi">${knownAsked} of ${asked.length} asked topics marked known</span>
            </div>
          </div>

          <div class="card" style="margin-top:14px">
            <div class="row spread" style="margin-bottom:4px">
              <h3 style="margin:0">Topics &amp; marks</h3>
              <span class="small faint">year bars · 2024 / 2025 / 2026 · six-paper presence</span>
            </div>
            ${groups || '<div class="subject-empty">No topics to show with the current filter.</div>'}
          </div>
        </section>
      </div>
    </div>`;
  }

  /* ---------------- heatmap ---------------- */

  function heatStyle(value, max) {
    if (!value) return { bg: "transparent", fg: "var(--faint)" };
    const p = Math.max(0, Math.min(1, value / Math.max(1, max)));
    const rgb = state.theme === "light" ? "169,106,18" : "242,184,75";
    const alpha = 0.1 + 0.6 * p;
    const fg = p > 0.55 ? (state.theme === "light" ? "#fffaf0" : "#211607") : "var(--text)";
    return { bg: `rgba(${rgb},${alpha.toFixed(3)})`, fg };
  }

  function heatButton(value, max, attrs, title) {
    const st = heatStyle(value, max);
    return `<button type="button" class="heat-btn ${value ? "" : "zero"}" ${attrs} style="background:${st.bg};color:${st.fg}" title="${esc(title)}">${value ? fmt(value) : "·"}</button>`;
  }

  function renderHeatmap() {
    let scopeSubjects;
    if (state.heatSubject === "cs") scopeSubjects = SUBJECTS.filter((s) => s.id !== "ga");
    else if (state.heatSubject === "ga") scopeSubjects = SUBJECTS.filter((s) => s.id === "ga");
    else {
      const s = SUBJECT_BY_ID.get(state.heatSubject);
      scopeSubjects = s ? [s] : SUBJECTS.filter((x) => x.id !== "ga");
    }

    const scopeTopicList = [];
    scopeSubjects.forEach((s) => {
      s.groups.forEach((g) => g.topics.forEach((t) => {
        if (topicStats(t.id).q > 0) scopeTopicList.push({ ...TOPIC_MAP.get(t.id), stats: topicStats(t.id) });
      }));
    });

    if (!scopeTopicList.length) {
      return `<div class="page"><div class="page-top"><div><p class="eyebrow">Heatmap</p><h1>No topics in this view.</h1></div></div><div class="empty"><span class="big">Nothing to plot</span><p>Choose another syllabus area.</p></div></div>`;
    }

    const metric = state.heatMetric;
    const topicMarks = sum(scopeTopicList.map((t) => t.stats.m));
    const topicQs = sum(scopeTopicList.map((t) => t.stats.q));

    const matrixMax = Math.max(1, ...scopeSubjects.flatMap((s) => YEARS.map((y) => subjectStats(s.id).byYear[y].m)));
    const matrixRows = scopeSubjects.map((s) => {
      const ss = subjectStats(s.id);
      const color = SUBJECT_COLOR[s.id];
      return `<tr>
        <td><span class="row-label"><span class="dot" style="--c:${color}"></span><span class="row-name" title="${esc(s.name)}">${esc(s.name)}</span></span></td>
        ${YEARS.map((y) => `<td>${heatButton(ss.byYear[y].m, matrixMax, `data-heat-subject="${s.id}" data-heat-year="${y}"`, `${s.name} · ${y} · ${fmt(ss.byYear[y].m)} marks · ${ss.byYear[y].q} questions`)}</td>`).join("")}
        <td class="total-cell">${heatButton(ss.m, matrixMax, `data-heat-subject="${s.id}"`, `${s.name} · ${fmt(ss.m)} marks in six papers`)}</td>
      </tr>`;
    }).join("");

    const sortedTopics = scopeTopicList.slice();
    if (state.heatSort === "marks") sortedTopics.sort((a, b) => b.stats.m - a.stats.m || a.name.localeCompare(b.name));
    else if (state.heatSort === "presence") sortedTopics.sort((a, b) => papersCount(b.stats) - papersCount(a.stats) || b.stats.m - a.stats.m);
    else sortedTopics.sort((a, b) => {
      const ai = SUBJECTS.findIndex((s) => s.id === a.subjectId);
      const bi = SUBJECTS.findIndex((s) => s.id === b.subjectId);
      return ai - bi;
    });

    const maxCell = Math.max(1, ...PAPERS.flatMap((p) => sortedTopics.map((t) => {
      const c = t.stats.byPaper[p.id] || { q: 0, m: 0 };
      return metric === "marks" ? c.m : c.q;
    })));

    const groupRow = (subjectId) => {
      const s = SUBJECT_BY_ID.get(subjectId);
      return `<tr class="group-row"><td colspan="${PAPERS.length + 2}"><span class="group-label" style="--c:${SUBJECT_COLOR[s.id]}"><span class="dot"></span>${esc(s.name)}</span></td></tr>`;
    };

    let lastSubject = null;
    const heatRows = sortedTopics.map((t) => {
      let prefix = "";
      if (state.heatSort === "syllabus" && scopeSubjects.length > 1 && t.subjectId !== lastSubject) {
        prefix = groupRow(t.subjectId);
        lastSubject = t.subjectId;
      }
      const cells = PAPERS.map((p) => {
        const c = t.stats.byPaper[p.id] || { q: 0, m: 0 };
        const value = metric === "marks" ? c.m : c.q;
        return `<td>${heatButton(value, maxCell, `data-heat-topic="${t.id}" data-heat-paper="${p.id}"`, `${t.name} · ${paperFull(p)} · ${c.q} questions · ${fmt(c.m)} marks`)}</td>`;
      }).join("");
      const total = metric === "marks" ? t.stats.m : t.stats.q;
      return `${prefix}<tr>
        <td><span class="row-label"><span class="dot" style="--c:${t.color}"></span><span class="row-name" title="${esc(t.name)}">${esc(t.name)}</span></span></td>
        ${cells}
        <td class="total-cell">${heatButton(total, Math.max(1, maxCell * PAPERS.length), `data-heat-topic="${t.id}"`, `${t.name} · total ${metric === "marks" ? fmt(total) + " marks" : total + " questions"}`)}</td>
      </tr>`;
    }).join("");

    const legendSwatches = [0, 0.25, 0.5, 1].map((p) => {
      const st = p === 0 ? { bg: "transparent" } : heatStyle(p * maxCell, maxCell);
      return `<i style="background:${st.bg};border:1px solid var(--line)" title="${p === 0 ? "0" : "up to " + fmt(p * maxCell)}"></i>`;
    }).join("");

    return `<div class="page">
      <div class="page-top">
        <div>
          <p class="eyebrow">Heatmap</p>
          <h1>Topic density,<br>paper by paper.</h1>
          <p class="lede">Each cell is one topic in one set. Switch between marks and question counts, then click any cell to open exactly those questions. Zero cells stay visible so absence is explicit.</p>
        </div>
        <div class="actions">
          <span class="chip subtle">${scopeTopicList.length} topics</span>
          <span class="chip subtle">${topicQs} questions</span>
          <span class="chip subtle">${fmt(topicMarks)} marks</span>
        </div>
      </div>

      <div class="card" style="margin-bottom:16px">
        <div class="row spread" style="margin-bottom:6px">
          <div><h3 style="margin:0">Marks by area and year</h3><p class="small" style="margin:2px 0 0">Both sets combined per year. Click a cell for that area-year.</p></div>
          <div class="seg">
            <button type="button" data-scope-subject="cs" class="${state.heatSubject === "cs" ? "active" : ""}">10 CS areas</button>
            <button type="button" data-scope-subject="ga" class="${state.heatSubject === "ga" ? "active" : ""}">General Aptitude</button>
          </div>
        </div>
        <div class="table-wrap">
          <table class="heat matrix">
            <thead><tr><th>Area</th>${YEARS.map((y) => `<th>${y}</th>`).join("")}<th>Total</th></tr></thead>
            <tbody>${matrixRows}</tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="heat-controls">
          <div class="row wrap" style="gap:8px">
            <label class="field"><span>Area</span>
              <select class="select" id="heat-subject">
                <option value="cs" ${state.heatSubject === "cs" ? "selected" : ""}>All 10 CS areas</option>
                <option value="ga" ${state.heatSubject === "ga" ? "selected" : ""}>General Aptitude</option>
                ${SUBJECTS.filter((s) => s.id !== "ga").map((s) => `<option value="${s.id}" ${state.heatSubject === s.id ? "selected" : ""}>${esc(s.short)} — ${esc(s.name)}</option>`).join("")}
              </select>
            </label>
            <div class="field"><span>Cell value</span><div class="seg">
              <button type="button" data-heat-metric="marks" class="${metric === "marks" ? "active" : ""}">Marks</button>
              <button type="button" data-heat-metric="q" class="${metric === "q" ? "active" : ""}">Questions</button>
            </div></div>
            <label class="field"><span>Order</span>
              <select class="select" id="heat-sort">
                <option value="syllabus" ${state.heatSort === "syllabus" ? "selected" : ""}>Syllabus order</option>
                <option value="marks" ${state.heatSort === "marks" ? "selected" : ""}>Total marks</option>
                <option value="presence" ${state.heatSort === "presence" ? "selected" : ""}>Papers present</option>
              </select>
            </label>
          </div>
          <div class="heat-legend">Less <span class="swatches">${legendSwatches}</span> More <span class="faint" style="margin-left:4px">max ${fmt(maxCell)} per paper</span></div>
        </div>

        <div class="heat-scroll">
          <table class="heat">
            <thead><tr><th>Topic</th>${PAPERS.map((p) => `<th>${paperShort(p)}</th>`).join("")}<th>Total</th></tr></thead>
            <tbody>${heatRows}</tbody>
          </table>
        </div>
        <p class="small" style="margin:11px 0 0">Cells show ${metric === "marks" ? "marks" : "question counts"} per set. The total column aggregates all six papers${metric === "marks" ? " in marks" : ""}. Click a topic name in the syllabus map or any cell here to inspect its questions.</p>
      </div>
    </div>`;
  }

  /* ---------------- question bank ---------------- */

  function topicOptionsHtml() {
    const subjectId = state.bank.subject;
    const current = state.bank.topic;
    let html = `<option value="all" ${current === "all" ? "selected" : ""}>All topics</option>`;
    const subjects = subjectId === "all" ? SUBJECTS : SUBJECTS.filter((s) => s.id === subjectId);
    subjects.forEach((s) => {
      const topics = askedTopics(s.id);
      if (!topics.length) return;
      html += `<optgroup label="${esc(s.short)} — ${esc(s.name)}">`;
      topics.forEach((t) => {
        const ts = topicStats(t.id);
        html += `<option value="${t.id}" ${current === t.id ? "selected" : ""}>${esc(t.name)} · ${ts.q}q</option>`;
      });
      html += "</optgroup>";
    });
    return html;
  }

  function renderBank() {
    if (state.bank.topic !== "all") {
      const t = TOPIC_MAP.get(state.bank.topic);
      if (!t || (state.bank.subject !== "all" && t.subjectId !== state.bank.subject)) state.bank.topic = "all";
    }
    const f = state.bank;
    const option = (value, label, current) => `<option value="${value}" ${value === current ? "selected" : ""}>${label}</option>`;

    const toolbar = `<div class="bank-toolbar">
      <div class="field search-field">
        <label for="bank-search">Search</label>
        <div class="search-wrap"><input class="input" id="bank-search" type="search" value="${esc(f.q)}" placeholder="Text, topic, option, concept or question ID…" autocomplete="off"></div>
      </div>
      <label class="field"><span>Area</span>
        <select class="select" data-bank-filter="subject">
          ${option("all", "All areas", f.subject)}
          ${SUBJECTS.map((s) => option(s.id, s.short, f.subject)).join("")}
        </select>
      </label>
      <label class="field"><span>Topic</span>
        <select class="select" data-bank-filter="topic">${topicOptionsHtml()}</select>
      </label>
      <label class="field"><span>Year</span>
        <select class="select" data-bank-filter="year">
          ${option("all", "All years", f.year)}
          ${YEARS.map((y) => option(String(y), String(y), f.year)).join("")}
        </select>
      </label>
      <label class="field"><span>Paper</span>
        <select class="select" data-bank-filter="paper">
          ${option("all", "All papers", f.paper)}
          ${PAPERS.map((p) => option(p.id, paperFull(p), f.paper)).join("")}
        </select>
      </label>
      <label class="field"><span>Marks</span>
        <select class="select" data-bank-filter="marks">
          ${option("all", "Any", f.marks)}
          ${option("1", "1 mark", f.marks)}
          ${option("2", "2 marks", f.marks)}
        </select>
      </label>
      <label class="field"><span>Type</span>
        <select class="select" data-bank-filter="type">
          ${option("all", "All types", f.type)}
          ${TYPES.map((t) => option(t, t, f.type)).join("")}
        </select>
      </label>
      <label class="field"><span>Sort</span>
        <select class="select" data-bank-filter="sort">
          ${option("paper", "Paper order", f.sort)}
          ${option("recent", "Newest first", f.sort)}
          ${option("marks", "Marks high → low", f.sort)}
          ${option("topic", "Topic A → Z", f.sort)}
        </select>
      </label>
      <button type="button" class="btn ghost sm" data-reset-bank style="align-self:flex-end;height:35px">Reset</button>
    </div>`;

    return `<div class="page">
      <div class="page-top">
        <div>
          <p class="eyebrow">Question bank</p>
          <h1>Open any question.<br>Reveal its answer.</h1>
          <p class="lede">All 390 questions across six papers, with the official answer hidden until you ask for it. The source-page crop is shown first for figures, tables and formulas; searchable text sits alongside it.</p>
        </div>
        <div class="actions">
          <a class="btn sm" href="questions.csv" download>Question CSV</a>
          <a class="btn sm" href="#heatmap" data-tab-jump="heatmap">Heatmap →</a>
        </div>
      </div>

      ${toolbar}
      <div class="bank-meta">
        <div class="bank-count" id="bank-count"></div>
        <div class="active-filters" id="bank-active"></div>
      </div>
      <div id="bank-results"></div>
    </div>`;
  }

  function filteredBank() {
    const f = state.bank;
    const tokens = String(f.q || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
    const rows = Q.filter((q) => {
      if (f.subject !== "all" && q.subjectId !== f.subject) return false;
      if (f.topic !== "all" && q.topicId !== f.topic) return false;
      if (f.year !== "all" && String(q.year) !== f.year) return false;
      if (f.paper !== "all" && q.paperId !== f.paper) return false;
      if (f.marks !== "all" && String(q.marks) !== f.marks) return false;
      if (f.type !== "all" && q.type !== f.type) return false;
      if (tokens.length) {
        const text = q.searchText || (q.stem + " " + q.topic + " " + q.subject).toLowerCase();
        if (!tokens.every((t) => text.includes(t))) return false;
      }
      return true;
    });
    const paperOrder = (q) => PAPERS.findIndex((p) => p.id === q.paperId);
    if (f.sort === "recent") rows.sort((a, b) => b.year - a.year || b.set - a.set || b.number - a.number);
    else if (f.sort === "marks") rows.sort((a, b) => b.marks - a.marks || paperOrder(a) - paperOrder(b) || a.number - b.number);
    else if (f.sort === "topic") rows.sort((a, b) => a.subject.localeCompare(b.subject) || a.topic.localeCompare(b.topic) || paperOrder(a) - paperOrder(b));
    else rows.sort((a, b) => paperOrder(a) - paperOrder(b) || a.number - b.number);
    return rows;
  }

  function qCardHtml(q) {
    const stem = String(q.stem || "").replace(/\s+/g, " ").trim();
    return `<button type="button" class="q-card" data-open-q="${q.id}">
      <div class="q-card-top">
        <span class="q-id">${esc(q.id)}</span>
        ${q.visual ? '<span class="chip subtle">figure</span>' : ""}
        <span class="spacer"></span>
        <span class="chip">${q.marks} mark${q.marks > 1 ? "s" : ""}</span>
        ${typeChip(q.type)}
      </div>
      <p class="q-stem ${q.visual ? "visual" : ""}">${esc(stem || "Figure-based question — open to view the source page.")}</p>
      <div class="q-card-foot">
        ${subjectChip(q.subjectId)}
        <span class="q-topic" title="${esc(q.topic)}">${esc(q.topic)}</span>
        <span class="q-open">Open →</span>
      </div>
    </button>`;
  }

  function activeBankChips() {
    const f = state.bank;
    const chips = [];
    if (f.q) chips.push({ key: "q", label: `search: ${f.q.length > 34 ? f.q.slice(0, 34) + "…" : f.q}` });
    if (f.subject !== "all") chips.push({ key: "subject", label: SUBJECT_BY_ID.get(f.subject)?.short || f.subject });
    if (f.topic !== "all") chips.push({ key: "topic", label: TOPIC_MAP.get(f.topic)?.name || f.topic });
    if (f.year !== "all") chips.push({ key: "year", label: f.year });
    if (f.paper !== "all") chips.push({ key: "paper", label: PAPER_BY_ID.get(f.paper)?.label || f.paper });
    if (f.marks !== "all") chips.push({ key: "marks", label: `${f.marks} mark${f.marks === "1" ? "" : "s"}` });
    if (f.type !== "all") chips.push({ key: "type", label: f.type });
    if (!chips.length) return "";
    return chips.map((c) => `<button type="button" class="chip subtle" data-clear-filter="${c.key}" title="Remove filter">${esc(c.label)} <span class="faint">×</span></button>`).join("") +
      `<button type="button" class="chip" data-reset-bank title="Remove all filters">Reset all</button>`;
  }

  function updateBankResults() {
    const results = filteredBank();
    state.bankResults = results.map((q) => q.id);
    const marks = sum(results, "marks");
    const count = document.getElementById("bank-count");
    if (count) {
      const shown = Math.min(results.length, state.bank.limit);
      count.innerHTML = `<b>${results.length}</b> question${results.length === 1 ? "" : "s"} · <b>${fmt(marks)}</b> marks${results.length > shown ? ` · showing first ${shown}` : ""}`;
    }
    const active = document.getElementById("bank-active");
    if (active) active.innerHTML = activeBankChips();

    const root = document.getElementById("bank-results");
    if (!root) return;
    if (!results.length) {
      root.innerHTML = `<div class="empty"><span class="big">No questions</span><p>No question in the dataset matches this combination of filters.</p><button type="button" class="btn sm" data-reset-bank style="margin-top:6px">Reset filters</button></div>`;
      return;
    }
    const shown = results.slice(0, state.bank.limit);
    root.innerHTML = `<div class="q-grid">${shown.map(qCardHtml).join("")}</div>` +
      (results.length > shown.length
        ? `<div class="load-more"><button type="button" class="btn" data-load-more>Show ${Math.min(60, results.length - shown.length)} more · ${results.length - shown.length} remaining</button></div>`
        : "");
  }

  /* ---------------- coverage planner ---------------- */

  function plannerMetrics() {
    const included = Q.filter((q) => q.section === "CS" || (state.includeGA && q.section === "GA"));
    const topicsInScope = ALL_TOPICS.filter((t) => t.subjectId !== "ga" || state.includeGA);
    const asked = topicsInScope.filter((t) => topicStats(t.id).q > 0);
    const knownAsked = asked.filter((t) => state.known.has(t.id));
    const knownQs = included.filter((q) => state.known.has(q.topicId));
    const outside = included.filter((q) => !state.known.has(q.topicId));
    const knownMarks = sum(knownQs, "marks");
    const totalMarks = sum(included, "marks");
    const paperRows = PAPERS.map((p) => {
      const qs = included.filter((q) => q.paperId === p.id);
      const known = sum(qs.filter((q) => state.known.has(q.topicId)), "marks");
      const total = sum(qs, "marks");
      return { p, known, total, coverage: pct(known, total), qs: qs.length };
    });
    const average = Math.round(sum(paperRows.map((r) => r.coverage)) / paperRows.length);
    const outsideByYear = YEARS.map((y) => ({
      year: y,
      q: outside.filter((q) => q.year === y).length,
      marks: sum(outside.filter((q) => q.year === y), "marks")
    }));
    return {
      included, topicsInScope, asked, knownAsked, knownQs, outside,
      knownMarks, totalMarks, paperRows, average, outsideByYear
    };
  }

  function plannerSummaryHtml(m) {
    return `
      <div class="planner-stat">
        <div class="label">Known topics</div>
        <div class="value">${m.knownAsked.length}<span class="faint" style="font-size:17px"> / ${m.asked.length}</span></div>
        <div class="sub">asked at least once in scope</div>
      </div>
      <div class="planner-stat">
        <div class="label">Marks inside ticks</div>
        <div class="value">${fmt(m.knownMarks)}<span class="faint" style="font-size:17px"> / ${fmt(m.totalMarks)}</span></div>
        <div class="sub">${pct(m.knownMarks, m.totalMarks)}% of marks in scope</div>
      </div>
      <div class="planner-stat">
        <div class="label">Questions outside</div>
        <div class="value">${m.outside.length}</div>
        <div class="sub">${fmt(sum(m.outside, "marks"))} marks outside known topics</div>
      </div>
      <div class="planner-stat">
        <div class="label">Mean paper coverage</div>
        <div class="value">${m.average}%</div>
        <div class="sub">average across the six papers</div>
      </div>`;
  }

  function plannerCoverageHtml(m) {
    return m.paperRows.map((r) => `<div class="coverage-paper">
      <span class="paper-name">${r.p.year} · S${r.p.set}</span>
      <div class="coverage-bar"><i style="width:${r.coverage}%"></i></div>
      <span class="coverage-value"><b>${fmt(r.known)}</b> / ${fmt(r.total)} m · ${r.coverage}%</span>
    </div>`).join("") +
      `<p class="small" style="margin:12px 0 0">Outside ticks by year: ${m.outsideByYear.map((y) => `${y.year} — ${y.q} q / ${fmt(y.marks)} m`).join(" · ")}. Paper totals are ${state.includeGA ? "200" : "170"} marks.</p>`;
  }

  function renderPlanner() {
    const m = plannerMetrics();
    const groups = SUBJECTS.filter((s) => s.id !== "ga" || state.includeGA).map((s) => {
      const topics = s.groups.reduce((a, g) => a.concat(g.topics), []);
      const asked = topics.filter((t) => topicStats(t.id).q > 0);
      const known = topics.filter((t) => state.known.has(t.id));
      const marks = sum(topics.map((t) => topicStats(t.id).m));
      const open = s.id === "em" || known.length > 0;
      const rows = topics.map((t) => {
        const ts = topicStats(t.id);
        const isKnown = state.known.has(t.id);
        return `<label class="planner-topic ${isKnown ? "known" : ""}" data-planner-row data-search="${esc((t.name + " " + t.groupName + " " + t.syllabus).toLowerCase())}">
          <span class="tick"><input type="checkbox" data-known-topic="${t.id}" ${isKnown ? "checked" : ""} aria-label="Mark ${esc(t.name)} as known"></span>
          <span><span class="pt-name">${esc(t.name)}</span><span class="pt-group">${esc(t.groupName)}</span></span>
          <span class="pt-marks">${ts.q ? `<b>${fmt(ts.m)}</b> m · ${ts.q} q` : '<span class="faint">not asked</span>'}</span>
          ${yearBars(ts, SUBJECT_COLOR[s.id])}
        </label>`;
      }).join("");
      return `<details class="planner-group" data-planner-group="${s.id}" ${open ? "open" : ""}>
        <summary>
          <span class="dot" style="--c:${SUBJECT_COLOR[s.id]}"></span>
          <span class="pg-name">${esc(s.name)}</span>
          <span class="pg-marks" data-pg-marks="${s.id}">${known.length} / ${asked.length} known · ${fmt(marks)} marks</span>
          <span class="pg-chev">▶</span>
        </summary>
        <div class="pg-body">${rows}</div>
      </details>`;
    }).join("");

    return `<div class="page">
      <div class="page-top">
        <div>
          <p class="eyebrow">Coverage</p>
          <h1>Tick what you know.<br>See what remains.</h1>
          <p class="lede">This is a calculator, not a study plan. Tick topics you already know and the dashboard recomputes the unmarked questions and marks, paper by paper. Nothing here recommends what to learn.</p>
        </div>
        <div class="actions">
          <label class="check-inline"><input type="checkbox" id="planner-include-ga" ${state.includeGA ? "checked" : ""}> Include General Aptitude</label>
          <button type="button" class="btn danger sm" data-clear-known ${state.known.size ? "" : "disabled"}>Clear all ticks</button>
        </div>
      </div>

      <div class="planner-summary" id="planner-summary">${plannerSummaryHtml(m)}</div>

      <div class="grid grid-12">
        <div class="card span-6">
          <div class="row spread" style="margin-bottom:5px"><h3 style="margin:0">Paper-by-paper coverage</h3><span class="small faint">ticks ÷ marks</span></div>
          <p class="small" style="margin-bottom:12px">Marks carried by ticked topics, divided by the paper total.</p>
          <div id="planner-coverage">${plannerCoverageHtml(m)}</div>
        </div>
        <div class="card span-6">
          <h3>What the numbers mean</h3>
          <div class="insight"><span class="insight-icon">✓</span><p><b>Known topics</b> counts ticks that are also asked at least once. Ticking an unasked topic changes the total but not the asked denominator.</p></div>
          <div class="insight"><span class="insight-icon">m</span><p><b>Marks inside ticks</b> sums the official marks of every question whose primary topic is ticked. It is not an estimate.</p></div>
          <div class="insight"><span class="insight-icon">6</span><p><b>Paper coverage</b> uses each paper's full marks: 170 CS, plus 30 GA if included. The mean treats all six papers equally.</p></div>
          <div class="insight"><span class="insight-icon">↺</span><p>Ticks persist in this browser's local storage. Clear them at any time; the underlying question data is unchanged.</p></div>
        </div>
      </div>

      <div class="section-head">
        <div><h2>Topic ticks</h2><p class="section-sub">Expand an area, or filter by name. The same ticks appear in the syllabus map.</p></div>
        <div class="actions"><span class="small" id="planner-visible"></span></div>
      </div>
      <div class="card">
        <div class="planner-toolbar">
          <div class="field search-field" style="flex:1 1 300px">
            <label for="planner-search">Filter topics</label>
            <div class="search-wrap"><input class="input" id="planner-search" type="search" placeholder="Topic, group or syllabus phrase…" autocomplete="off"></div>
          </div>
          <span class="small faint">${m.topicsInScope.length} topics in scope · ${state.known.size} total ticks</span>
        </div>
        <div class="planner-list" id="planner-list">${groups}</div>
      </div>
    </div>`;
  }

  function refreshPlannerUI() {
    if (state.tab !== "planner") return;
    const m = plannerMetrics();
    const summary = document.getElementById("planner-summary");
    if (summary) summary.innerHTML = plannerSummaryHtml(m);
    const coverage = document.getElementById("planner-coverage");
    if (coverage) coverage.innerHTML = plannerCoverageHtml(m);
    SUBJECTS.filter((s) => s.id !== "ga" || state.includeGA).forEach((s) => {
      const topics = s.groups.reduce((a, g) => a.concat(g.topics), []);
      const asked = topics.filter((t) => topicStats(t.id).q > 0);
      const known = topics.filter((t) => state.known.has(t.id));
      const marks = sum(topics.map((t) => topicStats(t.id).m));
      const el = document.querySelector(`[data-pg-marks="${s.id}"]`);
      if (el) el.textContent = `${known.length} / ${asked.length} known · ${fmt(marks)} marks`;
    });
    const clear = document.querySelector("[data-clear-known]");
    if (clear) clear.disabled = state.known.size === 0;
  }

  function applyPlannerSearch() {
    const input = document.getElementById("planner-search");
    if (!input) return;
    const query = input.value.trim().toLowerCase();
    let visible = 0;
    document.querySelectorAll("[data-planner-row]").forEach((row) => {
      const hit = !query || row.dataset.search.includes(query);
      row.classList.toggle("hidden", !hit);
      if (hit) visible += 1;
    });
    document.querySelectorAll("[data-planner-group]").forEach((group) => {
      const has = Array.from(group.querySelectorAll("[data-planner-row]")).some((r) => !r.classList.contains("hidden"));
      group.classList.toggle("hidden", Boolean(query) && !has);
      if (query && has) group.open = true;
    });
    const label = document.getElementById("planner-visible");
    if (label) label.textContent = `${visible} topic${visible === 1 ? "" : "s"} shown`;
  }

  function updateSyllabusKnown() {
    const el = document.getElementById("syllabus-known-kpi");
    if (!el) return;
    const sub = SUBJECT_BY_ID.get(state.syllabusSubject);
    if (!sub) return;
    const asked = askedTopics(sub.id);
    const known = asked.filter((t) => state.known.has(t.id)).length;
    el.textContent = `${known} of ${asked.length} asked topics marked known`;
  }

  /* ---------------- question modal ---------------- */

  const BANK_DEFAULT = { q: "", subject: "all", topic: "all", year: "all", paper: "all", marks: "all", type: "all", sort: "paper", limit: 60 };
  const modalState = { ids: [], index: -1, revealed: false };

  function currentModalQuestion() {
    const id = modalState.ids[modalState.index];
    return id ? Q.find((q) => q.id === id) || null : null;
  }

  function openQuestion(id, contextIds) {
    const q = Q.find((x) => x.id === id);
    if (!q) return;
    let ids = Array.isArray(contextIds) && contextIds.length
      ? contextIds.filter((cid) => Q.some((x) => x.id === cid))
      : Q.filter((x) => x.topicId === q.topicId).map((x) => x.id);
    if (!ids.length) ids = [id];
    if (!ids.includes(id)) ids.unshift(id);
    modalState.ids = ids;
    modalState.index = ids.indexOf(id);
    modalState.revealed = false;
    lastFocus = document.activeElement;
    renderModal();
  }

  function closeModal() {
    if (!modalRoot.classList.contains("open")) return;
    modalRoot.classList.remove("open");
    modalRoot.setAttribute("aria-hidden", "true");
    modalRoot.innerHTML = "";
    document.body.classList.remove("modal-open");
    modalState.ids = [];
    modalState.index = -1;
    modalState.revealed = false;
    if (lastFocus && typeof lastFocus.focus === "function") {
      try { lastFocus.focus(); } catch (e) { /* element may be gone */ }
    }
    lastFocus = null;
  }

  function stepQuestion(delta) {
    if (!modalState.ids.length) return;
    const next = modalState.index + delta;
    if (next < 0 || next >= modalState.ids.length) return;
    modalState.index = next;
    modalState.revealed = false;
    renderModal();
  }

  function optionsHtml(q) {
    if (!q.options || !q.options.length) return "";
    return `<div class="q-options">${q.options.map((o) => {
      const code = /[{};=<>]|^\s*(def|class|int|float|return|for|while|if)\b/.test(o.text || "") ? " code" : "";
      return `<div class="q-option${code}" data-opt-label="${esc(o.label)}"><span class="opt-label">${esc(o.label)}</span><span class="opt-text">${esc(o.text)}</span></div>`;
    }).join("")}</div>`;
  }

  function answerBoxHtml(q) {
    const hasOptions = !!(q.options && q.options.length);
    const big = q.answerLetters && q.answerLetters.length ? q.answerLetters.join(" · ") : String(q.answerText || q.answer || "");
    const body = hasOptions ? (q.answerText || "") : `Official numerical answer: ${q.answer}`;
    return `<div class="answer-box" data-answer-box>
      <div class="ans-letters">${esc(big)}</div>
      ${body ? `<div class="ans-text">${esc(body)}</div>` : ""}
      <div class="ans-native">Official key <code>${esc(q.answer)}</code> · ${esc(q.type)} · ${q.marks} mark${q.marks > 1 ? "s" : ""}</div>
    </div>`;
  }

  function renderModal() {
    const q = currentModalQuestion();
    if (!q) { closeModal(); return; }
    const total = modalState.ids.length;
    const pos = modalState.index + 1;
    const topic = TOPIC_MAP.get(q.topicId);
    const pdfHref = `${q.pdf}#page=${q.pdfPage}`;
    const frags = q.fragments && q.fragments.length ? q.fragments : [];
    const sourceImgs = frags.map((f) => `<a class="source-link" href="${esc(f.image)}" target="_blank" rel="noopener" title="Open full-size crop in a new tab">
      <img class="source-img" src="${esc(f.image)}" alt="${esc(q.id)} source page ${Number(f.page) + 1}" loading="lazy">
    </a>`).join("");
    const sourcePages = uniq(frags.map((f) => Number(f.page) + 1)).join(", ");

    modalRoot.innerHTML = `<div class="modal-backdrop" data-close-modal></div>
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div class="modal-head">
          <span class="q-id-lg" id="modal-title">${esc(q.id)}</span>
          <span class="chip">${q.marks} mark${q.marks > 1 ? "s" : ""}</span>
          ${typeChip(q.type)}
          ${subjectChip(q.subjectId)}
          <span class="chip subtle">${esc(q.paperLabel || q.paper)}</span>
          <span class="spacer"></span>
          <a class="btn ghost sm" href="${esc(pdfHref)}" target="_blank" rel="noopener">PDF page ${q.pdfPage} ↗</a>
          <button type="button" class="modal-close" data-close-modal aria-label="Close question">×</button>
        </div>
        <div class="modal-body">
          <div class="q-source">
            <div class="source-head"><span>Source page${sourcePages ? " " + esc(sourcePages) : ""}</span><a href="${esc(pdfHref)}" target="_blank" rel="noopener">Open original PDF ↗</a></div>
            <div class="source-stack">${sourceImgs || '<div class="empty"><p>No page crop for this question.</p></div>'}</div>
            <p class="source-note">The crop above is authoritative for figures, tables, code layout and math. Click it to open the full-size image in a new tab. Searchable text is repeated on the right for convenience.</p>
          </div>
          <div class="q-detail">
            <div class="q-meta-top">
              ${topic ? `<span class="chip subject" style="--c:${topic.color}"><span class="dot"></span>${esc(topic.subjectShort)}</span>` : ""}
              ${topic ? `<span class="chip subtle">${esc(topic.groupName)}</span>` : ""}
              <span class="chip subtle">Q.${q.number}</span>
            </div>
            <p class="q-full-stem"><span class="q-num">Q.${q.number}</span>${esc(q.stem || "This question is presented as an image. Read the source page crop on the left.")}</p>
            ${optionsHtml(q)}
            <div class="answer-zone">
              <div class="answer-head">
                <span class="answer-label">Official answer</span>
                <span class="small faint">Hidden until revealed</span>
              </div>
              <button type="button" class="btn primary answer-reveal" data-reveal-answer aria-expanded="false">Reveal answer</button>
              ${answerBoxHtml(q)}
            </div>
            ${topic ? `<div class="mapping-box">
              <div class="map-title">Syllabus mapping</div>
              <div class="map-path"><b>${esc(topic.subjectName)}</b><span class="sep">›</span><span>${esc(topic.groupName)}</span><span class="sep">›</span><b>${esc(topic.name)}</b></div>
              <div class="map-syllabus">${esc(topic.syllabus)}</div>
            </div>` : ""}
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn sm" data-prev-q ${pos <= 1 ? "disabled" : ""}>← Previous</button>
          <span class="position">${pos} / ${total} · ${esc(q.paperLabel || q.paper)}</span>
          <button type="button" class="btn sm" data-next-q ${pos >= total ? "disabled" : ""}>Next →</button>
          <span class="spacer"></span>
          <span class="kbd-hint">← → navigate · A reveal · Esc close</span>
        </div>
      </div>`;

    modalRoot.classList.add("open");
    modalRoot.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
    const closeBtn = modalRoot.querySelector(".modal-close");
    if (closeBtn) closeBtn.focus({ preventScroll: true });
    const scroller = modalRoot.querySelector(".modal-body");
    if (scroller) scroller.scrollTop = 0;
  }

  function revealAnswer(on) {
    const q = currentModalQuestion();
    if (!q) return;
    modalState.revealed = Boolean(on);
    const box = modalRoot.querySelector("[data-answer-box]");
    if (box) box.classList.toggle("revealed", modalState.revealed);
    const btn = modalRoot.querySelector("[data-reveal-answer]");
    if (btn) {
      btn.textContent = modalState.revealed ? "Hide answer" : "Reveal answer";
      btn.setAttribute("aria-expanded", modalState.revealed ? "true" : "false");
    }
    const letters = q.answerLetters || [];
    modalRoot.querySelectorAll(".q-option").forEach((el) => {
      el.classList.toggle("is-correct", modalState.revealed && letters.includes(el.dataset.optLabel));
    });
  }

  /* ---------------- navigation helpers ---------------- */

  function setBank(patch) {
    state.bank = Object.assign({}, BANK_DEFAULT, patch);
  }

  function openBankTopic(topicId, paperId) {
    const t = TOPIC_MAP.get(topicId);
    if (!t) return;
    setBank({ subject: t.subjectId, topic: topicId, paper: paperId || "all" });
    navigate("bank");
  }

  /* ---------------- delegated interactions ---------------- */

  document.addEventListener("click", (e) => {
    const closest = (sel) => e.target.closest(sel);

    const close = closest("[data-close-modal]");
    if (close) { closeModal(); return; }

    const prev = closest("[data-prev-q]");
    if (prev) { stepQuestion(-1); return; }

    const next = closest("[data-next-q]");
    if (next) { stepQuestion(1); return; }

    const reveal = closest("[data-reveal-answer]");
    if (reveal) { revealAnswer(!modalState.revealed); return; }

    const jump = closest("[data-tab-jump]");
    if (jump) { e.preventDefault(); navigate(jump.dataset.tabJump); return; }

    const openQ = closest("[data-open-q]");
    if (openQ) {
      const id = openQ.dataset.openQ;
      const context = state.tab === "bank" ? filteredBank().map((q) => q.id) : null;
      openQuestion(id, context);
      return;
    }

    const openTopic = closest("[data-open-topic]");
    if (openTopic) { openBankTopic(openTopic.dataset.openTopic); return; }

    const heatTopic = closest("[data-heat-topic]");
    if (heatTopic) {
      openBankTopic(heatTopic.dataset.heatTopic, heatTopic.dataset.heatPaper || "all");
      return;
    }

    const heatSubject = closest("[data-heat-subject]");
    if (heatSubject) {
      setBank({ subject: heatSubject.dataset.heatSubject, year: heatSubject.dataset.heatYear || "all" });
      navigate("bank");
      return;
    }

    const scope = closest("[data-scope-subject]");
    if (scope) { state.heatSubject = scope.dataset.scopeSubject; render(); return; }

    const metric = closest("[data-heat-metric]");
    if (metric) { state.heatMetric = metric.dataset.heatMetric; render(); return; }

    const rail = closest("[data-rail-subject]");
    if (rail) { state.syllabusSubject = rail.dataset.railSubject; render(); return; }

    const subject = closest("[data-open-subject]");
    if (subject) { state.syllabusSubject = subject.dataset.openSubject; navigate("syllabus"); return; }

    const subjectBank = closest("[data-open-subject-bank]");
    if (subjectBank) { setBank({ subject: subjectBank.dataset.openSubjectBank }); navigate("bank"); return; }

    const year = closest("[data-open-year]");
    if (year) { setBank({ year: year.dataset.openYear }); navigate("bank"); return; }

    const clearFilter = closest("[data-clear-filter]");
    if (clearFilter) {
      const key = clearFilter.dataset.clearFilter;
      state.bank[key] = BANK_DEFAULT[key];
      if (key === "subject") state.bank.topic = "all";
      if (key === "topic") state.bank.topic = "all";
      render();
      return;
    }

    const reset = closest("[data-reset-bank]");
    if (reset) { state.bank = Object.assign({}, BANK_DEFAULT); render(); return; }

    const more = closest("[data-load-more]");
    if (more) { state.bank.limit += 60; updateBankResults(); return; }

    const clearKnown = closest("[data-clear-known]");
    if (clearKnown && !clearKnown.disabled) {
      state.known.clear();
      saveKnown();
      render();
      return;
    }
  });

  document.addEventListener("input", (e) => {
    if (e.target.id === "bank-search") {
      state.bank.q = e.target.value;
      updateBankResults();
    } else if (e.target.id === "planner-search") {
      applyPlannerSearch();
    }
  });

  document.addEventListener("change", (e) => {
    const t = e.target;

    if (t.matches("[data-known-topic]")) {
      const id = t.dataset.knownTopic;
      if (t.checked) state.known.add(id); else state.known.delete(id);
      saveKnown();
      const syllabusRow = t.closest("[data-topic-row]");
      if (syllabusRow) syllabusRow.classList.toggle("is-known", t.checked);
      const plannerRow = t.closest(".planner-topic");
      if (plannerRow) plannerRow.classList.toggle("known", t.checked);
      updateSyllabusKnown();
      if (state.tab === "planner") refreshPlannerUI();
      return;
    }

    if (t.matches("[data-bank-filter]")) {
      const key = t.dataset.bankFilter;
      state.bank[key] = t.value;
      if (key === "subject") {
        if (state.bank.topic !== "all") {
          const current = TOPIC_MAP.get(state.bank.topic);
          if (!current || (t.value !== "all" && current.subjectId !== t.value)) state.bank.topic = "all";
        }
        render();
      } else {
        updateBankResults();
      }
      return;
    }

    if (t.id === "show-zero") { state.showZeroTopics = t.checked; render(); return; }
    if (t.id === "planner-include-ga") { state.includeGA = t.checked; render(); return; }
    if (t.id === "heat-subject") { state.heatSubject = t.value; render(); return; }
    if (t.id === "heat-sort") { state.heatSort = t.value; render(); return; }
  });

  document.addEventListener("keydown", (e) => {
    if (!modalRoot.classList.contains("open")) return;
    if (e.key === "Escape") { e.preventDefault(); closeModal(); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); stepQuestion(-1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); stepQuestion(1); }
    else if (e.key === "a" || e.key === "A") { e.preventDefault(); revealAnswer(!modalState.revealed); }
  });

  /* ---------------- boot ---------------- */

  applyTheme(state.theme);
  render();

})();
