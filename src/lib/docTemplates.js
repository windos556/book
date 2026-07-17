// ═══════════════════════════════════════════════════════════════
//  src/lib/docTemplates.js
//  Print-ready document generators matching Sky Rocket Jet Fuel's
//  real letterhead: Fuel Release, Invoice, Quotation, SOA.
//
//  Each function opens a popup window, writes formatted HTML,
//  and triggers the browser print dialog (same pattern as the
//  original generateInvoicePDF — "Save as PDF" in the print dialog
//  produces a PDF; no server-side PDF library needed).
// ═══════════════════════════════════════════════════════════════

import { LOGO_BANNER_B64, STAMP_B64 } from "./logoAssets";

// ── Unit conversion ──────────────────────────────────────────
// Canonical storage is always LITERS. Convert for display only.
export const USG_PER_LITER = 1 / 3.7854; // 1 USG = 3.7854 L
export const LITERS_PER_USG = 3.7854;

export function litersToUSG(liters) {
  return (Number(liters) || 0) / LITERS_PER_USG;
}
export function usgToLiters(usg) {
  return (Number(usg) || 0) * LITERS_PER_USG;
}
// Format a liter value for display in either unit
export function fmtVolume(liters, unit = "L") {
  const n = Number(liters) || 0;
  if (unit === "USG") {
    return `${litersToUSG(n).toLocaleString(undefined, { maximumFractionDigits: 0 })} USG`;
  }
  return `${n.toLocaleString()} L`;
}

// Format an airport for display as "ICAO/IATA" (matching real Sky Rocket documents),
// falling back to just IATA when no ICAO is set on the record.
export function apDisplay(record) {
  if (!record) return "—";
  const iata = record.airport || "";
  const icao = record.icao || "";
  if (icao && iata) return `${icao}/${iata}`;
  return iata || icao || "—";
}

// ── Payment terms ───────────────────────────────────────────
// Parses a client's paymentTerms string ("Net 7", "Net 30", "Prepaid", etc.)
// into a number of days to add to the invoice date for the due date.
// Falls back to 7 days (NET7, our new default) if terms are missing/unrecognized.
export function termsToDays(paymentTerms) {
  if (!paymentTerms) return 7;
  if (/prepaid/i.test(paymentTerms)) return 0;
  const match = paymentTerms.match(/(\d+)/);
  return match ? parseInt(match[1], 10) : 7;
}

export function calcDueDate(invoiceDate, paymentTerms) {
  const days = termsToDays(paymentTerms);
  return new Date(new Date(invoiceDate).getTime() + days * 86400000);
}

// ── Payments ────────────────────────────────────────────────
// Computes each invoice's total amount (fuel + extra charges) and
// returns the amount already paid, from the allocations list.
export function invoiceTotal(inv) {
  const extras = (inv.extraCharges || []).reduce((s, c) => s + (Number(c.amount) || 0), 0);
  return inv.volume * inv.clientRate + extras;
}

export function invoicePaidAmount(invoiceId, allocations) {
  return allocations
    .filter((a) => a.invoiceId === invoiceId)
    .reduce((s, a) => s + (Number(a.amount) || 0), 0);
}

// Status purely from money: Paid / Partial / Pending — overdue-ness
// is layered on top by the caller (depends on due date + today).
export function paymentStatus(total, paid) {
  if (paid >= total - 0.01) return "Paid";
  if (paid > 0) return "Partial";
  return "Pending";
}

// Combines payment status with due date to get the real display status
export function fullInvoiceStatus(inv, allocations, client) {
  const total = invoiceTotal(inv);
  const paid = invoicePaidAmount(inv.id, allocations);
  const status = paymentStatus(total, paid);
  if (status === "Paid") return "Paid";
  const due = calcDueDate(inv.date, client?.paymentTerms || "Net 7");
  const isOverdue = due < new Date();
  if (status === "Partial") return isOverdue ? "Overdue (Partial)" : "Partial";
  return isOverdue ? "Overdue" : "Pending";
}

// ── Payment allocation (oldest invoice first, credit-aware) ──
// existingCredit: client's current credit balance (from overpayments)
// openInvoices: [{ id, date, total, alreadyPaid }] — caller should
// pre-filter to invoices for this client that aren't fully paid,
// sorted oldest date first.
export function allocatePayment(amount, openInvoices, existingCredit = 0) {
  let pool = existingCredit + amount;
  const allocations = [];
  for (const inv of openInvoices) {
    if (pool <= 0) break;
    const owed = inv.total - inv.alreadyPaid;
    if (owed <= 0) continue;
    const apply = Math.min(pool, owed);
    if (apply > 0) {
      allocations.push({ invoiceId: inv.id, amount: apply });
      pool -= apply;
    }
  }
  return { allocations, newCreditBalance: Math.max(0, pool) };
}

// ── Shared print-window styling ──────────────────────────────
const PRINT_BASE_CSS = `
  *{margin:0;padding:0;box-sizing:border-box}
  body{font-family:'Segoe UI',Arial,sans-serif;font-size:13px;color:#1a1a1a;padding:0}
  .page{max-width:850px;margin:0 auto;padding:0 40px 40px}
  .banner{width:100%;display:block;margin-bottom:28px}
  .doc-title{font-size:26px;font-weight:700;color:#0E3A66;margin-bottom:4px}
  .doc-sub{font-size:15px;font-weight:600;color:#222;border-bottom:2px solid #222;display:inline-block;padding-bottom:4px;margin-bottom:14px}
  .meta-right{text-align:right;font-size:12px;color:#333;line-height:1.6}
  .row-flex{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:18px}
  table{width:100%;border-collapse:collapse;margin:14px 0}
  .schedule-table td{border:1px solid #999;padding:6px 8px;font-size:11.5px;background:#fff}
  th{background:#0E3A66;color:#fff;padding:9px 10px;text-align:left;font-size:11.5px;font-weight:600}
  td{padding:8px 10px;border-bottom:1px solid #e3e7ee;font-size:12.5px}
  tr:nth-child(even) td{background:#f7f9fc}
  .footer{margin-top:36px;text-align:center;font-size:10.5px;color:#888;border-top:1px solid #eee;padding-top:14px;line-height:1.6}
  .stamp{width:90px;opacity:.92}
  .label{font-weight:600;color:#444}
  @media print{
    body{padding:0}
    .page{padding:0 24px 24px}
    @page{margin:14mm}
  }
`;

function openPrintWindow(title, bodyHtml) {
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title>
  <style>${PRINT_BASE_CSS}</style></head><body>
  <div class="page">
    <img class="banner" src="${LOGO_BANNER_B64}" alt="Sky Rocket Jet Fuel"/>
    ${bodyHtml}
    <div class="footer">
      SKY ROCKET JET FUEL, UAE<br/>
      Tel: +971 52 194 7709 &nbsp;Email: fltops@skyrocketjetfuel.com<br/>
      Address: Meydan Grandstand, 6th Floor, Meydan Road, Nad Sheba, Dubai, UAE
    </div>
  </div>
  </body></html>`;
  const w = window.open("", "_blank", "width=950,height=750");
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 500);
}

// ── Fuel Release ────────────────────────────────────────────
export function printFuelRelease(fr) {
  const dateStr = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" });
  const volDisplay = fr.qtyByRequest ? "AS PER CAPTAIN'S REQUEST" : fmtVolume(fr.volume, fr.volumeUnit || "L");
  const airportDisplay = fr.icao ? `${fr.icao}/${fr.airport}` : (fr.airport || "—");
  const destDisplay = fr.destinationIcao || fr.destination || "—";
  const legs = Array.isArray(fr.legs) ? fr.legs : [];

  const scheduleRows = legs.map(leg => `
      <tr>
        <td style="font-weight:700">${leg.flight || "—"}</td>
        <td>${leg.date1 || "—"}</td>
        <td>${leg.date2 || "—"}</td>
        <td>${leg.code || "—"}</td>
        <td style="font-weight:700">${leg.from || "—"}</td>
        <td>${leg.depTime || "—"}</td>
        <td style="font-weight:700">${leg.to || "—"}</td>
        <td>${leg.arrTime || "—"}</td>
        <td>${leg.plusDay ? "+1" : ""}</td>
      </tr>`).join("");

  const scheduleTable = legs.length ? `
    <div style="margin-top:24px">
      <div class="label" style="text-decoration:underline;margin-bottom:6px">SCHEDULE (UTC):</div>
      <table class="schedule-table">
        <tbody>
          ${scheduleRows}
        </tbody>
      </table>
      <div style="margin-top:6px;font-weight:700;font-size:12.5px">DEST: ${destDisplay}</div>
    </div>` : "";

  const body = `
    <div class="row-flex">
      <div>
        <div class="doc-title">Fuel Release</div>
        <div class="doc-sub">${airportDisplay}</div>
      </div>
      <div class="meta-right">
        <div>${airportDisplay}</div>
        <div><span class="label">Ref:</span> ${fr.soRef || fr.id}</div>
        <div>${dateStr}</div>
      </div>
    </div>

    <div style="margin-bottom:16px">
      <div class="label" style="font-size:12px">Release For:</div>
      <div style="font-size:14px;font-weight:700">${fr.client || "—"}</div>
    </div>

    <div style="margin-bottom:14px;font-size:12.5px">
      This is to confirm refueling arrangement at <strong>${airportDisplay}</strong> Station for the following flight, valid for <strong>24 HRS</strong>:
    </div>

    <table>
      <tr><th style="width:25%">Operator:</th><td style="background:#0E3A66;color:#fff;font-weight:600" >${fr.operator || fr.client || "—"}</td>
          <th style="width:25%">Airport:</th><td style="background:#0E3A66;color:#fff;font-weight:600">${airportDisplay}</td></tr>
    </table>
    <table style="margin-top:-14px">
      <tr><td class="label">A/C Type:</td><td>${fr.acType || "—"}</td><td class="label">Supplier:</td><td>${fr.supplier || "—"}</td></tr>
      <tr><td class="label">A/C Reg.:</td><td>${fr.aircraft || "—"}</td><td class="label">FLT Purpose:</td><td>${fr.purpose || "PAX"}</td></tr>
      <tr><td class="label">Callsign:</td><td>${fr.flight || "—"}</td><td class="label">Fuel Type:</td><td>${fr.grade || "Jet A-1"}</td></tr>
      <tr><td class="label">Quantity:</td><td>${volDisplay}</td><td class="label">Handler:</td><td>${fr.handler || "ALL"}</td></tr>
      <tr><td class="label">D.O.F.:</td><td>${fr.dateTime ? fr.dateTime.slice(0,10) : "—"}</td><td class="label">Destination:</td><td>${destDisplay}</td></tr>
    </table>
    ${scheduleTable}

    <div style="margin-top:36px;display:flex;justify-content:space-between;align-items:flex-end">
      <div>
        <div class="label" style="text-decoration:underline">BEST REGARDS,</div>
        <div>Sky Rocket Team</div>
        <div>Fuel Department</div>
      </div>
      <img class="stamp" src="${STAMP_B64}" alt="stamp"/>
    </div>
  `;
  openPrintWindow(`Fuel Release ${fr.soRef || fr.id}`, body);
}

// ── Fuel Invoice ────────────────────────────────────────────
export function printInvoice(inv, client) {
  const fuelTotal = inv.volume * inv.clientRate;
  const extraCharges = inv.extraCharges || [];
  const extraTotal = extraCharges.reduce((s, c) => s + (Number(c.amount) || 0), 0);
  const grandTotal = fuelTotal + extraTotal;
  const terms = client?.paymentTerms || "Net 7";
  const dueDate = calcDueDate(inv.date, terms).toISOString().slice(0, 10);
  const invDateStr = new Date(inv.date).toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" });
  const dueDateStr = new Date(dueDate).toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" });
  const volDisplay = fmtVolume(inv.volume, inv.volumeUnit || "L");
  const rateUnit = inv.volumeUnit === "USG" ? "/USG" : "/L";
  const rateDisplay = inv.volumeUnit === "USG"
    ? (inv.clientRate * LITERS_PER_USG).toFixed(2)
    : inv.clientRate.toFixed(3);

  const extraRows = extraCharges.map(c => `
      <tr>
        <td>${c.description || "Additional charge"}</td>
        <td>${inv.date}</td>
        <td>—</td>
        <td>1.00</td>
        <td>$${(Number(c.amount)||0).toLocaleString(undefined,{minimumFractionDigits:2})}</td>
      </tr>`).join("");

  const body = `
    <div class="row-flex">
      <div>
        <div class="doc-title">Fuel Invoice: ${inv.id}</div>
        <div style="font-size:14px;font-weight:600;margin-top:2px">Order Ref: <span style="font-weight:400">${inv.soRef || "—"}</span></div>
      </div>
      <div class="meta-right">
        <table style="margin:0;width:auto">
          <tr><td style="background:#dfe4ea;color:#222;font-weight:600">Invoice Date</td><td>${invDateStr}</td></tr>
          <tr><td style="background:#dfe4ea;color:#222;font-weight:600">Due Date</td><td>${dueDateStr}</td></tr>
        </table>
      </div>
    </div>

    <div style="margin-bottom:16px">
      <div style="background:#9aa3ad;color:#fff;padding:5px 10px;font-weight:600;font-size:12px">Bill To:</div>
      <div style="border:1px solid #ddd;border-top:none;padding:8px 10px;font-size:12.5px">
        ${client?.name || inv.client}${client?.address ? "<br/>" + client.address : ""}
      </div>
    </div>

    <table>
      <tr><th colspan="5" style="text-align:center;background:#0E3A66">Flight Details</th></tr>
      <tr><th>Operator</th><th>A/C Type</th><th>Airport</th><th>SO Ref</th><th>Route</th></tr>
      <tr><td>${inv.client}</td><td>—</td><td>${inv.airport}</td><td>${inv.soRef || "—"}</td><td>—</td></tr>
    </table>

    <table>
      <tr><th colspan="5" style="text-align:center;background:#0E3A66">Invoice Details</th></tr>
      <tr><th>Service</th><th>FLT Date</th><th>Price</th><th>QTY</th><th>Amount</th></tr>
      <tr>
        <td>Fuel Supply — Jet A-1 at ${inv.airport}</td>
        <td>${inv.date}</td>
        <td>$${rateDisplay}${rateUnit}</td>
        <td>${volDisplay}</td>
        <td>$${fuelTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 3 })}</td>
      </tr>
      ${extraRows}
    </table>

    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px">
      <div style="font-size:11.5px;color:#555">Please transfer the amount in our account as follows,</div>
      <table style="width:260px;margin:0">
        <tr><td style="background:#0E3A66;color:#fff;font-weight:700">Total</td><td style="text-align:right;font-weight:700">$ ${grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 3 })}</td></tr>
      </table>
    </div>

    <div style="display:flex;justify-content:space-between;margin-top:18px;align-items:flex-end">
      <table style="width:auto;margin:0">
        <tr><td class="label" style="border:none">Bank Name</td><td style="border:none">::</td><td style="border:none;font-weight:600;color:#0E3A66">Mashreq Bank</td></tr>
        <tr><td class="label" style="border:none">Bank Address</td><td style="border:none">::</td><td style="border:none;font-weight:600;color:#0E3A66">Dubai, United Arab Emirates</td></tr>
        <tr><td class="label" style="border:none">USD Account Name</td><td style="border:none">::</td><td style="border:none;font-weight:600;color:#0E3A66">Sky Rocket LLC FZE</td></tr>
        <tr><td class="label" style="border:none">USD Account Number</td><td style="border:none">::</td><td style="border:none;font-weight:600;color:#0E3A66">019101972781</td></tr>
        <tr><td class="label" style="border:none">IBAN</td><td style="border:none">::</td><td style="border:none;font-weight:600;color:#0E3A66">AE170330000019101972781</td></tr>
        <tr><td class="label" style="border:none">Swift Code</td><td style="border:none">::</td><td style="border:none;font-weight:600;color:#0E3A66">BOMLAEAD</td></tr>
      </table>
      <img class="stamp" src="${STAMP_B64}" alt="stamp"/>
    </div>
  `;
  openPrintWindow(`Invoice ${inv.id}`, body);
}

// ── Fuel Quotation ──────────────────────────────────────────
export function printQuotation(q) {
  const dateStr = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" });
  const rateUnit = q.volumeUnit === "L" ? "/L" : "/USG";
  const rateDisplay = q.volumeUnit === "L"
    ? (q.rate / LITERS_PER_USG).toFixed(2)
    : q.rate.toFixed(2);

  const body = `
    <div class="doc-title">Fuel Price Quotation</div>
    <div class="doc-sub">${q.airport}</div>
    <div style="text-align:right;font-size:12px;margin-top:-30px;margin-bottom:14px">${dateStr}</div>

    <div style="margin-bottom:14px">
      <div class="label">Quotation For:</div>
      <div style="font-weight:700">${q.client}</div>
    </div>

    <div style="font-size:12.5px;margin-bottom:10px">
      Thank you for getting in touch with us. Kindly find below the current fuel price for the following location:
    </div>

    <table>
      <tr><th>ICAO</th><th>IATA</th><th>Price</th><th>Currency/Unit</th><th>Validity</th><th>Remarks</th></tr>
      <tr>
        <td>${q.icao || "—"}</td>
        <td>${q.airport}</td>
        <td>${rateDisplay}</td>
        <td>USD${rateUnit}</td>
        <td>${q.validUntil || "—"}</td>
        <td>${q.remarks || "INTL FLTS"}</td>
      </tr>
    </table>

    ${q.notes ? `<div style="font-size:11.5px;margin-top:8px;color:#444"><strong>Pricing Note:</strong> ${q.notes}</div>` : ""}

    <div style="margin-top:18px">
      <div class="label" style="text-decoration:underline;margin-bottom:6px">Note:</div>
      <div style="font-size:11.5px;line-height:1.8">
        ${q.noteOverride ? q.noteOverride.split("\n").filter(l=>l.trim()).map(l=>`• ${l};`).join("<br/>") : `
        • MINIMUM HYDRANT FEES 250.00 USD WILL BE CHARGED IF UPLIFT IS LESS THAN 12,500 USG;<br/>
        • BOWSER FUELING: 0.3 USD/USG, SUBJECT TO MINIMUM CHARGE OF 500.00 USD PER FLIGHT/VEHICLE TRIP;<br/>
        • ZERO UPLIFT FEE / ZERO DEFUELING FEE — HYDRANT DISPENSER: 250 USD/FLIGHT/VEHICLE TRIP OR BOWSER: 500 USD PER FLIGHT/VEHICLE TRIP;<br/>
        • QUOTED PRICE IS SUBJECT TO CHANGE ANYTIME WITHOUT PRIOR NOTICE.`}
      </div>
    </div>

    <div style="margin-top:24px;border-top:1px solid #eee;padding-top:14px">
      <div class="label" style="text-decoration:underline;margin-bottom:6px;font-size:12px">Terms and Conditions:</div>
      <div style="font-size:11px;line-height:1.7;color:#444">
        **$75 USD IS APPLICABLE FOR UPLIFT BELOW 1000 USG.<br/>
        **FUEL PRICE QUOTED MAY BE SUBJECT TO CHANGE ANYTIME WITHOUT PRIOR NOTICE DUE TO MARKET VARIATIONS AND/OR EXCHANGE RATE FLUCTUATIONS.<br/>
        **PLEASE INFORM THE CREW THAT COMPANY'S AOC MUST BE PRESENTED AT THE TIME OF REFUELING TO AVOID EXTRA FEES OR TAXES.<br/>
        **ANY TAXES, FEES OR OTHER CHARGES IMPOSED BY SUPPLIER SHALL BE BILLED AND ADDED TO THE CUSTOMER'S INVOICE.
      </div>
    </div>

    <div style="margin-top:30px;display:flex;justify-content:space-between;align-items:flex-end">
      <div>
        <div>Thank you</div>
        <div class="label" style="text-decoration:underline">BEST REGARDS,</div>
        <div>Sky Rocket Team</div>
        <div>Fuel Department</div>
      </div>
      <img class="stamp" src="${STAMP_B64}" alt="stamp"/>
    </div>
  `;
  openPrintWindow(`Quotation ${q.id}`, body);
}

// ── Statement of Account ────────────────────────────────────
export function printSOA(clientName, invoices, creditLimit = 100000, client = null, allocations = [], payments = []) {
  const clientInvoices = invoices.filter(i => i.client === clientName);
  const clientPayments = payments.filter(p => p.client === clientName);
  const today = new Date();
  const terms = client?.paymentTerms || "Net 7";
  const termsLabel = terms.replace(/\s+/g, "").toUpperCase(); // "Net 7" -> "NET7"
  const dateRangeStr = clientInvoices.length
    ? `${clientInvoices[clientInvoices.length - 1].date} to ${today.toISOString().slice(0,10)}`
    : today.toISOString().slice(0,10);

  let totalBalance = 0, totalPaid = 0, totalRemaining = 0, pastDueBalance = 0, oldestPastDueDays = 0;

  const rows = clientInvoices.map(inv => {
    const extraTotal = (inv.extraCharges || []).reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const balance = inv.volume * inv.clientRate + extraTotal;
    const dueDate = calcDueDate(inv.date, terms);
    const daysRemaining = Math.round((dueDate - today) / 86400000);

    // Real payment history for this specific invoice, from actual allocations
    const invAllocations = allocations.filter(a => a.invoiceId === inv.id);
    const paymentMade = invAllocations.reduce((s, a) => s + (Number(a.amount) || 0), 0);
    const remaining = Math.max(0, balance - paymentMade);
    const isPaid = remaining <= 0.01;

    totalBalance += balance;
    totalPaid += paymentMade;
    totalRemaining += remaining;
    if (!isPaid && daysRemaining < 0) {
      pastDueBalance += remaining;
      if (daysRemaining < oldestPastDueDays) oldestPastDueDays = daysRemaining;
    }

    // Build payment-history notes: "$15,000 received on 18 Jun 2026" per allocation,
    // matched back to the parent payment's date
    const noteLines = invAllocations.map(a => {
      const parentPayment = payments.find(p => p.id === a.paymentId);
      const dateStr = parentPayment ? new Date(parentPayment.date).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"}) : "";
      return `$${Number(a.amount).toLocaleString()} received${dateStr ? " on " + dateStr : ""}`;
    });
    let statusNote;
    if (isPaid) statusNote = "Payment fully received";
    else if (paymentMade > 0) statusNote = `Partial — $${remaining.toLocaleString()} remaining`;
    else statusNote = "Payment not received";
    const notesHtml = [statusNote, ...noteLines].join("<br/>");

    const rowColor = !isPaid && daysRemaining < 0 ? "background:#fbdede" : "";
    return `<tr style="${rowColor}">
      <td><strong>Invoice ${inv.id} - ${inv.airport}</strong></td>
      <td>${inv.date}</td>
      <td>${dueDate.toISOString().slice(0,10)}</td>
      <td>${daysRemaining}</td>
      <td>$${balance.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:3})}</td>
      <td>${paymentMade ? "$"+paymentMade.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:3}) : "—"}</td>
      <td>${remaining ? "$"+remaining.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:3}) : "0.000"}</td>
      <td>${inv.airport}</td>
      <td style="font-size:11px">${notesHtml}</td>
    </tr>`;
  }).join("");

  // Raw payment log — every payment received from this client, regardless of allocation
  const paymentLogRows = clientPayments.map(p => `
    <tr>
      <td>${new Date(p.date).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"})}</td>
      <td>${p.id}</td>
      <td>${p.method||"—"}</td>
      <td>$${p.amount.toLocaleString()}</td>
      <td style="font-size:11px">${p.notes||"—"}</td>
    </tr>`).join("");

  const body = `
    <div class="doc-title">Statement of Account — "${clientName}" (US Dollars)</div>
    <div style="font-size:12.5px;margin-bottom:16px">From: ${dateRangeStr}</div>

    <table style="margin-bottom:18px">
      <tr>
        <td style="background:#0E3A66;color:#fff;font-weight:600">Terms</td><td>${termsLabel}</td>
        <td style="background:#0E3A66;color:#fff;font-weight:600">Past Due AR Balance</td><td>$ ${pastDueBalance.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:3})}</td>
      </tr>
      <tr>
        <td style="background:#0E3A66;color:#fff;font-weight:600">Line of Credit</td><td>$ ${creditLimit.toLocaleString()}</td>
        <td style="background:#0E3A66;color:#fff;font-weight:600">Oldest Past Due Days</td><td>${oldestPastDueDays}</td>
      </tr>
    </table>

    <table>
      <tr>
        <th>Invoice Number</th><th>Invoice Date</th><th>Due Date</th><th>Days Remaining</th>
        <th>Balance (USD)</th><th>Payment Made</th><th>Remaining</th><th>Location</th><th>Notes</th>
      </tr>
      ${rows || `<tr><td colspan="9" style="text-align:center;color:#999">No invoices for this client</td></tr>`}
      <tr style="font-weight:700;background:#e8ecf2">
        <td colspan="4">Balance</td>
        <td>$${totalBalance.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:3})}</td>
        <td>$${totalPaid.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:3})}</td>
        <td>$${totalRemaining.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:3})}</td>
        <td colspan="2"></td>
      </tr>
    </table>

    ${clientPayments.length > 0 ? `
    <div style="margin-top:24px">
      <div style="font-weight:700;font-size:14px;margin-bottom:8px">Payment History</div>
      <table>
        <tr><th>Date</th><th>Payment #</th><th>Method</th><th>Amount</th><th>Notes</th></tr>
        ${paymentLogRows}
      </table>
    </div>` : ""}

    <div style="margin-top:18px;background:#f0f6ff;border-radius:8px;padding:14px;display:flex;justify-content:space-between;align-items:center">
      <span style="font-weight:600;font-size:14px">Total Outstanding Balance</span>
      <span style="font-weight:700;font-size:18px;color:${totalRemaining>0?'#A32D2D':'#0F6E56'}">$${totalRemaining.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:3})}</span>
    </div>

    <div style="margin-top:14px;font-size:11px;color:#555">
      Note: Allocated credit limit is USD ${creditLimit.toLocaleString()}.<br/>
      If balance exceeds credit limit regardless of remaining period, payment should be done immediately.
    </div>
  `;
  openPrintWindow(`SOA - ${clientName}`, body);
}

// ── Supplier Statement of Account ────────────────────────────
export function printSupplierSOA(supplierName, allInvoices, allPayments) {
  const today = new Date();
  const invs = allInvoices
    .filter(i => i.supplier === supplierName)
    .sort((a, b) => new Date(a.date) - new Date(b.date));
  const pays = allPayments
    .filter(p => p.supplier === supplierName)
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  const totalBilled = invs.reduce((s, i) => s + i.amount, 0);
  const totalPaid   = pays.reduce((s, p) => s + p.amount, 0);
  const balance     = totalBilled - totalPaid;

  const entries = [
    ...invs.map(i => ({ date: i.date, type: 'Invoice',  ref: i.id,  desc: [i.airport, i.soRef, i.fuelRelease].filter(Boolean).join(' · '), debit: i.amount,  credit: 0 })),
    ...pays.map(p => ({ date: p.date, type: 'Payment', ref: p.id,  desc: (p.method || '') + (p.linkedRef ? ' (' + p.linkedRef + ')' : ''), debit: 0, credit: p.amount })),
  ].sort((a, b) => new Date(a.date) - new Date(b.date));

  let running = 0;
  const rows = entries.map(e => {
    running += e.debit - e.credit;
    const rowBg = e.type === 'Invoice' ? '' : 'background:#f0fdf4';
    return `<tr style="${rowBg}">
      <td>${e.date}</td>
      <td><span style="padding:2px 8px;border-radius:4px;font-size:11px;font-weight:600;background:${e.type === 'Invoice' ? '#FEF3C7' : '#D1FAE5'};color:${e.type === 'Invoice' ? '#92400E' : '#065F46'}">${e.type}</span></td>
      <td style="font-family:monospace;font-size:11px">${e.ref}</td>
      <td style="color:#555;font-size:12px">${e.desc || '—'}</td>
      <td style="color:#991B1B;font-weight:600;text-align:right">${e.debit > 0 ? '$' + e.debit.toLocaleString(undefined, {minimumFractionDigits:2,maximumFractionDigits:2}) : '—'}</td>
      <td style="color:#065F46;font-weight:600;text-align:right">${e.credit > 0 ? '$' + e.credit.toLocaleString(undefined, {minimumFractionDigits:2,maximumFractionDigits:2}) : '—'}</td>
      <td style="font-weight:700;text-align:right;color:${running > 0 ? '#991B1B' : '#065F46'}">$${Math.abs(running).toLocaleString(undefined, {minimumFractionDigits:2,maximumFractionDigits:2})}</td>
    </tr>`;
  }).join('');

  const invRows = invs.map(i => `<tr>
    <td>${i.id}</td>
    <td>${i.date}</td>
    <td>${i.dueDate || '—'}</td>
    <td>${i.airport || '—'}</td>
    <td>${i.soRef || '—'}</td>
    <td style="text-align:right">${i.volume > 0 ? i.volume.toLocaleString() + ' ' + (i.volumeUnit || 'L') : '—'}</td>
    <td style="text-align:right;font-weight:600">$${i.amount.toLocaleString(undefined, {minimumFractionDigits:2,maximumFractionDigits:2})}</td>
    <td><span style="padding:2px 8px;border-radius:4px;font-size:11px;background:${i.status==='Paid'?'#D1FAE5':i.status==='Partial'?'#FEF3C7':'#FEE2E2'};color:${i.status==='Paid'?'#065F46':i.status==='Partial'?'#92400E':'#991B1B'}">${i.status||'Unpaid'}</span></td>
  </tr>`).join('');

  const body = `
    <div class="row-flex">
      <div>
        <div class="doc-title">Supplier Statement of Account</div>
        <div class="doc-sub">${supplierName}</div>
      </div>
      <div class="meta-right">
        <div><span class="label">Supplier:</span> ${supplierName}</div>
        <div><span class="label">Date:</span> ${today.toLocaleDateString('en-GB', {day:'2-digit',month:'long',year:'numeric'})}</div>
        <div><span class="label">Currency:</span> USD</div>
      </div>
    </div>

    <table style="margin-bottom:18px">
      <tr>
        <td style="background:#0E3A66;color:#fff;font-weight:600">Total Invoiced</td>
        <td style="font-weight:700">$${totalBilled.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}</td>
        <td style="background:#0E3A66;color:#fff;font-weight:600">Total Paid</td>
        <td style="font-weight:700;color:#065F46">$${totalPaid.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}</td>
      </tr>
      <tr>
        <td style="background:#0E3A66;color:#fff;font-weight:600">Outstanding Balance</td>
        <td style="font-weight:700;color:${balance > 0 ? '#991B1B' : '#065F46'}">$${Math.abs(balance).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}</td>
        <td style="background:#0E3A66;color:#fff;font-weight:600">Status</td>
        <td style="font-weight:700">${balance <= 0 ? 'Clear' : balance < totalBilled ? 'Partially Paid' : 'Unpaid'}</td>
      </tr>
    </table>

    ${invs.length > 0 ? `
    <div style="font-weight:700;font-size:14px;margin-bottom:8px">Invoices Received</div>
    <table style="margin-bottom:20px">
      <tr><th>Invoice #</th><th>Date</th><th>Due Date</th><th>Airport</th><th>SO Ref</th><th style="text-align:right">Volume</th><th style="text-align:right">Amount</th><th>Status</th></tr>
      ${invRows}
      <tr style="font-weight:700;background:#e8ecf2">
        <td colspan="6">Total</td>
        <td style="text-align:right">$${totalBilled.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}</td>
        <td></td>
      </tr>
    </table>` : ''}

    <div style="font-weight:700;font-size:14px;margin-bottom:8px">Running Ledger</div>
    <table style="margin-bottom:20px">
      <tr><th>Date</th><th>Type</th><th>Reference</th><th>Description</th><th style="text-align:right">Debit (Owed)</th><th style="text-align:right">Credit (Paid)</th><th style="text-align:right">Balance</th></tr>
      ${rows || '<tr><td colspan="7" style="text-align:center;color:#999">No transactions yet</td></tr>'}
    </table>

    <div style="margin-top:18px;background:#f0f6ff;border-radius:8px;padding:14px;display:flex;justify-content:space-between;align-items:center">
      <span style="font-weight:600;font-size:14px">Outstanding Balance to ${supplierName}</span>
      <span style="font-weight:700;font-size:18px;color:${balance > 0 ? '#A32D2D' : '#0F6E56'}">$${Math.abs(balance).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}</span>
    </div>
  `;

  openPrintWindow(`Supplier SOA — ${supplierName}`, body);
}
