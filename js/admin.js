"use strict";
/* ================================================================
   Nestora — admin dashboard logic (js/admin.js)
   Used by admin.html only.

   Only an admin who signed in on admin-login.html may see this
   page: the admin session flag (sessionStorage "nestoraAdmin") is
   checked first, and anyone without it is sent back to
   admin-login.html.

   Purchases: the dashboard first tries Supabase
   (getAllPurchases) and shows those rows. The demo admin login
   is NOT a Supabase account, so Supabase Row Level Security
   returns no purchase rows for it — in that case the seeded demo
   purchases below are shown instead, so the dashboard still has
   data. A real Supabase admin account would see the live rows.
   ================================================================ */

/* ---------- Admin session guard ---------- */
/* No admin session flag means no admin login: go to admin-login.html. */
function adminSession() {
  try { return JSON.parse(sessionStorage.getItem("nestoraAdmin") || "null"); }
  catch (e) { return null; }
}
if (!adminSession()) {
  window.location.replace("admin-login.html");
}

/* ---------- Demo purchase data (fallback) ---------- */
/* Sample purchase records, using real listings and prices from the site.
   Shown when Supabase returns no purchase rows (see header note). */
var DEMO_PURCHASES = [
  { id: "NST-2026-001", property: "Sunlit 3 BHK off 100 Ft Road", locality: "Indiranagar", buyer: "Ananya Rao", seller: "Rohit Shetty", price: 14500000, date: "2026-12-08", status: "Completed" },
  { id: "NST-2026-002", property: "Courtyard villa with private pool deck", locality: "Whitefield", buyer: "Vikram Nair", seller: "Meera Iyer", price: 38500000, date: "2026-12-07", status: "Completed" },
  { id: "NST-2026-003", property: "Sky penthouse above Koramangala 5th Block", locality: "Koramangala", buyer: "Arjun Menon", seller: "Kavya Reddy", price: 42000000, date: "2026-12-06", status: "Pending" },
  { id: "NST-2026-004", property: "Lake-view 2 BHK near Hebbal flyover", locality: "Hebbal", buyer: "Sneha Kulkarni", seller: "Farhan Khan", price: 9800000, date: "2026-12-05", status: "Completed" },
  { id: "NST-2026-005", property: "New-build villa in a low-density enclave", locality: "Yelahanka", buyer: "Divya Nambiar", seller: "Sanjay Gupta", price: 18500000, date: "2026-12-04", status: "Pending" },
  { id: "NST-2026-006", property: "Garden-facing independent house, Sector 2", locality: "HSR Layout", buyer: "Kiran Desai", seller: "Anil Kumar", price: 23500000, date: "2026-12-02", status: "Cancelled" }
];
/* The list actually shown: demo rows until Supabase rows arrive. */
var PURCHASES = DEMO_PURCHASES.slice();

/* ---------- Offers placed on the site (local demo sync) ---------- */
/* Offers submitted from a listing's "Lock Offer / Bid" card are
   saved by the site in localStorage ("nestoraOffers") as well as
   in Supabase when possible, so they show up here even for the
   demo admin login, which has no Supabase session of its own.
   An offer that also landed in Supabase carries sbRowId; it is
   dropped from this list once the matching live row arrives, so
   it is never shown twice. */
function loadLocalOffers() {
  try {
    return JSON.parse(localStorage.getItem("nestoraOffers") || "[]");
  } catch (e) { return []; }
}
function saveLocalOffers() {
  try { localStorage.setItem("nestoraOffers", JSON.stringify(LOCAL_OFFERS)); } catch (e) {}
}
var LOCAL_OFFERS = loadLocalOffers();
/* A stored offer record, shaped like a purchase row for the table. */
function normalizeOffer(o) {
  return {
    id: "OFFER-" + String(o.propertyId || "?") + "-" + String(o.date || "").replace(/-/g, ""),
    property: o.title || "—", locality: o.locality || "—",
    buyer: o.buyer || "—", seller: o.seller || "—",
    price: Number(o.price) || 0, date: o.date || "",
    status: o.status || "Pending", source: "offer"
  };
}
/* Everything the table shows: purchases plus site offers. */
function allPurchases() { return PURCHASES.concat(LOCAL_OFFERS.map(normalizeOffer)); }

/* ---------- Helpers ---------- */
function $(s) { return document.querySelector(s); }
/* Price as "₹1.45 Cr" or "₹98 Lakh", matching the site's formatting. */
function fmtPrice(n) {
  if (n >= 10000000) return "₹" + (Math.round(n / 100000) / 100) + " Cr";
  return "₹" + Math.round(n / 100000) + " Lakh";
}
/* Date as "08 Dec 2026". */
function fmtDate(iso) {
  var parts = String(iso || "").split("-");
  var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  if (parts.length < 3) return String(iso || "");
  return parts[2] + " " + months[Number(parts[1]) - 1] + " " + parts[0];
}

/* ---------- Summary counts ---------- */
/* Totals are computed from the purchase list, not typed in by hand. */
function renderSummary() {
  var list = allPurchases();
  var total = list.length;
  var value = list.reduce(function (sum, p) { return sum + p.price; }, 0);
  var pending = list.filter(function (p) { return p.status === "Pending"; }).length;
  var completed = list.filter(function (p) { return p.status === "Completed"; }).length;
  $("#sumTotal").textContent = total;
  $("#sumValue").textContent = fmtPrice(value);
  $("#sumPending").textContent = pending;
  $("#sumCompleted").textContent = completed;
}

/* ---------- Purchases table ---------- */
function renderTable() {
  var rows = allPurchases().map(function (p, i) {
    var pending = p.status === "Pending";
    var actions = pending
      ? '<button class="mini-btn ok" data-accept="' + i + '">Accept</button> '
        + '<button class="mini-btn no" data-decline="' + i + '">Decline</button>'
      : '<span class="muted">—</span>';
    return "<tr>"
      + "<td class=\"num\">" + p.id + "</td>"
      + "<td><b>" + p.property + "</b><br><span class=\"muted\">" + p.locality + ", Bengaluru</span>"
      + (p.source === "offer" ? "<br><span class=\"offer-tag\">Offer</span>" : "") + "</td>"
      + "<td>" + p.buyer + "</td>"
      + "<td>" + p.seller + "</td>"
      + "<td class=\"num\"><b>" + fmtPrice(p.price) + "</b></td>"
      + "<td class=\"num\">" + fmtDate(p.date) + "</td>"
      + "<td><span class=\"status st-" + p.status.toLowerCase() + "\">" + p.status + "</span></td>"
      + "<td>" + actions + "</td>"
      + "</tr>";
  }).join("");
  $("#purchaseRows").innerHTML = rows;
  $("#purchaseRows").querySelectorAll("[data-accept]").forEach(function (b) {
    b.addEventListener("click", function () { setPurchaseStatus(+b.dataset.accept, "Completed"); });
  });
  $("#purchaseRows").querySelectorAll("[data-decline]").forEach(function (b) {
    b.addEventListener("click", function () { setPurchaseStatus(+b.dataset.decline, "Cancelled"); });
  });
}

/* ---------- Accept / Decline ---------- */
/* Accept turns a Pending offer/purchase into Completed, Decline
   into Cancelled. A live Supabase row is updated there too when
   possible; a local offer is updated in localStorage; a demo row
   is updated in place. Either way the table re-renders at once. */
function setPurchaseStatus(idx, status) {
  var list = allPurchases();
  var p = list[idx];
  if (!p) return;
  if (idx < PURCHASES.length) {
    p.status = status;
    if (p.sbUuid && typeof updatePurchaseStatus === "function") {
      updatePurchaseStatus(p.sbUuid, status).catch(function () { /* local state already updated */ });
    }
  } else {
    var offer = LOCAL_OFFERS[idx - PURCHASES.length];
    if (!offer) return;
    offer.status = status;
    saveLocalOffers();
    if (offer.sbRowId && typeof updatePurchaseStatus === "function") {
      updatePurchaseStatus(offer.sbRowId, status).catch(function () { /* local state already updated */ });
    }
  }
  renderAll();
}

function renderAll() { renderSummary(); renderTable(); }
renderAll();

/* ---------- Load live purchases from Supabase ---------- */
/* Supabase rows carry UUID ids and a joined property record; map
   them to the table's shape. Empty results or any error leave the
   demo rows in place, so the dashboard never goes blank. */
(function loadSupabasePurchases() {
  if (typeof getAllPurchases !== "function") return;
  getAllPurchases().then(function (rows) {
    if (!rows || !rows.length) return;
    PURCHASES = rows.map(function (r) {
      var prop = r.properties || {};
      return {
        id: "NST-" + String(r.id || "").slice(0, 8).toUpperCase(),
        sbUuid: r.id,
        property: prop.title || "—",
        locality: prop.locality || "—",
        buyer: r.buyer_name || "—",
        seller: r.seller_name || "—",
        price: Number(r.price) || 0,
        date: r.purchase_date || r.created_at || "",
        status: r.status || "Pending"
      };
    });
    /* Drop local offers that also arrived as live Supabase rows. */
    var liveIds = {};
    rows.forEach(function (r) { liveIds[r.id] = true; });
    var before = LOCAL_OFFERS.length;
    LOCAL_OFFERS = LOCAL_OFFERS.filter(function (o) { return !o.sbRowId || !liveIds[o.sbRowId]; });
    if (LOCAL_OFFERS.length !== before) saveLocalOffers();
    renderAll();
  }).catch(function () { /* keep the demo rows */ });
})();

/* ---------- Log out ---------- */
/* Clears the admin session flag and returns to the admin login page. */
$("#adminLogout").addEventListener("click", function () {
  try { sessionStorage.removeItem("nestoraAdmin"); } catch (e) {}
  window.location.replace("admin-login.html");
});
