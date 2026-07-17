export function getSavedLogins() {
  try { return JSON.parse(localStorage.getItem("fuelops_logins") || "[]"); }
  catch { return []; }
}
export function saveLogin(email) {
  try {
    const existing = getSavedLogins();
    const updated = [email, ...existing.filter(e => e !== email)].slice(0, 5);
    localStorage.setItem("fuelops_logins", JSON.stringify(updated));
  } catch {}
}

// ── Login Screen (Supabase Auth) ──────────────────────────────
