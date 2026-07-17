import { C } from "../components/ui";

export const PORTAL_OPTIONS=[
  {value:"admin",    label:"Admin / Agent",    icon:""},
  {value:"finance",  label:"Finance Team",     icon:""},
  {value:"supplier", label:"Supplier Portal",  icon:""},
  {value:"client",   label:"Client Portal",    icon:""},
];


export const PORTALS={
  admin:    {label:"Admin / Agent",   icon:"",color:C.blue,   nav:[{section:"Overview",items:[{id:"dashboard",icon:"",label:"Dashboard"},{id:"analytics",icon:"",label:"Analytics"}]},{section:"Documents",items:[{id:"invoices",icon:"",label:"Invoices"},{id:"quotations",icon:"",label:"Quotations"},{id:"service_orders",icon:"",label:"Service Orders"},{id:"soa",icon:"",label:"SOA / Ledger"},{id:"pdf_import",icon:"",label:"PDF Import"}]},{section:"Operations",items:[{id:"fuel_releases",icon:"",label:"Fuel Releases"},{id:"payments",icon:"",label:"Payments"},{id:"supplier_ledger",icon:"",label:"Supplier Ledger"},{id:"expenses",icon:"",label:"Expenses"}]},{section:"Master Data",items:[{id:"clients",icon:"",label:"Clients"},{id:"prices",icon:"",label:"Price Settings"}]},{section:"Logs",items:[{id:"email_log",icon:"",label:"Email Log"}]},{section:"Settings",items:[{id:"user_management",icon:"",label:"User Management"}]}]},
  finance:  {label:"Finance Team",    icon:"",color:C.green,  nav:[{section:"Finance",items:[{id:"analytics",icon:"",label:"Dashboard"},{id:"invoices",icon:"",label:"Invoices"},{id:"payments",icon:"",label:"Payments"},{id:"soa",icon:"",label:"SOA / Ledger"},{id:"supplier_ledger",icon:"",label:"Supplier Ledger"},{id:"expenses",icon:"",label:"Expenses"}]}]},
  client:   {label:"Client Portal",   icon:"",color:C.purple, nav:[{section:"My Account",items:[{id:"cl_dashboard",icon:"",label:"Dashboard"},{id:"my_invoices",icon:"",label:"My Invoices"},{id:"my_soa",icon:"",label:"My Statement"}]}]},
  supplier: {label:"Supplier Portal", icon:"",color:C.amber,  nav:[{section:"My Account",items:[{id:"sup_dashboard",icon:"",label:"Dashboard"},{id:"fuel_release_list",icon:"",label:"Fuel Releases"},{id:"my_prices",icon:"",label:"My Prices"}]}]},
};

// ── Main App ──────────────────────────────────────────────────
