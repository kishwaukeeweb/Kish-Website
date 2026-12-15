/* Home page: fills each section from its tab of the Google Sheet. */
(function () {
  "use strict";
  var K = window.Kish, esc = K.esc;
  var FAM = { ale: "Ale", lager: "Lager", sour: "Sour", stout: "Stout" };

  function $(sel) { return document.querySelector(sel); }
  function sectionEmpty(el, msg) { el.innerHTML = '<li class="empty">' + msg + "</li>"; }
  function upcoming(rows, keepToday) {
    var today = K.now().iso;
    return rows.map(function (r) { r._date = K.parseDate(r.date); return r; })
      .filter(function (r) { return r._date && (keepToday ? r._date >= today : r._date > today); })
      .sort(function (a, b) { return a._date < b._date ? -1 : a._date > b._date ? 1 : (K.parseTime(a.start) || 0) - (K.parseTime(b.start) || 0); });
  }

  // ----- Hero and info-driven pictures -----
  K.ready.then(function (info) {
    var h = K.img(info.hero_image), v = K.img(info.visit_image);
    if (h) $("[data-hero]").src = h;
    if (v) $("[data-visit-img]").src = v;
  });

  // ----- Beers + Places (tap list links to the beer finder) -----
  Promise.all([K.load("beers"), K.load("places")]).then(function (r) {
    var beers = r[0].filter(function (b) { return b.name; }).map(function (b) {
      var fam = String(b.family || "").toLowerCase().trim(), abv = parseFloat(String(b.abv || "").replace("%", "")), ibu = parseFloat(b.ibu);
      return { name: b.name, style: b.style || "", fam: FAM[fam] ? fam : "ale", abv: isFinite(abv) ? abv : null, ibu: isFinite(ibu) ? ibu : null, on: K.yes(b.on_tap), desc: b.description || "" };
    });
    var places = r[1].filter(function (p) { return p.name && !K.no(p.active); });
    var elsewhere = {};
    places.forEach(function (p) {
      if (String(p.type).toLowerCase() === "taproom") return;
      K.list(p.draft).concat(K.list(p.bottles)).forEach(function (n) { elsewhere[n.toLowerCase()] = true; });
    });
    document.querySelectorAll("[data-placecount]").forEach(function (el) { el.textContent = places.length; });

    var on = beers.filter(function (b) { return b.on; }), gone = beers.filter(function (b) { return !b.on; });
    var list = $("[data-taplist]"), filter = "all";
    document.querySelectorAll("[data-tapcount]").forEach(function (el) { el.textContent = on.length; });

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
    $("[data-photos-wrap]").hidden = false;
    $("[data-photos]").innerHTML = pics.map(function (p) {
      return '<li><figure><img src="' + esc(p.src) + '" alt="' + esc(p.cap) + '" loading="lazy">' + (p.cap ? "<figcaption>" + esc(p.cap) + "</figcaption>" : "") + "</figure></li>";
    }).join("");
  });

  // ----- Food trucks -----
  K.load("foodtrucks").then(function (rows) {
    var el = $("[data-trucks]"), items = upcoming(rows.filter(function (r) { return r.truck; }), true).slice(0, 8);
    var today = K.now().iso, todayTruck = items.filter(function (t) { return t._date === today; });
    var tt = $("[data-today-truck] p");
    if (todayTruck.length) tt.innerHTML = todayTruck.map(function (t) { return "<b>" + esc(t.truck) + "</b>" + (K.timeSpan(t.start, t.end) ? " · " + esc(K.timeSpan(t.start, t.end)) : ""); }).join("<br>");
    else if (items.length) tt.innerHTML = "Next: <b>" + esc(items[0].truck) + "</b>, " + esc(K.relDay(items[0]._date).replace("Tomorrow", "tomorrow"));
    else tt.innerHTML = '<a href="#food-trucks">See the schedule</a>';
    if (!items.length) { sectionEmpty(el, "No trucks on the schedule yet. Check back soon."); return; }
    el.innerHTML = items.map(function (t, i) {
      var d = K.dateParts(t._date), link = K.safeUrl(t.link), name = esc(t.truck);
      return '<li class="truck reveal' + (t._date === today ? " is-today" : "") + '" style="--i:' + (i % 6) + '">' +
        '<div class="date-block"><span>' + (t._date === today ? "Today" : esc(d.dow)) + "</span><b>" + d.day + "</b><span>" + esc(d.mon) + "</span></div>" +
        "<div><h3>" + (link ? '<a href="' + esc(link) + '" target="_blank" rel="noopener">' + name + "</a>" : name) + "</h3>" +
        "<p>" + [esc(t.food), esc(K.timeSpan(t.start, t.end))].filter(Boolean).join(" · ") + "</p></div></li>";
    }).join("");
    K.reveal(el);
  });

  // ----- Events -----
  K.load("events").then(function (rows) {
    var el = $("[data-events]"), items = upcoming(rows.filter(function (r) { return r.title; }), true).slice(0, 6);
    if (!items.length) { sectionEmpty(el, "Nothing on the calendar right now. Follow us on Instagram or Facebook for what's next."); return; }
    el.innerHTML = items.map(function (ev, i) {
      var d = K.dateParts(ev._date), pic = K.img(ev.image), link = K.safeUrl(ev.link), time = K.timeSpan(ev.start, ev.end);
      return '<li class="event reveal' + (pic ? " has-pic" : "") + '" style="--i:' + (i % 6) + '">' +
        (pic ? '<img src="' + esc(pic) + '" alt="" loading="lazy">' : "") +
        '<div class="event-body"><p class="event-when"><b>' + esc(K.relDay(ev._date)) + "</b>" + (time ? " · " + esc(time) : "") + "</p>" +
        "<h3>" + esc(ev.title) + "</h3>" + (ev.description ? "<p>" + esc(ev.description) + "</p>" : "") +
        (link ? '<a class="more" href="' + esc(link) + '" target="_blank" rel="noopener">Details →</a>' : "") + "</div>" +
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
