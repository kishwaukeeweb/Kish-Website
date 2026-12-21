/* Kishwaukee Brewing Co. website: shared code for every page.
   Reads the Google Sheet (see config.js), and handles the menu, open-now status, footer and banner. */
(function () {
  "use strict";

  var CFG = window.KISH_SHEET || { tabs: {} };
  var SAMPLE = window.KISH_SAMPLE || {};
  var DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  // ---------- small helpers ----------
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function yes(v) { return /^(y|yes|true|1|x|on)$/i.test(String(v || "").trim()); }
  function no(v) { return /^(n|no|false|0|off|hide|hidden)$/i.test(String(v || "").trim()); }
  // A picture from the sheet: a file name in the images folder, or an https:// link.
  function img(v) {
    v = String(v || "").trim();
    if (!v) return "";
    if (/^https:\/\//i.test(v)) return v;
    if (/^[\w .()-]+\.(jpe?g|png|webp|gif|svg|avif)$/i.test(v)) return "images/" + encodeURIComponent(v);
    return "";
  }
  function safeUrl(v) {
    v = String(v || "").trim();
    if (!v) return "";
    if (/^(https?:|mailto:|tel:)/i.test(v)) return v;
    if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(v)) return "https://" + v; // "kishwaukeebrewing.com"
    return "";
  }

  // ---------- CSV ----------
  function parseCsv(text) {
    var rows = [], row = [], cell = "", q = false, i, c;
    text = String(text || "").replace(/^﻿/, "");
    for (i = 0; i < text.length; i++) {
      c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    var head = (rows.shift() || []).map(function (h) { return h.trim().toLowerCase().replace(/[\s-]+/g, "_"); });
    return rows.filter(function (r) { return r.some(function (v) { return v.trim() !== ""; }); }).map(function (r) {
      var o = {};
      head.forEach(function (h, j) { if (h) o[h] = (r[j] || "").trim(); });
      return o;
    });
  }

  // ---------- reading the sheet ----------
  function tabUrl(tab) {
    var v = String((CFG.tabs || {})[tab] || "").trim();
    if (/^https:\/\//.test(v)) return v;
    var m = String(CFG.published || "").match(/\/spreadsheets\/d\/e\/([\w-]+)/);
    if (m && /^\d+$/.test(v)) return "https://docs.google.com/spreadsheets/d/e/" + m[1] + "/pub?gid=" + v + "&single=true&output=csv";
    return "";
  }
  var cache = {};
  var OPTIONAL = { sections: true }; // tabs the site works fine without
  // Where each tab's content came from: "sheet" (live), "saved" (last copy this browser saw) or "sample".
  var SOURCES = {}, PROBLEM = "";
  function noteSource(tab, src) {
    SOURCES[tab] = src;
    clearTimeout(noteSource.t);
    noteSource.t = setTimeout(showSource, 50);
  }
  // A small badge in the corner whenever the page is NOT showing the live sheet (or always, with ?source in the address).
  function showSource() {
    var tabs = Object.keys(SOURCES), off = tabs.filter(function (t) { return SOURCES[t] !== "sheet"; });
    var always = /[?&]source\b/.test(location.search);
    var el = document.getElementById("kish-source");
    if (!off.length && !always) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("div"); el.id = "kish-source"; document.body.appendChild(el); }
    var sample = off.filter(function (t) { return SOURCES[t] === "sample"; }), saved = off.filter(function (t) { return SOURCES[t] === "saved"; });
    el.className = off.length ? "warn" : "ok";
    el.textContent = !off.length ? "Live from the Google Sheet (" + tabs.length + " tabs)"
      : (sample.length ? "Sample data, not the Google Sheet: " + sample.join(", ") + ". " : "") +
        (saved.length ? "Couldn't reach the Google Sheet, showing the last saved copy: " + saved.join(", ") + "." : "") +
        (PROBLEM ? " Why: " + PROBLEM + "." : "");
  }
  // Resolves to an array of row objects. Falls back to the last copy this browser saw, then to the sample data.
  function load(tab) {
    if (cache[tab]) return cache[tab];
    var url = tabUrl(tab), key = "kish:" + tab;
    var sample = function () { return parseCsv(SAMPLE[tab] || ""); };
    var p;
    if (!url && OPTIONAL[tab] && CFG.published) p = Promise.resolve([]);
    else if (!url) p = Promise.resolve(sample()).then(function (r) {
      if (!PROBLEM) PROBLEM = CFG.published ? "config.js has no number for some tabs" : "config.js has no Google Sheet link (pull the latest from GitHub)";
      noteSource(tab, "sample"); return r;
    });
    else {
      p = fetch(url, { cache: "no-cache" }).then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.text();
      }).then(function (t) {
        if (/^\s*<(!doctype|html)/i.test(t)) throw new Error("got a web page, not CSV");
        try { localStorage.setItem(key, t); } catch (e) { /* private mode */ }
        noteSource(tab, "sheet");
        return parseCsv(t);
      }).catch(function (e) {
        console.warn("Kishwaukee site: couldn't read the " + tab + " tab (" + e.message + "); using a saved copy.");
        if (!PROBLEM) PROBLEM = "the browser couldn't read the sheet (" + e.message + (location.protocol === "file:" ? "; page opened as a file" : "") + ")";
        var saved = null;
        try { saved = localStorage.getItem(key); } catch (e2) { /* ignore */ }
        noteSource(tab, saved ? "saved" : "sample");
        return saved ? parseCsv(saved) : sample();
      });
    }
    cache[tab] = p;
    return p;
  }

  // ---------- times and dates (all in Woodstock time) ----------
  // "2 pm", "2:30 PM", "14:00", "noon", "midnight" -> 14, 14.5 ... ; blank -> null; unreadable -> NaN
  function parseTime(v) {
    v = String(v || "").trim().toLowerCase().replace(/\./g, "");
    if (!v || /^(closed|-)$/.test(v)) return null;
    if (v === "noon") return 12;
    if (v === "midnight") return 24;
    var m = v.match(/^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*(am|pm|a|p)?$/);
    if (!m) return NaN;
    var h = +m[1], min = m[2] ? +m[2] : 0, ap = m[3];
    if (h > 24 || min > 59 || (ap && h > 12)) return NaN;
    if (ap && ap[0] === "p" && h < 12) h += 12;
    if (ap && ap[0] === "a" && h === 12) h = 0;
    return h + min / 60;
  }
  // 2026-12-24, 12/24/2026, 12/24/26, "Dec 24, 2026" -> "2026-12-24" (or "")
  var MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  function parseDate(v) {
    v = String(v || "").trim();
    var m, y, mo, d;
    if ((m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/))) { mo = +m[1]; d = +m[2]; y = +m[3]; if (y < 100) y += 2000; }
    else if ((m = v.match(/^(?:[a-z]+,?\s+)?([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})$/i))) { mo = MONTHS.indexOf(m[1].toLowerCase()) + 1; d = +m[2]; y = +m[3]; }
    else return "";
    if (!mo || mo > 12 || !d || d > 31) return "";
    return y + "-" + String(mo).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  }
  function fmt(h) {
    h = ((h % 24) + 24) % 24;
    if (h === 12) return "noon";
    if (h === 0) return "midnight";
    var m = Math.round((h % 1) * 60);
    return (Math.floor(h) % 12 || 12) + (m ? ":" + String(m).padStart(2, "0") : "") + (h < 12 ? " am" : " pm");
  }
  function fmtShort(h) { return fmt(h).replace(" ", "").replace(":00", ""); }
  function range(s) { return s ? fmt(s[0]) + " – " + fmt(s[1]) : "Closed"; }
  function now() {
    try {
      var o = {};
      new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "numeric", minute: "numeric", hourCycle: "h23" })
        .formatToParts(new Date()).forEach(function (p) { o[p.type] = p.value; });
      return { day: DAY.indexOf(o.weekday), hour: +o.hour + +o.minute / 60, iso: o.year + "-" + o.month + "-" + o.day };
    } catch (e) {
      var d = new Date();
      return { day: d.getDay(), hour: d.getHours() + d.getMinutes() / 60, iso: d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") };
    }
  }
  function addDays(iso, n) {
    var p = iso.split("-").map(Number);
    return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10);
  }
  function dateParts(iso) {
    var p = iso.split("-").map(Number), d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    var o = function (opt) { opt.timeZone = "UTC"; return d.toLocaleDateString("en-US", opt); };
    return { dow: o({ weekday: "short" }), dowLong: o({ weekday: "long" }), mon: o({ month: "short" }), day: p[2], long: o({ weekday: "long", month: "long", day: "numeric" }), medium: o({ weekday: "short", month: "short", day: "numeric" }) };
  }
  function relDay(iso) {
    var t = now().iso;
    if (iso === t) return "Today";
    if (iso === addDays(t, 1)) return "Tomorrow";
    return dateParts(iso).medium;
  }
  function timeSpan(a, b) {
    var s = parseTime(a), e = parseTime(b);
    if (s == null || isNaN(s)) return "";
    return fmtShort(s) + (e != null && !isNaN(e) ? "–" + fmtShort(e) : "");
  }

  // ---------- hours ----------
  var HOURS = { week: [[12, 20], [14, 20], [14, 20], [14, 22], [14, 22], [14, 22], [12, 22]], special: [] };
  function buildHours(rows) {
    var week = Array(7).fill(null), special = [], today = now().iso;
    rows.forEach(function (r) {
      var day = String(r.day || "").trim();
      if (!day) return;
      var o = parseTime(r.open), c = parseTime(r.close), span = null;
      if (o != null && c != null && !isNaN(o) && !isNaN(c)) span = [o, c <= o ? c + 24 : c];
      else if (o != null || c != null) return; // half-filled or unreadable: skip the row
      var iso = parseDate(day);
      if (iso) { if (iso >= today && !no(r.show)) special.push({ date: iso, hours: span, note: r.note || "" }); return; }
      var idx = DAYS.findIndex(function (d) { return d.toLowerCase().indexOf(day.toLowerCase().slice(0, 3)) === 0; });
      if (idx >= 0) week[idx] = span;
    });
    special.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    return { week: week, special: special };
  }
  function hoursOn(iso, weekday) {
    for (var i = 0; i < HOURS.special.length; i++) if (HOURS.special[i].date === iso) return HOURS.special[i];
    return { hours: HOURS.week[weekday], note: "" };
  }
  function status() {
    var n = now();
    var y = hoursOn(addDays(n.iso, -1), (n.day + 6) % 7).hours;
    if (y && y[1] > 24 && n.hour < y[1] - 24) return { open: true, text: "Open now", sub: "until " + fmt(y[1]) };
    var t = hoursOn(n.iso, n.day);
    if (t.hours && n.hour >= t.hours[0] && n.hour < t.hours[1]) return { open: true, text: "Open now", sub: "until " + fmt(t.hours[1]) + (t.note ? " · " + t.note : "") };
    if (t.hours && n.hour < t.hours[0]) return { open: false, text: "Closed", sub: "opens " + fmt(t.hours[0]) + " today" + (t.note ? " · " + t.note : "") };
    for (var k = 1; k <= 7; k++) {
      var d = (n.day + k) % 7, h = hoursOn(addDays(n.iso, k), d).hours;
      if (h) return { open: false, text: "Closed", sub: "opens " + (k === 1 ? "tomorrow" : DAYS[d]) + " at " + fmt(h[0]) };
    }
    return { open: false, text: "Closed", sub: "" };
  }
  function weekRows() {
    var order = [1, 2, 3, 4, 5, 6, 0], rows = [];
    order.forEach(function (d) {
      var last = rows[rows.length - 1], key = range(HOURS.week[d]);
      if (last && last.key === key) last.days.push(d); else rows.push({ key: key, days: [d] });
    });
    return rows.map(function (r) {
      return { label: r.days.length === 1 ? DAYS[r.days[0]] : DAY[r.days[0]] + " – " + DAY[r.days[r.days.length - 1]], hours: r.key, days: r.days };
    });
  }

  // ---------- info ----------
  var INFO = {};
  function buildInfo(rows) {
    var o = {};
    rows.forEach(function (r) { var k = String(r.key || "").trim().toLowerCase().replace(/\s+/g, "_"); if (k) o[k] = String(r.value || "").trim(); });
    return o;
  }
  function links(info) {
    var addr = [info.address, info.city].filter(Boolean).join(", ");
    return {
      phone: info.phone ? "tel:+1" + info.phone.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "") : "",
      email: info.email ? "mailto:" + info.email : "",
      facebook: safeUrl(info.facebook), instagram: safeUrl(info.instagram), untappd: safeUrl(info.untappd), newsletter: safeUrl(info.newsletter),
      directions: addr ? "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent("Kishwaukee Brewing Co, " + addr) : ""
    };
  }

  // ---------- page chrome: status pill, footer, banner, menu ----------
  function paintStatus() {
    var s = status();
    document.querySelectorAll("[data-status]").forEach(function (el) {
      el.innerHTML = '<span class="dot"></span><b>' + esc(s.text) + "</b>" + (s.sub ? "<span>" + esc(s.sub) + "</span>" : "");
      el.classList.toggle("is-open", s.open);
    });
    var today = now().day;
    document.querySelectorAll("[data-hours]").forEach(function (el) {
      var full = el.dataset.hours === "full";
      var html = weekRows().map(function (r) {
        return '<li class="' + (r.days.indexOf(today) >= 0 ? "today" : "") + '"><span>' + esc(r.label) + "</span><span>" + esc(r.hours) + "</span></li>";
      }).join("");
      if (full && HOURS.special.length) {
        html += '<li class="sp-head"><span>Special hours</span></li>' + HOURS.special.slice(0, 5).map(function (s) {
          return '<li class="special"><span>' + esc(dateParts(s.date).medium) + (s.note ? "<small>" + esc(s.note) + "</small>" : "") + "</span><span>" + esc(range(s.hours)) + "</span></li>";
        }).join("");
      }
      el.innerHTML = html;
    });
  }
  // Beers tab "type" column: Draft (blank = Draft), Bottle, Can, To Go, Other; several allowed ("Draft, To Go").
  function serveKinds(v) {
    var out = {};
    list(String(v || "").replace(/\//g, ",")).forEach(function (t) {
      t = t.toLowerCase().replace(/[^a-z]/g, "");
      if (!t) return;
      if (/togo|takeout|takehome|carryout|growler|crowler|package|sixpack|4pack|pack/.test(t)) out.togo = true;
      else if (/draft|draught|tap|keg/.test(t)) out.draft = true;
      else out.pour = true; // bottle, bottle pour, can, cask, other…
    });
    if (!out.togo && !out.pour) out.draft = true;
    return out;
  }
  // The taproom's beers come straight from the Beers tab: available draft beers are "On draft",
  // available To Go beers are "Bottles" (show = no or on_tap = no leaves a beer out).
  function taproomBeers(beerRows) {
    var draft = [], bottles = [];
    (beerRows || []).forEach(function (b) {
      if (!b.name || no(b.show) || !yes(b.on_tap)) return;
      var k = serveKinds(b.type || b.serve || b.served);
      if (k.draft) draft.push(b.name);
      if (k.togo) bottles.push(b.name);
    });
    return { draft: draft, bottles: bottles };
  }

  // ----- Places tab: the distributor's report -----
  // Turns a distributor line like "KISHWAUKEE IPA 4/6PK BTL" into "IPA" and says whether it's draft
  // (BBL / keg) or bottles (PK / BTL / case). The beer name is kept as the Places tab has it (only the
  // brand prefix, the package and ALL CAPS are tidied), so a bar's own name for a beer is what shows.
  function beerItem(raw) {
    var t = String(raw || "").trim(), up = t.toUpperCase(), kind = "";
    if (/\bBBL\b|\bKEGS?\b|DRAFT|DRAUGHT|\b1\/[26]\b/.test(up)) kind = "draft";
    else if (/\d+\s*\/\s*\d+\s*PK|\bPK\b|\bBTLS?\b|BOTTLE|\bCASE\b|\bCANS?\b|\d+\s*OZ/.test(up)) kind = "bottles";
    var name = t.replace(/^\s*kishwaukee\s+(brewing\s+(co\.?|company)\s+)?/i, "")
      .replace(/\s+(\d+\s*\/\s*\d+\s*(pk|bbl)?|\d+\s*pk|pk|btls?|bbl|kegs?|case|cans?|\d+\s*oz|bottles?|\s)+$/i, "").trim();
    if (!name) name = t;
    var best = name === name.toUpperCase() ? name.toLowerCase().replace(/\b[a-z]+/g, function (w) { return w.length <= 2 || /^(ipa|ipl|esb|dipa|neipa|apa)$/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1); }) : name;
    return { name: best, kind: kind };
  }

  // Several rows for the same place (same name, and same street address when both rows have one) become one
  // place, with all their beers combined. Distributor lines are tidied with beerItem() above.
  // Other columns: the first filled-in value wins; "verified" keeps the newest date; active = no on any row hides it.
  function mergePlaces(rows) {
    var out = [], byName = {};
    var norm = function (v) { return String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, ""); };
    var street = function (a) { return norm(String(a || "").split(",")[0]); };
    var add = function (arr, v) { if (v && !arr.some(function (x) { return x.toLowerCase() === v.toLowerCase(); })) arr.push(v); };
    rows.forEach(function (r) {
      if (!r.name) return;
      var n = norm(r.name), st = street(r.address), list0 = byName[n] || (byName[n] = []);
      var p = list0.filter(function (q) { return !st || !q._st || q._st === st; })[0];
      if (!p) { p = { _draft: [], _bottles: [], _st: st }; list0.push(p); out.push(p); }
      if (!p._st && st) p._st = st;
      Object.keys(r).forEach(function (k) {
        if (k === "verified") { var d = parseDate(r[k]); if (d && (!p._ver || d > p._ver)) { p._ver = d; p.verified = r[k]; } }
        else if (k === "active") { if (no(r[k])) p.active = "no"; else if (!p.active) p.active = r[k]; }
        else if (!p[k] && r[k]) p[k] = r[k];
      });
      var put = function (v, col) { var b = beerItem(v); add(b.kind === "bottles" ? p._bottles : b.kind === "draft" ? p._draft : col, b.name); };
      list(r.draft).forEach(function (v) { put(v, p._draft); });
      list(r.bottles).forEach(function (v) { put(v, p._bottles); });
      var beer = String(r.beer || r.product || r.item || "").trim();
      if (beer) put(beer + " " + String(r.package || r.format || r.container || r.size || ""), p._draft);
    });
    return out.map(function (p) { p.draft = p._draft.join(", "); p.bottles = p._bottles.join(", "); return p; });
  }

  // Phone numbers: 18151234567, 815.123.4567 etc. show as (815) 123-4567. Anything else stays as typed.
  function phone(v) {
    var raw = String(v || "").trim(), d = raw.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
    return d.length === 10 ? "(" + d.slice(0, 3) + ") " + d.slice(3, 6) + "-" + d.slice(6) : raw;
  }
  function paintInfo() {
    var info = INFO, l = links(info);
    document.querySelectorAll("[data-info]").forEach(function (el) {
      var v = info[el.dataset.info];
      if (v) el.textContent = el.dataset.info === "phone" ? phone(v) : v;
    });
    document.querySelectorAll("[data-link]").forEach(function (a) {
      var v = l[a.dataset.link];
      if (v) { a.href = v; a.hidden = false; } else if (a.dataset.hideEmpty != null) a.hidden = true;
    });
    var bar = document.querySelector("[data-announcement]");
    if (bar && info.announcement) { bar.querySelector("p").textContent = info.announcement; bar.hidden = false; }
  }

  function menu() {
    var btn = document.querySelector(".menu-btn"), panel = document.getElementById("menu");
    if (!btn || !panel) return;
    function set(open) {
      document.body.classList.toggle("menu-open", open);
      btn.setAttribute("aria-expanded", String(open));
      btn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      panel.setAttribute("aria-hidden", String(!open));
      if (open) { var first = panel.querySelector("a"); if (first) first.focus(); }
    }
    btn.addEventListener("click", function () { set(!document.body.classList.contains("menu-open")); });
    panel.addEventListener("click", function (e) { if (e.target.closest("a")) set(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && document.body.classList.contains("menu-open")) { set(false); btn.focus(); } });
  }
  function header() {
    var h = document.querySelector(".site-header");
    if (!h) return;
    var f = function () { h.classList.toggle("scrolled", window.scrollY > 24); };
    window.addEventListener("scroll", f, { passive: true });
    f();
  }
  // Fade sections in as they scroll into view.
  function reveal(root) {
    var els = (root || document).querySelectorAll(".reveal:not(.shown)");
    if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      els.forEach(function (e) { e.classList.add("shown"); });
      return;
    }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("shown"); io.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -8% 0px" });
    els.forEach(function (e) { io.observe(e); });
  }

  // Beers listed at a place: "India Pale Ale, Pilsner" -> ["India Pale Ale", "Pilsner"]
  function list(v) { return String(v || "").split(/[,;\n]/).map(function (s) { return s.trim(); }).filter(Boolean); }

  window.Kish = {
    esc: esc, phone: phone, mergePlaces: mergePlaces, serveKinds: serveKinds, taproomBeers: taproomBeers, fitToday: fitToday, yes: yes, no: no, img: img, safeUrl: safeUrl, parseCsv: parseCsv, load: load, list: list,
    parseTime: parseTime, parseDate: parseDate, fmt: fmt, fmtShort: fmtShort, timeSpan: timeSpan, now: now, addDays: addDays,
    dateParts: dateParts, relDay: relDay, status: status, links: links, reveal: reveal,
    info: function () { return INFO; },
    special: function (iso) { for (var i = 0; i < HOURS.special.length; i++) if (HOURS.special[i].date === iso) return HOURS.special[i]; return null; },
    sources: function () { return SOURCES; },
    ready: null
  };

  document.querySelectorAll("[data-year]").forEach(function (el) { el.textContent = new Date().getFullYear(); });
  menu();
  header();
  paintStatus();
  setInterval(paintStatus, 60000);

  // Sections tab: turn parts of the home page on and off, and rename their headings.
  // section | show (yes/no) | heading (optional new title)
  // The bar under the big photo has as many columns as it has boxes showing.
  function fitToday() {
    document.querySelectorAll(".today-card").forEach(function (c) {
      var n = Array.prototype.filter.call(c.children, function (x) { return !x.hidden; }).length;
      c.style.setProperty("--cols", Math.max(n, 1));
    });
  }
  function applySections(rows) {
    var order = {};
    rows.forEach(function (r) {
      var key = String(r.section || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      key = { "on-tap-now": "on-tap", tap: "on-tap", taps: "on-tap", photos: "gallery", "visit-hours": "visit", hours: "visit", trucks: "food-trucks",
        "our-story": "story", about: "story", "beer-finder": "finder", "today-bar": "today" }[key] || key;
      if (!key) return;
      var off = no(r.show), heading = String(r.heading || "").trim();
      var num = parseFloat(String(r.order || "").replace(/[^0-9.]/g, ""));
      if (isFinite(num)) order[key] = num;
      document.querySelectorAll('[data-section="' + key + '"]').forEach(function (el) {
        if (off) { el.dataset.off = ""; el.hidden = true; }
        var h = heading && el.querySelector("h2");
        if (h) h.textContent = heading;
      });
      document.querySelectorAll('[data-menu="' + key + '"]').forEach(function (li) {
        li.hidden = off;
        var a = heading && li.querySelector("a");
        if (a) a.lastChild.textContent = heading;
      });
    });
    if (Object.keys(order).length) {
      // Put home-page sections (and their menu links) in the sheet's "order".
      // Sections with no number keep their usual place among the others.
      var sortIn = function (parent, items, keyOf) {
        if (!parent || !items.length) return;
        var anchor = items[items.length - 1].nextSibling;
        items.map(function (el, i) {
          var k = keyOf(el);
          return { el: el, o: k in order ? order[k] : i + 1, i: i };
        }).sort(function (a, b) { return a.o - b.o || a.i - b.i; })
          .forEach(function (x) { parent.insertBefore(x.el, anchor); });
      };
      var main = document.getElementById("main");
      if (main) sortIn(main, Array.prototype.filter.call(main.children, function (el) {
        return el.matches("section[data-section]");
      }), function (el) { return el.dataset.section; });
      var ul = document.querySelector(".menu-links");
      if (ul) sortIn(ul, Array.prototype.slice.call(ul.querySelectorAll(":scope > li[data-menu]")),
        function (li) { return li.dataset.menu; });
    }
    // Boxes in the bar under the big photo that belong to a hidden section go too (e.g. Food truck).
    document.querySelectorAll("[data-needs]").forEach(function (el) {
      var sec = document.querySelector('[data-section="' + el.dataset.needs + '"]');
      if (sec && sec.dataset.off != null) el.hidden = true;
    });
    fitToday();
    var n = 0; // renumber the menu so hidden sections leave no gaps
    document.querySelectorAll(".menu-links li[data-menu]").forEach(function (li) {
      if (!li.hidden) { var sm = li.querySelector("small"); if (sm) sm.textContent = String(++n).padStart(2, "0"); }
    });
  }
  window.Kish.sectionsReady = load("sections").then(applySections).catch(function () {});

  window.Kish.ready = Promise.all([load("hours"), load("info")]).then(function (r) {
    var h = buildHours(r[0]);
    if (h.week.some(Boolean)) HOURS = h;
    INFO = buildInfo(r[1]);
    paintStatus();
    paintInfo();
    return INFO;
  });
  reveal();
})();
