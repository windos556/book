import { printInvoice } from "./docTemplates";

export function generateInvoicePDF(inv, client) {
  printInvoice(inv, client);
}

