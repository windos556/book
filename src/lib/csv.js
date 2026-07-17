export function dlCSV(headers,rows,filename){
  const esc=v=>`"${String(v).replace(/"/g,'""')}"`;
  const csv=[headers.map(esc).join(","),...rows.map(r=>r.map(esc).join(","))].join("\n");
  const url=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));
  Object.assign(document.createElement("a"),{href:url,download:filename}).click();
  URL.revokeObjectURL(url);
}

// ── UI Primitives ─────────────────────────────────────────────
