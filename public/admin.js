// Moderation page for the forum (/forum/admin/). The password is kept only in
// this browser tab (sessionStorage) and sent as a Bearer token.
(function () {
  var root = document.getElementById("admin-app");
  if (!root) return;
  var KEY = "celah-admin";
  var CATS = { pemakaian: "Pemakaian aplikasi", instalasi: "Instalasi", "research-gap": "Diskusi research gap", saran: "Saran fitur", lainnya: "Lainnya" };

  function token() { try { return sessionStorage.getItem(KEY) || ""; } catch (e) { return ""; } }
  function setToken(v) { try { v ? sessionStorage.setItem(KEY, v) : sessionStorage.removeItem(KEY); } catch (e) {} }

  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === "text") n.textContent = v;
      else if (k === "class") n.className = v;
      else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    });
    (children || []).forEach(function (c) { if (c) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function clear() { while (root.firstChild) root.removeChild(root.firstChild); }
  function when(ms) { return new Date(ms).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" }); }

  function api(path, body) {
    return fetch("/api/admin/" + path, {
      method: body ? "POST" : "GET",
      headers: Object.assign({ Authorization: "Bearer " + token() }, body ? { "Content-Type": "application/json" } : {}),
      body: body ? JSON.stringify(body) : undefined,
      credentials: "same-origin",
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) { var e = new Error(d.error || "http"); e.code = d.error; e.status = r.status; throw e; }
        return d;
      });
    });
  }

  function login(message) {
    clear();
    var input = el("input", { type: "password", id: "admin-pass", autocomplete: "current-password", required: true });
    var f = el("form", { class: "forum-form admin-login" }, [
      el("div", { class: "forum-field" }, [el("label", { for: "admin-pass", text: "Kata sandi moderator" }), input]),
      el("div", { class: "forum-actions" }, [el("button", { type: "submit", class: "btn btn-primary", text: "Masuk" })]),
      message ? el("p", { class: "forum-msg error", text: message }) : null,
    ]);
    f.addEventListener("submit", function (e) { e.preventDefault(); setToken(input.value.trim()); load(); });
    root.appendChild(f);
    input.focus();
  }

  function act(kind, id, action, confirmText) {
    if (confirmText && !window.confirm(confirmText)) return;
    api("moderate", { kind: kind, id: id, action: action }).then(load).catch(handle);
  }
  function buttons(kind, id, opts) {
    opts = opts || {};
    return el("div", { class: "admin-actions" }, [
      opts.approve === false ? null : el("button", { type: "button", class: "btn btn-primary", text: "Setujui", onclick: function () { act(kind, id, "approve"); } }),
      opts.reject === false ? null : el("button", { type: "button", class: "btn btn-ghost", text: "Tolak", onclick: function () { act(kind, id, "reject"); } }),
      el("button", { type: "button", class: "btn btn-ghost admin-danger", text: "Hapus permanen", onclick: function () {
        act(kind, id, "delete", kind === "topic" ? "Hapus topik ini beserta semua balasannya? Tidak bisa dibatalkan." : "Hapus balasan ini? Tidak bisa dibatalkan.");
      } }),
    ]);
  }
  function text(body) { return el("pre", { class: "admin-text", text: body }); }

  function section(title, count, items) {
    var s = el("section", { class: "admin-section" }, [el("h2", { text: title + " (" + count + ")" })]);
    if (!count) s.appendChild(el("p", { class: "forum-status", text: "Tidak ada." }));
    items.forEach(function (i) { s.appendChild(i); });
    return s;
  }

  function render(d) {
    clear();
    root.appendChild(el("div", { class: "admin-top" }, [
      el("button", { type: "button", class: "btn btn-ghost", text: "Muat ulang", onclick: load }),
      el("button", { type: "button", class: "btn btn-ghost", text: "Keluar", onclick: function () { setToken(""); login(); } }),
    ]));
    root.appendChild(section("Topik menunggu", d.topics.length, d.topics.map(function (t) {
      return el("article", { class: "admin-card" }, [
        el("p", { class: "admin-meta", text: (CATS[t.category] || t.category) + " · " + (t.author || "Anonim") + " · " + when(t.created_at) + " · " + t.lang.toUpperCase() }),
        el("h3", { text: t.title }), text(t.body), buttons("topic", t.id),
      ]);
    })));
    root.appendChild(section("Balasan menunggu", d.replies.length, d.replies.map(function (r) {
      return el("article", { class: "admin-card" }, [
        el("p", { class: "admin-meta" }, [
          "Untuk topik: ", el("a", { href: "/forum/?t=" + r.topic_id, target: "_blank", rel: "noopener", text: r.topic_title }),
          " · " + (r.author || "Anonim") + " · " + when(r.created_at),
        ]),
        text(r.body), buttons("reply", r.id),
      ]);
    })));
    root.appendChild(section("Laporan pengguna", d.reports.length, d.reports.map(function (r) {
      return el("article", { class: "admin-card admin-report" }, [
        el("p", { class: "admin-meta" }, [
          (r.kind === "topic" ? "Topik" : "Balasan") + " · dilaporkan " + when(r.created_at) + " · ",
          r.topic_id ? el("a", { href: "/forum/?t=" + r.topic_id, target: "_blank", rel: "noopener", text: "lihat topik" }) : "",
        ]),
        el("p", { class: "admin-reason", text: "Alasan: " + (r.reason || "(tidak diisi)") }),
        text(r.content || "(konten sudah dihapus)"),
        el("div", { class: "admin-actions" }, [
          el("button", { type: "button", class: "btn btn-ghost", text: "Abaikan laporan", onclick: function () { act("report", r.id, "dismiss"); } }),
          el("button", { type: "button", class: "btn btn-ghost", text: "Sembunyikan konten", onclick: function () { act(r.kind, r.target_id, "reject"); } }),
          el("button", { type: "button", class: "btn btn-ghost admin-danger", text: "Hapus permanen", onclick: function () { act(r.kind, r.target_id, "delete", "Hapus konten ini? Tidak bisa dibatalkan."); } }),
        ]),
      ]);
    })));
    root.appendChild(section("Topik terbaru yang sudah tayang", d.recent.length, d.recent.map(function (t) {
      return el("article", { class: "admin-card admin-compact" }, [
        el("p", { class: "admin-meta", text: (CATS[t.category] || t.category) + " · " + (t.author || "Anonim") + " · " + t.reply_count + " balasan · " + when(t.created_at) }),
        el("a", { href: "/forum/?t=" + t.id, target: "_blank", rel: "noopener", text: t.title }),
        buttons("topic", t.id, { approve: false, reject: true }),
      ]);
    })));
  }

  function handle(err) {
    if (err.code === "unauthorized") { setToken(""); login("Kata sandi salah."); }
    else if (err.code === "rate_limited") login("Terlalu banyak percobaan gagal. Coba lagi dalam 1 jam.");
    else if (err.code === "access_required") login("Sesi login email belum ada atau sudah berakhir. Muat ulang halaman ini untuk masuk lagi lewat kode email.");
    else if (err.code === "access_unconfigured") login("Moderasi dinonaktifkan: ACCESS_TEAM_DOMAIN dan ACCESS_AUD belum diatur di Cloudflare.");
    else if (err.code === "admin_disabled") login("Moderasi belum diaktifkan: ADMIN_TOKEN belum diatur di Cloudflare.");
    else window.alert("Gagal: " + (err.code || err.message));
  }

  function load() {
    if (!token()) return login();
    api("queue").then(render).catch(handle);
  }
  load();
})();
