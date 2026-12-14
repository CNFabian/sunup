"use strict";
const Ratings = (() => {
  const KEYS = ["interested", "interesting", "learned", "fun"];
  const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const overall = (r) => mean(KEYS.map((k) => r[k]).filter((v) => v > 0));

  function save(store, lesson, scores, note, date) {
    const r = { id: lesson.id, subject: lesson.subject || lesson.topic, topic: lesson.topic, date };
    let n = 0;
    for (const k of KEYS) { const v = scores[k]; if (Number.isInteger(v) && v >= 1 && v <= 5) { r[k] = v; n++; } }
    const t = (note || "").trim().slice(0, 280);
    if (!n && !t) return null;
    if (t) r.note = t;
    store[lesson.id] = r;
    return r;
  }

  function summary(list) {
    const out = { n: list.length };
    for (const k of KEYS) out[k] = mean(list.map((r) => r[k]).filter((v) => v > 0));
    out.overall = mean(KEYS.map((k) => out[k]).filter((v) => v != null));
    return out;
  }

  function bySubject(list) {
    const g = {};
    for (const r of list) (g[r.subject] = g[r.subject] || []).push(r);
    return Object.entries(g).map(([subject, rs]) => ({ subject, ...summary(rs) })).sort((a, b) => b.overall - a.overall || a.subject.localeCompare(b.subject));
  }

  function extremes(list, k = 3) {
    const scored = list.filter((r) => overall(r) != null).map((r) => ({ ...r, score: overall(r) })).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
    return { high: scored.slice(0, k), low: scored.slice(-k).reverse() };
  }

  function addQuestion(list, lesson, at, text, date) {
    const q = (text || "").trim().slice(0, 600);
    if (!q) return null;
    const r = { id: lesson.id, subject: lesson.subject || lesson.topic, at, date, q };
    list.push(r);
    return r;
  }

  const exportData = (store, date, questions = []) => ({ app: "sunup-ratings", version: 2, exported: date, ratings: Object.values(store), questions });
  const fmt = (v) => (v == null ? "n/a" : v.toFixed(1));

  return { KEYS, addQuestion, save, summary, bySubject, extremes, exportData, overall, fmt };
})();
if (typeof module !== "undefined") module.exports = Ratings;

const RQUESTIONS = [
  ["interested", "Were you interested in this topic going in?"],
  ["interesting", "Did you find it interesting?"],
  ["learned", "Did you actually learn something?"],
  ["fun", "Did you have fun learning it?"],
];
let showRatings = false;

function viewRate() {
  const { l } = ctx, [name, cv] = typeof TOPICS === "object" ? TOPICS[l.topic] : [l.topic, ""];
  const scores = ctx.scores = ctx.scores || {};
  const finish = () => { ctx = { mode: "result", l, right: ctx.right, total: ctx.total }; render(); };
  const saveBtn = el("button", { class: "btn", disabled: true, onclick: () => { Ratings.save(S.ratings, l, scores, document.querySelector("#rnote").value, ymd()); save(); finish(); toast("Rating saved"); } }, "Save and continue");
  const hint = el("p", { class: "sub" }, "Tap one answer to save, or Skip."), sync = () => { saveBtn.disabled = !Object.keys(scores).length; hint.hidden = !saveBtn.disabled; };
  const rows = RQUESTIONS.map(([k, q]) => {
    const btns = [1, 2, 3, 4, 5].map((n) => el("button", { class: "rb", role: "radio", "aria-checked": "false", "aria-label": `${n} of 5`, onclick: (e) => {
      scores[k] = n; sync();
      e.currentTarget.parentElement.querySelectorAll(".rb").forEach((b, i) => { b.classList.toggle("on", i + 1 === n); b.setAttribute("aria-checked", String(i + 1 === n)); });
    } }, String(n)));
    return el("div", { class: "rq", role: "group", "aria-label": q }, el("div", { class: "rqt" }, q), el("div", { class: "rbs", role: "radiogroup" }, ...btns), el("div", { class: "rends" }, el("span", {}, "Not at all"), el("span", {}, "A lot")));
  });
  return el("div", { class: "cv rate", style: `--c:var(${cv})` },
    el("div", { class: "cv-body" }, el("div", { class: "lab" }, "How was it?"), el("h2", {}, l.title), el("p", { class: "sub" }, "Four quick taps. This stays on your device and helps pick better lessons."), hint,
      ...rows,
      el("input", { id: "rnote", class: "rnote", type: "text", maxlength: "280", placeholder: "Anything to change? (optional)", "aria-label": "Anything to change, optional" })),
    el("div", { class: "cv-foot" }, el("button", { class: "btn ghost", onclick: finish }, "Skip"), saveBtn));
}

const stepLabel = (s) => (s.t === "idea" ? `idea ${s.n + 1}` : s.t === "q" ? `question ${s.qi + 1}` : s.t === "take" ? "takeaway" : "title");
function askBlock(l, s) {
  const at = stepLabel(s), mine = S.questions.filter((x) => x.id === l.id).length;
  if (!ctx.asking) return el("div", { class: "ask" }, el("button", { class: "askbtn", onclick: () => { ctx.asking = true; render(); const t = document.querySelector("#qtext"); t.scrollIntoView({ block: "center" }); t.focus({ preventScroll: true }); } }, "Ask about this"), ctx.asked ? el("span", { class: "sub" }, ctx.asked) : ctx.steps.slice(ctx.i + 1).some((x) => x.t === "idea") ? el("span", { class: "sub" }, "More ideas follow, the answer may be in the next one.") : mine ? el("span", { class: "sub" }, `${mine} saved for this lesson`) : null);
  const box = el("textarea", { id: "qtext", class: "rnote", rows: "3", maxlength: "600", placeholder: `Your question about ${at}`, "aria-label": "Your question" });
  return el("div", { class: "ask open" }, el("div", { class: "lab" }, `Ask about ${at}`), box,
    el("div", { class: "row" }, el("button", { class: "btn ghost", onclick: () => { ctx.asking = false; render(); } }, "Cancel"),
      el("button", { class: "btn", onclick: () => { if (Ratings.addQuestion(S.questions, l, at, box.value, ymd())) { save(); ctx.asked = `Saved. It gets answered in the next batch of lessons.`; toast("Question saved"); } ctx.asking = false; render(); } }, "Save question")));
}

function exportRatings(how) {
  const text = JSON.stringify(Ratings.exportData(S.ratings, ymd(), S.questions), null, 1), name = `sunup-ratings-${ymd()}.json`;
  if (how === "copy") { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast("Copied"), () => toast("Copy failed, use Share or save")); return; }
  const file = new File([text], name, { type: "application/json" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: "Sunup ratings" }).catch(() => {}); return; }
  const a = el("a", { href: URL.createObjectURL(file), download: name });
  document.body.append(a); a.click(); a.remove();
}
function toast(msg) {
  const t = $("#rtoast") || el("div", { id: "rtoast", role: "status" });
  t.textContent = msg; document.body.append(t); clearTimeout(toast.t); toast.t = setTimeout(() => t.remove(), 2000);
}

function ratingsCard() {
  const n = Object.keys(S.ratings).length, q = S.questions.length;
  return el("div", { class: "card" }, el("b", {}, "Your ratings and questions"), el("div", { class: "sub" }, n || q ? `${n} ${n === 1 ? "lesson" : "lessons"} rated, ${q} ${q === 1 ? "question" : "questions"} saved.` : "Rate a lesson when you finish it, or tap Ask about this on any card. They show up here."),
    n || q ? el("button", { class: "btn ghost", onclick: () => { showRatings = true; render(); } }, "See your ratings") : null);
}

function viewRatings() {
  const list = Object.values(S.ratings), all = Ratings.summary(list), ex = Ratings.extremes(list), f = Ratings.fmt;
  const item = (r) => { const l = byId(r.id); return el("div", { class: "rl" }, el("div", { class: "grow" }, el("div", { class: "rlt" }, l ? l.title : r.id), el("div", { class: "sub" }, r.subject, r.note ? `: "${r.note}"` : "")), el("b", {}, f(r.score))); };
  return [el("button", { class: "back", onclick: () => { showRatings = false; render(); } }, "‹ Progress"), el("h1", {}, "Your ratings"),
    el("p", { class: "sub" }, `${list.length} ${list.length === 1 ? "lesson" : "lessons"} rated. Scores are out of 5.`),
    el("div", { class: "rgrid" }, ...RQUESTIONS.map(([k, q], i) => el("div", { class: "stat" }, el("b", {}, f(all[k]) + (all[k] == null ? "" : " / 5")), el("span", {}, ["Interested going in", "Interesting", "Learned something", "Fun"][i])))),
    el("h3", { class: "rh" }, "By subject"),
    el("div", { class: "card" }, ...Ratings.bySubject(list).map((s) => el("div", { class: "rs" }, el("div", { class: "rsl" }, el("span", {}, s.subject), el("b", {}, f(s.overall))),
      el("div", { class: "bar" }, el("i", { style: `width:${(s.overall / 5) * 100}%` })), el("div", { class: "sub" }, `${s.n} ${s.n === 1 ? "lesson" : "lessons"}. Interested ${f(s.interested)}, interesting ${f(s.interesting)}, learned ${f(s.learned)}, fun ${f(s.fun)}.`)))),
    ...(ex.high.length ? [el("h3", { class: "rh" }, "Highest rated"), el("div", { class: "card" }, ...ex.high.map(item)), el("h3", { class: "rh" }, "Lowest rated"), el("div", { class: "card" }, ...ex.low.map(item))] : []),
    ...(S.questions.length ? [el("h3", { class: "rh" }, "Your questions"), el("div", { class: "card" }, ...S.questions.slice().reverse().map((x) => { const l = byId(x.id); return el("div", { class: "rl" }, el("div", { class: "grow" }, el("div", { class: "rlt" }, x.q), el("div", { class: "sub" }, `${l ? l.title : x.id}, ${x.at}, ${x.date}`)), el("button", { class: "del", "aria-label": "Delete this question", onclick: () => { S.questions.splice(S.questions.indexOf(x), 1); save(); render(); } }, "Delete")); }))] : []),
    el("button", { class: "btn", onclick: () => exportRatings("share") }, "Export ratings file"),
    el("button", { class: "btn ghost", onclick: () => exportRatings("copy") }, "Copy ratings"),
    el("p", { class: "sub" }, "Send the file to Claude on your Mac so the next lessons match what you liked and answer your questions.")];
}
