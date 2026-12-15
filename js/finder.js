/* Beer finder page: Places tab -> map + list, with search, beer and draft/bottle filters, and "near me". */
(function () {
  "use strict";
  var K = window.Kish, esc = K.esc;
  var TYPES = { taproom: "Taproom", bar: "Bar", restaurant: "Restaurant", store: "Store" };
  var $ = function (s) { return document.querySelector(s); };
  var listEl = $("[data-places]"), countEl = $("[data-count]"), qEl = $("[data-q]"), beerEl = $("[data-beer]"), nearBtn = $("[data-near]");
  var state = { q: "", beer: "", fmt: "", me: null, active: null };
  var places = [], map = null, markers = {}, meMarker = null;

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
    return rows.filter(function (r) { return r.name && !K.no(r.active); }).map(function (r, i) {
      var type = String(r.type || "").toLowerCase().trim(), lat = parseFloat(r.lat), lon = parseFloat(r.lon);
      var addr = [r.address, [r.city, [r.state, r.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ")].filter(Boolean).join(", ");
      return {
        id: "p" + i, name: r.name, type: TYPES[type] ? type : "bar", addr: addr,
        city: r.city || "", zip: r.zip || "",
        draft: K.list(r.draft), bottles: K.list(r.bottles),
        phone: r.phone || "", website: K.safeUrl(r.website),
        verified: K.parseDate(r.verified),
        lat: isFinite(lat) && lat !== 0 ? lat : null, lon: isFinite(lon) && lon !== 0 ? lon : null
      };
    });
  }

  function matches(p) {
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
      '<div class="place-top"><h3>' + esc(p.name) + '</h3><span class="type ' + p.type + '">' + esc(TYPES[p.type]) + "</span></div>" +
      '<p class="addr">' + esc(p.addr) + (p._d != null ? ' · <span class="dist">' + (p._d < 10 ? p._d.toFixed(1) : Math.round(p._d)) + " mi</span>" : "") + "</p>" +
      (p.draft.length ? '<div class="beer-row"><span class="fmt">On draft</span>' + beerChips(p.draft) + "</div>" : "") +
      (p.bottles.length ? '<div class="beer-row"><span class="fmt">Bottles</span>' + beerChips(p.bottles) + "</div>" : "") +
      '<div class="place-foot"><a href="' + esc(dir) + '" target="_blank" rel="noopener">Directions</a>' +
      (phoneHref ? '<a href="' + esc(phoneHref) + '">' + esc(p.phone) + "</a>" : "") +
      (p.website ? '<a href="' + esc(p.website) + '" target="_blank" rel="noopener">Website</a>' : "") +
      (p.lat == null ? '<span class="verified">No map pin yet</span>' : (p.verified ? '<span class="verified">' + esc(daysAgo(p.verified)) + "</span>" : "")) +
      "</div></li>";
  }

  function render(fit) {
    var shown = places.filter(matches);
    shown.forEach(function (p) { p._d = state.me && p.lat != null ? miles(state.me, p) : null; });
    shown.sort(function (a, b) {
      if (state.me) return (a._d == null ? 1e9 : a._d) - (b._d == null ? 1e9 : b._d);
      if ((a.type === "taproom") !== (b.type === "taproom")) return a.type === "taproom" ? -1 : 1;
      return 0;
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
        if (ids[p.id]) { if (!map.hasLayer(m)) m.addTo(map); } else if (map.hasLayer(m)) map.removeLayer(m);
      });
      if (fit) fitTo(shown);
    }
  }
  function fitTo(shown) {
    var pts = shown.filter(function (p) { return p.lat != null; }).map(function (p) { return [p.lat, p.lon]; });
    if (state.me) pts.push([state.me.lat, state.me.lon]);
    if (pts.length === 1) map.setView(pts[0], 13);
    else if (pts.length) map.fitBounds(pts, { padding: [40, 40], maxZoom: 13 });
  }
  function pinIcon(p, active) {
    return L.divIcon({ className: "", html: '<div class="pin ' + p.type + (active ? " active" : "") + '"></div>', iconSize: [30, 30], iconAnchor: [15, 30], popupAnchor: [0, -28] });
  }
  function select(id, fromMap) {
    var prev = state.active;
    state.active = id;
    if (prev && markers[prev]) markers[prev].setIcon(pinIcon(places.find(function (p) { return p.id === prev; }), false));
    var p = places.find(function (x) { return x.id === id; });
    listEl.querySelectorAll(".place").forEach(function (li) { li.classList.toggle("active", li.dataset.id === id); });
    if (!p) return;
    if (markers[id]) {
      markers[id].setIcon(pinIcon(p, true));
      if (!fromMap) { map.flyTo([p.lat, p.lon], Math.max(map.getZoom(), 13), { duration: .6 }); markers[id].openPopup(); }
    }
    if (fromMap) {
      var li = listEl.querySelector('[data-id="' + id + '"]');
      if (li) li.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function initMap() {
    if (!window.L || !document.getElementById("map")) return;
    map = L.map("map", { scrollWheelZoom: false, zoomControl: true }).setView([42.3, -88.42], 10);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    map.on("click", function () { map.scrollWheelZoom.enable(); });
    places.forEach(function (p) {
      if (p.lat == null) return;
      markers[p.id] = L.marker([p.lat, p.lon], { icon: pinIcon(p, false), title: p.name, riseOnHover: true })
        .bindPopup("<b>" + esc(p.name) + "</b>" + esc(p.addr))
        .on("click", function () { select(p.id, true); })
        .addTo(map);
    });
  }

  function syncUrl() {
    var u = new URL(location.href);
    if (state.beer) u.searchParams.set("beer", state.beer); else u.searchParams.delete("beer");
    if (state.fmt) u.searchParams.set("serve", state.fmt); else u.searchParams.delete("serve");
    history.replaceState(null, "", u);
  }

  K.load("places").then(function (rows) {
    places = build(rows);
    var beers = {};
    places.forEach(function (p) { p.draft.concat(p.bottles).forEach(function (n) { beers[n.toLowerCase()] = beers[n.toLowerCase()] || n; }); });
    var names = Object.keys(beers).map(function (k) { return beers[k]; }).sort(function (a, b) { return a.localeCompare(b); });
    beerEl.insertAdjacentHTML("beforeend", names.map(function (n) { return '<option value="' + esc(n) + '">' + esc(n) + "</option>"; }).join(""));

    var params = new URLSearchParams(location.search), want = (params.get("beer") || "").toLowerCase();
    if (want && beers[want]) { state.beer = beers[want]; beerEl.value = state.beer; }
    var serve = params.get("serve");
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
      if (meMarker) { map.removeLayer(meMarker); meMarker = null; }
      render(true); return;
    }
    if (!navigator.geolocation) { countEl.textContent = "Your browser can't share your location."; return; }
    nearBtn.disabled = true;
    navigator.geolocation.getCurrentPosition(function (pos) {
      nearBtn.disabled = false;
      state.me = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      nearBtn.setAttribute("aria-pressed", "true");
      if (map) meMarker = L.marker([state.me.lat, state.me.lon], { icon: L.divIcon({ className: "", html: '<div class="pin you"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }), title: "You" }).addTo(map);
      render(true);
    }, function () {
      nearBtn.disabled = false;
      countEl.textContent = "Couldn't get your location. Try searching by town or ZIP instead.";
    }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
  });
})();
