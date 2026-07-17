# FuelOps — Journal Posting Rules (Phase 2 spec)

Reference: accounts from `accounting_schema.sql`. Every rule below produces one
`journal_entries` row + ≥2 balanced `journal_lines` rows. Amounts always positive;
debit/credit determines direction. `source_type`/`source_id` link the entry back
to the record that created it, so it can be reversed if that record is deleted/edited.

All rules include the dimension fields (`client`, `supplier`, `airport`) on the
relevant lines so reports can be sliced by client/airport later without joins.

---

## 1. Client Invoice Created
**Trigger:** `Invoices.create()` — after `createInvoice(inv)` succeeds.
**Data used:** `inv.volume`, `inv.clientRate`, `inv.extraCharges[]`, `inv.client`, `inv.airport`, `inv.id`, `inv.date`

```
fuelTotal   = volume * clientRate
extraTotal  = sum(extraCharges[].amount)
grandTotal  = fuelTotal + extraTotal

JE: date=inv.date, source_type='invoice', source_id=inv.id,
    memo=`Invoice ${inv.id} — ${inv.client}`
  Dr  1020 Accounts Receivable   grandTotal   (client=inv.client)
  Cr  4000 Fuel Revenue          fuelTotal    (client=inv.client, airport=inv.airport)
  Cr  4010 Service Fee Income    extraTotal   (client=inv.client)   -- only if extraTotal > 0
```
No cost side yet — COGS books separately when the *supplier* invoice for the same
fuel release is entered (see #4), since client billing and supplier billing are
already decoupled in your data model (different rates, different timing).

**On delete:** reverse the entry (equal & opposite lines, or a linked
`reversal_of` entry) rather than deleting `journal_entries` — keeps an audit trail,
which is the whole point of a ledger.

---

## 2. Client Payment Received (with auto-allocation)
**Trigger:** `Payments.recordRecv()` — after `recordPayment(...)` succeeds.
**Data used:** `rForm.amount`, `rForm.client`, allocations returned by
`allocatePayment()`, `newCreditBalance`

The existing `allocatePayment()` logic already splits one payment across multiple
open invoices oldest-first, plus overflow into client credit. The ledger entry
mirrors that split exactly — this is the one case where a single UI action can
produce a JE with more than 2 lines:

```
JE: date=rForm.date, source_type='payment', source_id=payment.id,
    memo=`Payment received — ${rForm.client}`
  Dr  1010 Cash and Bank                    rForm.amount   (client=rForm.client)
  Cr  1020 Accounts Receivable              sum(allocs[].amount)   (client, one line per allocated invoice OR one summed line)
  Cr  2020 Client Credits / Deposits        newCreditBalance - previousCreditBalance   -- only if the overflow increased credit
```
If `newCreditBalance` decreased (credit was consumed to cover this invoice instead
of new cash), that's actually a *different* entry — applying existing credit to an
invoice with no new cash is its own JE:
```
JE: memo=`Credit applied — ${client}`
  Dr  2020 Client Credits / Deposits   amount_applied
  Cr  1020 Accounts Receivable         amount_applied
```
Keep these as two distinct posting functions (`postCashReceipt` and
`postCreditApplication`) rather than one — it matches how `allocatePayment()`
already separates new cash from credit balance in its return shape.

---

## 3. Client Payment Deleted
**Trigger:** `Payments.delRecv()`.
Reverse the original JE for that `source_id`. The code comment already flags
"re-check client credit balance manually" — once the ledger exists, this becomes
automatic: reversing the JE restores AR and Cash to their pre-payment state.

---

## 4. Supplier Invoice Entered
**Trigger:** `SupplierLedger.createInv()` — after `createSupplierInvoice(...)`.
**Data used:** `form.amount`, `form.supplier`, `form.airport`, `form.id`, `form.date`

```
JE: date=form.date, source_type='supplier_invoice', source_id=inv.id,
    memo=`Supplier invoice ${inv.id} — ${form.supplier}`
  Dr  5000 Cost of Fuel Sold   form.amount   (supplier=form.supplier, airport=form.airport)
  Cr  2010 Accounts Payable    form.amount   (supplier=form.supplier)
```

---

## 5. Supplier Payment Made
**Trigger:** `SupplierLedger.createPay()` or `Payments.recordPaid()` (same underlying
`createSupplierPayment`, called from two screens).
**Data used:** `pForm.amount`, `pForm.supplier`, `pForm.id`, `pForm.date`

```
JE: date=pForm.date, source_type='supplier_payment', source_id=pay.id,
    memo=`Payment to supplier — ${pForm.supplier}`
  Dr  2010 Accounts Payable   pForm.amount   (supplier=pForm.supplier)
  Cr  1010 Cash and Bank      pForm.amount   (supplier=pForm.supplier)
```
Note: today this doesn't auto-allocate against specific supplier invoices the way
client payments do (`supplierAllocations` exists but isn't wired into the payment
form yet per the code above). Worth fixing at the same time — same
`allocatePayment()` logic can be reused for the payable side.

---

## 6. Expense Recorded
**Trigger:** `Expenses.create()` — after `createExpense(...)`.
**Data used:** `form.amount`, `form.category`, `form.vendor`, `form.id`, `form.date`

Map `category` → account:
```
Fuel Cost    → 5000 Cost of Fuel Sold
Airport Fee  → 5030 Travel & Handling Expenses
Logistics    → 5030 Travel & Handling Expenses
Admin        → 5020 Office & Admin Expenses
```
(This mapping table itself should live in a small `expense_category_map` table or
just a JS constant — either works, but don't hardcode it inline in the component,
since Phase 4's Chart of Accounts UI will want to let users edit these mappings.)

```
JE: date=form.date, source_type='expense', source_id=exp.id,
    memo=`${form.category} — ${form.vendor}`
  Dr  <mapped expense account>   form.amount
  Cr  1010 Cash and Bank         form.amount
```
(Assumes expenses are paid immediately in cash. If you want to support unpaid
expenses/bills, credit 2010 Accounts Payable instead and add a separate
"pay expense" step — same pattern as supplier invoices above.)

---

## Implementation shape

Add one module, e.g. `src/lib/ledger.js`, exporting:
```js
postInvoiceCreated(inv)
reverseInvoice(invId)
postCashReceipt(payment, allocations)
postCreditApplication(client, amount)
reversePayment(paymentId)
postSupplierInvoice(inv)
postSupplierPayment(payment)
postExpense(expense)
```
Each function: (1) builds the JE + lines objects per the rules above, (2) inserts
via Supabase in a single transaction (Postgres function or `rpc()` call so the
entry+lines insert atomically — never let a JE header exist without its balanced
lines), (3) is called from the existing component handlers right after their
current `createX()` Supabase call succeeds. This is additive — none of your
existing state/UI logic changes, you're just adding one more await per handler.

## Testing checklist before trusting the reports
- [ ] Every `journal_entries.id` has lines that sum to zero (query the
      `journal_entry_balance_check` view from the schema file — should return 0 rows)
- [ ] Trial Balance (sum of all account balances) nets to zero
- [ ] Manually reconcile 5–10 real invoices/payments against the GL by hand before
      trusting the P&L for anything client-facing
