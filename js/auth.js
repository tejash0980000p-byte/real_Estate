"use strict";
/* ================================================================
   Nestora — shared login / signup logic (js/auth.js)
   Used by buyer-login.html, buyer-signup.html, seller-login.html,
   seller-signup.html, admin-login.html and login.html (role choice).

   Buyer / seller accounts are real Supabase accounts now:
   sign up and log in go through Supabase Auth, and the name,
   email and role are stored in the `profiles` table, so accounts
   survive closing and reopening the site. The signed-in user is
   also cached in sessionStorage (key "nestoraUser") so index.html
   can show the user's name without waiting on a network call.

   Roles: "buyer" and "seller" accounts are created on their own
   signup pages and can only log in on the matching login page.
   "admin" is a fixed demo account (see admin-login.html) and is
   checked in code below; it never goes through the signup flow
   and is NOT a Supabase account.
   ================================================================ */

/* ---------- Storage (session cache only — accounts live in Supabase) ---------- */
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
  /* No cached user: a Supabase session may still exist from an
     earlier visit (Supabase keeps its own session). If so, restore
     the cached user from the profile and go to the site. */
  if (typeof getCurrentProfile === "function") {
    getCurrentProfile().then(function (profile) {
      if (!profile) return;
      storeSet(USER_KEY, { name: profile.full_name || profile.email, email: profile.email, role: profile.role });
      window.location.replace("index.html");
    }).catch(function () { /* no Supabase session — stay on this page */ });
  }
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

/* ---------- Sign up / log in (Supabase Auth) ---------- */
/* After a successful log in, the profile row decides the role, the
   cached session user is stored, and the user goes to index.html. */
function finishLogin(profile, email) {
  storeSet(USER_KEY, { name: profile.full_name || email, email: email, role: profile.role });
  storeSet(LAST_EMAIL_KEY, email);
  window.location.replace("index.html");
}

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

    /* ----- Admin: fixed demo account, no signup, no Supabase ----- */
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

    /* ----- Buyer / seller: Supabase Auth ----- */
    var submitBtn = authForm.querySelector("[type=submit]");
    if (submitBtn) submitBtn.disabled = true;

    function done() { if (submitBtn) submitBtn.disabled = false; }

    if (AUTH_MODE === "signup") {
      if (name.length < 2) {
        authError("Please enter your full name.", $("#authName"));
        done();
        return;
      }
      if (confirm !== password) {
        authError("The two passwords do not match.", $("#authConfirm"));
        done();
        return;
      }
      signUpUser({ fullName: name, email: email, password: password, role: AUTH_ROLE })
        .then(function () {
          /* New account created. Log straight in when the project
             does not ask for email confirmation; otherwise tell
             the user to confirm their email first. */
          return logInUser(email, password);
        })
        .then(function () { return ensureProfile(); })
        .then(function (profile) {
          if (!profile) {
            authError("We couldn't find your account details. Please log in.", $("#authEmail"));
            done();
            return;
          }
          finishLogin(profile, email);
        })
        .catch(function (err) {
          done();
          var msg = (err && err.message) || "Something went wrong. Please try again.";
          if (/already registered|already exists|already in use/i.test(msg)) {
            authError("An account with this email already exists — log in instead.", $("#authEmail"));
          } else if (/email not confirmed|confirm your email/i.test(msg)) {
            authError("Account created — check your email for a confirmation link, then log in.", $("#authEmail"));
          } else {
            authError(msg, $("#authEmail"));
          }
        });
    } else {
      logInUser(email, password)
        .then(function () { return ensureProfile(); })
        .then(function (profile) {
          if (!profile) {
            authError("No account found for this email. Create an account first, then log in.", $("#authEmail"));
            done();
            return;
          }
          /* An account can only log in on its own role's page. */
          var userRole = profile.role || "buyer";
          if (userRole !== AUTH_ROLE) {
            logOutUser().catch(function () {});
            authError(
              "This is a " + userRole + " account. Please use the " +
              userRole.charAt(0).toUpperCase() + userRole.slice(1) + " log in page instead.",
              $("#authEmail")
            );
            done();
            return;
          }
          finishLogin(profile, email);
        })
        .catch(function (err) {
          done();
          var msg = (err && err.message) || "Something went wrong. Please try again.";
          if (/invalid login credentials|invalid email or password/i.test(msg)) {
            /* Supabase does not say whether the email or the
               password was wrong, so keep the old wording. */
            authError("That password is not correct for this email. Please try again.", $("#authPassword"));
          } else if (/email not confirmed|confirm your email/i.test(msg)) {
            authError("Please confirm your email first — check your inbox for the confirmation link.", $("#authEmail"));
          } else {
            authError(msg, $("#authEmail"));
          }
        });
    }
  });
}
