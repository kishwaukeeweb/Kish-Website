/* Beer finder page: Places tab -> map + list, with search, beer and draft/bottle filters, and "near me". */
(function () {
  "use strict";
  var K = window.Kish, esc = K.esc;
  // Any type typed in the Places tab works; these just set the order of the filter buttons.
  var TYPE_ORDER = ["taproom", "bar", "restaurant", "store"];
  function typeKey(v) { return String(v || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "other"; }
  function typeLabel(v) {
    v = String(v || "").trim().replace(/\s+/g, " ");
    return v ? v.replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }) : "Other";
  }
  var $ = function (s) { return document.querySelector(s); };
  var listEl = $("[data-places]"), countEl = $("[data-count]"), qEl = $("[data-q]"), beerEl = $("[data-beer]"), nearBtn = $("[data-near]");
  var state = { q: "", beer: "", fmt: "", ptype: "", me: null, active: null };
  var places = [], map = null, markers = {}, onMap = {}, meMarker = null;
  // Map tiles from OpenFreeMap (free, no key, fine for businesses, works when the page is opened as a file).
  // Map looks: light is the default; the button on the map switches and the choice is remembered.
  var MAP_STYLES = { light: "https://tiles.openfreemap.org/styles/liberty", dark: "https://tiles.openfreemap.org/styles/dark" };
  var mapLook = "light";
  try { if (localStorage.getItem("kish-map-look") === "dark") mapLook = "dark"; } catch (e) {}

  function daysAgo(iso) {
    if (!iso) return "";
    var t = K.now().iso.split("-").map(Number), d = iso.split("-").map(Number);
    var n = Math.round((Date.UTC(t[0], t[1] - 1, t[2]) - Date.UTC(d[0], d[1] - 1, d[2])) / 864e5);
    if (n < 0) return "";
    if (n === 0) return "Confirmed today";
    if (n === 1) return "Confirmed yesterday";
    if (n < 45) return "Confirmed " + n + " days ago";
    return "Confirmed " + K.dateParts(iso).medium.replace(/^\w+, /, "");
  }
  function miles(a, b) {
    var R = 3958.8, r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  function build(rows) {
    return K.mergePlaces(rows).filter(function (r) { return r.name && !K.no(r.active); }).map(function (r, i) {
      var lat = parseFloat(r.lat), lon = parseFloat(r.lon);
      // One "location" column holding "42.300088, -88.416226" (what Google Maps copies) also works.
      var both = r.location || r.coordinates || r.latlon || r.lat_lon || r["lat,_lon"] || r["lat/lon"] || r["lat,lon"] || r.map_pin || r.pin || r.gps || "";
      // A pasted Google Maps link works too: the place's own pin (!3d…!4d…) is used first, then the map centre (@lat,lng).
      var str = String(both), m = str.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/) ||
        str.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/) ||
        str.match(/[?&](?:q|ll|query|destination)=(-?\d+(?:\.\d+)?)(?:,|%2C)\s*(-?\d+(?:\.\d+)?)/i) ||
        (/^\s*https?:/i.test(str) ? null : str.match(/(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)/));
      if (m && !(isFinite(lat) && isFinite(lon))) { lat = parseFloat(m[1]); lon = parseFloat(m[2]); }
      var addr = [r.address, [r.city, [r.state, r.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ")].filter(Boolean).join(", ");
      return {
        id: "p" + i, name: r.name, type: typeKey(r.type), typeLabel: typeLabel(r.type), addr: addr,
        city: r.city || "", zip: r.zip || "",
        draft: K.list(r.draft), bottles: K.list(r.bottles),
        phone: r.phone || "", website: K.safeUrl(r.website),
        verified: K.parseDate(r.verified),
        lat: isFinite(lat) && lat !== 0 ? lat : null, lon: isFinite(lon) && lon !== 0 ? lon : null
      };
    });
  }

  function matches(p) {
    if (state.ptype && p.type !== state.ptype) return false;
    var b = state.beer.toLowerCase(), has = function (arr) { return !b || arr.some(function (n) { return n.toLowerCase() === b; }); };
    if (state.fmt === "draft" && !(p.draft.length && has(p.draft))) return false;
    if (state.fmt === "bottles" && !(p.bottles.length && has(p.bottles))) return false;
    if (!state.fmt && b && !has(p.draft) && !has(p.bottles)) return false;
    if (state.q) {
      var hay = (p.name + " " + p.addr + " " + p.draft.join(" ") + " " + p.bottles.join(" ")).toLowerCase();
      if (!state.q.toLowerCase().split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; })) return false;
    }
    return true;
  }

  function beerChips(arr) {
    var b = state.beer.toLowerCase();
    return arr.map(function (n) { return '<span class="beer' + (b && n.toLowerCase() === b ? " match" : "") + '">' + esc(n) + "</span>"; }).join("");
  }
  function card(p) {
    var phoneHref = p.phone ? "tel:+1" + p.phone.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "") : "";
    var dir = "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(p.name + ", " + p.addr);
    return '<li class="place' + (state.active === p.id ? " active" : "") + '" data-id="' + p.id + '" tabindex="0">' +
      '<div class="place-top"><h3>' + esc(p.name) + '</h3><span class="type ' + p.type + '">' + esc(p.typeLabel) + "</span></div>" +
      '<p class="addr">' + esc(p.addr) + (p._d != null ? ' · <span class="dist">' + (p._d < 10 ? p._d.toFixed(1) : Math.round(p._d)) + " mi</span>" : "") + "</p>" +
      (p.draft.length ? '<div class="beer-row"><span class="fmt">On draft</span>' + beerChips(p.draft) + "</div>" : "") +
      (p.bottles.length ? '<div class="beer-row"><span class="fmt">Bottles</span>' + beerChips(p.bottles) + "</div>" : "") +
      '<div class="place-foot"><a href="' + esc(dir) + '" target="_blank" rel="noopener">Directions</a>' +
      (phoneHref ? '<a href="' + esc(phoneHref) + '">' + esc(K.phone(p.phone)) + "</a>" : "") +
      (p.website ? '<a href="' + esc(p.website) + '" target="_blank" rel="noopener">Website</a>' : "") +
      (p.lat == null ? '<span class="verified">No map pin yet</span>' : (p.verified ? '<span class="verified">' + esc(daysAgo(p.verified)) + "</span>" : "")) +
      "</div></li>";
  }

  function render(fit) {
    var shown = places.filter(matches);
    var tap = places.filter(function (p) { return p.type === "taproom" && p.lat != null; })[0] || { lat: 42.300088, lon: -88.416226 };
    shown.forEach(function (p) {
      p._d = state.me && p.lat != null ? miles(state.me, p) : null;
      p._t = p.lat != null ? miles(tap, p) : null;
    });
    shown.sort(function (a, b) {
      if (state.me) return (a._d == null ? 1e9 : a._d) - (b._d == null ? 1e9 : b._d);
      if ((a.type === "taproom") !== (b.type === "taproom")) return a.type === "taproom" ? -1 : 1;
      return (a._t == null ? 1e9 : a._t) - (b._t == null ? 1e9 : b._t); // closest to the taproom first
    });
    countEl.textContent = shown.length + (shown.length === 1 ? " place" : " places") + (state.beer ? " with " + state.beer : "") + (state.me ? ", closest first" : "");
    listEl.innerHTML = shown.length ? shown.map(card).join("") :
      '<li class="empty">No places match. Try another beer or clear your search. The taproom always has the full lineup.</li>';
    if (map) {
      var ids = {};
      shown.forEach(function (p) { ids[p.id] = true; });
      places.forEach(function (p) {
        var m = markers[p.id];
        if (!m) return;
        if (ids[p.id] && !onMap[p.id]) { m.addTo(map); onMap[p.id] = true; }
        else if (!ids[p.id] && onMap[p.id]) { m.remove(); onMap[p.id] = false; }
      });
      if (fit) fitTo(shown);
    }
  }
  function fitTo(shown) {
    var pts = shown.filter(function (p) { return p.lat != null; }).map(function (p) { return [p.lon, p.lat]; });
    if (state.me) pts.push([state.me.lon, state.me.lat]);
    if (pts.length === 1) map.jumpTo({ center: pts[0], zoom: 13 });
    else if (pts.length) {
      var b = new maplibregl.LngLatBounds(pts[0], pts[0]);
      pts.forEach(function (pt) { b.extend(pt); });
      map.fitBounds(b, { padding: 50, maxZoom: 13, duration: 0 });
    }
  }
  function pinEl(cls) {
    var wrap = document.createElement("div"), pin = document.createElement("div");
    wrap.className = "marker"; pin.className = "pin " + cls;
    wrap.appendChild(pin);
    return wrap;
  }
  function select(id, fromMap) {
    var prev = state.active;
    state.active = id;
    if (prev && markers[prev]) markers[prev].getElement().firstChild.classList.remove("active");
    var p = places.find(function (x) { return x.id === id; });
    listEl.querySelectorAll(".place").forEach(function (li) { li.classList.toggle("active", li.dataset.id === id); });
    if (!p) return;
    if (markers[id]) {
      markers[id].getElement().firstChild.classList.add("active");
      if (!fromMap) {
        map.flyTo({ center: [p.lon, p.lat], zoom: Math.max(map.getZoom(), 13), duration: 600 });
        if (!markers[id].getPopup().isOpen()) markers[id].togglePopup();
      }
    }
    if (fromMap) {
      var li = listEl.querySelector('[data-id="' + id + '"]');
      if (li) li.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function initMap() {
    var box = document.getElementById("map");
    if (!box || !window.maplibregl) return;
    try {
      map = new maplibregl.Map({
        container: box, style: MAP_STYLES[mapLook], center: [-88.42, 42.3], zoom: 10,
        cooperativeGestures: true, attributionControl: { compact: true }
      });
    } catch (e) {
      console.warn(e);
      box.innerHTML = '<p class="map-off">The map can\'t show in this browser, but every place is listed here.</p>';
      map = null;
      return;
    }
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");
    map.addControl({
      onAdd: function () {
        var wrap = document.createElement("div");
        wrap.className = "maplibregl-ctrl maplibregl-ctrl-group map-look";
        var btn = document.createElement("button");
        btn.type = "button";
        var label = function () {
          btn.textContent = mapLook === "dark" ? "Light map" : "Dark map";
          btn.setAttribute("aria-label", "Switch to " + btn.textContent.toLowerCase());
        };
        label();
        btn.addEventListener("click", function () {
          mapLook = mapLook === "dark" ? "light" : "dark";
          try { localStorage.setItem("kish-map-look", mapLook); } catch (e) {}
          map.setStyle(MAP_STYLES[mapLook]);
          box.dataset.look = mapLook;
          label();
        });
        wrap.appendChild(btn);
        return wrap;
      },
      onRemove: function () {}
    }, "top-right");
    box.dataset.look = mapLook;
    places.forEach(function (p) {
      if (p.lat == null) return;
      var el = pinEl(p.type);
      el.title = p.name;
      el.addEventListener("click", function () { select(p.id, true); });
      markers[p.id] = new maplibregl.Marker({ element: el, anchor: "bottom" })
        .setLngLat([p.lon, p.lat])
        .setPopup(new maplibregl.Popup({ offset: 30, closeButton: false }).setHTML("<b>" + esc(p.name) + "</b>" + esc(p.addr)))
        .addTo(map);
      onMap[p.id] = true;
    });
  }

  function syncUrl() {
    var u = new URL(location.href);
    if (state.beer) u.searchParams.set("beer", state.beer); else u.searchParams.delete("beer");
    if (state.fmt) u.searchParams.set("serve", state.fmt); else u.searchParams.delete("serve");
    if (state.ptype) u.searchParams.set("type", state.ptype); else u.searchParams.delete("type");
    history.replaceState(null, "", u);
  }

  Promise.all([K.load("places"), K.load("beers").catch(function () { return []; }), K.ready.catch(function () { return {}; })]).then(function (res) {
    places = build(res[0]);
    // The taproom is always listed first, even with no row on the Places tab: its details come from the Info tab.
    if (!places.some(function (p) { return p.type === "taproom"; })) {
      var info = res[2] || {}, t = build([{
        name: "Kishwaukee Brewing Co. Taproom", type: "taproom",
        address: [info.address || "1900 Dillard Ct", info.city || "Woodstock, IL 60098"].join(", "),
        phone: info.phone || "", website: info.website || "https://www.kishwaukeebrewing.com",
        location: info.location || "42.300088, -88.416226"
      }])[0];
      t.id = "ptap";
      places.unshift(t);
    }
    // The taproom's beer list comes from the Beers tab, not from its Places rows.
    var tb = K.taproomBeers(res[1]);
    if (tb.draft.length || tb.bottles.length) places.forEach(function (p) {
      if (p.type === "taproom") { p.draft = tb.draft.slice(); p.bottles = tb.bottles.slice(); }
    });
    var beers = {};
    places.forEach(function (p) { p.draft.concat(p.bottles).forEach(function (n) { beers[n.toLowerCase()] = beers[n.toLowerCase()] || n; }); });
    var names = Object.keys(beers).map(function (k) { return beers[k]; }).sort(function (a, b) { return a.localeCompare(b); });
    beerEl.insertAdjacentHTML("beforeend", names.map(function (n) { return '<option value="' + esc(n) + '">' + esc(n) + "</option>"; }).join(""));

    var params = new URLSearchParams(location.search), want = (params.get("beer") || "").toLowerCase();
    if (want && beers[want]) { state.beer = beers[want]; beerEl.value = state.beer; }
    var serve = params.get("serve");
    // Type filter buttons, built from the types used in the sheet
    var types = {};
    places.forEach(function (p) { if (!types[p.type]) types[p.type] = { label: p.typeLabel, n: 0 }; types[p.type].n++; });
    var keys = Object.keys(types).sort(function (a, b) {
      var ia = TYPE_ORDER.indexOf(a), ib = TYPE_ORDER.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || types[a].label.localeCompare(types[b].label);
    });
    var tbox = $("[data-types]");
    var wantType = typeKey(params.get("type") || "");
    if (keys.length > 1) {
      tbox.innerHTML = '<button class="chip" data-ptype="" aria-pressed="true">All places</button>' + keys.map(function (k) {
        var t = types[k], label = t.label;
        return '<button class="chip" data-ptype="' + esc(k) + '" aria-pressed="false">' + esc(label) + " <span>" + t.n + "</span></button>";
      }).join("");
      if (params.get("type") && types[wantType]) state.ptype = wantType;
      tbox.querySelectorAll("[data-ptype]").forEach(function (c) { c.setAttribute("aria-pressed", String(c.dataset.ptype === state.ptype)); });
      tbox.addEventListener("click", function (e) {
        var b = e.target.closest("[data-ptype]");
        if (!b) return;
        state.ptype = b.dataset.ptype;
        tbox.querySelectorAll("[data-ptype]").forEach(function (c) { c.setAttribute("aria-pressed", String(c === b)); });
        syncUrl();
        render(true);
      });
    }
    if (serve === "draft" || serve === "bottles") {
      state.fmt = serve;
      document.querySelectorAll("[data-fmt]").forEach(function (c) { c.setAttribute("aria-pressed", String(c.dataset.fmt === serve)); });
    }
    initMap();
    render(true);
  }).catch(function (e) {
    console.error(e);
    listEl.innerHTML = '<li class="empty">The beer finder didn\'t load. Please try again in a minute.</li>';
  });

  qEl.addEventListener("input", function () { state.q = qEl.value.trim(); render(false); });
  beerEl.addEventListener("change", function () { state.beer = beerEl.value; syncUrl(); render(true); });
  document.querySelectorAll("[data-fmt]").forEach(function (b) {
    b.addEventListener("click", function () {
      state.fmt = b.dataset.fmt;
      document.querySelectorAll("[data-fmt]").forEach(function (c) { c.setAttribute("aria-pressed", String(c === b)); });
      syncUrl();
      render(true);
    });
  });
  listEl.addEventListener("click", function (e) {
    if (e.target.closest("a")) return;
    var li = e.target.closest(".place");
    if (li) select(li.dataset.id, false);
  });
  listEl.addEventListener("keydown", function (e) {
    var li = e.target.closest(".place");
    if (li && (e.key === "Enter" || e.key === " ") && e.target === li) { e.preventDefault(); select(li.dataset.id, false); }
  });
  nearBtn.addEventListener("click", function () {
    if (state.me) {
      state.me = null; nearBtn.setAttribute("aria-pressed", "false");
      if (meMarker) { meMarker.remove(); meMarker = null; }
      render(true); return;
    }
    if (!navigator.geolocation) { countEl.textContent = "Your browser can't share your location."; return; }
    nearBtn.disabled = true;
    navigator.geolocation.getCurrentPosition(function (pos) {
      nearBtn.disabled = false;
      state.me = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      nearBtn.setAttribute("aria-pressed", "true");
      if (map) meMarker = new maplibregl.Marker({ element: pinEl("you"), anchor: "center" }).setLngLat([state.me.lon, state.me.lat]).addTo(map);
      render(true);
    }, function () {
      nearBtn.disabled = false;
      countEl.textContent = "Couldn't get your location. Try searching by town or ZIP instead.";
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
  });
})();
