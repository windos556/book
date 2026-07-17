import { useState } from "react";
import { sb, Card, Tbl, Btn, Fld, inp, Grid, DateRangeFilter, AirportSearch, UnitToggle, inDateRange } from "../components/ui";
import {
  createQuotation,
  deleteQuotation,
  getNextQuotationRef
} from "../lib/supabase";
import { printQuotation } from "../lib/docTemplates";

export default function Quotations({quotations,setQuotations,clients,clientPrices=[],supplierPrices=[],toast,nav}){
  const [showForm,setShowForm]=useState(false);
  const [saving,setSaving]=useState(false);
  const [dateFrom,setDateFrom]=useState(""); const [dateTo,setDateTo]=useState("");
  const [form,setForm]=useState({client:"",airport:"",icao:"",grade:"Jet A-1",rate:"",volumeUnit:"USG",validUntil:"",remarks:"INTL FLTS",notes:"",noteOverride:""});
  const uf=(k,v)=>setForm(f=>({...f,[k]:v}));

  // Auto-fill price, unit, validity, notes & remarks from Price Settings when airport is chosen
  const onAirportChange=(airport)=>{
    uf("airport",airport);
    const cp=clientPrices.find(p=>p.airport===airport);
    const sp=supplierPrices.find(p=>p.airport===airport);
    if(cp){
      uf("rate",cp.rate);
      uf("volumeUnit",cp.unit||"USG");
      uf("validUntil",cp.validity||"");
      uf("notes",cp.notes||"");
      uf("remarks",cp.remarks||sp?.remarks||"INTL FLTS");
      uf("icao",cp.icao||sp?.icao||"");
    } else if(sp){
      uf("rate",sp.cost);
      uf("volumeUnit",sp.unit||"USG");
      uf("validUntil",sp.validity||"");
      uf("notes",sp.notes||"");
      uf("remarks",sp.remarks||"INTL FLTS");
      uf("icao",sp.icao||"");
    }
  };

  const create=async()=>{
    if(!form.client||!form.rate){toast("Fill required fields","error");return;}
    setSaving(true);
    try {
      const id = await getNextQuotationRef();
      const q={id,client:form.client,airport:form.airport,grade:form.grade,volume:0,volumeUnit:form.volumeUnit,rate:parseFloat(form.rate),validUntil:form.validUntil,status:"Sent",notes:form.notes,icao:form.icao,remarks:form.remarks,noteOverride:form.noteOverride||""};
      const saved=await createQuotation(q);
      setQuotations(prev=>[saved,...prev]);
      toast(`Quotation ${id} created`);
      setShowForm(false);
    } catch(e){toast(e.message,"error");}
    setSaving(false);
  };

  const del=async(id)=>{
    try{ await deleteQuotation(id); setQuotations(prev=>prev.filter(q=>q.id!==id)); toast("Quotation removed"); }
    catch(e){toast(e.message,"error");}
  };

  return (
    <>
      <div style={{display:"flex",justifyContent:"space-between",marginBottom:20}}>
        <div><div style={{fontSize:18,fontWeight:700}}>Quotations</div><div style={{fontSize:13,color:"#888"}}>Fuel price quotes — pulled from your Price Settings</div></div>
        <Btn primary onClick={()=>setShowForm(!showForm)}>+ New Quotation</Btn>
      </div>
      {showForm&&(
        <Card title="New Fuel Price Quotation" action={<Btn small onClick={()=>setShowForm(false)}>✕</Btn>}>
          <Grid cols={2}>
            <Fld label="Client" required><select style={inp} value={form.client} onChange={e=>uf("client",e.target.value)}><option value="">— Select —</option>{clients.map(c=><option key={c.id}>{c.name}</option>)}</select></Fld>
            <Fld label="Airport" required>
              <AirportSearch value={form.airport} icaoValue={form.icao} onSelect={(iata,icao)=>{onAirportChange(iata);if(icao)uf("icao",icao);}}/>
            </Fld>
            <Fld label="ICAO Code"><input style={inp} value={form.icao} onChange={e=>uf("icao",e.target.value)} placeholder="VHHH"/></Fld>
            <Fld label="Fuel Grade"><select style={inp} value={form.grade} onChange={e=>uf("grade",e.target.value)}><option>Jet A-1</option><option>Avgas 100LL</option></select></Fld>
            <Fld label={`Price ($/${form.volumeUnit})`} required>
              <div style={{display:"flex",gap:6,alignItems:"center"}}>
                <input style={inp} type="number" step="0.01" value={form.rate} onChange={e=>uf("rate",e.target.value)} placeholder="4.32"/>
                <UnitToggle unit={form.volumeUnit} onChange={u=>uf("volumeUnit",u)}/>
              </div>
            </Fld>
            <Fld label="Validity"><input style={inp} value={form.validUntil} onChange={e=>uf("validUntil",e.target.value)} placeholder="01-30 JUNE"/></Fld>
            <Fld label="Remarks (auto-filled from Price Settings, same on every quote for this airport)"><input style={inp} value={form.remarks} onChange={e=>uf("remarks",e.target.value)} placeholder="INTL FLTS"/></Fld>
            <Fld label="Pricing Notes" style={{gridColumn:"span 2"}}><input style={inp} value={form.notes} onChange={e=>uf("notes",e.target.value)} placeholder="Auto-filled from Price Settings — edit if needed"/></Fld>
            <Fld label="Custom Note Override (optional — replaces the standard hydrant/bowser fee block on print, leave blank to use the standard one)" style={{gridColumn:"span 2"}}>
              <textarea style={{...inp,minHeight:70,fontFamily:"inherit"}} value={form.noteOverride||""} onChange={e=>uf("noteOverride",e.target.value)} placeholder="Leave blank to use the standard fee notice. Type here only if this quote needs different terms."/>
            </Fld>
          </Grid>
          {form.airport&&!clientPrices.find(p=>p.airport===form.airport)&&!supplierPrices.find(p=>p.airport===form.airport)&&
            <div style={{background:"#fff3e0",color:"#8a5a00",fontSize:12,padding:8,borderRadius:6,marginBottom:10}}>
              No saved price found for {form.airport} — add it in Price Settings first, or enter manually here.
            </div>}
          <div style={{display:"flex",gap:8,justifyContent:"flex-end"}}>
            <Btn onClick={()=>setShowForm(false)}>Cancel</Btn>
            <Btn primary loading={saving} onClick={create}>✓ Create Quotation</Btn>
          </div>
        </Card>
      )}
      <Card title="Quotations" action={<DateRangeFilter from={dateFrom} to={dateTo} onFrom={setDateFrom} onTo={setDateTo} onClear={()=>{setDateFrom("");setDateTo("");}}/>}>
        <Tbl heads={["Quote #","Client","Airport","Price","Valid Until","Status","Actions"]}
          rows={quotations.filter(q=>inDateRange(q.createdAt,dateFrom,dateTo)).map(q=>[
            q.id,q.client,q.airport,
            `$${q.rate}/${q.volumeUnit||"USG"}`,
            q.validUntil||"—",
            sb(q.status),
            <div style={{display:"flex",gap:3}}>
              <Btn small icon="⎙" onClick={()=>printQuotation(q)}>Print</Btn>
              <Btn small onClick={()=>nav("service_orders")}>→ SO</Btn>
              <Btn small danger onClick={()=>{if(window.confirm(`Delete ${q.id}?`))del(q.id);}}>✕</Btn>
            </div>
          ])}
        />
      </Card>
    </>
  );
}

// ── Clients, Suppliers, Prices, Expenses — all Supabase-wired ──
