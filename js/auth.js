"use strict";
/* ================================================================
   Nestora — shared login / signup logic (js/auth.js)
   Used by buyer-login.html, buyer-signup.html, seller-login.html,
   seller-signup.html, admin-login.html and login.html (role choice).

   Session-only accounts, as in the original single-file site:
   accounts are kept in sessionStorage, so they last for this tab
   session only. Closing the tab or browser clears them, and they
   are NOT saved for your next visit. The login screens say so.

   Roles: "buyer" and "seller" accounts are created on their own
   signup pages and can only log in on the matching login page.
   "admin" is a fixed demo account (see admin-login.html) and is
   checked in code below; it never goes through the signup flow.
   ================================================================ */

/* ---------- Storage (session-only) ---------- */
var ACCOUNTS_KEY = "nestoraAccounts";  /* email -> {name, email, password, role} */
var USER_KEY = "nestoraUser";          /* {name, email, role} of the signed-in user */
var LAST_EMAIL_KEY = "nestoraLastEmail";
var ADMIN_KEY = "nestoraAdmin";        /* {email, role:"admin"} for the admin session */
var ADMIN_EMAIL = "admin@nestora.in";  /* fixed demo admin account */
var ADMIN_PASSWORD = "admin123";
var memStore = {};  /* in-memory fallback if sessionStorage is unavailable */

function storeGet(key) {
  try { return JSON.parse(sessionStorage.getItem(key) || "null"); }
  catch (e) { return memStore[key] || null; }
}
function storeSet(key, value) {
  try { sessionStorage.setItem(key, JSON.stringify(value)); }
  catch (e) { memStore[key] = value; }
}
function getAccounts() { return storeGet(ACCOUNTS_KEY) || {}; }
function saveAccounts(accounts) { storeSet(ACCOUNTS_KEY, accounts); }

/* ---------- Which page is this? ---------- */
/* The form carries its role: <form id="authForm" data-role="buyer">.
   Pages without a form (the role-choice page) have no role. */
var authForm = document.getElementById("authForm");
var AUTH_ROLE = authForm ? (authForm.getAttribute("data-role") || "buyer") : null;
/* Signup pages have a Confirm password field; login pages do not. */
var AUTH_MODE = document.getElementById("authConfirm") ? "signup" : "login";

/* ---------- Helpers ---------- */
function $(s) { return document.querySelector(s); }

function authError(msg, field) {
  var err = $("#authErr");
  if (!err) return;
  err.textContent = msg;
  err.classList.add("show");
  ["authName", "authEmail", "authPassword", "authConfirm"].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.removeAttribute("aria-invalid");
  });
  if (field) { field.setAttribute("aria-invalid", "true"); field.focus(); }
}
function clearAuthError() {
  var err = $("#authErr");
  if (!err) return;
  err.classList.remove("show");
  err.textContent = "";
  ["authName", "authEmail", "authPassword", "authConfirm"].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.removeAttribute("aria-invalid");
  });
}

/* ---------- Already signed in? Go straight to the right place ---------- */
(function alreadySignedIn() {
  if (storeGet(USER_KEY)) { window.location.replace("index.html"); return; }
  if (storeGet(ADMIN_KEY)) { window.location.replace("admin.html"); return; }
})();

/* ---------- Prefill the email used last time (after a log out) ---------- */
/* The admin page already shows its demo email, so it is left alone. */
if (authForm && AUTH_ROLE !== "admin") {
  var lastEmail = storeGet(LAST_EMAIL_KEY);
  if (lastEmail) $("#authEmail").value = lastEmail;
}

/* ---------- Tab navigation: Log in <-> Create account (same role) ---------- */
(function wireTabs() {
  var tabLogin = document.getElementById("authTabLogin");
  var tabSignup = document.getElementById("authTabSignup");
  if (!tabLogin || !tabSignup || !AUTH_ROLE) return;
  tabLogin.addEventListener("click", function () {
    if (AUTH_MODE !== "login") window.location.href = AUTH_ROLE + "-login.html";
  });
  tabSignup.addEventListener("click", function () {
    if (AUTH_MODE !== "signup") window.location.href = AUTH_ROLE + "-signup.html";
  });
  var sw = document.getElementById("authSwitch");
  if (sw) {
    sw.addEventListener("click", function () {
      window.location.href = AUTH_MODE === "login"
        ? AUTH_ROLE + "-signup.html"
        : AUTH_ROLE + "-login.html";
    });
  }
})();

/* ---------- Show / hide password ---------- */
(function wirePassToggle() {
  var toggle = document.getElementById("passToggle");
  if (!toggle) return;
  toggle.addEventListener("click", function () {
    var show = $("#authPassword").type === "password";
    $("#authPassword").type = show ? "text" : "password";
    var confirm = document.getElementById("authConfirm");
    if (confirm) confirm.type = show ? "text" : "password";
    this.textContent = show ? "Hide" : "Show";
    this.setAttribute("aria-label", show ? "Hide password" : "Show password");
  });
})();

/* ---------- Sign up / log in ---------- */
if (authForm) {
  authForm.addEventListener("submit", function (e) {
    e.preventDefault();
    clearAuthError();
    var nameEl = document.getElementById("authName");
    var name = nameEl ? nameEl.value.trim() : "";
    var email = $("#authEmail").value.trim().toLowerCase();
    var password = $("#authPassword").value;
    var confirmEl = document.getElementById("authConfirm");
    var confirm = confirmEl ? confirmEl.value : "";

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      authError("Please enter a valid email address.", $("#authEmail"));
      return;
    }
    if (password.length < 6) {
      authError(
        AUTH_MODE === "signup"
          ? "Choose a password of at least 6 characters."
          : "Please enter your password.",
        $("#authPassword")
      );
      return;
    }

    /* ----- Admin: fixed demo account, no signup ----- */
    if (AUTH_ROLE === "admin") {
      if (email !== ADMIN_EMAIL) {
        authError("No admin account found for this email.", $("#authEmail"));
        return;
      }
      if (password !== ADMIN_PASSWORD) {
        authError("That password is not correct for the admin account. Please try again.", $("#authPassword"));
        return;
      }
      storeSet(ADMIN_KEY, { email: email, role: "admin" });
      window.location.replace("admin.html");
      return;
    }

    /* ----- Buyer / seller ----- */
    var accounts = getAccounts();
    if (AUTH_MODE === "signup") {
      if (name.length < 2) {
        authError("Please enter your full name.", $("#authName"));
        return;
      }
      if (confirm !== password) {
        authError("The two passwords do not match.", $("#authConfirm"));
        return;
      }
      if (accounts[email]) {
        authError("An account with this email already exists — log in instead.", $("#authEmail"));
        return;
      }
      accounts[email] = { name: name, email: email, password: password, role: AUTH_ROLE };
      saveAccounts(accounts);
      storeSet(USER_KEY, { name: name, email: email, role: AUTH_ROLE });
      window.location.replace("index.html");
    } else {
      var user = accounts[email];
      if (!user) {
        authError("No account found for this email. Create an account first, then log in.", $("#authEmail"));
        return;
      }
      /* An account can only log in on its own role's page. */
      var userRole = user.role || "buyer";
      if (userRole !== AUTH_ROLE) {
        authError(
          "This is a " + userRole + " account. Please use the " +
          userRole.charAt(0).toUpperCase() + userRole.slice(1) + " log in page instead.",
          $("#authEmail")
        );
        return;
      }
      if (user.password !== password) {
        authError("That password is not correct for this email. Please try again.", $("#authPassword"));
        return;
      }
      storeSet(USER_KEY, { name: user.name, email: user.email, role: userRole });
      window.location.replace("index.html");
    }
  });
}
