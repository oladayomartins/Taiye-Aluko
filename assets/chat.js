/* Coach T site assistant: talks to /api/chat. Conversation kept for this tab only. */
(() => {
  const KEY = "coachT-chat-v1";
  const EMAIL = "raregemscc@gmail.com";
  const GREETING = "Hello! I'm Coach T's assistant. I can answer questions about Taiye and her coaching, or help you request a session. How can I help?";
  const CHIPS = ["Book a session", "What services does Coach T offer?", "What is Prepare/Enrich?", "Can she speak at our event?"];

  let history = [];
  try { history = JSON.parse(sessionStorage.getItem(KEY)) || []; } catch { history = []; }
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(history.slice(-30))); } catch {} };

  const root = document.createElement("div");
  root.className = "cta-chat";
  root.innerHTML = `
    <button type="button" class="cta-chat-launch" aria-expanded="false" aria-controls="cta-chat-panel">
      <span class="cta-chat-av" aria-hidden="true">T</span><span class="lbl">Ask Coach T’s assistant</span>
    </button>
    <section class="cta-chat-panel" id="cta-chat-panel" role="dialog" aria-label="Chat with Coach T’s assistant">
      <div class="cta-chat-head">
        <span class="cta-chat-av" aria-hidden="true">T</span>
        <div><strong>Coach T’s assistant</strong><span>Answers from this website and her LinkedIn</span></div>
        <button type="button" class="cta-chat-x" aria-label="Close chat">×</button>
      </div>
      <div class="cta-chat-log" role="log" aria-live="polite"></div>
      <form class="cta-chat-form">
        <label for="cta-chat-input" class="sr-only-chat">Your message</label>
        <textarea id="cta-chat-input" rows="1" maxlength="1500" placeholder="Type your question…"></textarea>
        <button type="submit" class="cta-chat-send" aria-label="Send"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
      </form>
      <p class="cta-chat-note">AI assistant. It can make mistakes; please don’t share sensitive details.</p>
    </section>`;
  document.body.appendChild(root);

  const $ = (s) => root.querySelector(s);
  const log = $(".cta-chat-log"), form = $(".cta-chat-form"), input = $("#cta-chat-input"), send = $(".cta-chat-send"), launch = $(".cta-chat-launch");
  let busy = false;

  const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const linkify = (s) => esc(s)
    .replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)]/g, (u) => `<a href="${u}"${u.includes("taiyealuko.com") ? "" : ' target="_blank" rel="noopener"'}>${u.replace(/^https:\/\/(www\.)?/, "")}</a>`)
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, (m) => `<a href="mailto:${m}">${m}</a>`)
    .replace(/\b0905 925 0546\b/g, '<a href="tel:+2349059250546">0905 925 0546</a>');

  function bubble(text, who) {
    const d = document.createElement("div");
    d.className = "cta-msg " + who;
    d.innerHTML = who === "me" ? esc(text) : linkify(text);
    log.appendChild(d);
    log.scrollTop = log.scrollHeight;
    return d;
  }
  function chips() {
    const wrap = document.createElement("div");
    wrap.className = "cta-chips";
    CHIPS.forEach((c) => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = c;
      b.onclick = () => { wrap.remove(); ask(c); };
      wrap.appendChild(b);
    });
    log.appendChild(wrap);
  }
  function bookingCard(b) {
    const body = `Name: ${b.name}\nEmail: ${b.email}\nPhone: ${b.phone || "-"}\nInterested in: ${b.service}\n\n${b.message}\n\n(Sent from the assistant on taiyealuko.com)`;
    const href = `mailto:${EMAIL}?subject=${encodeURIComponent("Booking request: " + b.service)}&body=${encodeURIComponent(body)}`;
    const card = document.createElement("div");
    card.className = "cta-book";
    card.innerHTML = `<h4>Your booking request</h4><dl>
      <dt>Name</dt><dd>${esc(b.name)}</dd><dt>Email</dt><dd>${esc(b.email)}</dd>
      ${b.phone ? `<dt>Phone</dt><dd>${esc(b.phone)}</dd>` : ""}
      <dt>Service</dt><dd>${esc(b.service)}</dd><dt>Note</dt><dd>${esc(b.message)}</dd></dl>
      <div class="acts"><a class="send" href="${href}">Send request</a><button type="button" class="edit">Change something</button></div>`;
    card.querySelector(".send").addEventListener("click", () => {
      history.push({ role: "assistant", content: "The visitor opened their email app to send the booking request." }); save();
      setTimeout(() => bubble("Your email app should now be open with the request ready. Just press send, and Coach T’s team will reply to confirm a time. If nothing opened, email " + EMAIL + " or use https://www.taiyealuko.com/contact.", "bot"), 400);
    });
    card.querySelector(".edit").addEventListener("click", () => { input.value = "Please change "; input.focus(); });
    log.appendChild(card);
    log.scrollTop = log.scrollHeight;
  }

  function render() {
    log.innerHTML = "";
    bubble(GREETING, "bot");
    if (!history.length) return chips();
    history.forEach((m) => {
      if (m.booking) bookingCard(m.booking);
      else if (!m.hidden) bubble(m.content, m.role === "user" ? "me" : "bot");
    });
  }

  async function ask(text) {
    text = text.trim();
    if (!text || busy) return;
    busy = true; send.disabled = true;
    bubble(text, "me");
    history.push({ role: "user", content: text }); save();
    const typing = document.createElement("div");
    typing.className = "cta-typing"; typing.setAttribute("aria-label", "Assistant is typing");
    typing.innerHTML = "<i></i><i></i><i></i>";
    log.appendChild(typing); log.scrollTop = log.scrollHeight;
    try {
      const r = await fetch("/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.filter((m) => !m.booking).map(({ role, content }) => ({ role, content })) }),
      });
      const data = await r.json().catch(() => ({}));
      typing.remove();
      if (!r.ok || !data.reply) throw new Error(data.error || "Something went wrong.");
      bubble(data.reply, "bot");
      history.push({ role: "assistant", content: data.reply });
      if (data.booking) {
        bookingCard(data.booking);
        history.push({ role: "assistant", content: `Prepared a booking request for ${data.booking.name} (${data.booking.service}).`, booking: data.booking });
      }
      save();
    } catch (e) {
      typing.remove();
      history.pop(); save();
      const d = bubble((e.message || "Something went wrong.") + " You can also reach Coach T’s team at " + EMAIL + ".", "err");
      d.setAttribute("role", "alert");
    } finally {
      busy = false; send.disabled = false; input.focus();
    }
  }

  function open() { root.classList.add("open"); launch.setAttribute("aria-expanded", "true"); if (!log.childElementCount) render(); setTimeout(() => input.focus(), 50); }
  function close() { root.classList.remove("open"); launch.setAttribute("aria-expanded", "false"); launch.focus(); }

  launch.addEventListener("click", open);
  $(".cta-chat-x").addEventListener("click", close);
  root.addEventListener("keydown", (e) => { if (e.key === "Escape" && root.classList.contains("open")) close(); });
  form.addEventListener("submit", (e) => { e.preventDefault(); const t = input.value; input.value = ""; input.style.height = ""; ask(t); });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  input.addEventListener("input", () => { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 120) + "px"; });
  document.querySelectorAll('a[href="#chat"], [data-open-chat]').forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); open(); }));
})();
