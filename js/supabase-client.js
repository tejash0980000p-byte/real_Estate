// ============================================================
// Nestora — Supabase connection (js/supabase-client.js)
// Project: totgyhoujyxmgmveftxs
// 1. This file already has the Project URL and the "anon public"
//    (publishable) key filled in below. The anon key is safe to
//    ship in front-end code — Row Level Security decides what
//    each signed-in user may read or write.
// 2. In each HTML page, add these two script tags BEFORE your
//    own JS files, at the end of <body>:
//      <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
//      <script src="js/supabase-client.js"></script>
// 3. NEVER put the "service_role" key in this file — it bypasses
//    Row Level Security and must stay private.
// ============================================================

// --- Step 1: Supabase project details ---
const SUPABASE_URL = 'https://totgyhoujyxmgmveftxs.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_WcW16KiTVaiEuaZ85KRVDg_KDsPH3II';

// --- Step 2: create the Supabase client (one per page) ---
// If the Supabase CDN failed to load, keep `supabase` null so the
// helpers below throw a clear error instead of crashing the page.
// NOTE: the client variable is deliberately NOT called `supabase`.
// A top-level `var supabase` in a classic <script> becomes
// window.supabase and would overwrite the Supabase library global
// loaded by js/supabase.min.js — that was the "Supabase is
// unavailable" bug: the library was erased before it was ever used.
var sbClient = null;
var supabaseInitError = '';
try {
  if (window.supabase) {
    sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  } else {
    supabaseInitError = 'Supabase library did not load (js/supabase.min.js was blocked or not found, and the backup copy did not load either).';
  }
} catch (e) {
  sbClient = null;
  supabaseInitError = 'Supabase could not start: ' + (e && e.message ? e.message : e);
}

function sbReady() {
  if (!sbClient) throw new Error(supabaseInitError || 'Supabase is unavailable right now. Check your connection and try again.');
  return sbClient;
}

// ============================================================
// AUTH — sign up / log in / log out
// ============================================================

// Sign up a buyer or seller, then save their role in profiles.
// If the project asks new users to confirm their email first,
// there is no session yet, so the profile row cannot be written
// (RLS needs a signed-in user). In that case the profile details
// are kept in sessionStorage and written on first log in instead.
async function signUpUser({ fullName, email, password, role }) {
  const client = sbReady();
  const { data, error } = await client.auth.signUp({ email, password });
  if (error) throw error;
  const user = data.user;
  if (user) {
    if (data.session) {
      const { error: profileError } = await client
        .from('profiles')
        .insert({ id: user.id, full_name: fullName, email, role });
      if (profileError) throw profileError;
    } else {
      try {
        sessionStorage.setItem('nestoraPendingProfile', JSON.stringify(
          { id: user.id, full_name: fullName, email, role }));
      } catch (e) { /* storage unavailable — profile is made on log in */ }
    }
  }
  return data;
}

// Log in with email + password (buyer, seller or admin).
async function logInUser(email, password) {
  const client = sbReady();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

// Log out.
async function logOutUser() {
  const client = sbReady();
  const { error } = await client.auth.signOut();
  if (error) throw error;
}

// Who is logged in right now? Returns the user or null.
async function getCurrentUser() {
  const client = sbReady();
  const { data } = await client.auth.getUser();
  return data.user;
}

// The logged-in user's profile row ({ id, full_name, email, role }).
// Returns null when there is no session or no profile row yet.
async function getCurrentProfile() {
  const user = await getCurrentUser();
  if (!user) return null;
  const { data, error } = await sbReady()
    .from('profiles')
    .select('id, full_name, email, role')
    .eq('id', user.id)
    .single();
  if (error) return null;
  return data;
}

// Make sure the signed-in user has a profile row (for accounts
// created while email confirmation was still pending).
async function ensureProfile() {
  const user = await getCurrentUser();
  if (!user) return null;
  const existing = await getCurrentProfile();
  if (existing) return existing;
  var pending = null;
  try { pending = JSON.parse(sessionStorage.getItem('nestoraPendingProfile') || 'null'); } catch (e) {}
  if (!pending || pending.id !== user.id) return null;
  const { error } = await sbReady()
    .from('profiles')
    .insert({ id: user.id, full_name: pending.full_name, email: pending.email, role: pending.role });
  if (error) throw error;
  try { sessionStorage.removeItem('nestoraPendingProfile'); } catch (e) {}
  return pending;
}

// Get the logged-in user's role ('buyer' | 'seller' | 'admin').
// Returns null when nobody is logged in or no profile row exists.
async function getCurrentUserRole() {
  const profile = await getCurrentProfile();
  return profile ? profile.role : null;
}

// ============================================================
// PROPERTIES — read listings, post a listing
// ============================================================

// Get all active listings (newest first).
async function getProperties() {
  const { data, error } = await sbReady()
    .from('properties')
    .select('*')
    .eq('status', 'active')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

// Post a new property (the seller must be logged in).
// `property` uses the Supabase column names: title, locality,
// property_type, listing_type ('buy' | 'rent'), price (sale price),
// monthly_rent, bhk, baths, area_sqft, floor, furnishing,
// possession, maintenance, deposit, description.
async function postProperty(property) {
  const user = await getCurrentUser();
  if (!user) throw new Error('Please log in first.');
  const { data, error } = await sbReady()
    .from('properties')
    .insert({ ...property, seller_id: user.id })
    .select()
    .single();
  if (error) throw error;
  return data;
}

// Get only the logged-in seller's listings (My Listings).
async function getMyListings() {
  const user = await getCurrentUser();
  if (!user) throw new Error('Please log in first.');
  const { data, error } = await sbReady()
    .from('properties')
    .select('*')
    .eq('seller_id', user.id)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

// Update one of the logged-in seller's listings.
async function updateProperty(propertyId, fields) {
  const user = await getCurrentUser();
  if (!user) throw new Error('Please log in first.');
  const { data, error } = await sbReady()
    .from('properties')
    .update(fields)
    .eq('id', propertyId)
    .eq('seller_id', user.id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

// Delete one of the logged-in seller's listings.
async function deleteProperty(propertyId) {
  const user = await getCurrentUser();
  if (!user) throw new Error('Please log in first.');
  const { error } = await sbReady()
    .from('properties')
    .delete()
    .eq('id', propertyId)
    .eq('seller_id', user.id);
  if (error) throw error;
  return true;
}

// ============================================================
// PURCHASES — for the admin dashboard (admin.html)
// ============================================================

// Get every purchase, with its property details.
// RLS only lets the buyer, the seller, or an admin see a row, so
// this returns rows only for a signed-in Supabase user.
async function getAllPurchases() {
  const { data, error } = await sbReady()
    .from('purchases')
    .select('*, properties (title, locality)')
    .order('purchase_date', { ascending: false });
  if (error) throw error;
  return data;
}

// Record a purchase (call this when a buyer buys a property).
async function createPurchase({ propertyId, sellerId, buyerName, sellerName, price }) {
  const user = await getCurrentUser();
  if (!user) throw new Error('Please log in first.');
  const { data, error } = await sbReady()
    .from('purchases')
    .insert({
      property_id: propertyId,
      buyer_id: user.id,
      seller_id: sellerId,
      buyer_name: buyerName,
      seller_name: sellerName,
      price,
      status: 'Pending',
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}

// Change a purchase's status (admin Accept / Decline).
// Returns true when Supabase accepted the update. The admin
// dashboard still updates its local copy when this throws, so
// the demo keeps working when the admin is not a Supabase user
// (Row Level Security only lets the buyer, seller or an admin
// account change a purchase row).
async function updatePurchaseStatus(purchaseId, status) {
  const { error } = await sbReady()
    .from('purchases')
    .update({ status })
    .eq('id', purchaseId);
  if (error) throw error;
  return true;
}

// ============================================================
// SITE VISITS + SAVED PROPERTIES
// ============================================================

// Book a site visit. `propertyId` must be the Supabase UUID of
// the property (stored as `sbId` on site listings).
async function bookSiteVisit({ propertyId, visitDate, visitTime }) {
  const user = await getCurrentUser();
  if (!user) throw new Error('Please log in first.');
  const { data, error } = await sbReady()
    .from('site_visits')
    .insert({ property_id: propertyId, user_id: user.id, visit_date: visitDate, visit_time: visitTime })
    .select()
    .single();
  if (error) throw error;
  return data;
}

// Save a property to the wishlist. `propertyId` must be the
// Supabase UUID of the property (stored as `sbId` on site listings).
async function saveProperty(propertyId) {
  const user = await getCurrentUser();
  if (!user) throw new Error('Please log in first.');
  const { error } = await sbReady()
    .from('saved_properties')
    .insert({ user_id: user.id, property_id: propertyId });
  if (error) throw error;
}

// Remove a property from the wishlist.
async function unsaveProperty(propertyId) {
  const user = await getCurrentUser();
  if (!user) throw new Error('Please log in first.');
  const { error } = await sbReady()
    .from('saved_properties')
    .delete()
    .eq('user_id', user.id)
    .eq('property_id', propertyId);
  if (error) throw error;
}
