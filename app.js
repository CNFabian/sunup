"use strict";
const TOPICS = {
  mind: ["Mind and behavior", "--t-mind"], money: ["Money", "--t-money"], science: ["Science", "--t-science"],
  history: ["History", "--t-history"], health: ["Health and food", "--t-health"], think: ["Thinking well", "--t-think"],
  tech: ["Technology and AI", "--t-tech"], work: ["Work and productivity", "--t-work"], culture: ["Arts and letters", "--t-culture"],
};
const KEY = "sunup.v1";
const BOX_DAYS = [1, 3, 7, 14, 30];
const $ = (s) => document.querySelector(s);
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") n.className = v; else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) n.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null) n.append(c.nodeType ? c : document.createTextNode(c));
  return n;
};
const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (s, n) => { const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() + n); return ymd(d); };

let LESSONS = [], S, tab = "today", ctx = null;

const fresh = () => ({ start: ymd(), perDay: 3, done: {}, sets: {}, review: {}, met: {}, count: {}, log: [] });
const load = () => { try { return Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY))); } catch { return fresh(); } };
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
const byId = (id) => LESSONS.find((l) => l.id === id);

function todaySet() {
  const t = ymd();
  if (S.sets[t] && S.sets[t].length === S.perDay) return S.sets[t].map(byId).filter(Boolean);
  const prev = new Set(Object.values(S.sets).flat());
  const order = LESSONS.slice().sort((a, b) => a.order - b.order);
  const ids = order.filter((l) => !S.done[l.id] && !prev.has(l.id)).map((l) => l.id);
  for (const l of order) if (ids.length < S.perDay && !ids.includes(l.id)) ids.push(l.id);
  S.sets[t] = ids.slice(0, S.perDay);
  save();
  return S.sets[t].map(byId);
}

function streak() {
  let d = ymd(), n = 0;
  if (!S.met[d]) d = addDays(d, -1);
  while (S.met[d]) { n++; d = addDays(d, -1); }
  return n;
}
const dueQs = () => Object.entries(S.review).filter(([, r]) => r.due <= ymd()).map(([k]) => k);
const lessonQ = (key) => { const [id, i] = key.split("#"); const l = byId(id); return l && { l, q: l.quiz[+i], key }; };

function finishLesson(l, right) {
  const t = ymd();
  const first = !S.done[l.id] || S.done[l.id].date !== t;
  S.done[l.id] = { date: t, right, total: l.quiz.length };
  S.log.push({ date: t, id: l.id, right, total: l.quiz.length });
  if (first) S.count[t] = (S.count[t] || 0) + 1;
  if ((S.count[t] || 0) >= S.perDay) S.met[t] = true;
  save();
}
function grade(key, ok) {
  const r = S.review[key];
  if (!ok) S.review[key] = { box: 0, due: addDays(ymd(), 1) };
  else if (r) {
    if (r.box + 1 >= BOX_DAYS.length) delete S.review[key];
    else S.review[key] = { box: r.box + 1, due: addDays(ymd(), BOX_DAYS[r.box + 1]) };
  }
  save();
}

function icon(name) {
  const p = {
    today: "M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4M8 12a4 4 0 1 0 8 0 4 4 0 0 0-8 0",
    review: "M4 4v6h6M20 20v-6h-6M20 10A8 8 0 0 0 6 6.3L4 10M4 14a8 8 0 0 0 14 3.7l2-3.7",
    library: "M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2zM4 19V5M8 7h6",
    me: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0",
  }[name];
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path"); path.setAttribute("d", p); s.append(path);
  return s;
}

function chrome() {
  const n = streak();
  $("#top").replaceChildren(el("div", { class: "brand" }, "Sunup"), el("div", { class: "pill" }, el("span", {}, el("b", {}, String(n)), n === 1 ? " day streak" : " day streak")));
  const due = dueQs().length;
  $("#tabs").replaceChildren(...[["today", "Today"], ["review", "Review"], ["library", "Library"], ["me", "Progress"]].map(([k, label]) =>
    el("button", { class: tab === k && (!ctx || ctx.mode === "rev") ? "on" : "", onclick: () => { tab = k; ctx = null; render(); }, "aria-label": label }, icon(k), label, k === "review" && due ? el("span", { class: "badge" }, String(due)) : null)));
}

function chipFor(l) { const [name, v] = TOPICS[l.topic]; return el("span", { class: "chip", style: `--c:var(${v})` }, name); }
function srcLine(l) {
  const s = l.source;
  return el("div", { class: "src" }, "Source: ", s.title, " (", s.publisher, "). License: ", s.licenseUrl ? el("a", { href: s.licenseUrl, target: "_blank", rel: "noopener" }, s.license) : s.license, ". ", el("a", { href: s.url, target: "_blank", rel: "noopener" }, s.url), s.note ? el("div", {}, s.note) : null);
}
function videoLine(l) {
  const v = l.video;
  return v ? el("div", { class: "video" }, "Watch next: ", el("a", { href: v.url, target: "_blank", rel: "noopener" }, v.title), `, ${v.channel}, ${v.minutes} min. Opens YouTube.`) : null;
}
const mins = (l) => Math.max(1, Math.round(l.body.join(" ").split(/\s+/).length / 200));

function lessonCard(l) {
  const d = S.done[l.id];
  return el("button", { class: "card lesson-card", onclick: () => { ctx = { mode: "read", l }; render(); } },
    el("div", { class: "row" }, el("div", { class: "grow" }, chipFor(l), el("h3", {}, l.title), el("div", { class: "meta" }, `${l.subject ? l.subject + ", " : ""}${mins(l)} min read, ${l.quiz.length} questions`, d ? `, last score ${d.right}/${d.total}` : "")),
      el("div", { class: "done-mark" + (d && d.date === ymd() ? " on" : "") }, "✓")));
}

function viewToday() {
  const set = todaySet(), n = S.count[ymd()] || 0, goal = S.perDay, due = dueQs().length;
  const h = new Date().getHours();
  const v = [el("h1", {}, h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"),
    el("div", { class: "card row" }, el("div", { class: "ring", style: `--p:${Math.min(100, (n / goal) * 100)}` }, el("i", {}, `${Math.min(n, goal)}/${goal}`)),
      el("div", { class: "grow" }, el("b", {}, S.met[ymd()] ? "Goal met for today" : "Today's goal"), el("div", { class: "sub" }, S.met[ymd()] ? "Your streak is safe. Read more any time in the Library." : `Finish ${goal - n} more ${goal - n === 1 ? "lesson" : "lessons"} to keep your streak.`)))];
  if (due) v.push(el("button", { class: "btn ghost", onclick: () => { tab = "review"; render(); } }, `${due} ${due === 1 ? "question" : "questions"} due for review`));
  v.push(...set.map(lessonCard));
  return v;
}

function viewReader() {
  const l = ctx.l;
  return el("div", { class: "reader" }, el("button", { class: "back", onclick: () => { ctx = null; render(); } }, "‹ Back"), chipFor(l), el("h1", {}, l.title),
    ...l.body.map((p) => el("p", {}, p)), el("div", { class: "takeaway" }, l.takeaway), videoLine(l), srcLine(l),
    el("button", { class: "btn", onclick: () => { ctx = { mode: "quiz", l, qs: l.quiz.map((q, i) => ({ q, key: `${l.id}#${i}` })), i: 0, right: 0, picked: null }; render(); } }, "Quick check"));
}

function quizBody(cur, onNext, lastLabel) {
  const { q, key } = cur;
  const fb = ctx.picked != null;
  return [el("h2", {}, q.q), ...q.options.map((o, i) => el("button", { class: "opt" + (fb ? (i === q.answer ? " right" : i === ctx.picked ? " wrong" : "") : ""), disabled: fb,
    onclick: () => { ctx.picked = i; const ok = i === q.answer; if (ok) ctx.right++; grade(key, ok); render(); } }, o)),
    fb ? el("div", {}, el("p", { class: "why" }, (ctx.picked === q.answer ? "Correct. " : "Not quite. ") + q.why), el("button", { class: "btn", onclick: onNext }, lastLabel)) : null];
}

function viewQuiz() {
  const { l, qs, i } = ctx, last = i === qs.length - 1;
  return el("div", {}, el("div", { class: "sub" }, `${l.title}, question ${i + 1} of ${qs.length}`), el("div", { class: "progress" }, el("i", { style: `width:${(i / qs.length) * 100}%` })),
    ...quizBody(qs[i], () => {
      if (!last) { ctx.i++; ctx.picked = null; render(); return; }
      finishLesson(l, ctx.right); ctx = { mode: "result", l, right: ctx.right, total: qs.length }; render();
    }, last ? "Finish" : "Next"));
}

function viewResult() {
  const { l, right, total } = ctx, next = todaySet().find((x) => !(S.done[x.id] && S.done[x.id].date === ymd()));
  return el("div", { class: "center" }, el("div", { class: "card" }, el("div", { class: "sub" }, l.title), el("div", { class: "big" }, `${right}/${total}`),
    el("p", { class: "sub" }, right === total ? "All correct." : "Missed ones come back in Review tomorrow.")),
    next ? el("button", { class: "btn", onclick: () => { ctx = { mode: "read", l: next }; render(); } }, "Next lesson: " + next.title) : el("p", { class: "sub" }, S.met[ymd()] ? "That's today's set. See you tomorrow." : ""),
    el("button", { class: "btn ghost", onclick: () => { ctx = null; tab = "today"; render(); } }, "Back to Today"));
}

function viewReview() {
  const due = dueQs().map(lessonQ).filter(Boolean);
  if (!due.length) {
    const n = Object.keys(S.review).length;
    return [el("h1", {}, "Review"), el("div", { class: "empty" }, n ? `Nothing due today. ${n} ${n === 1 ? "question is" : "questions are"} waiting on a later day.` : "Missed quiz questions land here and come back on a spacing of 1, 3, 7, 14 and 30 days.")];
  }
  if (!ctx || ctx.mode !== "rev") ctx = { mode: "rev", qs: due, i: 0, right: 0, picked: null };
  return viewRev();
}
function viewRev() {
  const { qs, i } = ctx, cur = qs[i], last = i === qs.length - 1;
  return el("div", {}, el("h1", {}, "Review"), el("div", { class: "progress" }, el("i", { style: `width:${(i / qs.length) * 100}%` })),
    chipFor(cur.l), ...quizBody(cur, () => { if (last) { ctx = null; } else { ctx.i++; ctx.picked = null; } render(); }, last ? "Done" : "Next"),
    el("div", { class: "src" }, "From ", el("i", {}, cur.l.title), ", source: ", cur.l.source.publisher, ", ", cur.l.source.license));
}

let filter = "all";
function viewLibrary() {
  const list = LESSONS.slice().sort((a, b) => a.order - b.order).filter((l) => filter === "all" || l.topic === filter);
  return [el("h1", {}, "Library"), el("p", { class: "sub" }, `${LESSONS.length} lessons, all from open sources`),
    el("div", { class: "filters" }, ...[["all", "All"], ...Object.entries(TOPICS).map(([k, v]) => [k, v[0]])].map(([k, name]) => el("button", { class: "f" + (filter === k ? " on" : ""), onclick: () => { filter = k; render(); } }, name))),
    ...list.map(lessonCard)];
}

function viewMe() {
  const done = Object.keys(S.done).length, tot = S.log.reduce((a, x) => a + x.total, 0), ok = S.log.reduce((a, x) => a + x.right, 0);
  const days = [];
  for (let k = 6; k >= 0; k--) { const d = addDays(ymd(), -k), c = S.count[d] || 0; days.push(el("div", {}, el("i", { class: c >= S.perDay ? "on" : c ? "part" : "" }), ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"][new Date(d + "T12:00:00").getDay()])); }
  const goalSel = el("select", { onchange: (e) => { S.perDay = +e.target.value; delete S.sets[ymd()]; save(); render(); } }, ...[3, 4, 5].map((n) => el("option", { value: n, selected: n === S.perDay }, `${n} lessons`)));
  return [el("h1", {}, "Progress"),
    el("div", { class: "stats" }, el("div", { class: "stat" }, el("b", {}, String(streak())), el("span", {}, "day streak")), el("div", { class: "stat" }, el("b", {}, String(done)), el("span", {}, "lessons done")), el("div", { class: "stat" }, el("b", {}, tot ? Math.round((ok / tot) * 100) + "%" : "0%"), el("span", {}, "quiz accuracy"))),
    el("div", { class: "card" }, el("b", {}, "Last 7 days"), el("div", { class: "week" }, ...days)),
    el("div", { class: "card set" }, el("label", {}, "Daily goal", goalSel)),
    el("button", { class: "btn ghost", onclick: exportLog }, "Download progress log"),
    el("p", { class: "sub" }, "Everything is stored on this device only. Sources and licenses are listed on every lesson."),
    el("button", { class: "back", onclick: () => { if (confirm("Erase all progress on this device?")) { localStorage.removeItem(KEY); S = load(); render(); } } }, "Erase progress")];
}
function exportLog() {
  const a = el("a", { href: URL.createObjectURL(new Blob([JSON.stringify(S, null, 2)], { type: "application/json" })), download: `sunup-progress-${ymd()}.json` });
  document.body.append(a); a.click(); a.remove();
}

function render() {
  chrome();
  let v;
  if (ctx && ctx.mode === "read") v = viewReader();
  else if (ctx && ctx.mode === "quiz") v = viewQuiz();
  else if (ctx && ctx.mode === "result") v = viewResult();
  else if (tab === "review") v = viewReview();
  else v = { today: viewToday, library: viewLibrary, me: viewMe }[tab]();
  $("#view").replaceChildren(...[v].flat());
  window.scrollTo(0, 0);
  const on = document.querySelector(".f.on");
  if (on) on.parentElement.scrollLeft = Math.max(0, on.offsetLeft - 20);
}

(async () => {
  S = load();
  LESSONS = await (await fetch("lessons.json")).json();
  render();
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
