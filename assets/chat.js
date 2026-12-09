/* Coach T site assistant. Runs entirely in the browser: no AI service, no cost.
   It answers only from window.COACH_T_KB (assets/chat-kb.js), built from this site and her LinkedIn. */
(() => {
  const KB = window.COACH_T_KB;
  if (!KB) return;
  const KEY = "coachT-chat-v2";
  const GREETING = "Hello! I'm Coach T's assistant. I can answer questions about Taiye and her coaching, suggest episodes of her show, or help you request a session. How can I help?";
  const FALLBACK = "Sorry, I don't have that information. I can only answer from this website and Coach T's LinkedIn. Her team can help directly at " + KB.email + " or " + KB.phone + ".";
  const SERVICE_OF = { prep: "Marriage Preparation", counselling: "Marriage Enrichment & Counselling", exec: "Executive Coaching", ei: "Emotional Intelligence", purpose: "Purpose & Life Coaching", speaking: "Speaking & Training", training: "Speaking & Training" };

  /* ---------- text matching ---------- */
  const norm = (s) => " " + s.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9/'&\- ]+/g, " ").replace(/\s+/g, " ").trim() + " ";
  const stem = (w) => w.replace(/'s$/, "").replace(/(ies)$/, "y").replace(/(ing|ed|es|s)$/, (m, _, i, str) => (str.length - m.length >= 4 ? "" : m));
  const wordsOf = (t) => t.trim().split(" ").filter(Boolean);
  function has(text, words, kw) {
    kw = norm(kw).trim();
    if (kw.includes(" ") || kw.includes("/")) return text.includes(" " + kw + " ");
    return words.has(kw) || words.has(stem(kw));
  }
  function bestIntent(raw) {
    const text = norm(raw);
    const words = new Set(wordsOf(text).flatMap((w) => [w, stem(w)]));
    let best = null, bestScore = 0;
    for (const it of KB.intents) {
      let s = 0;
      for (const kw of it.k || []) if (has(text, words, kw)) s += kw.includes(" ") ? 3 : 2;
      for (const kw of it.w || []) if (has(text, words, kw)) s += 1;
      if (s >= 2) s += it.priority || 0;
      if (s > bestScore) { best = it; bestScore = s; }
    }
    return bestScore >= 2 ? best : null;
  }
  const STOP = new Set("a an the and or but of to in on for with about is are was were be do does did i me my we our you your she her he his it its this that these those how what why when who where which can could should would will any some there have has had get got want need tell show give find video videos episode episodes watch show podcast talk talks topic on marriage marriages married love".split(" "));
  const SYN = { cheat: ["infidelity", "cheating"], cheating: ["infidelity"], affair: ["infidelity", "cheating"], unfaithful: ["infidelity"], inlaw: ["family", "mama"], "in-law": ["family", "mama"], "in-laws": ["family", "mama"], mother: ["mama"], argue: ["argument", "fighting"], argument: ["argument", "arguments"], fight: ["fighting", "argument"], fighting: ["argument"], intimacy: ["intimacy"], sex: ["intimacy"], lonely: ["alone", "unseen", "empty"], communication: ["words"], divorce: ["ended"], wedding: ["do"], dowry: ["bride", "price"] };
  function findVideos(raw) {
    const terms = wordsOf(norm(raw)).filter((w) => !STOP.has(w) && w.length > 2);
    const want = new Set(terms.flatMap((w) => [stem(w), ...(SYN[w] || []).map(stem)]));
    if (!want.size) return [];
    return KB.videos
      .map((v) => ({ v, s: wordsOf(norm(v.t)).filter((w) => want.has(stem(w))).length }))
      .filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 3).map((x) => x.v);
  }

  /* ---------- state ---------- */
  let st = { log: [], booking: null };
  try { st = JSON.parse(sessionStorage.getItem(KEY)) || st; } catch {}
  const save = () => { try { st.log = st.log.slice(-60); sessionStorage.setItem(KEY, JSON.stringify(st)); } catch {} };

  /* ---------- UI ---------- */
  const AV = '<span class="cta-av"><img src="/assets/taiye-avatar.webp" alt="" width="96" height="96" decoding="async"></span>';
  const root = document.createElement("div");
  root.className = "cta-chat";
  root.innerHTML = `
    <div class="cta-nudge" hidden>
      <button type="button" class="cta-nudge-x" aria-label="Dismiss">×</button>
      <button type="button" class="cta-nudge-body"><strong>Hi there 👋</strong> Questions about coaching, or ready to book? I can help.</button>
    </div>
    <button type="button" class="cta-chat-launch" aria-expanded="false" aria-controls="cta-chat-panel" aria-label="Chat with Coach T’s assistant">
      <span class="lbl">Chat with Coach T</span>
      <span class="cta-orb" aria-hidden="true"><i class="cta-ripple"></i><i class="cta-ripple r2"></i><span class="cta-ring"></span>${AV}<span class="cta-dot"></span><span class="cta-wave">👋</span></span>
    </button>
    <div class="cta-chat-panel" id="cta-chat-panel" role="dialog" aria-label="Chat with Coach T’s assistant">
      <div class="cta-chat-head">
        <span class="cta-head-av" aria-hidden="true">${AV}<span class="cta-dot"></span></span>
        <div class="cta-head-txt"><strong>Coach T’s assistant</strong><span class="cta-status">Online · replies instantly</span></div>
        <button type="button" class="cta-chat-x" aria-label="Close chat">×</button>
      </div>
      <div class="cta-chat-log" role="log" aria-live="polite"></div>
      <form class="cta-chat-form">
        <label for="cta-chat-input" class="sr-only-chat">Your message</label>
        <div class="cta-inputwrap">
        <textarea id="cta-chat-input" rows="1" maxlength="600" placeholder="Ask a question or type “book”…" data-gramm="false" data-gramm_editor="false" data-enable-grammarly="false"></textarea>
        <button type="submit" class="cta-chat-send" aria-label="Send"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
        </div>
      </form>
      <p class="cta-chat-note">Automated assistant · answers from this site and her LinkedIn</p>
    </div>`;
  document.body.appendChild(root);
  const $ = (s) => root.querySelector(s);
  const log = $(".cta-chat-log"), form = $(".cta-chat-form"), input = $("#cta-chat-input"), launch = $(".cta-chat-launch");

  const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const linkify = (s) => esc(s)
    .replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)]/g, (u) => `<a href="${u}"${u.includes("taiyealuko.com") ? "" : ' target="_blank" rel="noopener"'}>${u.replace(/^https:\/\/(www\.)?/, "").replace(/^youtube\.com\/watch\?v=.*/, "Watch on YouTube")}</a>`)
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, (m) => `<a href="mailto:${m}">${m}</a>`)
    .replace(/\b0905 925 0546\b/g, '<a href="tel:+2349059250546">0905 925 0546</a>');

  function draw(e) {
    if (e.t === "card") return drawCard(e.b);
    const d = document.createElement("div");
    d.className = "cta-msg " + (e.t === "me" ? "me" : "bot");
    d.innerHTML = e.t === "me" ? esc(e.text) : linkify(e.text);
    if (e.t === "me") log.appendChild(d);
    else {
      const row = document.createElement("div");
      row.className = "cta-row";
      row.innerHTML = AV;
      row.appendChild(d);
      log.appendChild(row);
    }
    log.scrollTop = log.scrollHeight;
  }
  function add(e) { st.log.push(e); save(); draw(e); }
  function chips(list) {
    log.querySelectorAll(".cta-chips").forEach((c) => c.remove());
    if (!list || !list.length) return;
    const wrap = document.createElement("div");
    wrap.className = "cta-chips";
    list.forEach((c) => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = c;
      b.onclick = () => send(c);
      wrap.appendChild(b);
    });
    log.appendChild(wrap);
    log.scrollTop = log.scrollHeight;
  }
  function drawCard(b) {
    const body = `Name: ${b.name}\nEmail: ${b.email}\nPhone: ${b.phone || "-"}\nInterested in: ${b.service}\n\n${b.message}\n\n(Sent from the assistant on taiyealuko.com)`;
    const href = `mailto:${KB.email}?subject=${encodeURIComponent("Booking request: " + b.service)}&body=${encodeURIComponent(body)}`;
    const card = document.createElement("div");
    card.className = "cta-book";
    card.innerHTML = `<h4>Your booking request</h4><dl>
      <dt>Name</dt><dd>${esc(b.name)}</dd><dt>Email</dt><dd>${esc(b.email)}</dd>
      ${b.phone ? `<dt>Phone</dt><dd>${esc(b.phone)}</dd>` : ""}
      <dt>Service</dt><dd>${esc(b.service)}</dd><dt>Note</dt><dd>${esc(b.message)}</dd></dl>
      <div class="acts"><a class="send" href="${href}">Send request</a><button type="button" class="edit">Start again</button></div>`;
    card.querySelector(".send").addEventListener("click", () => setTimeout(() =>
      add({ t: "bot", text: "Your email app should now be open with the request ready. Just press send, and Coach T’s team will reply to confirm a time. If nothing opened, email " + KB.email + " or use https://www.taiyealuko.com/contact." }), 400));
    card.querySelector(".edit").addEventListener("click", () => send("Book a session"));
    log.appendChild(card);
    log.scrollTop = log.scrollHeight;
  }

  /* ---------- booking flow ---------- */
  function startBooking(service) {
    st.booking = { step: service ? "name" : "service", service: service || "" };
    save();
    if (service) return [`Lovely, let's put a request together for ${service}. What's your full name? (Type "cancel" at any time to stop.)`];
    return ["Happy to help you request a session. Which service are you interested in? (Type \"cancel\" at any time to stop.)", KB.services];
  }
  function bookingStep(text) {
    const b = st.booking, t = text.trim();
    if (/^(cancel|stop|quit|never ?mind|exit)\b/i.test(t)) { st.booking = null; save(); return ["No problem, I've cancelled that. What else can I help with?", KB.chips]; }
    if (b.step === "service") {
      const pick = KB.services.find((s) => s.toLowerCase() === t.toLowerCase());
      const it = pick ? null : bestIntent(t);
      b.service = pick || (it && SERVICE_OF[it.id]) || "Something else";
      b.step = "name"; save();
      return [`Great, ${b.service}. What's your full name?`];
    }
    if (b.step === "name") {
      if (t.length < 2) return ["Please type your name."];
      b.name = t.slice(0, 80); b.step = "email"; save();
      return [`Thanks, ${b.name.split(" ")[0]}. What email address should Coach T's team reply to?`];
    }
    if (b.step === "email") {
      const m = t.match(/[\w.+-]+@[\w-]+\.[\w.-]+/);
      if (!m) return ["That doesn't look like an email address. Please type it again, for example name@example.com."];
      b.email = m[0]; b.step = "phone"; save();
      return ["Would you like to add a phone number? It's optional.", ["Skip"]];
    }
    if (b.step === "phone") {
      b.phone = /^(skip|no|none|n\/a|nope)$/i.test(t) ? "" : t.replace(/[^\d+ ()-]/g, "").slice(0, 25);
      b.step = "note"; save();
      return ["Last thing: in a sentence or two, what would you like help with?"];
    }
    if (b.step === "note") {
      const card = { name: b.name, email: b.email, phone: b.phone, service: b.service, message: t.slice(0, 800) };
      st.booking = null; save();
      return ["Here's your request. Check the details, then tap Send request to email it. Coach T's team will reply to confirm a time.", null, card];
    }
  }

  /* ---------- answering ---------- */
  function reply(text) {
    if (st.booking) return bookingStep(text);
    const it = bestIntent(text);
    if (it && it.priority >= 5) return [it.a];
    if (it && it.action === "book") return startBooking(SERVICE_OF[(bestIntent(text.replace(/book(ing)?|session|appointment|a |request/gi, "")) || {}).id]);
    if (/^invite her to speak$/i.test(text.trim())) return startBooking("Speaking & Training");
    const vids = findVideos(text);
    const asksVideo = /\b(video|videos|episode|episodes|watch|youtube|show|podcast)\b/i.test(text);
    if (vids.length && (asksVideo || !it)) {
      const list = vids.map((v) => `- ${v.t}\n  ${v.u}`).join("\n");
      return [(asksVideo ? "These episodes of Transformation Timeout with Taiye look relevant:\n" : "I don't have a direct answer to that, but these episodes of Coach T's show may help:\n") + list + "\nAll episodes: https://www.taiyealuko.com/videos", ["Book a session", "What services does Coach T offer?"]];
    }
    if (it) return [it.a, it.chips ? KB.chips : it.follow];
    return [FALLBACK, KB.chips];
  }

  let busy = false;
  function send(text) {
    text = (text || "").trim();
    if (!text || busy) return;
    chips(null);
    add({ t: "me", text });
    busy = true;
    const typing = document.createElement("div");
    typing.className = "cta-row"; typing.innerHTML = AV + '<div class="cta-typing"><i></i><i></i><i></i></div>';
    log.appendChild(typing); log.scrollTop = log.scrollHeight;
    setStatus("typing");
    setTimeout(() => {
      typing.remove();
      setStatus("online");
      const [msg, next, card] = reply(text);
      add({ t: "bot", text: msg });
      if (card) add({ t: "card", b: card });
      chips(next);
      busy = false;
      input.focus();
    }, 450);
  }

  function render() {
    log.innerHTML = `<div class="cta-intro">${AV}<strong>Taiye Aluko · Coach T</strong><span>Certified marriage &amp; executive coach</span></div>`;
    draw({ t: "bot", text: GREETING });
    st.log.forEach(draw);
    if (!st.log.length) chips(KB.chips);
  }
  const status = $(".cta-status");
  function setStatus(s) {
    root.classList.toggle("is-typing", s === "typing");
    root.classList.toggle("is-listening", s === "listening");
    status.textContent = s === "typing" ? "Typing…" : s === "listening" ? "Listening…" : "Online · replies instantly";
  }
  input.addEventListener("input", () => { if (!busy) setStatus(input.value.trim() ? "listening" : "online"); });

  /* greeting nudge: once per visit, after a short pause */
  const nudge = $(".cta-nudge");
  const hideNudge = () => { nudge.classList.remove("show"); setTimeout(() => (nudge.hidden = true), 300); try { sessionStorage.setItem(KEY + "-nudged", "1"); } catch {} };
  let nudgeSeen = false; try { nudgeSeen = !!sessionStorage.getItem(KEY + "-nudged"); } catch {}
  if (!nudgeSeen && !st.log.length) setTimeout(() => {
    if (root.classList.contains("open")) return;
    nudge.hidden = false; requestAnimationFrame(() => nudge.classList.add("show"));
    root.classList.add("waving"); setTimeout(() => root.classList.remove("waving"), 2400);
  }, 5000);
  $(".cta-nudge-x").addEventListener("click", hideNudge);
  $(".cta-nudge-body").addEventListener("click", () => { hideNudge(); open(); });

  function open() {
    if (!nudge.hidden) hideNudge();
    launch.classList.add("pop");
    setTimeout(() => { launch.classList.remove("pop"); root.classList.add("open"); launch.setAttribute("aria-expanded", "true"); if (!log.childElementCount) render(); setTimeout(() => input.focus(), 50); }, 160);
  }
  function close() { root.classList.remove("open"); launch.setAttribute("aria-expanded", "false"); launch.focus(); }

  launch.addEventListener("click", open);
  $(".cta-chat-x").addEventListener("click", close);
  root.addEventListener("keydown", (e) => { if (e.key === "Escape" && root.classList.contains("open")) close(); });
  form.addEventListener("submit", (e) => { e.preventDefault(); const t = input.value; input.value = ""; input.style.height = ""; send(t); });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  input.addEventListener("input", () => { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 120) + "px"; });
  document.querySelectorAll('a[href="#chat"], [data-open-chat]').forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); open(); }));
  window.__coachTReply = reply; // used by tests
})();
