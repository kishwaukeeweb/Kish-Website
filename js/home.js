/* Home page: fills each section from its tab of the Google Sheet. */
(function () {
  "use strict";
  var K = window.Kish, esc = K.esc;
  var FAM = { ale: "Ale", lager: "Lager", sour: "Sour", stout: "Stout" };

  function $(sel) { return document.querySelector(sel); }
  function sectionEmpty(el, msg) { el.innerHTML = '<li class="empty">' + msg + "</li>"; }
  // ----- Dates for Events and Food Trucks -----
  // date:      one date, or several separated by commas (2026-12-19, 2027-01-08) for events with no pattern
  // repeat:    blank, "weekly", "every 2 weeks" or "monthly" (same weekday, e.g. every 2nd Tuesday), starting from the first date
  // until:     last date a repeat runs (blank = keeps going)
  // show:      "no" hides the row
  // show_from: the row stays hidden until this date
  // canceled:  "yes" cancels every date in the row; or list the canceled dates
  function dateList(v) {
    return String(v || "").split(/[;\n]|,(?!\s*\d{4}\s*(?:$|[,;\n]))/).map(function (x) { return K.parseDate(x); }).filter(Boolean);
  }
  function isoAdd(iso, n) { return K.addDays(iso, n); }
  function nthWeekday(iso) {
    var p = iso.split("-").map(Number), d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    return { dow: d.getUTCDay(), nth: Math.ceil(p[2] / 7), last: p[2] + 7 > new Date(Date.UTC(p[0], p[1], 0)).getUTCDate() };
  }
  function monthDay(y, m, dow, nth, last) { // nth weekday of a month (or the last one)
    var days = new Date(Date.UTC(y, m, 0)).getUTCDate(), first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    var day = 1 + ((dow - first + 7) % 7) + (nth - 1) * 7;
    if (last || day > days) { day = 1 + ((dow - first + 7) % 7); while (day + 7 <= days) day += 7; }
    return y + "-" + String(m).padStart(2, "0") + "-" + String(day).padStart(2, "0");
  }
  // Every date the row happens from today through `horizon` days ahead (or until the "until" date).
  function occurrences(r, horizon) {
    var today = K.now().iso, end = isoAdd(today, horizon), until = K.parseDate(r.until);
    if (until && until < end) end = until;
    var dates = dateList(r.date), rep = String(r.repeat || "").toLowerCase(), out = [];
    if (!dates.length) return out;
    if (/week|month|daily|every/.test(rep) && dates.length) {
      var start = dates[0], step = /2|two|other|bi/.test(rep) ? 14 : 7;
      if (/month/.test(rep)) {
        var w = nthWeekday(start), p = start.split("-").map(Number), y = p[0], m = p[1];
        for (var i = 0; i < 60; i++) {
          var iso = monthDay(y, m, w.dow, w.nth, w.last);
          if (iso > end) break;
          if (iso >= start && iso >= today) out.push(iso);
          m++; if (m > 12) { m = 1; y++; }
        }
      } else {
        if (/daily|every day/.test(rep)) step = 1;
        var cur = start;
        if (cur < today) { // jump ahead to the first date on or after today
          var a = cur.split("-").map(Number), t = today.split("-").map(Number);
          var gap = Math.round((Date.UTC(t[0], t[1] - 1, t[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 864e5);
          cur = isoAdd(cur, Math.ceil(gap / step) * step);
        }
        for (var k = 0; k < 400 && cur <= end; k++) { out.push(cur); cur = isoAdd(cur, step); }
      }
      dates.slice(1).forEach(function (x) { if (x >= today && x <= end && out.indexOf(x) < 0) out.push(x); }); // extra one-off dates
    } else {
      dates.forEach(function (x) { if (x >= today && (!until || x <= until)) out.push(x); });
    }
    return out.sort();
  }
  function visible(r) {
    if (K.no(r.show)) return false;
    var from = K.parseDate(r.show_from);
    return !(from && K.now().iso < from);
  }
  function canceledOn(r, iso) {
    if (K.yes(r.canceled)) return true;
    return dateList(r.canceled).indexOf(iso) >= 0;
  }
  function repeatLabel(r, iso) {
    var rep = String(r.repeat || "").toLowerCase(), d = K.dateParts(iso);
    if (!rep) return "";
    if (/daily|every day/.test(rep)) return "Every day";
    if (/month/.test(rep)) {
      var w = nthWeekday(dateList(r.date)[0] || iso);
      return "Every " + (w.last && w.nth > 4 ? "last" : ["", "1st", "2nd", "3rd", "4th", "5th"][w.nth]) + " " + d.dowLong + " of the month";
    }
    if (/2|two|other|bi/.test(rep)) return "Every other " + d.dowLong;
    if (/week|every/.test(rep)) return "Every " + d.dowLong;
    return "";
  }

  // ----- Hero and info-driven pictures -----
  K.ready.then(function (info) {
    var h = K.img(info.hero_image), v = K.img(info.visit_image);
    if (h) $("[data-hero]").src = h;
    if (v) $("[data-visit-img]").src = v;
  });

  // The Beers tab's "type" column says how a beer is served: Draft (blank = Draft), Bottle, Can, To Go, Other.
  // Several are allowed, e.g. "Draft, To Go". Draft beers are the tap cards; Bottle/Can/Other go under
  // "Bottle pours & other"; To Go goes under "Bottles to go". on_tap = no puts the beer under "Gone for now".
  function serveKinds(v) {
    var out = {};
    K.list(String(v || "").replace(/\//g, ",")).forEach(function (t) {
      t = t.toLowerCase().replace(/[^a-z]/g, "");
      if (!t) return;
      if (/togo|takeout|takehome|carryout|growler|crowler|package|sixpack|4pack|pack/.test(t)) out.togo = true;
      else if (/draft|draught|tap|keg/.test(t)) out.draft = true;
      else out.pour = true; // bottle, bottle pour, can, cask, other…
    });
    if (!out.togo && !out.pour) out.draft = true;
    return out;
  }

  // ----- Beers + Places (tap list links to the beer finder) -----
  Promise.all([K.load("beers"), K.load("places")]).then(function (r) {
    var beers = r[0].filter(function (b) { return b.name && !K.no(b.show); }).map(function (b) {
      var fam = String(b.family || "").toLowerCase().trim(), abv = parseFloat(String(b.abv || "").replace("%", "")), ibu = parseFloat(b.ibu);
      return { name: b.name, style: b.style || "", fam: FAM[fam] ? fam : "ale", abv: isFinite(abv) ? abv : null, ibu: isFinite(ibu) ? ibu : null, on: K.yes(b.on_tap), desc: b.description || "",
        serve: serveKinds(b.type || b.serve || b.served), qty: String(b.quantity || b.qty || b.size || "").trim(),
        maker: String(b.manufacturer || b.maker || b.made_by || b.brand || "").trim() };
    });
    var places = K.mergePlaces(r[1], r[0].map(function (b) { return b.name; }).filter(Boolean)).filter(function (p) { return p.name && !K.no(p.active); });
    var elsewhere = {};
    places.forEach(function (p) {
      if (String(p.type).toLowerCase() === "taproom") return;
      K.list(p.draft).concat(K.list(p.bottles)).forEach(function (n) { elsewhere[n.toLowerCase()] = true; });
    });
    document.querySelectorAll("[data-placecount]").forEach(function (el) { el.textContent = places.length; });

    var avail = beers.filter(function (b) { return b.on; }), gone = beers.filter(function (b) { return !b.on; });
    var on = avail.filter(function (b) { return b.serve.draft; });
    var list = $("[data-taplist]"), filter = "all";
    document.querySelectorAll("[data-tapcount]").forEach(function (el) { el.textContent = on.length; });
    var togoN = avail.filter(function (b) { return b.serve.togo; }).length;
    document.querySelectorAll("[data-togocount]").forEach(function (el) { el.textContent = togoN; });
    document.querySelectorAll("[data-togoword]").forEach(function (el) { el.textContent = togoN === 1 ? "bottle" : "bottles"; });
    document.querySelectorAll("[data-open-togo]").forEach(function (a) {
      a.addEventListener("click", function () { var d = document.getElementById("bottles-to-go"); if (d) d.open = true; });
    });

    function card(b, i) {
      var find = elsewhere[b.name.toLowerCase()] ? '<a class="tap-find" href="finder.html?beer=' + encodeURIComponent(b.name) + '">Find it near you →</a>' : "";
      return '<li class="tap fam-' + b.fam + ' reveal" style="--i:' + (i % 6) + '">' +
        '<div class="tap-top"><span class="tap-no">' + String(i + 1).padStart(2, "0") + '</span><span class="tag">' + esc(FAM[b.fam]) + "</span></div>" +
        "<h3>" + esc(b.name) + "</h3>" +
        '<p class="tap-style">' + esc(b.style) + "</p>" +
        (b.desc ? '<p class="tap-desc">' + esc(b.desc) + "</p>" : "") +
        '<div class="tap-foot"><div class="tap-nums">' +
        (b.abv != null ? "<span><b>" + esc(b.abv.toFixed(1)) + "%</b> ABV</span>" : "") +
        (b.ibu != null ? "<span><b>" + esc(b.ibu) + "</b> IBU</span>" : "") +
        "</div>" + find + "</div></li>";
    }
    // On phones, show the first 6 beers and a "Show all" button so the page isn't endless.
    var expanded = false, moreBtn = document.createElement("button");
    moreBtn.type = "button"; moreBtn.className = "btn show-all";
    list.after(moreBtn);
    moreBtn.addEventListener("click", function () { expanded = true; render(); });
    function render() {
      var shown = on.filter(function (b) { return filter === "all" || b.fam === filter; });
      var cut = !expanded && window.innerWidth < 700 && shown.length > 7 ? 6 : shown.length;
      list.innerHTML = shown.length ? shown.slice(0, cut).map(card).join("") : '<li class="empty">Nothing in this family on tap right now. Check back soon.</li>';
      moreBtn.hidden = cut >= shown.length;
      moreBtn.textContent = "Show all " + shown.length + " beers";
      K.reveal(list);
    }
    render();

    var chips = $("[data-tapfilters]");
    var fams = Object.keys(FAM).filter(function (f) { return on.some(function (b) { return b.fam === f; }); });
    if (fams.length > 1) {
      chips.innerHTML = '<button class="chip" data-f="all" aria-pressed="true">All <span>' + on.length + "</span></button>" + fams.map(function (f) {
        return '<button class="chip chip-' + f + '" data-f="' + f + '" aria-pressed="false">' + FAM[f] + "s <span>" + on.filter(function (b) { return b.fam === f; }).length + "</span></button>";
      }).join("");
      chips.addEventListener("click", function (e) {
        var b = e.target.closest(".chip");
        if (!b) return;
        filter = b.dataset.f;
        chips.querySelectorAll(".chip").forEach(function (c) { c.setAttribute("aria-pressed", String(c === b)); });
        render();
      });
    }
    ["pour", "togo"].forEach(function (g) {
      var items = avail.filter(function (b) { return b.serve[g]; });
      var wrap = $('[data-group-wrap="' + g + '"]');
      if (!wrap || !items.length) return;
      wrap.hidden = false;
      $('[data-group-count="' + g + '"]').textContent = items.length;
      $('[data-group="' + g + '"]').innerHTML = items.map(function (b) {
        return "<li><b>" + esc(b.name) + "</b>" + (g === "pour"
          ? (b.maker ? '<span class="maker">' + esc(b.maker) + "</span>" : "")
          : (b.qty ? '<span class="qty">' + esc(b.qty) + "</span>" : "")) + "<span>" +
          esc(b.style) + (b.abv != null ? " · " + esc(b.abv.toFixed(1)) + "%" : "") + "</span>" +
          (b.desc ? '<span class="group-desc">' + esc(b.desc) + "</span>" : "") + "</li>";
      }).join("");
    });
    if (gone.length) {
      $("[data-gone-wrap]").hidden = false;
      $("[data-gonecount]").textContent = gone.length;
      $("[data-gone]").innerHTML = gone.map(function (b) {
        return "<li><b>" + esc(b.name) + "</b><span>" + esc(b.style) + (b.abv != null ? " · " + esc(b.abv.toFixed(1)) + "%" : "") + "</span></li>";
      }).join("");
    }
  }).catch(function (e) {
    console.error(e);
    sectionEmpty($("[data-taplist]"), "The tap list didn't load. Give us a call and we'll tell you what's pouring.");
  });

  // ----- Photos strip -----
  K.load("photos").then(function (rows) {
    var pics = rows.map(function (r) { return { src: K.img(r.image || r.image_url || r.photo), cap: r.caption || "" }; }).filter(function (p) { return p.src; });
    if (!pics.length) return;
    var wrap = $("[data-photos-wrap]");
    K.sectionsReady.then(function () { if (wrap.dataset.off == null) wrap.hidden = false; });
    $("[data-photos]").innerHTML = pics.map(function (p) {
      return '<li><figure><img src="' + esc(p.src) + '" alt="' + esc(p.cap) + '" loading="lazy">' + (p.cap ? "<figcaption>" + esc(p.cap) + "</figcaption>" : "") + "</figure></li>";
    }).join("");
  });

  // ----- Food trucks: each date is its own card, canceled ones stay listed and marked -----
  K.load("foodtrucks").then(function (rows) {
    var el = $("[data-trucks]"), today = K.now().iso, items = [];
    rows.filter(function (r) { return r.truck && visible(r); }).forEach(function (r) {
      occurrences(r, 28).forEach(function (iso) { items.push({ r: r, iso: iso, off: canceledOn(r, iso) }); });
    });
    items.sort(function (a, b) { return a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : (K.parseTime(a.r.start) || 0) - (K.parseTime(b.r.start) || 0); });
    items = items.slice(0, 8);
    var tt = $("[data-today-truck] p"), todays = items.filter(function (t) { return t.iso === today; }), next = items.filter(function (t) { return !t.off; })[0];
    if (todays.length) tt.innerHTML = todays.map(function (t) {
      return "<b>" + esc(t.r.truck) + "</b>" + (t.off ? ' · <span class="canceled-tag">Canceled</span>' : (K.timeSpan(t.r.start, t.r.end) ? " · " + esc(K.timeSpan(t.r.start, t.r.end)) : ""));
    }).join("<br>");
    else if (next) tt.innerHTML = "Next: <b>" + esc(next.r.truck) + "</b>, " + esc(K.relDay(next.iso).replace("Tomorrow", "tomorrow"));
    else tt.innerHTML = '<a href="#food-trucks">See the schedule</a>';
    if (!items.length) { sectionEmpty(el, "No trucks on the schedule yet. Check back soon."); return; }
    el.innerHTML = items.map(function (t, i) {
      var d = K.dateParts(t.iso), link = K.safeUrl(t.r.link), name = esc(t.r.truck);
      return '<li class="truck reveal' + (t.iso === today ? " is-today" : "") + (t.off ? " is-canceled" : "") + '" style="--i:' + (i % 6) + '">' +
        '<div class="date-block"><span>' + (t.iso === today ? "Today" : esc(d.dow)) + "</span><b>" + d.day + "</b><span>" + esc(d.mon) + "</span></div>" +
        "<div><h3>" + (link && !t.off ? '<a href="' + esc(link) + '" target="_blank" rel="noopener">' + name + "</a>" : name) + "</h3>" +
        (t.off ? '<p><span class="canceled-tag">Canceled</span></p>' : "<p>" + [esc(t.r.food), esc(K.timeSpan(t.r.start, t.r.end))].filter(Boolean).join(" · ") + "</p>") + "</div></li>";
    }).join("");
    K.reveal(el);
  });

  // ----- Events: one card per row; repeating events show "Every Wednesday" and the next date -----
  // Special dates on the Hours tab win over an event's own times: if the taproom is closed that day, or the
  // event falls outside that day's hours, the event is off that day; if it only partly fits, its times are trimmed.
  function fitHours(r, iso) {
    var sp = K.special(iso);
    if (!sp) return null;
    var why = sp.note || "special hours";
    if (!sp.hours) return { off: true, why: why };
    var st = K.parseTime(r.start), en = K.parseTime(r.end);
    if (st == null || isNaN(st)) return null;
    if (en == null || isNaN(en)) en = st;
    else if (en <= st) en += 24;
    var o = sp.hours[0], c = sp.hours[1];
    if (st >= c || (en > st && en <= o) || (en === st && st < o)) return { off: true, why: why };
    var ns = Math.max(st, o), ne = en > st ? Math.min(en, c) : en;
    if (ns === st && ne === en) return null;
    return { start: K.fmt(ns), end: en > st ? K.fmt(ne) : "", why: why };
  }

  Promise.all([K.load("events"), K.ready.catch(function () {})]).then(function (res) {
    var rows = res[0], el = $("[data-events]"), items = [], soon = K.addDays(K.now().iso, 30);
    rows.filter(function (r) { return r.title && visible(r); }).forEach(function (r) {
      var dates = occurrences(r, 400);
      if (!dates.length) return;
      var offOn = function (x) { return canceledOn(r, x) || !!(fitHours(r, x) || {}).off; };
      var live = dates.filter(function (x) { return !offOn(x); });
      if (!live.length) { items.push({ r: r, iso: dates[0], off: true, skipped: [], why: (fitHours(r, dates[0]) || {}).why }); return; }
      var fit = fitHours(r, live[0]);
      items.push({
        r: r, iso: live[0], off: false, fit: fit,
        skipped: dates.filter(function (x) { return offOn(x) && x <= soon; }).map(function (x) { var f = fitHours(r, x); return { iso: x, why: f && f.off && !canceledOn(r, x) ? f.why : "" }; }),
        changed: r.repeat ? live.slice(1).filter(function (x) { return x <= soon && fitHours(r, x); }).map(function (x) { return { iso: x, f: fitHours(r, x) }; }) : [],
        more: r.repeat ? [] : live.slice(1, 4)
      });
    });
    items.sort(function (a, b) { return a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : 0; });
    items = items.slice(0, 6);
    if (!items.length) { sectionEmpty(el, "Nothing on the calendar right now. Follow us on Instagram or Facebook for what's next."); return; }
    el.innerHTML = items.map(function (ev, i) {
      var r = ev.r, d = K.dateParts(ev.iso), pic = K.img(r.image), link = K.safeUrl(r.link), time = K.timeSpan(r.start, r.end), rep = repeatLabel(r, ev.iso);
      var nextTime = ev.fit ? K.timeSpan(ev.fit.start, ev.fit.end) : time;
      var when = rep ? "<b>" + esc(rep) + "</b>" + (time ? " · " + esc(time) : "") + '<br><span class="next">Next: ' + esc(K.relDay(ev.iso)) + (ev.fit ? " · " + esc(nextTime) + " (" + esc(ev.fit.why) + ")" : "") + "</span>"
        : "<b>" + esc(K.relDay(ev.iso)) + "</b>" + (nextTime ? " · " + esc(nextTime) : "") + (ev.fit ? " (" + esc(ev.fit.why) + ")" : "");
      var notes = "";
      if (ev.off) notes = '<p><span class="canceled-tag">Canceled</span>' + (ev.why ? " " + esc(ev.why) : "") + "</p>";
      else if (ev.skipped.length) notes = '<p class="event-note">No ' + esc(r.title) + " on " + ev.skipped.map(function (x) { return esc(K.dateParts(x.iso).medium) + (x.why ? " (" + esc(x.why) + ")" : ""); }).join(", ") + "</p>";
      if (ev.changed && ev.changed.length) notes += '<p class="event-note">' + ev.changed.map(function (x) { return esc(K.dateParts(x.iso).medium) + ": " + esc(K.timeSpan(x.f.start, x.f.end)) + " (" + esc(x.f.why) + ")"; }).join("; ") + "</p>";
      if (ev.more && ev.more.length) notes += '<p class="event-note">Also ' + ev.more.map(function (x) { return esc(K.dateParts(x).medium.replace(/^\w+, /, "")); }).join(", ") + "</p>";
      return '<li class="event reveal' + (pic ? " has-pic" : "") + (ev.off ? " is-canceled" : "") + '" style="--i:' + (i % 6) + '">' +
        (pic ? '<img src="' + esc(pic) + '" alt="" loading="lazy">' : "") +
        '<div class="event-body"><p class="event-when">' + when + "</p>" +
        "<h3>" + esc(r.title) + "</h3>" + (r.description ? "<p>" + esc(r.description) + "</p>" : "") + notes +
        (link && !ev.off ? '<a class="more" href="' + esc(link) + '" target="_blank" rel="noopener">Details →</a>' : "") + "</div>" +
        '<div class="event-date" aria-hidden="true"><b>' + d.day + "</b><span>" + esc(d.mon) + "</span></div></li>";
    }).join("");
    K.reveal(el);
  });

  // ----- Our story -----
  K.load("about").then(function (rows) {
    var el = $("[data-story]"), blocks = rows.filter(function (r) { return r.heading || r.text; });
    if (!blocks.length) { $("#story").hidden = true; return; }
    el.innerHTML = blocks.map(function (b, i) {
      var pic = K.img(b.image || b.image_url);
      var paras = String(b.text || "").split(/\n\s*\n|\n/).filter(Boolean).map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("");
      return '<article class="story-block reveal' + (i % 2 ? " flip" : "") + (pic ? "" : " no-pic") + '">' +
        (pic ? '<figure><img src="' + esc(pic) + '" alt="" loading="lazy"></figure>' : "") +
        '<div class="story-text">' + (b.heading ? "<h3>" + esc(b.heading) + "</h3>" : "") + paras + "</div></article>";
    }).join("");
    K.reveal(el);
  });

  // ----- Gear -----
  K.load("gear").then(function (rows) {
    var el = $("[data-gear]");
    var items = rows.filter(function (r) { return r.item && !K.no(r.show); });
    if (!items.length) { $("#gear").hidden = true; return; }
    el.innerHTML = items.map(function (it, i) {
      var pic = K.img(it.photo_url || it.photo), price = parseFloat(String(it.price || "").replace(/[$,]/g, ""));
      return '<li class="gear-item reveal" style="--i:' + (i % 6) + '">' +
        '<div class="gear-pic">' + (pic ? '<img src="' + esc(pic) + '" alt="' + esc(it.item) + '" loading="lazy">' : '<img src="images/logo-icon-light.svg" alt="" class="placeholder">') + "</div>" +
        '<div class="gear-text"><h3>' + esc(it.item) + "</h3>" + (it.detail ? "<p>" + esc(it.detail) + "</p>" : "") + "</div>" +
        (isFinite(price) ? '<span class="price">$' + esc(price % 1 ? price.toFixed(2) : price) + "</span>" : "") + "</li>";
    }).join("");
    K.reveal(el);
  });
})();
