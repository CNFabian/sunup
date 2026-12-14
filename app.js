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

const SK = "sunup.sound.v1", LV = { idle: 0.14, duck: 0.04 };
const CLIPS = ["music", "welcome", "morning", "afternoon", "evening"];
const loadSnd = () => { try { return Object.assign({ music: true, voice: true, muted: false, seen: false, welcomed: false }, JSON.parse(localStorage.getItem(SK))); } catch { return { music: true, voice: true, muted: false, seen: false, welcomed: false }; } };
const saveSnd = () => localStorage.setItem(SK, JSON.stringify(SND));
let SND = loadSnd();
const AUD = { ac: null, gain: null, mEl: null, vEl: null, on: false, ready: false, failed: false, lstn: false, urls: {} };
window.sunupSound = AUD;

async function preloadAudio() {
  try {
    await Promise.all(CLIPS.map(async (k) => { const r = await fetch(`audio/${k}.m4a`); if (!r.ok) throw new Error(k); AUD.urls[k] = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: "audio/mp4" })); }));
    AUD.ready = true;
  } catch { AUD.failed = true; }
  paintGate();
}

function duck() {
  if (!AUD.on) return;
  const talking = AUD.lstn || (!AUD.vEl.paused && !AUD.vEl.ended);
  AUD.gain.gain.setTargetAtTime(talking ? LV.duck : LV.idle, AUD.ac.currentTime, 0.2);
}
function applySound() {
  if (!AUD.on) return;
  const live = !SND.muted && !document.hidden;
  if (live && SND.music) AUD.mEl.play().catch(() => {}); else AUD.mEl.pause();
  if (!(live && SND.voice)) AUD.vEl.pause();
  duck();
}
function greet(force) {
  if (!AUD.on) return;
  const h = new Date().getHours(), k = force || (!SND.welcomed ? "welcome" : h < 12 ? "morning" : h < 18 ? "afternoon" : "evening");
  AUD.vEl.src = AUD.urls[k];
  AUD.vEl.play().catch(() => {});
  if (k === "welcome") { SND.welcomed = true; saveSnd(); }
}
function unlock() {
  if (AUD.on || !AUD.ready) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  AUD.ac = new Ctx(); AUD.ac.resume();
  AUD.mEl = Object.assign(new Audio(AUD.urls.music), { loop: true });
  AUD.vEl = new Audio();
  AUD.gain = AUD.ac.createGain(); AUD.gain.gain.value = LV.idle;
  AUD.ac.createMediaElementSource(AUD.mEl).connect(AUD.gain).connect(AUD.ac.destination);
  for (const ev of ["playing", "pause", "ended", "error"]) AUD.vEl.addEventListener(ev, duck);
  AUD.on = true; SND.seen = true; saveSnd();
  applySound();
  if (SND.voice && !SND.muted && !listenOn && !(ctx && ctx.mode === "cards")) greet();
  paintGate();
}
const onTap = (e) => { if (!(e.target.closest && e.target.closest("[data-mute],[data-nosound]"))) unlock(); };
document.addEventListener("click", onTap, true);
document.addEventListener("keydown", onTap, true);
document.addEventListener("visibilitychange", () => { if (AUD.on && !document.hidden) AUD.ac.resume(); applySound(); });

function paintGate() {
  const g = $("#gate"), want = !AUD.on && !AUD.failed && !SND.muted && (SND.music || SND.voice);
  g.className = want ? (SND.seen ? "hint" : "splash") : "";
  if (!want) return g.replaceChildren();
  if (SND.seen) return g.replaceChildren(el("span", {}, AUD.ready ? "Tap anywhere to start the sound" : "Getting the sound ready"));
  g.replaceChildren(el("img", { src: "icon.svg", alt: "", width: "96", height: "96" }), el("h1", {}, "Sunup"), el("p", { class: "sub" }, "A few short lessons a day."),
    el("button", { class: "btn", disabled: !AUD.ready }, AUD.ready ? "Tap to begin" : "Getting ready"),
    el("button", { class: "back", "data-nosound": "1", onclick: () => { SND.music = SND.voice = false; SND.seen = true; saveSnd(); paintGate(); } }, "Continue without sound"),
    el("p", { class: "sub" }, "Music and a spoken welcome. You can switch both off in Progress."));
}
const soundOn = () => SND.music || SND.voice;
const muteLabel = () => (SND.muted ? "Unmute music and narrator" : "Mute music and narrator");
function muteBtn() { return el("button", { class: "ico mute" + (SND.muted ? " on" : ""), "data-mute": "1", "aria-pressed": String(SND.muted), "aria-label": muteLabel(), onclick: toggleMute }, icon(SND.muted ? "mute" : "sound")); }
function toggleMute() {
  SND.muted = !SND.muted; saveSnd();
  if (!SND.muted) unlock();
  applySound(); paintGate();
  document.querySelectorAll(".mute").forEach((b) => { b.classList.toggle("on", SND.muted); b.setAttribute("aria-pressed", String(SND.muted)); b.setAttribute("aria-label", muteLabel()); b.replaceChildren(icon(SND.muted ? "mute" : "sound")); });
}
const switchRow = (label, hint, key) => el("div", { class: "swrow" }, el("div", { class: "grow" }, el("b", {}, label), el("div", { class: "sub" }, hint)),
  el("button", { class: "sw" + (SND[key] ? " on" : ""), role: "switch", "aria-checked": String(SND[key]), "aria-label": label, onclick: (e) => { SND[key] = !SND[key]; saveSnd(); e.currentTarget.classList.toggle("on", SND[key]); e.currentTarget.setAttribute("aria-checked", String(SND[key])); applySound(); paintGate(); chrome(); } }, el("i")));
const soundCard = () => el("div", { class: "card sound" }, el("b", {}, "Sound"),
  switchRow("Music", "A soft loop under the app.", "music"), switchRow("Narrator", "A spoken welcome when you open the app.", "voice"),
  AUD.failed ? el("p", { class: "sub" }, "The sound files could not be loaded, so the app is silent for now.") : el("button", { class: "btn ghost", onclick: () => greet("welcome") }, "Hear the welcome again"),
  el("div", { class: "src" }, "Music: “Easy Lemon” by Kevin MacLeod (", el("a", { href: "https://incompetech.com", target: "_blank", rel: "noopener" }, "incompetech.com"), "), licensed under Creative Commons: By Attribution 4.0 (", el("a", { href: "https://creativecommons.org/licenses/by/4.0/", target: "_blank", rel: "noopener" }, "creativecommons.org/licenses/by/4.0"), "). Looped and shortened to mono for this app.",
    el("div", {}, "Narrator: the Kokoro voice, rendered ahead of time and saved with the app. Nothing is spoken by a server.")));

function icon(name) {
  const p = {
    today: "M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4M8 12a4 4 0 1 0 8 0 4 4 0 0 0-8 0",
    review: "M4 4v6h6M20 20v-6h-6M20 10A8 8 0 0 0 6 6.3L4 10M4 14a8 8 0 0 0 14 3.7l2-3.7",
    library: "M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2zM4 19V5M8 7h6",
    me: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0",
    listen: "M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13",
    close: "M6 6l12 12M18 6 6 18",
    back: "M15 5l-7 7 7 7",
    sound: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
    mute: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM3 3l18 18",
  }[name];
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path"); path.setAttribute("d", p); s.append(path);
  return s;
}

function chrome() {
  const n = streak();
  $("#top").replaceChildren(el("div", { class: "brand" }, "Sunup"), el("div", { class: "pill" }, el("span", {}, el("b", {}, String(n)), " day streak"), soundOn() ? muteBtn() : null));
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
    el("div", { class: "row" }, l.image ? el("img", { class: "thumb", src: l.image.file, alt: "", loading: "lazy" }) : el("div", { class: "thumb art", style: `--c:var(${TOPICS[l.topic][1]})` }), el("div", { class: "grow" }, chipFor(l), el("h3", {}, l.title), el("div", { class: "meta" }, `${l.subject ? l.subject + ", " : ""}${l.cards.length} cards, ${l.quiz.length} questions, about ${mins(l)} min`, d ? `, last score ${d.right}/${d.total}` : "")),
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
  ctx.asking = false; ctx.asked = null; ctx.i = n; ctx.dir = d; ctx.picked = ctx.picks[n] ?? null; swap(d);
}
const calm = matchMedia("(prefers-reduced-motion: reduce)");
function swap(d) {
  document.querySelectorAll(".cv-ghost").forEach((g) => g.remove());
  const old = !calm.matches && document.querySelector(".cv-body");
  const box = old && old.getBoundingClientRect(), ghost = old && old.cloneNode(true);
  render();
  const cur = document.querySelector(".cv-body"), cv = document.querySelector(".cv");
  if (!ghost || !cur || !cv) return;
  const at = cv.getBoundingClientRect();
  ghost.classList.add("cv-ghost");
  Object.assign(ghost.style, { top: box.top - at.top + "px", left: box.left - at.left + "px", width: box.width + "px", height: box.height + "px" });
  ghost.removeAttribute("data-i");
  cv.append(ghost);
  ghost.querySelectorAll(".pic").forEach((x) => { x.style.visibility = "hidden"; });
  ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 80, easing: "linear", fill: "forwards" }).onfinish = () => ghost.remove();
  [...cur.children].filter((c) => !c.matches(".pic")).forEach((c) => c.animate([{ opacity: 0, transform: `translateX(${14 * d}px)` }, { opacity: 1, transform: "none" }], { duration: 220, delay: 100, easing: "cubic-bezier(.3,.7,.2,1)", fill: "backwards" }));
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
  u.onstart = () => { AUD.lstn = true; duck(); };
  u.onerror = () => { if (tok === speakTok) { AUD.lstn = false; duck(); } };
  u.onend = () => { if (tok === speakTok) { AUD.lstn = false; duck(); } if (tok === speakTok && ctx && ctx.mode === "cards" && listenOn && ctx.i === i && ctx.steps[i].t !== "q") go(1); };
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
  const pic = (big) => l.image ? el("div", { class: "pic" + (big ? " big" : "") + (l.image.fit === "contain" ? " contain" : "") }, el("img", { src: l.image.file, alt: l.image.alt, onerror: (e) => e.target.parentNode.remove() })) : big ? el("div", { class: "pic art big", role: "img", "aria-label": `${name} lesson` }) : null;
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
      soundOn() ? muteBtn() : null,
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
    soundCard(),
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
  if (TTS) { if (ctx && ctx.mode === "cards" && listenOn) speak(); else { speechSynthesis.cancel(); AUD.lstn = false; duck(); } }
  const on = document.querySelector(".f.on");
  if (on) on.parentElement.scrollLeft = Math.max(0, on.offsetLeft - 20);
}

document.addEventListener("keydown", (e) => { if (ctx && ctx.mode === "cards") { if (e.key === "ArrowRight") go(1); else if (e.key === "ArrowLeft") go(-1); } });
addEventListener("pagehide", () => { if (TTS) speechSynthesis.cancel(); });

(async () => {
  S = load();
  LESSONS = await (await fetch("lessons.json")).json();
  render();
  paintGate();
  preloadAudio();
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
