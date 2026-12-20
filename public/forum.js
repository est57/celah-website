// Forum client for /forum/ and /en/forum/.
// All user content is inserted with textContent, never as HTML.
(function () {
  var root = document.getElementById("forum-app");
  if (!root) return;

  var LANG = document.documentElement.lang === "en" ? "en" : "id";
  var BASE = LANG === "en" ? "/en/forum/" : "/forum/";
  var STR = {
    id: {
      all: "Semua", newTopic: "Buat topik baru", back: "← Kembali ke daftar topik", loading: "Memuat…",
      empty: "Belum ada topik di kategori ini. Jadilah yang pertama bertanya.", more: "Muat lebih banyak",
      replies: function (n) { return n + " balasan"; }, anon: "Anonim", noReplies: "Belum ada balasan.",
      repliesTitle: "Balasan", writeReply: "Tulis balasan", category: "Kategori", title: "Judul",
      titleHint: "Ringkas dan jelas, 5–150 karakter", body: "Isi", bodyHint: "Jelaskan pertanyaan atau ide Anda. Maksimal 3 tautan.",
      replyHint: "Maksimal 3 tautan.", name: "Nama (opsional)", nameHint: "Kosongkan untuk tampil sebagai Anonim",
      submit: "Kirim untuk ditinjau", sending: "Mengirim…", cancel: "Batal",
      sentTopic: "Terima kasih! Topik Anda sudah diterima dan akan tampil setelah ditinjau moderator.",
      sentReply: "Terima kasih! Balasan Anda akan tampil setelah ditinjau moderator.",
      report: "Laporkan", reportAsk: "Alasan melaporkan (opsional)", reportSend: "Kirim laporan", reported: "Terima kasih, laporan sudah dikirim ke moderator.",
      closed: "Pengiriman sedang dinonaktifkan sementara. Silakan coba lagi nanti.",
      notFound: "Topik tidak ditemukan atau belum disetujui.", loadError: "Forum tidak bisa dimuat. Periksa koneksi lalu coba lagi.",
      captchaWait: "Tunggu verifikasi keamanan selesai, lalu kirim lagi.",
      errors: {
        title: "Judul harus 5–150 karakter, tanpa tautan.", body: "Isi terlalu pendek atau terlalu panjang.",
        author: "Nama maksimal 40 karakter.", links: "Terlalu banyak tautan (maksimal 3).", category: "Pilih kategori.",
        captcha: "Verifikasi keamanan gagal. Muat ulang halaman lalu coba lagi.",
        rate_limited: "Terlalu banyak kiriman. Coba lagi nanti.", posting_disabled: "Pengiriman sedang dinonaktifkan sementara.",
        not_found: "Topik tidak ditemukan.", origin: "Permintaan ditolak. Muat ulang halaman.",
      },
      generic: "Terjadi kesalahan. Coba lagi.",
      cats: { pemakaian: "Pemakaian aplikasi", instalasi: "Instalasi", "research-gap": "Diskusi research gap", saran: "Saran fitur", lainnya: "Lainnya" },
    },
    en: {
      all: "All", newTopic: "Start a new topic", back: "← Back to topics", loading: "Loading…",
      empty: "No topics in this category yet. Be the first to ask.", more: "Load more",
      replies: function (n) { return n === 1 ? "1 reply" : n + " replies"; }, anon: "Anonymous", noReplies: "No replies yet.",
      repliesTitle: "Replies", writeReply: "Write a reply", category: "Category", title: "Title",
      titleHint: "Short and clear, 5–150 characters", body: "Message", bodyHint: "Describe your question or idea. Up to 3 links.",
      replyHint: "Up to 3 links.", name: "Name (optional)", nameHint: "Leave empty to post as Anonymous",
      submit: "Send for review", sending: "Sending…", cancel: "Cancel",
      sentTopic: "Thank you! Your topic was received and will appear after a moderator reviews it.",
      sentReply: "Thank you! Your reply will appear after a moderator reviews it.",
      report: "Report", reportAsk: "Reason for reporting (optional)", reportSend: "Send report", reported: "Thanks, your report was sent to the moderators.",
      closed: "Posting is temporarily turned off. Please try again later.",
      notFound: "Topic not found or not approved yet.", loadError: "The forum could not load. Check your connection and try again.",
      captchaWait: "Wait for the security check to finish, then send again.",
      errors: {
        title: "The title must be 5–150 characters, with no links.", body: "The message is too short or too long.",
        author: "The name can be at most 40 characters.", links: "Too many links (3 at most).", category: "Choose a category.",
        captcha: "The security check failed. Reload the page and try again.",
        rate_limited: "Too many posts. Please try again later.", posting_disabled: "Posting is temporarily turned off.",
        not_found: "Topic not found.", origin: "Request refused. Reload the page.",
      },
      generic: "Something went wrong. Please try again.",
      cats: { pemakaian: "Using the app", instalasi: "Installation", "research-gap": "Research gap discussion", saran: "Feature ideas", lainnya: "Other" },
    },
  }[LANG];

  var config = { siteKey: "", posting: false, categories: Object.keys(STR.cats) };
  var state = { category: null, page: 1 };

  // ---------- tiny DOM helper ----------
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null || v === false) return;
        if (k === "text") node.textContent = v;
        else if (k === "class") node.className = v;
        else if (k.slice(0, 2) === "on") node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v === true ? "" : v);
      });
    }
    (children || []).forEach(function (c) { if (c) node.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return node;
  }
  function clear() { while (root.firstChild) root.removeChild(root.firstChild); }

  // Plain text with paragraphs and line breaks; never parsed as HTML.
  function textBlock(text, cls) {
    var wrap = el("div", { class: cls });
    String(text).split(/\n{2,}/).forEach(function (para) {
      var p = el("p");
      para.split("\n").forEach(function (line, i) {
        if (i) p.appendChild(el("br"));
        p.appendChild(document.createTextNode(line));
      });
      wrap.appendChild(p);
    });
    return wrap;
  }

  var rtf = window.Intl && Intl.RelativeTimeFormat ? new Intl.RelativeTimeFormat(LANG, { numeric: "auto" }) : null;
  function ago(ms) {
    var s = Math.round((ms - Date.now()) / 1000);
    var units = [["year", 31536000], ["month", 2592000], ["week", 604800], ["day", 86400], ["hour", 3600], ["minute", 60]];
    for (var i = 0; i < units.length; i++) {
      if (Math.abs(s) >= units[i][1] && rtf) return rtf.format(Math.round(s / units[i][1]), units[i][0]);
    }
    return rtf ? rtf.format(0, "minute") : new Date(ms).toLocaleString(LANG);
  }
  function stamp(ms) {
    return el("time", { datetime: new Date(ms).toISOString(), title: new Date(ms).toLocaleString(LANG), text: ago(ms) });
  }

  function api(path, opts) {
    opts = opts || {};
    return fetch("/api/forum/" + path, {
      method: opts.body ? "POST" : "GET",
      headers: opts.body ? { "Content-Type": "application/json" } : {},
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      credentials: "same-origin",
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) { var e = new Error(data.error || "http"); e.code = data.error; throw e; }
        return data;
      });
    });
  }
  function errorText(err) { return (err && STR.errors[err.code]) || STR.generic; }

  // ---------- Turnstile ----------
  function loadTurnstile() { return window.celahTurnstile(); } // shared loader in main.js

  // ---------- navigation ----------
  function go(params, replace) {
    var q = new URLSearchParams(params).toString();
    var url = BASE + (q ? "?" + q : "");
    history[replace ? "replaceState" : "pushState"](null, "", url);
    render();
    window.scrollTo(0, Math.max(0, root.getBoundingClientRect().top + window.scrollY - 90));
  }
  window.addEventListener("popstate", render);

  function render() {
    var p = new URLSearchParams(location.search);
    var t = p.get("t");
    if (t && /^\d+$/.test(t)) return showTopic(Number(t));
    if (p.get("new") === "1") return showForm();
    state.category = config.categories.indexOf(p.get("c")) > -1 ? p.get("c") : null;
    state.page = 1;
    showList();
  }

  // ---------- list ----------
  function showList() {
    clear();
    var tabs = el("div", { class: "forum-cats", role: "tablist" });
    [null].concat(config.categories).forEach(function (c) {
      tabs.appendChild(el("button", {
        type: "button", role: "tab", "aria-selected": String(state.category === c), class: "forum-cat",
        text: c ? STR.cats[c] : STR.all,
        onclick: function () { go(c ? { c: c } : {}); },
      }));
    });
    var bar = el("div", { class: "forum-bar" }, [
      tabs,
      el("button", { type: "button", class: "btn btn-primary forum-new", text: STR.newTopic, onclick: function () { go({ new: "1" }); } }),
    ]);
    var list = el("ol", { class: "forum-list" });
    var status = el("p", { class: "forum-status", text: STR.loading, "aria-live": "polite" });
    root.appendChild(bar);
    root.appendChild(list);
    root.appendChild(status);
    loadPage(list, status);
  }

  function loadPage(list, status) {
    var q = new URLSearchParams({ page: String(state.page) });
    if (state.category) q.set("category", state.category);
    api("topics?" + q).then(function (data) {
      status.textContent = "";
      if (!data.topics.length && state.page === 1) status.textContent = STR.empty;
      data.topics.forEach(function (t) {
        var link = el("a", { href: BASE + "?t=" + t.id, class: "forum-item-title", text: t.title, onclick: function (e) {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return;
          e.preventDefault(); go({ t: String(t.id) });
        } });
        list.appendChild(el("li", { class: "forum-item" }, [
          el("div", { class: "forum-item-main" }, [
            el("span", { class: "forum-tag", text: STR.cats[t.category] || t.category }),
            link,
            el("p", { class: "forum-excerpt", text: t.excerpt + (t.excerpt.length >= 220 ? "…" : "") }),
          ]),
          el("div", { class: "forum-item-meta" }, [
            el("span", { text: t.author || STR.anon }),
            el("span", { text: STR.replies(t.reply_count) }),
            stamp(t.last_activity),
          ]),
        ]));
      });
      if (data.more) {
        var btn = el("button", { type: "button", class: "btn btn-ghost forum-more", text: STR.more, onclick: function () {
          btn.remove(); state.page += 1; status.textContent = STR.loading; loadPage(list, status);
        } });
        status.after(btn);
      }
    }).catch(function () { status.textContent = STR.loadError; });
  }

  // ---------- topic ----------
  function showTopic(id) {
    clear();
    root.appendChild(el("button", { type: "button", class: "forum-back", text: STR.back, onclick: function () { go({}); } }));
    var status = el("p", { class: "forum-status", text: STR.loading });
    root.appendChild(status);
    api("topics/" + id).then(function (data) {
      status.remove();
      var t = data.topic;
      document.title = t.title + " · Forum Celah";
      root.appendChild(el("article", { class: "forum-topic" }, [
        el("span", { class: "forum-tag", text: STR.cats[t.category] || t.category }),
        el("h2", { class: "forum-topic-title", text: t.title }),
        el("p", { class: "forum-byline" }, [el("b", { text: t.author || STR.anon }), " · ", stamp(t.created_at)]),
        textBlock(t.body, "forum-body"),
        reportButton("topic", t.id),
      ]));
      var replies = el("section", { class: "forum-replies", "aria-label": STR.repliesTitle }, [
        el("h3", { text: STR.repliesTitle + " (" + data.replies.length + ")" }),
      ]);
      if (!data.replies.length) replies.appendChild(el("p", { class: "forum-status", text: STR.noReplies }));
      data.replies.forEach(function (r) {
        replies.appendChild(el("div", { class: "forum-reply", id: "r" + r.id }, [
          el("p", { class: "forum-byline" }, [el("b", { text: r.author || STR.anon }), " · ", stamp(r.created_at)]),
          textBlock(r.body, "forum-body"),
          reportButton("reply", r.id),
        ]));
      });
      root.appendChild(replies);
      root.appendChild(el("h3", { class: "forum-form-title", text: STR.writeReply }));
      root.appendChild(form({ reply: id }));
    }).catch(function (err) {
      status.textContent = err.code === "not_found" ? STR.notFound : STR.loadError;
    });
  }

  // The button opens a small form in its place, with the same security check as posts.
  function reportButton(kind, id) {
    var btn = el("button", { type: "button", class: "forum-report", text: STR.report, onclick: function () {
      var f = reportForm(kind, id, function () { f.replaceWith(btn); btn.focus(); });
      btn.replaceWith(f);
      f.querySelector("input, button").focus();
    } });
    return btn;
  }

  function reportForm(kind, id, close) {
    var cancel = el("button", { type: "button", class: "btn btn-ghost", text: STR.cancel, onclick: close });
    if (!config.posting) return el("div", { class: "forum-form" }, [el("p", { class: "forum-note", text: STR.closed }), cancel]);
    var reason = el("input", { type: "text", name: "reason", maxlength: "300", autocomplete: "off" });
    var widget = el("div", { class: "forum-captcha" });
    var msg = el("p", { class: "forum-msg", role: "status", "aria-live": "polite" });
    var submit = el("button", { type: "submit", class: "btn btn-primary", text: STR.reportSend });
    var f = el("form", { class: "forum-form", novalidate: true }, [
      field(STR.reportAsk, null, reason), widget, el("div", { class: "forum-actions" }, [submit, cancel]), msg,
    ]);
    var widgetId = null;
    loadTurnstile().then(function (ts) {
      if (f.isConnected) widgetId = ts.render(widget, { sitekey: config.siteKey, language: LANG, theme: "light", size: "flexible" });
    }).catch(function () { msg.textContent = STR.errors.captcha; });
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      msg.className = "forum-msg";
      var token = widgetId !== null && window.turnstile ? window.turnstile.getResponse(widgetId) : "";
      if (!token) { msg.textContent = STR.captchaWait; return; }
      submit.disabled = true;
      api("report", { body: { kind: kind, id: id, reason: reason.value, turnstile: token } })
        .then(function () { f.replaceWith(el("p", { class: "forum-msg ok", role: "status", text: STR.reported })); })
        .catch(function (err) {
          msg.className = "forum-msg error";
          msg.textContent = errorText(err);
          submit.disabled = false;
          window.turnstile.reset(widgetId);
        });
    });
    return f;
  }

  // ---------- forms ----------
  function showForm() {
    clear();
    root.appendChild(el("button", { type: "button", class: "forum-back", text: STR.back, onclick: function () { go({}); } }));
    root.appendChild(el("h2", { class: "forum-form-title", text: STR.newTopic }));
    root.appendChild(form({}));
  }

  function field(label, hint, input) {
    var id = "f-" + Math.random().toString(36).slice(2, 8);
    input.id = id;
    if (hint) input.setAttribute("aria-describedby", id + "-h");
    return el("div", { class: "forum-field" }, [
      el("label", { for: id, text: label }),
      input,
      hint ? el("p", { class: "forum-hint", id: id + "-h", text: hint }) : null,
    ]);
  }

  function form(opts) {
    var isReply = Boolean(opts.reply);
    var f = el("form", { class: "forum-form", novalidate: true });
    if (!config.posting) {
      f.appendChild(el("p", { class: "forum-note", text: STR.closed }));
      return f;
    }
    var category, title;
    if (!isReply) {
      category = el("select", { name: "category", required: true });
      config.categories.forEach(function (c) {
        category.appendChild(el("option", { value: c, text: STR.cats[c], selected: c === state.category }));
      });
      title = el("input", { type: "text", name: "title", required: true, minlength: "5", maxlength: "150", autocomplete: "off" });
      f.appendChild(field(STR.category, null, category));
      f.appendChild(field(STR.title, STR.titleHint, title));
    }
    var body = el("textarea", { name: "body", required: true, rows: isReply ? "5" : "8", maxlength: isReply ? "3000" : "5000" });
    var author = el("input", { type: "text", name: "author", maxlength: "40", autocomplete: "nickname" });
    // Honeypot: hidden from people, filled in by simple spam bots.
    var trap = el("input", { type: "text", name: "website", tabindex: "-1", autocomplete: "off" });
    f.appendChild(field(STR.body, isReply ? STR.replyHint : STR.bodyHint, body));
    f.appendChild(field(STR.name, STR.nameHint, author));
    f.appendChild(el("div", { class: "forum-trap", "aria-hidden": "true" }, [trap]));
    var widget = el("div", { class: "forum-captcha" });
    f.appendChild(widget);
    var msg = el("p", { class: "forum-msg", role: "status", "aria-live": "polite" });
    var submit = el("button", { type: "submit", class: "btn btn-primary", text: STR.submit });
    f.appendChild(el("div", { class: "forum-actions" }, [
      submit,
      isReply ? null : el("button", { type: "button", class: "btn btn-ghost", text: STR.cancel, onclick: function () { go({}); } }),
    ]));
    f.appendChild(msg);

    var widgetId = null;
    loadTurnstile().then(function (ts) {
      widgetId = ts.render(widget, { sitekey: config.siteKey, language: LANG, theme: "light", size: "flexible" });
    }).catch(function () { msg.textContent = STR.errors.captcha; });

    f.addEventListener("submit", function (e) {
      e.preventDefault();
      msg.className = "forum-msg";
      var token = widgetId !== null && window.turnstile ? window.turnstile.getResponse(widgetId) : "";
      if (!token) { msg.textContent = STR.captchaWait; return; }
      var payload = { body: body.value, author: author.value, website: trap.value, turnstile: token, lang: LANG };
      if (!isReply) { payload.category = category.value; payload.title = title.value; }
      submit.disabled = true;
      submit.textContent = STR.sending;
      api(isReply ? "topics/" + opts.reply + "/replies" : "topics", { body: payload })
        .then(function () {
          f.replaceWith(el("p", { class: "forum-msg ok", role: "status", text: isReply ? STR.sentReply : STR.sentTopic }));
        })
        .catch(function (err) {
          msg.className = "forum-msg error";
          msg.textContent = errorText(err);
          submit.disabled = false;
          submit.textContent = STR.submit;
          if (window.turnstile && widgetId !== null) window.turnstile.reset(widgetId);
        });
    });
    return f;
  }

  // ---------- start ----------
  api("config").then(function (c) { config = c; }).catch(function () {}).then(render);
})();
