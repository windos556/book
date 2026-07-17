import { useState } from "react";
import { C, Badge, Card, Tbl, Btn } from "../components/ui";
import {
  createInvoice,
  createServiceOrder,
  createFuelRelease,
  createQuotation
} from "../lib/supabase";
import { aiExtractPDF } from "../lib/ai";

export default function PDFImport({ invoices, setInvoices, fuelReleases, setFuelReleases,
  quotations, setQuotations, serviceOrders, setServiceOrders, toast, userId }) {
  const [files, setFiles] = useState([]);
  const [results, setResults] = useState([]);
  const [processing, setProcessing] = useState(false);

  const onDrop = (e) => {
    e.preventDefault();
    const dropped = Array.from(e.dataTransfer?.files || e.target.files || [])
      .filter(f => f.type === "application/pdf");
    setFiles(prev => [...prev, ...dropped]);
  };

  const processAll = async () => {
    if (!files.length) { toast("No PDFs selected", "error"); return; }
    setProcessing(true);
    const newResults = [];

    for (const file of files) {
      try {
        // Convert to base64
        const base64 = await new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(r.result.split(",")[1]);
          r.onerror = rej;
          r.readAsDataURL(file);
        });

        const { type, data } = await aiExtractPDF(base64);
        let saved = null;
        let alreadyExists = false;

        if (type === "invoice") {
          alreadyExists = invoices.some(i => i.id === data.id);
          if (!alreadyExists) {
            saved = await createInvoice({ ...data, status: data.status || "Pending" });
            setInvoices(prev => [saved, ...prev]);
          }
        } else if (type === "fuel_release") {
          alreadyExists = fuelReleases.some(f => f.id === data.id);
          if (!alreadyExists) {
            saved = await createFuelRelease({ ...data, status: data.status || "Completed" });
            setFuelReleases(prev => [saved, ...prev]);
          }
        } else if (type === "quotation") {
          alreadyExists = quotations.some(q => q.id === data.id);
          if (!alreadyExists) {
            saved = await createQuotation({ ...data, status: data.status || "Sent" });
            setQuotations(prev => [saved, ...prev]);
          }
        } else if (type === "service_order") {
          alreadyExists = serviceOrders.some(s => s.id === data.id);
          if (!alreadyExists) {
            saved = await createServiceOrder({ ...data, stage: data.stage || "SO Created" });
            setServiceOrders(prev => [saved, ...prev]);
          }
        }

        newResults.push({
          file: file.name,
          type,
          id: data.id || "—",
          status: alreadyExists ? "skipped" : "imported",
          data
        });
      } catch (e) {
        newResults.push({ file: file.name, type: "error", id: "—", status: "failed", error: e.message });
      }
    }

    setResults(newResults);
    setFiles([]);
    setProcessing(false);
    const imported = newResults.filter(r => r.status === "imported").length;
    const skipped = newResults.filter(r => r.status === "skipped").length;
    const failed = newResults.filter(r => r.status === "failed").length;
    toast(`Done — ${imported} imported, ${skipped} skipped (duplicate), ${failed} failed`);
  };

  const removeFile = (i) => setFiles(prev => prev.filter((_, idx) => idx !== i));

  const statusColor = { imported: C.green, skipped: C.amber, failed: C.red };
  const typeBadge = { invoice: "info", fuel_release: "success", quotation: "gray", service_order: "warning" };

  return (
    <>
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontSize: 18, fontWeight: 700 }}>PDF Import</div>
        <div style={{ fontSize: 13, color: "#888", marginTop: 2 }}>
          Upload Sky Rocket PDFs — AI extracts and saves the data automatically
        </div>
      </div>

      {/* Drop zone */}
      <Card>
        <div
          onDrop={onDrop}
          onDragOver={e => e.preventDefault()}
          style={{ border: "2px dashed #c5d5e8", borderRadius: 10, padding: "40px 20px",
            textAlign: "center", background: "#f7faff", cursor: "pointer" }}
          onClick={() => document.getElementById("pdf-file-input").click()}
        >
          <div style={{ fontSize: 36, marginBottom: 8 }}>📄</div>
          <div style={{ fontSize: 14, fontWeight: 600, color: "#0F3460" }}>
            Drag & drop PDFs here, or click to browse
          </div>
          <div style={{ fontSize: 12, color: "#aaa", marginTop: 4 }}>
            Invoices · Fuel Releases · Quotations · Service Orders
          </div>
          <input id="pdf-file-input" type="file" accept=".pdf" multiple
            style={{ display: "none" }} onChange={onDrop} />
        </div>

        {files.length > 0 && (
          <div style={{ marginTop: 16 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "#666", marginBottom: 8 }}>
              {files.length} file(s) ready to process:
            </div>
            {files.map((f, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between",
                padding: "7px 10px", background: "#f5f8ff", borderRadius: 6, marginBottom: 4, fontSize: 13 }}>
                <span>📄 {f.name} <span style={{ color: "#aaa", fontSize: 11 }}>({(f.size / 1024).toFixed(0)} KB)</span></span>
                <Btn small danger onClick={() => removeFile(i)}>✕</Btn>
              </div>
            ))}
            <div style={{ marginTop: 12, display: "flex", justifyContent: "flex-end" }}>
              <Btn primary loading={processing} onClick={processAll}>
                {processing ? "Processing…" : `⚡ Import ${files.length} PDF(s)`}
              </Btn>
            </div>
          </div>
        )}
      </Card>

      {/* Results */}
      {results.length > 0 && (
        <Card title="Import Results">
          <Tbl
            heads={["File", "Type", "ID", "Status", "Details"]}
            rows={results.map(r => [
              <span style={{ fontSize: 12 }}>{r.file}</span>,
              r.type !== "error"
                ? <Badge type={typeBadge[r.type] || "gray"}>{r.type.replace("_", " ")}</Badge>
                : <Badge type="danger">error</Badge>,
              <span style={{ fontFamily: "monospace", fontSize: 12 }}>{r.id}</span>,
              <span style={{ fontWeight: 600, color: statusColor[r.status] || C.red }}>
                {r.status}
              </span>,
              r.status === "failed"
                ? <span style={{ fontSize: 11, color: C.red }}>{r.error}</span>
                : r.status === "skipped"
                ? <span style={{ fontSize: 11, color: "#aaa" }}>Already exists in database</span>
                : <span style={{ fontSize: 11, color: C.green }}>Saved to Supabase ✓</span>
            ])}
          />
          <div style={{ marginTop: 10, display: "flex", justifyContent: "flex-end" }}>
            <Btn small onClick={() => setResults([])}>Clear Results</Btn>
          </div>
        </Card>
      )}
    </>
  );
}
// ── Portal config ─────────────────────────────────────────────
