/* Linda chat widget. If the assistant is off or fails, it falls back to keyword search over kb.js. */
(function () {
  "use strict";
  /* The assistant's web address. Empty = keyword search only. Never put a key here. */
  var ENDPOINT = window.ZARIX_LINDA_URL || "";
  var WAIT_MS = 45000, WAIT_BOOKING_MS = 90000, MAX_CHARS = 800;
  var KB = window.ZARIX_KB || [];
  if (!KB.length && !ENDPOINT) return;
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Keyword search over the knowledge base (fallback) ---------- */
  var STOP = "a an and are as at be but by can do does for from how i if in into is it its me my of on or our so than that the their them then there these this to us was we what when where which who why will with you your about would should could".split(" ");
  var stop = {}; STOP.forEach(function (w) { stop[w] = 1; });
  function toks(s) {
    return String(s).toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter(function (w) { return w && w.length > 1 && !stop[w]; })
      .map(function (w) { return w.length > 4 ? w.replace(/(ies|es|s)$/, "") : w; });
  }
  var DOCS = KB.map(function (d, i) {
    return { i: i, d: d, title: toks(d.t), body: toks(d.a + " " + d.k) };
  });
  var df = {};
  DOCS.forEach(function (x) { var seen = {}; x.title.concat(x.body).forEach(function (w) { if (!seen[w]) { seen[w] = 1; df[w] = (df[w] || 0) + 1; } }); });
  function search(q, n) {
    var qt = toks(q);
    if (!qt.length || !KB.length) return [];
    if (qt.every(function (w) { return w === "zarix" || w === "ai" || w === "consulting"; })) return [{ s: 9, d: KB[0] }];
    return DOCS.map(function (x) {
      var s = 0;
      qt.forEach(function (w) {
        var idf = Math.log(1 + DOCS.length / (df[w] || 0.5));
        if (x.title.indexOf(w) > -1) s += 2.2 * idf;
        var c = 0; x.body.forEach(function (b) { if (b === w) c++; });
        if (c) s += idf * (1 + Math.log(c));
      });
      return { s: s / Math.sqrt(qt.length), d: x.d };
    }).filter(function (r) { return r.s > 0; }).sort(function (a, b) { return b.s - a.s; }).slice(0, n || 3);
  }

  /* ---------- UI ---------- */
  var GREETING = "Hello, I'm Linda, the AI assistant at Zarix. How can I help you today?";
  var UNCONFIRMED = "I couldn't confirm whether that booking went through, so please don't send it again. Check your email for an invitation. If nothing is there, write to inquiries@zarix.ai.";
  var SUGGEST = ["What does Zarix AI do?", "AI agent vs automation?", "What do I get from the Full AI Assessment?", "Can you build AI systems for us?", "Book a Free Strategy Call"];
  var root = document.createElement("div");
  root.className = "zc";
  root.innerHTML =
    '<button type="button" class="zc-launch" aria-expanded="false" aria-controls="zc-panel" aria-label="Ask Linda AI"><span class="zc-orb" aria-hidden="true"></span><span class="zc-ll">Ask Linda AI</span></button>' +
    '<div class="zc-tease" hidden><button type="button" class="zc-tease-x" aria-label="Dismiss">×</button><p>Wondering where AI fits in your business? Ask Linda, our AI assistant.</p></div>' +
    '<section class="zc-panel" id="zc-panel" role="dialog" aria-label="Linda, the AI assistant at Zarix" hidden>' +
      '<header class="zc-head"><div><p class="zc-name"><span class="zc-orb sm" aria-hidden="true"></span>Linda AI</p></div>' +
      '<button type="button" class="zc-x" aria-label="Close assistant">×</button></header>' +
      '<div class="zc-body" id="zc-body" aria-live="polite"></div>' +
      '<div class="zc-sugg" id="zc-sugg"></div>' +
      '<form class="zc-form" id="zc-form"><label for="zc-in" class="zc-sr">Your message</label><input id="zc-in" type="text" autocomplete="off" maxlength="' + MAX_CHARS + '" placeholder="Ask a question or tell me what you need">' +
      '<button type="submit" class="zc-send" aria-label="Send">→</button></form>' +
      '<p class="zc-foot">Linda is an AI assistant. Chats are saved for 30 days. Please don\'t share sensitive information. <a href="/privacy">Privacy</a></p>' +
    '</section>';
  document.body.appendChild(root);
  var launch = root.querySelector(".zc-launch"), panel = root.querySelector(".zc-panel"), body = root.querySelector("#zc-body");
  var form = root.querySelector("#zc-form"), input = root.querySelector("#zc-in"), sugg = root.querySelector("#zc-sugg");
  var tease = root.querySelector(".zc-tease");
  var busy = false;

  /* This tab's chat, so it continues when the visitor opens another page. Cleared when the tab closes. */
  var chat = { cid: "", log: [], awaiting: "", readback: "" };
  try { var old = JSON.parse(sessionStorage.getItem("zc-chat") || "null"); if (old && old.log) chat = old; } catch (e) {}
  function keep() { try { sessionStorage.setItem("zc-chat", JSON.stringify(chat)); } catch (e) {} }
  var online = !!ENDPOINT, failures = 0, starting = null;

  SUGGEST.forEach(function (s) { var b = document.createElement("button"); b.type = "button"; b.textContent = s; sugg.appendChild(b); });
  function greet() {
    setText(msg("bot").querySelector(".zc-txt"), GREETING);
    chat.log.forEach(function (m) { setText(msg(m.who).querySelector(".zc-txt"), m.text); });
    if (chat.log.length) sugg.hidden = true;
  }
  function open() {
    panel.hidden = false; launch.setAttribute("aria-expanded", "true"); root.classList.add("on"); tease.hidden = true;
    try { sessionStorage.setItem("zc-seen", "1"); } catch (e) {}
    if (!body.children.length) greet();
    if (online && !chat.cid) begin();                        /* wakes the script while the visitor types */
    setTimeout(function () { input.focus({ preventScroll: true }); }, 60);
  }
  function close() { panel.hidden = true; launch.setAttribute("aria-expanded", "false"); root.classList.remove("on"); launch.focus(); }
  launch.addEventListener("click", function () { panel.hidden ? open() : close(); });
  root.querySelector(".zc-x").addEventListener("click", close);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !panel.hidden) close(); });
  root.querySelector(".zc-tease-x").addEventListener("click", function () { tease.hidden = true; try { sessionStorage.setItem("zc-seen", "1"); } catch (e) {} });
  tease.querySelector("p").addEventListener("click", open);
  document.querySelectorAll("[data-open-chat]").forEach(function (b) { b.addEventListener("click", function (e) { e.preventDefault(); open(); }); });
  var seen = false; try { seen = sessionStorage.getItem("zc-seen") === "1"; } catch (e) {}
  function hideTease() { if (!tease.hidden) { tease.hidden = true; try { sessionStorage.setItem("zc-seen", "1"); } catch (e) {} } }
  if (!seen) setTimeout(function () {
    if (!panel.hidden) return;
    tease.hidden = false;
    var y0 = window.scrollY;
    setTimeout(hideTease, 6000);
    window.addEventListener("scroll", function onS() { if (Math.abs(window.scrollY - y0) > 40) { hideTease(); window.removeEventListener("scroll", onS); } }, { passive: true });
  }, 7000);
  /* compact round launcher that sits in the page margin; label shows on hover/focus */
  root.classList.add("mini");

  sugg.addEventListener("click", function (e) { var b = e.target.closest("button"); if (b && !busy) ask(b.textContent); });
  form.addEventListener("submit", function (e) { e.preventDefault(); var q = input.value.trim(); if (q && !busy) { input.value = ""; ask(q); } });

  function msg(who, text) {
    var el = document.createElement("div");
    el.className = "zc-msg " + who;
    el.innerHTML = (who === "bot" ? '<ol class="zc-trace"></ol>' : "") + '<p class="zc-txt" style="white-space:pre-line;overflow-wrap:anywhere"></p>' + (who === "bot" ? '<div class="zc-src"></div><div class="zc-act"></div>' : "");
    if (text) el.querySelector(".zc-txt").textContent = text;
    body.appendChild(el); body.scrollTop = body.scrollHeight;
    return el;
  }
  /* Plain text only. Turns zarix.ai pages and our email address into links; nothing else. */
  function setText(p, text) {
    p.textContent = "";
    String(text).split(/(inquiries@zarix\.ai|(?:https:\/\/)?zarix\.ai(?:\/[a-z0-9\-\/#]*)?)/i).forEach(function (part, i) {
      if (i % 2 === 0) { p.appendChild(document.createTextNode(part)); return; }
      var a = document.createElement("a");
      a.href = part.indexOf("@") > -1 ? "mailto:" + part : "https://" + part.replace(/^https:\/\//i, "");
      a.textContent = part; p.appendChild(a);
    });
  }
  function step(el, kind, text) {
    var li = document.createElement("li");
    li.className = "zc-step " + kind + " run";
    li.innerHTML = '<span class="zc-ic" aria-hidden="true"></span><span></span>';
    li.lastChild.textContent = text;
    el.querySelector(".zc-trace").appendChild(li);
    body.scrollTop = body.scrollHeight;
    return { done: function (t) { li.classList.remove("run"); li.classList.add("ok"); if (t) li.lastChild.textContent = t; }, say: function (t) { li.lastChild.textContent = t; }, remove: function () { li.remove(); } };
  }
  function sources(el, docs) {
    var box = el.querySelector(".zc-src"), seenU = {};
    docs.forEach(function (d) {
      if (seenU[d.t]) return; seenU[d.t] = 1;
      var a = document.createElement("a");
      a.href = d.u; a.textContent = d.t; a.className = "zc-chip";
      box.appendChild(a);
    });
  }
  function offerCall(el) {
    var box = el.querySelector(".zc-act");
    if (box.childNodes.length) return;
    box.innerHTML = '<a class="btn btn-gold btn-sm" href="/contact#book">Book a Free Strategy Call</a>';
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, reduce ? 0 : ms); }); }
  function typeOut(el, text) {
    var t = el.querySelector(".zc-txt");
    if (reduce) { setText(t, text); return Promise.resolve(); }
    return new Promise(function (res) {
      var i = 0, stepBy = Math.max(4, Math.ceil(text.length / 60));   /* under a second, however long the reply */
      (function go() {
        i = Math.min(text.length, i + stepBy); t.textContent = text.slice(0, i); body.scrollTop = body.scrollHeight;
        if (i < text.length) setTimeout(go, 12); else { setText(t, text); res(); }
      })();
    });
  }
  function wantsCall(q) { return /book|call|meet|talk|price|pricing|cost|fee|how much|hire|start|help (us|me)|work with|quote|budget/i.test(q); }

  /* ---------- Linda v2 script ---------- */
  function visitorId() {
    var id = "";
    try { id = localStorage.getItem("zc-vid") || ""; } catch (e) {}
    if (!/^[A-Za-z0-9-]{16,40}$/.test(id)) {
      id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : "v" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 14) + "00000000";
      id = id.slice(0, 40);
      try { localStorage.setItem("zc-vid", id); } catch (e) {}
    }
    return id;
  }
  function newId() { return window.crypto && crypto.randomUUID ? crypto.randomUUID() : "m" + Date.now() + "-" + Math.random().toString(36).slice(2, 14) + "0000000"; }
  function call(data, ms) {
    var stopper = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (stopper) stopper.abort(); }, ms);
    data.hp = "";
    /* text/plain avoids a pre-flight request, which Apps Script can't answer */
    return fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(data), signal: stopper ? stopper.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.json(); })
      .then(function (j) { if (j && j.service && data.action === "message") throw new Error("JSON of the status page: the reply was lost"); return j; })   /* Google sometimes returns the status page instead of the reply */
      .finally(function () { clearTimeout(timer); });
  }
  function begin() {
    if (starting) return starting;
    var tz = ""; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) {}
    starting = call({ action: "start", vid: visitorId(), tz: tz }, 20000).then(function (j) {
      if (j && j.ok && j.cid) { chat.cid = j.cid; keep(); return true; }
      if (j && j.error === "off") online = false;
      return false;
    }, function () { return false; }).then(function (ok) { starting = null; return ok; });
    return starting;
  }
  function saveLater() {
    var body_ = JSON.stringify({ action: "save", cid: chat.cid, hp: "" });
    try { fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: body_, keepalive: true }).catch(function () {}); } catch (e) {}
  }

  /* Returns the reply text, or null when keyword search should answer instead. */
  async function askLinda(q, el) {
    var wasBooking = chat.awaiting === "booking_yes", thinking = step(el, "think", "Linda is typing...");
    var slow = setTimeout(function () { thinking.say(wasBooking ? "Still working on your booking" : "Linda is still typing..."); }, 8000);
    try {
      if (!chat.cid && !(await begin())) return null;
      var shown = chat.readback || ""; chat.readback = "";          /* a yes counts only for the read-back shown just before it */
      var sent = { action: "message", cid: chat.cid, text: q, readback: shown, mid: newId() }, j;
      try { j = await call(sent, wasBooking ? WAIT_BOOKING_MS : WAIT_MS); }
      catch (e) {                                            /* Google sometimes loses a reply. The same id gets the same answer back, so nothing is done twice */
        if (wasBooking || !/^http |JSON|token/i.test(String(e && e.message))) throw e;
        j = await call(sent, WAIT_MS);
      }
      if (j && j.error === "expired") {                      /* the script never saw this message, so sending it again is safe */
        chat.cid = ""; chat.awaiting = "";
        if (wasBooking) { begin(); return "That chat timed out before anything was booked. Tell me again which time you'd like and I'll start a new booking."; }
        if (!(await begin())) return null;
        j = await call({ action: "message", cid: chat.cid, text: q }, WAIT_MS);
      }
      if (j && j.ok && j.reply) { failures = 0; chat.awaiting = j.awaiting || ""; chat.readback = j.readback || ""; saveLater(); return j.reply; }
      var err = j && j.error;
      if (err === "busy") { chat.readback = shown; return "One moment. Please send that again."; }
      if (err === "limit") return "I can't take more messages today. Please write to inquiries@zarix.ai and our team will pick it up.";
      if (err === "off") { online = false; return null; }
      throw new Error(err || "failed");
    } catch (e) {
      if (wasBooking) { chat.awaiting = ""; return UNCONFIRMED; }   /* never claim it failed, never retry */
      failures++;
      if (failures === 1 && chat.log.length > 1) return "Something went wrong on my side. Please send that again, or write to inquiries@zarix.ai.";
      return null;
    } finally { clearTimeout(slow); thinking.remove(); }
  }

  /* ---------- Keyword answer, runs entirely in the browser ---------- */
  async function askLocal(q, el) {
    var hits = search(q, 3), good = hits.length && hits[0].s >= 2;
    var s1 = step(el, "tool", "Searching our published answers");
    await wait(350); s1.done(good ? "Found: " + hits[0].d.t : "No reliable match");
    el.classList.remove("typing");
    var text = good ? hits[0].d.a : "I'd rather not guess at that. You can write to inquiries@zarix.ai, or book a free strategy call.";
    await typeOut(el, text);
    if (good) sources(el, hits.filter(function (h, i) { return i === 0 || h.s > hits[0].s * 0.55; }).map(function (h) { return h.d; }));
    if (!good || wantsCall(q)) offerCall(el);
    return text;
  }

  async function ask(q) {
    busy = true; form.classList.add("busy"); sugg.hidden = true;
    q = q.slice(0, MAX_CHARS);
    msg("user", q);
    chat.log.push({ who: "user", text: q }); keep();
    var el = msg("bot"); el.classList.add("typing");
    try {
      var reply = online ? await askLinda(q, el) : null;
      if (reply) { el.classList.remove("typing"); await typeOut(el, reply); }
      else reply = await askLocal(q, el);
      chat.log.push({ who: "bot", text: reply }); keep();
    } finally { busy = false; form.classList.remove("busy"); el.classList.remove("typing"); }
  }
})();
