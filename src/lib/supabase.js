// ═══════════════════════════════════════════════════════════════
//  src/lib/supabase.js
//  Install first:  npm install @supabase/supabase-js
//  Then set your .env:
//    VITE_SUPABASE_URL=https://xxxx.supabase.co
//    VITE_SUPABASE_ANON_KEY=eyJhbGci...
// ═══════════════════════════════════════════════════════════════

import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

// Service-role client — only used for admin user management (create/list/update users).
// Add VITE_SUPABASE_SERVICE_ROLE_KEY to your .env (never expose it in client-facing code
// outside this admin-only flow).
const supabaseAdmin = import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY
  ? createClient(
      import.meta.env.VITE_SUPABASE_URL,
      import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY,
      { auth: { autoRefreshToken: false, persistSession: false } }
    )
  : null;

// ── Auth ──────────────────────────────────────────────────────

export async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signUp(email, password, meta = {}) {
  // meta: { name, role, portal }
  const { data, error } = await supabase.auth.signUp({
    email, password,
    options: { data: meta },
  });
  if (error) throw error;
  return data;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

// ── Admin User Management (requires service role key) ─────────

export async function adminListUsers() {
  if (!supabaseAdmin) throw new Error("Service role key not configured. Add VITE_SUPABASE_SERVICE_ROLE_KEY to .env");
  const { data, error } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  // Merge with profiles to get portal/linked_supplier/linked_client
  const { data: profiles } = await supabaseAdmin.from("profiles").select("*");
  const profileMap = Object.fromEntries((profiles||[]).map(p=>[p.id,p]));
  return data.users.map(u => ({
    id:              u.id,
    email:           u.email,
    name:            profileMap[u.id]?.name || u.user_metadata?.name || u.email?.split("@")[0] || "",
    portal:          profileMap[u.id]?.portal || "client",
    linkedSupplier:  profileMap[u.id]?.linked_supplier || "",
    linkedClient:    profileMap[u.id]?.linked_client || "",
    createdAt:       u.created_at,
    lastSignIn:      u.last_sign_in_at || "",
  }));
}

export async function adminCreateUser({ email, password, name, portal, linkedSupplier, linkedClient }) {
  if (!supabaseAdmin) throw new Error("Service role key not configured. Add VITE_SUPABASE_SERVICE_ROLE_KEY to .env");
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,   // skip confirmation email — admin is setting the password directly
    user_metadata: { name, portal, linked_supplier: linkedSupplier||null, linked_client: linkedClient||null },
  });
  if (error) throw error;
  // Upsert profile (trigger may have already fired, but this ensures the data is correct)
  await supabaseAdmin.from("profiles").upsert({
    id:               data.user.id,
    name:             name || email.split("@")[0],
    portal:           portal || "client",
    linked_supplier:  linkedSupplier || null,
    linked_client:    linkedClient || null,
  });
  return data.user;
}

export async function adminUpdateUser(userId, { name, portal, linkedSupplier, linkedClient, password }) {
  if (!supabaseAdmin) throw new Error("Service role key not configured. Add VITE_SUPABASE_SERVICE_ROLE_KEY to .env");
  // Update auth metadata (including password if provided)
  const authUpdate = { user_metadata: { name, portal, linked_supplier: linkedSupplier||null, linked_client: linkedClient||null } };
  if (password) authUpdate.password = password;
  const { error: authErr } = await supabaseAdmin.auth.admin.updateUserById(userId, authUpdate);
  if (authErr) throw authErr;
  // Update profile row
  const { error: profErr } = await supabaseAdmin.from("profiles").update({
    name,
    portal:           portal || "client",
    linked_supplier:  linkedSupplier || null,
    linked_client:    linkedClient || null,
  }).eq("id", userId);
  if (profErr) throw profErr;
}

export async function adminDeleteUser(userId) {
  if (!supabaseAdmin) throw new Error("Service role key not configured. Add VITE_SUPABASE_SERVICE_ROLE_KEY to .env");
  const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
  if (error) throw error;
  await supabaseAdmin.from("profiles").delete().eq("id", userId);
}

export async function getSession() {
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export async function getProfile(userId) {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();
  if (error) throw error;
  return data;
}

// ── Document Auto-Numbering ────────────────────────────────────
// Calls the existing next_counter() Postgres function (already in
// your database from initial setup) — atomic, safe even if two
// people create documents at the exact same moment.

export async function getNextInvoiceNumber() {
  const { data, error } = await supabase.rpc("next_counter", { counter_name: "invoice_number" });
  if (error) throw error;
  return data; // bigint, e.g. 10075 (already incremented)
}

export async function getNextSORef() {
  const { data, error } = await supabase.rpc("next_counter", { counter_name: "so_ref" });
  if (error) throw error;
  return `SR${String(data).padStart(3, "0")}`; // e.g. "SR088"
}

// Quotations get their own separate sequence — previously shared so_ref with
// Service Orders/Fuel Releases, which made SO numbers look like they skipped ahead.
export async function getNextQuotationRef() {
  const { data, error } = await supabase.rpc("next_counter", { counter_name: "quotation_ref" });
  if (error) throw error;
  return `Q-${String(data).padStart(3, "0")}`; // e.g. "Q-014"
}

// ── Invoices ──────────────────────────────────────────────────

export async function fetchInvoices() {
  const { data, error } = await supabase
    .from("invoices")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map(fromDB.invoice);
}

export async function createInvoice(inv) {
  const { data, error } = await supabase
    .from("invoices")
    .insert([toDB.invoice(inv)])
    .select()
    .single();
  if (error) throw error;
  return fromDB.invoice(data);
}

export async function updateInvoiceStatus(id, status) {
  const { error } = await supabase
    .from("invoices")
    .update({ status })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteInvoice(id) {
  const { error } = await supabase.from("invoices").delete().eq("id", id);
  if (error) throw error;
}

// ── Payments (client money IN, with auto-allocation) ────────────

export async function fetchPayments() {
  const { data, error } = await supabase
    .from("payments")
    .select("*")
    .order("date", { ascending: false });
  if (error) throw error;
  return data.map((r) => ({
    id: r.id,
    client: r.client,
    date: r.date,
    amount: Number(r.amount),
    method: r.method,
    notes: r.notes,
  }));
}

export async function fetchPaymentAllocations() {
  const { data, error } = await supabase.from("payment_allocations").select("*");
  if (error) throw error;
  return data.map((r) => ({
    id: r.id,
    paymentId: r.payment_id,
    invoiceId: r.invoice_id,
    amount: Number(r.amount),
  }));
}

export async function fetchClientCredits() {
  const { data, error } = await supabase.from("client_credits").select("*");
  if (error) throw error;
  // Convert array -> { "Fly Khiva Group": 1500, ... }
  return Object.fromEntries(data.map((r) => [r.client, Number(r.balance)]));
}

// Records a payment AND its allocations AND updates the client's credit
// balance, all together. allocations: [{invoiceId, amount}], newCreditBalance: number
export async function recordPayment({ id, client, date, amount, method, notes, allocations, newCreditBalance }) {
  const { error: payErr } = await supabase.from("payments").insert([{
    id, client, date, amount, method: method || "Bank Transfer", notes: notes || null,
  }]);
  if (payErr) throw payErr;

  if (allocations && allocations.length > 0) {
    const allocRows = allocations.map((a, i) => ({
      id: `${id}-A${i}`,
      payment_id: id,
      invoice_id: a.invoiceId,
      amount: a.amount,
    }));
    const { error: allocErr } = await supabase.from("payment_allocations").insert(allocRows);
    if (allocErr) throw allocErr;
  }

  const { error: creditErr } = await supabase.from("client_credits").upsert(
    [{ client, balance: newCreditBalance || 0, updated_at: new Date().toISOString() }],
    { onConflict: "client" }
  );
  if (creditErr) throw creditErr;

  return { id, client, date, amount, method, notes };
}

export async function deletePayment(id) {
  // payment_allocations cascade-delete automatically (foreign key ON DELETE CASCADE)
  const { error } = await supabase.from("payments").delete().eq("id", id);
  if (error) throw error;
}

// ── Supplier Payments (money OUT to suppliers) ───────────────────

export async function fetchSupplierPayments() {
  const { data, error } = await supabase
    .from("supplier_payments")
    .select("*")
    .order("date", { ascending: false });
  if (error) throw error;
  return data.map((r) => ({
    id: r.id,
    supplier: r.supplier,
    date: r.date,
    amount: Number(r.amount),
    method: r.method,
    linkedRef: r.linked_ref,
    notes: r.notes,
  }));
}

export async function createSupplierPayment(p) {
  const row = {
    id: p.id || `SUP-PAY-${Date.now()}`,
    supplier: p.supplier,
    date: p.date,
    amount: p.amount,
    method: p.method || "Bank Transfer",
    linked_ref: p.linkedRef || null,
    notes: p.notes || null,
  };
  const { data, error } = await supabase
    .from("supplier_payments")
    .insert([row])
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteSupplierPayment(id) {
  const { error } = await supabase.from("supplier_payments").delete().eq("id", id);
  if (error) throw error;
}

// ── Supplier Invoices (bills WE receive from suppliers) ───────────
export async function fetchSupplierInvoices() {
  const { data, error } = await supabase
    .from("supplier_invoices")
    .select("*")
    .order("date", { ascending: false });
  if (error) throw error;
  return data.map((r) => ({
    id:           r.id,
    supplier:     r.supplier,
    date:         r.date,
    dueDate:      r.due_date,
    airport:      r.airport || "",
    soRef:        r.so_ref || "",
    fuelRelease:  r.fuel_release || "",
    volume:       Number(r.volume || 0),
    volumeUnit:   r.volume_unit || "L",
    supplierRate: Number(r.supplier_rate || 0),
    amount:       Number(r.amount),
    currency:     r.currency || "USD",
    status:       r.status || "Unpaid",
    notes:        r.notes || "",
    attachments:  r.attachments || [],
  }));
}

export async function createSupplierInvoice(inv) {
  const row = {
    id:            inv.id,
    supplier:      inv.supplier,
    date:          inv.date,
    due_date:      inv.dueDate || null,
    airport:       inv.airport || null,
    so_ref:        inv.soRef || null,
    fuel_release:  inv.fuelRelease || null,
    volume:        inv.volume || null,
    volume_unit:   inv.volumeUnit || "L",
    supplier_rate: inv.supplierRate || null,
    amount:        inv.amount,
    currency:      inv.currency || "USD",
    status:        inv.status || "Unpaid",
    notes:         inv.notes || null,
  };
  const { data, error } = await supabase
    .from("supplier_invoices")
    .insert([row])
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateSupplierInvoiceStatus(id, status) {
  const { error } = await supabase
    .from("supplier_invoices")
    .update({ status })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteSupplierInvoice(id) {
  const { error } = await supabase.from("supplier_invoices").delete().eq("id", id);
  if (error) throw error;
}

// Supplier invoice payment allocations
export async function fetchSupplierAllocations() {
  const { data, error } = await supabase
    .from("supplier_allocations")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map((r) => ({
    id:                r.id,
    supplierInvoiceId: r.supplier_invoice_id,
    paymentId:         r.payment_id,
    amount:            Number(r.amount),
  }));
}

export async function allocateSupplierPayment({ supplierInvoiceId, paymentId, amount }) {
  const row = {
    id:                  `SALLOC-${Date.now()}`,
    supplier_invoice_id: supplierInvoiceId,
    payment_id:          paymentId,
    amount:              amount,
  };
  const { data, error } = await supabase
    .from("supplier_allocations")
    .insert([row])
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteSupplierAllocation(id) {
  const { error } = await supabase.from("supplier_allocations").delete().eq("id", id);
  if (error) throw error;
}


// ── Service Orders ────────────────────────────────────────────

export async function fetchServiceOrders() {
  const { data, error } = await supabase
    .from("service_orders")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map(fromDB.serviceOrder);
}

export async function createServiceOrder(so) {
  const { data, error } = await supabase
    .from("service_orders")
    .insert([toDB.serviceOrder(so)])
    .select()
    .single();
  if (error) throw error;
  return fromDB.serviceOrder(data);
}

export async function updateServiceOrderStage(id, stage) {
  const { error } = await supabase
    .from("service_orders")
    .update({ stage })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteServiceOrder(id) {
  const { error } = await supabase.from("service_orders").delete().eq("id", id);
  if (error) throw error;
}

// ── Fuel Releases ─────────────────────────────────────────────

export async function fetchFuelReleases() {
  const { data, error } = await supabase
    .from("fuel_releases")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map(fromDB.fuelRelease);
}

export async function createFuelRelease(fr) {
  const { data, error } = await supabase
    .from("fuel_releases")
    .insert([toDB.fuelRelease(fr)])
    .select()
    .single();
  if (error) throw error;
  return fromDB.fuelRelease(data);
}

export async function confirmFuelRelease(id) {
  const { error } = await supabase
    .from("fuel_releases")
    .update({ status: "Completed" })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteFuelRelease(id) {
  const { error } = await supabase.from("fuel_releases").delete().eq("id", id);
  if (error) throw error;
}

// ── Clients ───────────────────────────────────────────────────

export async function fetchClients() {
  const { data, error } = await supabase
    .from("clients")
    .select("*")
    .order("name");
  if (error) throw error;
  return data.map(fromDB.client);
}

export async function createClientRecord(client) {
  const { data, error } = await supabase
    .from("clients")
    .insert([toDB.client(client)])
    .select()
    .single();
  if (error) throw error;
  return fromDB.client(data);
}

export async function deleteClient(id) {
  const { error } = await supabase.from("clients").delete().eq("id", id);
  if (error) throw error;
}

// ── Suppliers ─────────────────────────────────────────────────

export async function fetchSuppliers() {
  const { data, error } = await supabase
    .from("suppliers")
    .select("*")
    .order("name");
  if (error) throw error;
  return data.map(fromDB.supplier);
}

export async function createSupplier(supplier) {
  const { data, error } = await supabase
    .from("suppliers")
    .insert([toDB.supplier(supplier)])
    .select()
    .single();
  if (error) throw error;
  return fromDB.supplier(data);
}

export async function deleteSupplier(id) {
  const { error } = await supabase.from("suppliers").delete().eq("id", id);
  if (error) throw error;
}

// ── Prices ────────────────────────────────────────────────────

export async function fetchPrices() {
  const { data, error } = await supabase.from("prices").select("*");
  if (error) throw error;
  // Convert array → { DXB: { client, supplier }, ... }
  return Object.fromEntries(
    data.map((p) => [p.airport, { client: p.client_rate, supplier: p.supplier_cost }])
  );
}

export async function upsertPrices(pricesObj) {
  // pricesObj = { DXB: { client: 0.89, supplier: 0.82 }, ... }
  const rows = Object.entries(pricesObj).map(([airport, p]) => ({
    airport,
    client_rate: p.client,
    supplier_cost: p.supplier,
    updated_at: new Date().toISOString(),
  }));
  const { error } = await supabase
    .from("prices")
    .upsert(rows, { onConflict: "airport" });
  if (error) throw error;
}

// ── Supplier Prices (flexible — many suppliers per airport) ────

export async function fetchSupplierPrices() {
  const { data, error } = await supabase
    .from("supplier_prices")
    .select("*")
    .order("airport");
  if (error) throw error;
  return data.map((r) => ({
    id: r.id,
    airport: r.airport,
    icao: r.icao,
    supplier: r.supplier,
    cost: Number(r.cost),
    unit: r.unit || "L",
    validity: r.validity,
    notes: r.notes,
    remarks: r.remarks || "",
    createdAt: r.created_at || "",
    status: r.status || "approved",
    submittedBy: r.submitted_by || "",
  }));
}

export async function createSupplierPrice(p) {
  const row = {
    id: p.id || `SP-${Date.now()}`,
    airport: p.airport,
    icao: p.icao || null,
    supplier: p.supplier,
    cost: p.cost,
    unit: p.unit || "L",
    validity: p.validity || null,
    notes: p.notes || null,
    remarks: p.remarks || null,
    status: p.status || "approved",
    submitted_by: p.submittedBy || null,
  };
  const { data, error } = await supabase
    .from("supplier_prices")
    .insert([row])
    .select()
    .single();
  if (error) throw error;
  return { ...data, remarks: data.remarks || "", status: data.status || "approved", submittedBy: data.submitted_by || "" };
}

export async function approveSupplierPrice(id) {
  const { data, error } = await supabase
    .from("supplier_prices")
    .update({ status: "approved" })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return { ...data, remarks: data.remarks || "", status: data.status || "approved", submittedBy: data.submitted_by || "" };
}

export async function deleteSupplierPrice(id) {
  const { error } = await supabase.from("supplier_prices").delete().eq("id", id);
  if (error) throw error;
}

// ── Client Prices (flexible — your selling price per airport) ──

export async function fetchClientPrices() {
  const { data, error } = await supabase
    .from("client_prices")
    .select("*")
    .order("airport");
  if (error) throw error;
  return data.map((r) => ({
    id: r.id,
    airport: r.airport,
    icao: r.icao,
    rate: Number(r.rate),
    unit: r.unit || "L",
    validity: r.validity,
    notes: r.notes,
    remarks: r.remarks || "",
    createdAt: r.created_at || "",
  }));
}

export async function createClientPrice(p) {
  const row = {
    id: p.id || `CP-${Date.now()}`,
    airport: p.airport,
    icao: p.icao || null,
    rate: p.rate,
    unit: p.unit || "L",
    validity: p.validity || null,
    notes: p.notes || null,
    remarks: p.remarks || null,
  };
  const { data, error } = await supabase
    .from("client_prices")
    .insert([row])
    .select()
    .single();
  if (error) throw error;
  return { ...data, remarks: data.remarks || "" };
}

export async function deleteClientPrice(id) {
  const { error } = await supabase.from("client_prices").delete().eq("id", id);
  if (error) throw error;
}

// ── Expenses ──────────────────────────────────────────────────

export async function fetchExpenses() {
  const { data, error } = await supabase
    .from("expenses")
    .select("*")
    .order("date", { ascending: false });
  if (error) throw error;
  return data.map(fromDB.expense);
}

export async function createExpense(exp) {
  const { data, error } = await supabase
    .from("expenses")
    .insert([toDB.expense(exp)])
    .select()
    .single();
  if (error) throw error;
  return fromDB.expense(data);
}

export async function deleteExpense(id) {
  const { error } = await supabase.from("expenses").delete().eq("id", id);
  if (error) throw error;
}

// ── Quotations ────────────────────────────────────────────────

export async function fetchQuotations() {
  const { data, error } = await supabase
    .from("quotations")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map(fromDB.quotation);
}

export async function createQuotation(q) {
  const { data, error } = await supabase
    .from("quotations")
    .insert([toDB.quotation(q)])
    .select()
    .single();
  if (error) throw error;
  return fromDB.quotation(data);
}

export async function deleteQuotation(id) {
  const { error } = await supabase.from("quotations").delete().eq("id", id);
  if (error) throw error;
}

// ── Notifications ─────────────────────────────────────────────

export async function fetchNotifications(userId) {
  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .or(`user_id.eq.${userId},user_id.is.null`)
    .order("time", { ascending: false })
    .limit(50);
  if (error) throw error;
  return data.map(fromDB.notification);
}

export async function markNotificationRead(id) {
  const { error } = await supabase
    .from("notifications")
    .update({ read: true })
    .eq("id", id);
  if (error) throw error;
}

export async function markAllNotificationsRead(userId) {
  const { error } = await supabase
    .from("notifications")
    .update({ read: true })
    .or(`user_id.eq.${userId},user_id.is.null`);
  if (error) throw error;
}

export async function insertNotification(notif, userId) {
  const { error } = await supabase.from("notifications").insert([{
    id:      notif.id,
    type:    notif.type,
    title:   notif.title,
    body:    notif.body,
    link:    notif.link,
    read:    false,
    time:    new Date().toISOString(),
    user_id: userId || null,
  }]);
  if (error) console.warn("Notification insert failed:", error);
}

// ── Email Log ─────────────────────────────────────────────────

export async function fetchEmailLog() {
  const { data, error } = await supabase
    .from("email_log")
    .select("*")
    .order("sent_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return data.map((e) => ({
    id:       e.id,
    to:       e.to_address,
    subject:  e.subject,
    body:     e.body,
    htmlBody: e.html_body,
    type:     e.type,
    time:     e.sent_at,
  }));
}

export async function logEmail({ to, subject, body, htmlBody, type }, userId) {
  const { error } = await supabase.from("email_log").insert([{
    to_address: to,
    subject,
    body,
    html_body: htmlBody,
    type,
    sent_by: userId || null,
  }]);
  if (error) console.warn("Email log failed:", error);
}

// ── Real-time subscriptions ───────────────────────────────────
// Call these in useEffect to receive live updates pushed from Supabase

export function subscribeInvoices(callback) {
  return supabase
    .channel("invoices-changes")
    .on("postgres_changes", { event: "*", schema: "public", table: "invoices" }, callback)
    .subscribe();
}

export function subscribeNotifications(userId, callback) {
  return supabase
    .channel("notif-changes")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications",
        filter: `user_id=eq.${userId}` }, callback)
    .subscribe();
}

// ── Field mapping helpers ─────────────────────────────────────
// DB uses snake_case; the React app uses camelCase. These convert both ways.

const fromDB = {
  invoice: (r) => ({
    id:           r.id,
    date:         r.date,
    client:       r.client,
    airport:      r.airport,
    volume:       Number(r.volume),
    volumeUnit:   r.volume_unit || "L",
    clientRate:   Number(r.client_rate),
    supplierCost: Number(r.supplier_cost),
    status:       r.status,
    soRef:        r.so_ref,
    extraCharges: r.extra_charges || [],
  }),
  serviceOrder: (r) => ({
    id:       r.id,
    client:   r.client,
    operator: r.operator || "",
    airport:  r.airport,
    icao:     r.icao || "",
    destinationIcao: r.destination_icao || "",
    supplier: r.supplier,
    volume:   Number(r.volume),
    volumeUnit: r.volume_unit || "L",
    date:     r.date,
    stage:    r.stage,
    acType:   r.ac_type || "",
    aircraft: r.aircraft || "",
    purpose:  r.purpose || "PAX",
    handler:  r.handler || "ALL",
    legs:     r.legs || [],
  }),
  fuelRelease: (r) => ({
    id:       r.id,
    soRef:    r.so_ref,
    airport:  r.airport,
    icao:     r.icao || "",
    destinationIcao: r.destination_icao || "",
    supplier: r.supplier,
    volume:   Number(r.volume),
    volumeUnit: r.volume_unit || "L",
    aircraft: r.aircraft,
    client:   r.client || "",
    operator: r.operator || "",
    dateTime: r.date_time?.replace("Z","").replace("T"," "),
    flight:   r.flight,
    grade:    r.grade,
    status:   r.status,
    acType:   r.ac_type || "",
    purpose:  r.purpose || "PAX",
    destination: r.destination || "",
    handler:  r.handler || "ALL",
    legs:     r.legs || [],
    qtyByRequest: r.qty_by_request || false,
  }),
  client: (r) => ({
    id:           r.id,
    name:         r.name,
    contact:      r.contact,
    email:        r.email,
    phone:        r.phone,
    paymentTerms: r.payment_terms,
    airports:     r.airports || [],
  }),
  supplier: (r) => ({
    id:       r.id,
    name:     r.name,
    contact:  r.contact,
    email:    r.email,
    phone:    r.phone,
    airports: r.airports || [],
  }),
  expense: (r) => ({
    id:          r.id,
    date:        r.date,
    category:    r.category,
    vendor:      r.vendor,
    description: r.description,
    amount:      Number(r.amount),
    ref:         r.ref,
  }),
  quotation: (r) => ({
    id:         r.id,
    client:     r.client,
    airport:    r.airport,
    grade:      r.grade,
    volume:     Number(r.volume),
    volumeUnit: r.volume_unit || "L",
    rate:       Number(r.rate),
    validUntil: r.valid_until,
    status:     r.status,
    notes:      r.notes || "",
    icao:       r.icao || "",
    remarks:    r.remarks || "",
    noteOverride: r.note_override || "",
    createdAt:  r.created_at || "",
  }),
  notification: (r) => ({
    id:    r.id,
    type:  r.type,
    title: r.title,
    body:  r.body,
    time:  r.time,
    read:  r.read,
    link:  r.link,
  }),
};

const toDB = {
  invoice: (r) => ({
    id:            r.id,
    date:          r.date,
    client:        r.client,
    airport:       r.airport,
    volume:        r.volume,
    volume_unit:   r.volumeUnit || "L",
    client_rate:   r.clientRate,
    supplier_cost: r.supplierCost,
    status:        r.status,
    so_ref:        r.soRef,
    extra_charges: r.extraCharges || [],
  }),
  serviceOrder: (r) => ({
    id:       r.id,
    client:   r.client,
    operator: r.operator || null,
    airport:  r.airport,
    icao:     r.icao || null,
    destination_icao: r.destinationIcao || null,
    supplier: r.supplier,
    volume:   r.volume,
    volume_unit: r.volumeUnit || "L",
    date:     r.date,
    stage:    r.stage,
    ac_type:  r.acType || null,
    aircraft: r.aircraft || null,
    purpose:  r.purpose || "PAX",
    handler:  r.handler || "ALL",
    legs:     r.legs || [],
  }),
  fuelRelease: (r) => ({
    id:        r.id,
    so_ref:    r.soRef,
    airport:   r.airport,
    icao:      r.icao || null,
    destination_icao: r.destinationIcao || null,
    supplier:  r.supplier,
    volume:    r.volume,
    volume_unit: r.volumeUnit || "L",
    aircraft:  r.aircraft,
    client:    r.client || null,
    operator:  r.operator || null,
    date_time: r.dateTime || null,
    flight:    r.flight,
    grade:     r.grade,
    status:    r.status || "Pending",
    ac_type:   r.acType || null,
    purpose:   r.purpose || "PAX",
    destination: r.destination || null,
    handler:   r.handler || "ALL",
    legs:      r.legs || [],
    qty_by_request: r.qtyByRequest || false,
  }),
  client: (r) => ({
    id:            r.id,
    name:          r.name,
    contact:       r.contact,
    email:         r.email,
    phone:         r.phone,
    payment_terms: r.paymentTerms,
    airports:      r.airports || [],
  }),
  supplier: (r) => ({
    id:       r.id,
    name:     r.name,
    contact:  r.contact,
    email:    r.email,
    phone:    r.phone,
    airports: r.airports || [],
  }),
  expense: (r) => ({
    id:          r.id,
    date:        r.date,
    category:    r.category,
    vendor:      r.vendor,
    description: r.description,
    amount:      r.amount,
    ref:         r.ref,
  }),
  quotation: (r) => ({
    id:          r.id,
    client:      r.client,
    airport:     r.airport,
    grade:       r.grade,
    volume:      r.volume,
    volume_unit: r.volumeUnit || "L",
    rate:        r.rate,
    valid_until: r.validUntil,
    status:      r.status || "Sent",
    notes:       r.notes || null,
    icao:        r.icao || null,
    remarks:     r.remarks || null,
    note_override: r.noteOverride || null,
  }),
};
