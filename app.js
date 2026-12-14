"use strict";
const TOPICS = {
  mind: ["Mind and behavior", "--t-mind"], money: ["Money", "--t-money"], science: ["Science", "--t-science"],
  history: ["History", "--t-history"], health: ["Health and food", "--t-health"], think: ["Thinking well", "--t-think"],
  tech: ["Technology and AI", "--t-tech"], work: ["Work and productivity", "--t-work"], culture: ["Arts and letters", "--t-culture"],
  food: ["Food and drink", "--t-food"], play: ["Games and sport", "--t-play"], pop: ["Pop culture", "--t-pop"], world: ["World and politics", "--t-world"],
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

const fresh = () => ({ start: ymd(), perDay: 3, done: {}, sets: {}, review: {}, met: {}, count: {}, log: [], ratings: {}, questions: [] });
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
    listen: "M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13",
    close: "M6 6l12 12M18 6 6 18",
    back: "M15 5l-7 7 7 7",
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
    el("button", { class: tab === k && (!ctx || ctx.mode === "rev") ? "on" : "", onclick: () => { tab = k; ctx = null; showRatings = false; render(); }, "aria-label": label }, icon(k), label, k === "review" && due ? el("span", { class: "badge" }, String(due)) : null)));
}

function chipFor(l) { const [name, v] = TOPICS[l.topic]; return el("span", { class: "chip", style: `--c:var(${v})` }, name); }
function srcLine(l) {
  const s = l.source;
  return el("div", { class: "src" }, "Source: ", s.title, " (", s.publisher, "). License: ", s.licenseUrl ? el("a", { href: s.licenseUrl, target: "_blank", rel: "noopener" }, s.license) : s.license, ". ", el("a", { href: s.url, target: "_blank", rel: "noopener" }, s.url), s.note ? el("div", {}, s.note) : null,
    l.image ? el("div", {}, "Image: ", l.image.credit, ", ", l.image.licenseUrl ? el("a", { href: l.image.licenseUrl, target: "_blank", rel: "noopener" }, l.image.license) : l.image.license, ". ", el("a", { href: l.image.page, target: "_blank", rel: "noopener" }, "File page on Wikimedia Commons")) : null);
}
function videoLine(l) {
  const v = l.video;
  return v ? el("div", { class: "video" }, "Watch next: ", el("a", { href: v.url, target: "_blank", rel: "noopener" }, v.title), `, ${v.channel}, ${v.minutes} min. Opens YouTube.`) : null;
}
const mins = (l) => Math.max(1, Math.round(l.body.join(" ").split(/\s+/).length / 200 + l.quiz.length * 0.3));

function lessonCard(l) {
  const d = S.done[l.id];
  return el("button", { class: "card lesson-card", onclick: () => openLesson(l) },
    el("div", { class: "row" }, l.image ? el("img", { class: "thumb", src: l.image.file, alt: "", loading: "lazy" }) : null, el("div", { class: "grow" }, chipFor(l), el("h3", {}, l.title), el("div", { class: "meta" }, `${l.subject ? l.subject + ", " : ""}${l.cards.length} cards, ${l.quiz.length} questions, about ${mins(l)} min`, d ? `, last score ${d.right}/${d.total}` : "")),
      el("div", { class: "done-mark" + (d && d.date === ymd() ? " on" : "") }, "✓")));
}

function viewToday() {
  const set = todaySet(), n = S.count[ymd()] || 0, goal = S.perDay, due = dueQs().length;
  const h = new Date().getHours();
  const v = [el("h1", {}, h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"),
    el("div", { class: "card row" }, el("div", { class: "ring", style: `--p:${Math.min(100, (n / goal) * 100)}` }, el("i", {}, `${Math.min(n, goal)}/${goal}`)),
      el("div", { class: "grow" }, el("b", {}, S.met[ymd()] ? "Goal met for today" : "Today's goal"), el("div", { class: "sub" }, S.met[ymd()] ? "Your streak is safe. Learn more any time in the Library." : `${goal} lessons, about ${Math.round((goal * 5) / 3)} minutes. ${goal - n} to go to keep your streak.`)))];
  const next = set.find((x) => !(S.done[x.id] && S.done[x.id].date === ymd()));
  if (next) v.push(el("button", { class: "btn", onclick: () => openLesson(next) }, n ? "Continue: next lesson" : "Start today's first lesson"));
  if (due) v.push(el("button", { class: "btn ghost", onclick: () => { tab = "review"; render(); } }, `${due} ${due === 1 ? "question" : "questions"} due for review`));
  v.push(...set.map(lessonCard));
  return v;
}

const stepsFor = (l) => {
  const f = l.inflow, st = [{ t: "hook" }];
  l.cards.forEach((text, n) => { st.push({ t: "idea", text, n }); if (n === f.after) st.push({ t: "q", qi: f.q }); });
  st.push({ t: "take" });
  l.quiz.forEach((_, qi) => { if (qi !== f.q) st.push({ t: "q", qi }); });
  return st;
};
function openLesson(l) { listenOn = false; ctx = { mode: "cards", l, steps: stepsFor(l), i: 0, right: 0, picked: null, picks: {}, dir: 1 }; render(); }
const leave = () => { ctx = null; tab = "today"; render(); };

function go(d) {
  const { steps, l } = ctx;
  if (d > 0 && steps[ctx.i].t === "q" && ctx.picks[ctx.i] == null) return;
  const n = ctx.i + d;
  if (n < 0) return;
  if (n >= steps.length) { finishLesson(l, ctx.right); ctx = { mode: "rate", l, right: ctx.right, total: l.quiz.length }; render(); return; }
  ctx.asking = false; ctx.asked = null; ctx.i = n; ctx.dir = d; ctx.picked = ctx.picks[n] ?? null; render();
}

const TTS = "speechSynthesis" in window;
let listenOn = false, speakTok = 0, tx = 0, ty = 0;
function stepText() {
  const { l, steps, i } = ctx, s = steps[i];
  if (s.t === "hook") return l.title + ".";
  if (s.t === "idea") return s.text;
  if (s.t === "take") return "Remember this. " + l.takeaway;
  const q = l.quiz[s.qi];
  if (ctx.picked != null) return (ctx.picked === q.answer ? "Correct. " : "Not quite. ") + q.why;
  return q.q + " " + q.options.map((o, k) => "ABCD"[k] + ". " + o).join(" ");
}
function speak() {
  const tok = ++speakTok, i = ctx.i, u = new SpeechSynthesisUtterance(stepText());
  u.lang = "en-US";
  u.onend = () => { if (tok === speakTok && ctx && ctx.mode === "cards" && listenOn && ctx.i === i && ctx.steps[i].t !== "q") go(1); };
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}
const toggleListen = () => { listenOn = !listenOn; render(); };

function quizBody(cur, onNext, lastLabel) {
  const { q, key } = cur;
  const fb = ctx.picked != null;
  return [el("h2", {}, q.q), ...q.options.map((o, i) => el("button", { class: "opt" + (fb ? (i === q.answer ? " right" : i === ctx.picked ? " wrong" : "") : ""), disabled: fb,
    onclick: () => { ctx.picked = i; if (ctx.picks) ctx.picks[ctx.i] = i; const ok = i === q.answer; if (ok) ctx.right++; grade(key, ok); render(); } }, o)),
    fb ? el("div", {}, el("p", { class: "why" }, (ctx.picked === q.answer ? "Correct. " : "Not quite. ") + q.why), onNext ? el("button", { class: "btn", onclick: onNext }, lastLabel) : null) : null];
}

function goalRing() {
  const n = S.count[ymd()] || 0;
  return el("div", { class: "ring", style: `--p:${Math.min(100, (n / S.perDay) * 100)}` }, el("i", {}, `${Math.min(n, S.perDay)}/${S.perDay}`));
}

function viewCards() {
  const { l, steps, i } = ctx, s = steps[i], last = i === steps.length - 1, [name, cv] = TOPICS[l.topic];
  const nq = steps.filter((x) => x.t === "q").length, n = S.count[ymd()] || 0, st = streak();
  const pic = (big) => l.image ? el("div", { class: "pic" + (big ? " big" : "") + (l.image.fit === "contain" ? " contain" : "") }, el("img", { src: l.image.file, alt: l.image.alt, style: `object-position:50% ${[35, 60, 20][i % 3]}%` })) : el("div", { class: "pic none" + (big ? " big" : "") });
  let body;
  if (s.t === "hook") body = [pic(true), chipFor(l), el("h1", {}, l.title), el("p", { class: "sub" }, `${l.cards.length} ideas, ${nq} questions, about ${mins(l)} min`)];
  else if (s.t === "idea") body = [pic(false), el("div", { class: "lab" }, `Idea ${s.n + 1} of ${l.cards.length}`), el("p", { class: "idea" }, s.text)];
  else if (s.t === "q") body = [el("div", { class: "lab" }, `Question ${steps.slice(0, i + 1).filter((x) => x.t === "q").length} of ${nq}`), ...quizBody({ q: l.quiz[s.qi], key: `${l.id}#${s.qi}` })];
  else body = [pic(false), el("div", { class: "lab" }, "Remember this"), el("div", { class: "takeaway take" }, l.takeaway), videoLine(l), srcLine(l)];
  const answered = s.t !== "q" || ctx.picks[i] != null;
  return el("div", { class: "cv", style: `--c:var(${cv})` },
    el("div", { class: "cv-top" },
      el("button", { class: "ico", "aria-label": "Close lesson", onclick: leave }, icon("close")),
      el("div", { class: "segs", role: "progressbar", "aria-label": "Lesson progress", "aria-valuemin": "1", "aria-valuemax": String(steps.length), "aria-valuenow": String(i + 1) }, ...steps.map((_, k) => el("i", { class: k < i ? "done" : k === i ? "cur" : "" }))),
      TTS ? el("button", { class: "ico listen" + (listenOn ? " on" : ""), "aria-pressed": String(listenOn), "aria-label": listenOn ? "Stop listening" : "Listen to this lesson", onclick: toggleListen }, icon("listen"), listenOn ? "Stop" : "Listen") : null),
    el("div", { class: "cv-goal" }, `Daily goal ${Math.min(n, S.perDay)} of ${S.perDay} lessons`, st ? `, ${st} day streak` : ""),
    el("div", { class: "cv-body " + (ctx.dir > 0 ? "fwd" : "bwd"), "data-i": String(i), ontouchstart: (e) => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; },
      ontouchend: (e) => { const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) go(dx < 0 ? 1 : -1); } }, ...body, askBlock(l, s)),
    el("div", { class: "cv-foot" }, i ? el("button", { class: "ico", "aria-label": "Previous card", onclick: () => go(-1) }, icon("back")) : null,
      el("button", { class: "btn", disabled: !answered, onclick: () => go(1) }, s.t === "hook" ? "Start" : !answered ? "Choose an answer" : last ? "Finish" : "Continue")));
}

function viewResult() {
  const { l, right, total } = ctx, next = todaySet().find((x) => !(S.done[x.id] && S.done[x.id].date === ymd())), met = S.met[ymd()], n = S.count[ymd()] || 0, st = streak();
  return el("div", { class: "center" }, el("div", { class: "card" }, el("div", { class: "sub" }, l.title), el("div", { class: "big" }, `${right}/${total}`),
    el("p", { class: "sub" }, right === total ? "All correct." : "Missed ones come back in Review tomorrow.")),
    el("div", { class: "card row left" }, goalRing(), el("div", { class: "grow" }, el("b", {}, met ? "Daily goal met" : `${S.perDay - n} more to reach today's goal`), el("div", { class: "sub" }, `${st} day streak`))),
    next ? el("button", { class: "btn", onclick: () => openLesson(next) }, "Next lesson: " + next.title) : el("p", { class: "sub" }, met ? "That's today's set. See you tomorrow." : ""),
    el("button", { class: "btn ghost", onclick: leave }, "Back to Today"));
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
    ratingsCard(),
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
  document.body.classList.toggle("focus", !!ctx && (ctx.mode === "cards" || ctx.mode === "rate"));
  if (ctx && ctx.mode === "cards") v = viewCards();
  else if (ctx && ctx.mode === "rate") v = viewRate();
  else if (ctx && ctx.mode === "result") v = viewResult();
  else if (tab === "review") v = viewReview();
  else if (tab === "me" && showRatings) v = viewRatings();
  else v = { today: viewToday, library: viewLibrary, me: viewMe }[tab]();
  const prev = document.querySelector(".cv-body"), keep = prev ? [prev.dataset.i, prev.scrollTop] : null;
  $("#view").replaceChildren(...[v].flat());
  window.scrollTo(0, 0);
  const cur = document.querySelector(".cv-body");
  if (cur && keep && keep[0] === cur.dataset.i) cur.scrollTop = keep[1];
  const why = document.querySelector(".cv .why");
  if (why) why.scrollIntoView({ block: "nearest" });
  if (TTS) { if (ctx && ctx.mode === "cards" && listenOn) speak(); else speechSynthesis.cancel(); }
  const on = document.querySelector(".f.on");
  if (on) on.parentElement.scrollLeft = Math.max(0, on.offsetLeft - 20);
}

document.addEventListener("keydown", (e) => { if (ctx && ctx.mode === "cards") { if (e.key === "ArrowRight") go(1); else if (e.key === "ArrowLeft") go(-1); } });
addEventListener("pagehide", () => { if (TTS) speechSynthesis.cancel(); });

(async () => {
  S = load();
  LESSONS = await (await fetch("lessons.json")).json();
  render();
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
