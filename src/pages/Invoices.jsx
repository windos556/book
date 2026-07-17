import { useState } from "react";
import { C, sb, Card, Tbl, Btn, Fld, inp, Grid, DateRangeFilter, VolumeField, inDateRange } from "../components/ui";
import {
  createInvoice,
  updateInvoiceStatus,
  deleteInvoice,
  insertNotification,
  logEmail,
  getNextInvoiceNumber
} from "../lib/supabase";
import { fmtVolume, calcDueDate, invoicePaidAmount, fullInvoiceStatus } from "../lib/docTemplates";
import { generateInvoicePDF } from "../lib/pdf";

export default function Invoices({invoices,setInvoices,clients,prices,clientPrices=[],supplierPrices=[],allocations=[],toast,adminView=true,userId,nav}){
  const [showForm,setShowForm]=useState(false);
  const [emailModal,setEmailModal]=useState(null);
  const [filter,setFilter]=useState("All");
  const [dateFrom,setDateFrom]=useState(""); const [dateTo,setDateTo]=useState("");
  const [saving,setSaving]=useState(false);
  const [form,setForm]=useState({client:"",airport:"DXB",soRef:"",date:new Date().toISOString().slice(0,10),volume:"",volumeUnit:"L",clientRate:"",supplierCost:"",extraCharges:[]});
  const uf=(k,v)=>setForm(f=>({...f,[k]:v}));
  const cr=parseFloat(form.clientRate)||0, sc=parseFloat(form.supplierCost)||0, vol=parseFloat(form.volume)||0;
  const extraTotal=form.extraCharges.reduce((s,c)=>s+(parseFloat(c.amount)||0),0);

  // Auto-fill client rate + supplier cost when airport changes, using the new flexible price lists
  const onAirportChange=(airport)=>{
    uf("airport",airport);
    const cp=clientPrices.find(p=>p.airport===airport);
    const sp=supplierPrices.find(p=>p.airport===airport);
    if(cp){ uf("clientRate",cp.rate); uf("volumeUnit",cp.unit||"L"); }
    if(sp){ uf("supplierCost",sp.cost); }
  };

  const addCharge=()=>setForm(f=>({...f,extraCharges:[...f.extraCharges,{description:"",amount:""}]}));
  const updateCharge=(idx,key,val)=>setForm(f=>({...f,extraCharges:f.extraCharges.map((c,i)=>i===idx?{...c,[key]:val}:c)}));
  const removeCharge=(idx)=>setForm(f=>({...f,extraCharges:f.extraCharges.filter((_,i)=>i!==idx)}));

  const create=async()=>{
    if(!form.client||!form.volume||!form.clientRate){toast("Fill required fields","error");return;}
    setSaving(true);
    try {
      const num = await getNextInvoiceNumber();
      const id = String(num);
      const cleanCharges=form.extraCharges.filter(c=>c.description&&c.amount).map(c=>({description:c.description,amount:parseFloat(c.amount)||0}));
      const inv={id,date:form.date,client:form.client,airport:form.airport,volume:vol,volumeUnit:form.volumeUnit,clientRate:cr,supplierCost:sc||prices[form.airport]?.supplier||0,status:"Pending",soRef:form.soRef,extraCharges:cleanCharges};
      const saved=await createInvoice(inv);
      setInvoices(prev=>[saved,...prev]);
      await insertNotification({id:`N${Date.now()}`,type:"info",title:"Invoice Created",body:`${id} for ${form.client} — $${(vol*cr+extraTotal).toLocaleString()}`,link:"invoices"},userId);
      setShowForm(false); toast(`Invoice ${id} created`);
    } catch(e){toast(e.message,"error");}
    setSaving(false);
  };

  const handleStatus=async(id,status)=>{
    await updateInvoiceStatus(id,status);
    setInvoices(prev=>prev.map(i=>i.id===id?{...i,status}:i));
    toast(`${id} marked ${status}`);
  };

  const handleDelete=async(id)=>{
    await deleteInvoice(id);
    setInvoices(prev=>prev.filter(i=>i.id!==id));
    toast(`${id} deleted`);
  };

  const handleEmailSend=async({to,subject,body,htmlBody})=>{
    await logEmail({to,subject,body,htmlBody,type:"Invoice"},userId);
    setEmailModal(null); toast(`Email sent to ${to}`);
  };

  const filtered=(filter==="All"?invoices:invoices.filter(i=>{
    const clientObj=clients.find(c=>c.name===i.client);
    const realStatus=fullInvoiceStatus(i,allocations,clientObj);
    return filter==="Partial" ? realStatus.includes("Partial") : realStatus===filter;
  })).filter(i=>inDateRange(i.date,dateFrom,dateTo));

  return (
    <>
      {emailModal&&<EmailModal prefill={emailModal} onSend={handleEmailSend} onClose={()=>setEmailModal(null)}/>}
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:20}}>
        <div><div style={{fontSize:18,fontWeight:700}}>Invoices</div><div style={{fontSize:13,color:"#888",marginTop:2}}>{adminView?"Full register — margin visible here only":"Your invoices"}</div></div>
        <div style={{display:"flex",gap:8}}>
          <Btn onClick={()=>setEmailModal({type:"payment_reminder",to:"",subject:"Payment Reminder — FuelOps",body:`${invoices.filter(i=>i.status==="Overdue").length} overdue invoices.`})}>Bulk Reminder</Btn>
          {adminView&&<Btn primary onClick={()=>setShowForm(!showForm)}>+ New Invoice</Btn>}
        </div>
      </div>

      {showForm&&(
        <Card title="Create Invoice" action={<Btn small onClick={()=>setShowForm(false)}>✕</Btn>}>
          <Grid cols={2}>
            <Fld label="Client" required><select style={inp} value={form.client} onChange={e=>uf("client",e.target.value)}><option value="">— Select —</option>{clients.map(c=><option key={c.id}>{c.name}</option>)}</select></Fld>
            <Fld label="Airport">
              <input style={inp} list="airport-options" value={form.airport} onChange={e=>onAirportChange(e.target.value.toUpperCase())} placeholder="HKG"/>
              <datalist id="airport-options">{[...new Set(clientPrices.map(p=>p.airport))].map(a=><option key={a} value={a}/>)}</datalist>
            </Fld>
            <Fld label="SO Reference"><input style={inp} value={form.soRef} onChange={e=>uf("soRef",e.target.value)} placeholder="SR088"/></Fld>
            <Fld label="Date"><input style={inp} type="date" value={form.date} onChange={e=>uf("date",e.target.value)}/></Fld>
            <VolumeField label="Volume *" liters={form.volume} unit={form.volumeUnit}
              onUnitChange={u=>uf("volumeUnit",u)} onLitersChange={v=>uf("volume",v)} />
            <Fld label={`Client Rate ($/${form.volumeUnit==="USG"?"USG":"L"})`} required>
              <input style={inp} type="number" value={form.clientRate} onChange={e=>uf("clientRate",e.target.value)} step="0.001"/>
            </Fld>
            {adminView&&<><Fld label={`Supplier Cost ($/${form.volumeUnit==="USG"?"USG":"L"})`}><input style={inp} type="number" value={form.supplierCost} onChange={e=>uf("supplierCost",e.target.value)} step="0.001"/></Fld>
            <Fld label="Margin"><input style={{...inp,background:"#f8f8f8"}} readOnly value={vol&&cr?`$${(vol*(cr-sc)).toFixed(2)} (${(((cr-sc)/cr)*100).toFixed(1)}%)`:"—"}/></Fld></>}
          </Grid>

          <div style={{marginTop:4,marginBottom:12}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
              <label style={{fontSize:12,color:"#666"}}>Additional Charges <span style={{color:"#aaa"}}>(uplift surcharge, hydrant fee, etc.)</span></label>
              <Btn small onClick={addCharge}>+ Add Charge</Btn>
            </div>
            {form.extraCharges.map((c,idx)=>(
              <div key={idx} style={{display:"flex",gap:8,marginBottom:6,alignItems:"center"}}>
                <input style={{...inp,flex:2}} placeholder="Small uplift surcharge" value={c.description} onChange={e=>updateCharge(idx,"description",e.target.value)}/>
                <input style={{...inp,flex:1}} type="number" placeholder="250" value={c.amount} onChange={e=>updateCharge(idx,"amount",e.target.value)}/>
                <Btn small danger onClick={()=>removeCharge(idx)}>✕</Btn>
              </div>
            ))}
          </div>

          {vol>0&&cr>0&&<div style={{background:"#f0f6ff",borderRadius:8,padding:12,marginBottom:12,fontSize:13}}>
            <div style={{display:"flex",justifyContent:"space-between",padding:"4px 0"}}><span style={{color:"#666"}}>Fuel Total</span><strong>${(vol*cr).toLocaleString()}</strong></div>
            {extraTotal>0&&<div style={{display:"flex",justifyContent:"space-between",padding:"4px 0"}}><span style={{color:"#666"}}>Additional Charges</span><strong>${extraTotal.toLocaleString()}</strong></div>}
            <div style={{display:"flex",justifyContent:"space-between",padding:"4px 0",borderTop:"1px solid #dde6f5",marginTop:4,paddingTop:6}}><span style={{fontWeight:600}}>Grand Total</span><strong>${(vol*cr+extraTotal).toLocaleString()}</strong></div>
            {adminView&&<div style={{display:"flex",justifyContent:"space-between",padding:"4px 0",color:C.green}}><span>Agent Margin</span><strong>${(vol*(cr-sc)).toLocaleString()}</strong></div>}
            {form.client&&<div style={{display:"flex",justifyContent:"space-between",padding:"4px 0",color:"#666",fontSize:12}}>
              <span>Payment Terms</span>
              <strong>{clients.find(c=>c.name===form.client)?.paymentTerms||"Net 7"} — due {calcDueDate(form.date,clients.find(c=>c.name===form.client)?.paymentTerms||"Net 7").toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"})}</strong>
            </div>}
          </div>}
          <div style={{display:"flex",gap:8,justifyContent:"flex-end"}}>
            <Btn onClick={()=>setShowForm(false)}>Cancel</Btn>
            <Btn primary loading={saving} onClick={create}>✓ Create Invoice</Btn>
          </div>
        </Card>
      )}

      <Card title="Invoice Register" action={<div style={{display:"flex",alignItems:"center",gap:12,flexWrap:"wrap"}}>
        <select style={{...inp,width:"auto"}} value={filter} onChange={e=>setFilter(e.target.value)}>{["All","Paid","Partial","Pending","Overdue"].map(s=><option key={s}>{s}</option>)}</select>
        <DateRangeFilter from={dateFrom} to={dateTo} onFrom={setDateFrom} onTo={setDateTo} onClear={()=>{setDateFrom("");setDateTo("");}}/>
      </div>}>
        <Tbl
          heads={adminView?["Invoice #","Date","Client","Airport","Volume","Total","Paid","Margin","Status","Actions"]:["Invoice #","Date","Airport","Volume","Amount","Paid","Status","Actions"]}
          rows={filtered.map(i=>{
            const extraTot=(i.extraCharges||[]).reduce((s,c)=>s+(Number(c.amount)||0),0);
            const tot=i.volume*i.clientRate+extraTot, mgn=i.volume*(i.clientRate-i.supplierCost);
            const clientObj=clients.find(c=>c.name===i.client);
            const paidAmt=invoicePaidAmount(i.id,allocations);
            const realStatus=fullInvoiceStatus(i,allocations,clientObj);
            const actions=(
              <div style={{display:"flex",gap:3}}>
                <Btn small icon="⎙" onClick={()=>generateInvoicePDF(i,clientObj)}>PDF</Btn>
                <Btn small onClick={()=>setEmailModal({type:"invoice",to:clientObj?.email||"",subject:`Invoice ${i.id} — Sky Rocket Jet Fuel`,body:`Invoice ${i.id} for ${i.client}, ${fmtVolume(i.volume,i.volumeUnit)} at ${i.airport}, total $${tot.toLocaleString()}.`})}>Email</Btn>
                {adminView&&realStatus!=="Paid"&&<Btn small onClick={()=>nav("payments")}>Record Payment</Btn>}
                {adminView&&<Btn small danger onClick={()=>{if(window.confirm(`Delete ${i.id}?`))handleDelete(i.id);}}>✕</Btn>}
              </div>
            );
            const paidCell=<span style={{color:paidAmt>0?C.green:"#aaa",fontSize:12}}>{paidAmt>0?`$${paidAmt.toLocaleString()}`:"—"}</span>;
            return adminView
              ?[i.id,i.date,i.client,i.airport,fmtVolume(i.volume,i.volumeUnit),`$${tot.toLocaleString()}`,paidCell,<span style={{background:"#E1F5EE",color:"#085041",padding:"2px 6px",borderRadius:4,fontSize:11}}>${mgn.toLocaleString()}</span>,sb(realStatus),actions]
              :[i.id,i.date,i.airport,fmtVolume(i.volume,i.volumeUnit),`$${tot.toLocaleString()}`,paidCell,sb(realStatus),actions];
          })}
        />
      </Card>
    </>
  );
}

// ── Payments ──────────────────────────────────────────────────
