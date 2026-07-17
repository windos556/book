export async function aiExtractPDF(base64Data) {
  const prompt = `You are a data extraction assistant for Sky Rocket Jet Fuel ERP.
Extract all data from this PDF document and return ONLY a JSON object (no markdown, no explanation).

Detect the document type and return:
{
  "type": "invoice" | "fuel_release" | "quotation" | "service_order",
  "data": { ...all fields extracted }
}

For invoice: id, date, client, airport, volume, volumeUnit, clientRate, supplierCost, status, soRef, extraCharges[]
For fuel_release: id, soRef, client, operator, airport, icao, supplier, aircraft, acType, volume, volumeUnit, dateTime, flight, grade, destination, purpose, handler, legs[]
For quotation: id, client, airport, icao, grade, rate, volumeUnit, validUntil, remarks, notes
For service_order: id, client, operator, airport, icao, supplier, volume, volumeUnit, date, acType, aircraft, purpose, handler, stage

Extract every value you can find. Use empty string "" for missing text fields and 0 for missing numbers.`;

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 1000,
      messages: [{
        role: "user",
        content: [
          { type: "document", source: { type: "base64", media_type: "application/pdf", data: base64Data } },
          { type: "text", text: prompt }
        ]
      }]
    })
  });
  const d = await res.json();
  const text = d.content.map(i => i.text || "").join("").replace(/```json|```/g, "").trim();
  return JSON.parse(text);
}
// ── AI email draft ────────────────────────────────────────────
export async function aiDraftEmail({ to, subject, body, type }) {
  const prompt=`You are the email assistant for Sky Rocket Jet Fuel, a Dubai-based aviation fuel procurement agent.
Draft a professional, concise HTML email (no markdown, no code fences).
Type: ${type} | To: ${to} | Subject: ${subject}
Context: ${body}
Respond ONLY with JSON: {"htmlBody":"...","plainText":"..."}`;
  try {
    const res=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:"claude-sonnet-4-6",max_tokens:1000,messages:[{role:"user",content:prompt}]})});
    const data=await res.json();
    const text=data.content.map(i=>i.text||"").join("").replace(/```json|```/g,"").trim();
    return JSON.parse(text);
  } catch { return {htmlBody:`<p>${body}</p>`,plainText:body}; }
}

