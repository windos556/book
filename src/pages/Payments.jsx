import { useState } from "react";
import { C, MetricCard, Card, Tbl, Btn, Fld, inp, Grid } from "../components/ui";
import {
  recordPayment,
  deletePayment,
  createSupplierPayment,
  deleteSupplierPayment
} from "../lib/supabase";
import { invoiceTotal, invoicePaidAmount, allocatePayment } from "../lib/docTemplates";

export default function Payments({invoices,payments,setPayments,allocations,setAllocations,clientCredits,setClientCredits,suppliers,supplierPayments,setSupplierPayments,clients,toast}){
  const [tab,setTab]=useState("received"); // "received" | "paidout"
  const [showRecv,setShowRecv]=useState(false);
  const [showPaid,setShowPaid]=useState(false);
  const [saving,setSaving]=useState(false);

  const [rForm,setRForm]=useState({client:"",date:new Date().toISOString().slice(0,10),amount:"",method:"Bank Transfer",notes:""});
  const [pForm,setPForm]=useState({supplier:"",date:new Date().toISOString().slice(0,10),amount:"",method:"Bank Transfer",linkedRef:"",notes:""});

  // Live preview of how a payment would be allocated, before saving
  const preview=(()=>{
    if(!rForm.client||!rForm.amount||parseFloat(rForm.amount)<=0)return null;
    const open=invoices
      .filter(i=>i.client===rForm.client)
      .map(i=>({id:i.id,date:i.date,total:invoiceTotal(i),alreadyPaid:invoicePaidAmount(i.id,allocations)}))
      .filter(i=>i.total-i.alreadyPaid>0.01)
      .sort((a,b)=>new Date(a.date)-new Date(b.date));
    const credit=clientCredits[rForm.client]||0;
    return {...allocatePayment(parseFloat(rForm.amount),open,credit),openInvoices:open,creditUsed:credit};
  })();

  const recordRecv=async()=>{
    if(!rForm.client||!rForm.amount){toast("Client & amount required","error");return;}
    setSaving(true);
    try{
      const id=`PMT-${Date.now()}`;
      const {allocations:allocs,newCreditBalance}=preview||{allocations:[],newCreditBalance:0};
      await recordPayment({id,client:rForm.client,date:rForm.date,amount:parseFloat(rForm.amount),method:rForm.method,notes:rForm.notes,allocations:allocs,newCreditBalance});
      setPayments(prev=>[{id,client:rForm.client,date:rForm.date,amount:parseFloat(rForm.amount),method:rForm.method,notes:rForm.notes},...prev]);
      setAllocations(prev=>[...prev,...allocs.map((a,i)=>({id:`${id}-A${i}`,paymentId:id,invoiceId:a.invoiceId,amount:a.amount}))]);
      setClientCredits(prev=>({...prev,[rForm.client]:newCreditBalance}));
      toast(`Payment of $${parseFloat(rForm.amount).toLocaleString()} recorded — allocated to ${allocs.length} invoice(s)`);
      setRForm({client:"",date:new Date().toISOString().slice(0,10),amount:"",method:"Bank Transfer",notes:""});
      setShowRecv(false);
    }catch(e){toast(e.message,"error");}
    setSaving(false);
  };

  const delRecv=async(id)=>{
    try{await deletePayment(id);setPayments(prev=>prev.filter(p=>p.id!==id));setAllocations(prev=>prev.filter(a=>a.paymentId!==id));toast("Payment removed — re-check client credit balance manually if needed");}
    catch(e){toast(e.message,"error");}
  };

  const recordPaid=async()=>{
    if(!pForm.supplier||!pForm.amount){toast("Supplier & amount required","error");return;}
    setSaving(true);
    try{
      const id=`SUP-PAY-${Date.now()}`;
      const saved=await createSupplierPayment({id,...pForm,amount:parseFloat(pForm.amount)});
      setSupplierPayments(prev=>[saved,...prev]);
      toast(`Payment of $${parseFloat(pForm.amount).toLocaleString()} to ${pForm.supplier} recorded`);
      setPForm({supplier:"",date:new Date().toISOString().slice(0,10),amount:"",method:"Bank Transfer",linkedRef:"",notes:""});
      setShowPaid(false);
    }catch(e){toast(e.message,"error");}
    setSaving(false);
  };

  const delPaid=async(id)=>{
    try{await deleteSupplierPayment(id);setSupplierPayments(prev=>prev.filter(p=>p.id!==id));toast("Removed");}
    catch(e){toast(e.message,"error");}
  };

  const totalReceived=payments.reduce((s,p)=>s+p.amount,0);
  const totalPaidOut=supplierPayments.reduce((s,p)=>s+p.amount,0);

  return (
    <>
      <div style={{marginBottom:20}}><div style={{fontSize:18,fontWeight:700}}>Payments</div><div style={{fontSize:13,color:"#888"}}>Money received from clients and paid out to suppliers</div></div>

      <Grid cols={3}>
        <MetricCard label="Total Received" value={`$${totalReceived.toLocaleString()}`}/>
        <MetricCard label="Total Paid Out" value={`$${totalPaidOut.toLocaleString()}`}/>
        <MetricCard label="Net Cash Flow" value={`$${(totalReceived-totalPaidOut).toLocaleString()}`}/>
      </Grid>

      <div style={{display:"flex",gap:8,marginBottom:16,borderBottom:"1px solid #eee"}}>
        <button onClick={()=>setTab("received")} style={{padding:"8px 16px",border:"none",background:"none",cursor:"pointer",fontSize:13,fontWeight:tab==="received"?700:400,color:tab==="received"?C.blue:"#888",borderBottom:tab==="received"?`2px solid ${C.blue}`:"2px solid transparent"}}>Received from Clients</button>
        <button onClick={()=>setTab("paidout")} style={{padding:"8px 16px",border:"none",background:"none",cursor:"pointer",fontSize:13,fontWeight:tab==="paidout"?700:400,color:tab==="paidout"?C.amber:"#888",borderBottom:tab==="paidout"?`2px solid ${C.amber}`:"2px solid transparent"}}>Paid to Suppliers</button>
      </div>

      {tab==="received"&&(
        <>
          <div style={{display:"flex",justifyContent:"flex-end",marginBottom:12}}><Btn primary onClick={()=>setShowRecv(!showRecv)}>+ Record Payment</Btn></div>
          {showRecv&&(
            <Card title="Record Client Payment" action={<Btn small onClick={()=>setShowRecv(false)}>✕</Btn>}>
              <Grid cols={2}>
                <Fld label="Client" required><select style={inp} value={rForm.client} onChange={e=>setRForm(f=>({...f,client:e.target.value}))}><option value="">— Select —</option>{clients.map(c=><option key={c.id}>{c.name}</option>)}</select></Fld>
                <Fld label="Date"><input style={inp} type="date" value={rForm.date} onChange={e=>setRForm(f=>({...f,date:e.target.value}))}/></Fld>
                <Fld label="Amount ($)" required><input style={inp} type="number" value={rForm.amount} onChange={e=>setRForm(f=>({...f,amount:e.target.value}))} placeholder="150000"/></Fld>
                <Fld label="Method"><select style={inp} value={rForm.method} onChange={e=>setRForm(f=>({...f,method:e.target.value}))}><option>Bank Transfer</option><option>Cash</option><option>Cheque</option><option>Card</option></select></Fld>
                <Fld label="Notes" style={{gridColumn:"span 2"}}><input style={inp} value={rForm.notes} onChange={e=>setRForm(f=>({...f,notes:e.target.value}))} placeholder="Optional reference"/></Fld>
              </Grid>
              {preview&&(
                <div style={{background:"#f0f6ff",borderRadius:8,padding:12,marginBottom:12,fontSize:13}}>
                  <div style={{fontWeight:600,marginBottom:6}}>Auto-Allocation Preview (oldest invoice first)</div>
                  {preview.creditUsed>0&&<div style={{fontSize:12,color:"#666",marginBottom:4}}>Existing credit applied: ${preview.creditUsed.toLocaleString()}</div>}
                  {preview.allocations.length===0&&<div style={{color:"#999",fontSize:12}}>No open invoices for this client — full amount becomes credit.</div>}
                  {preview.allocations.map(a=>(
                    <div key={a.invoiceId} style={{display:"flex",justifyContent:"space-between",padding:"3px 0",fontSize:12.5}}>
                      <span>Invoice {a.invoiceId}</span><strong>${a.amount.toLocaleString()}</strong>
                    </div>
                  ))}
                  {preview.newCreditBalance>0&&<div style={{display:"flex",justifyContent:"space-between",padding:"4px 0",borderTop:"1px solid #dde6f5",marginTop:4,paddingTop:6,color:C.green}}>
                    <span>Remaining as credit (auto-applies to next invoice)</span><strong>${preview.newCreditBalance.toLocaleString()}</strong>
                  </div>}
                </div>
              )}
              <div style={{display:"flex",gap:8,justifyContent:"flex-end"}}>
                <Btn onClick={()=>setShowRecv(false)}>Cancel</Btn>
                <Btn primary loading={saving} onClick={recordRecv}>✓ Record Payment</Btn>
              </div>
            </Card>
          )}
          <Card>
            <Tbl heads={["Payment #","Client","Date","Amount","Method","Notes","Actions"]}
              rows={payments.map(p=>[
                p.id,p.client,p.date,`$${p.amount.toLocaleString()}`,p.method,
                <span style={{fontSize:11,color:"#888"}}>{p.notes||"—"}</span>,
                <Btn small danger onClick={()=>{if(window.confirm(`Delete payment ${p.id}? This will remove its invoice allocations too.`))delRecv(p.id);}}>✕</Btn>
              ])}
            />
            {payments.length===0&&<div style={{color:"#999",fontSize:13,padding:8}}>No payments recorded yet.</div>}
          </Card>
          {Object.entries(clientCredits).filter(([,bal])=>bal>0).length>0&&(
            <Card title="Client Credit Balances">
              <Tbl heads={["Client","Credit Balance"]} rows={Object.entries(clientCredits).filter(([,bal])=>bal>0).map(([client,bal])=>[client,<strong style={{color:C.green}}>${bal.toLocaleString()}</strong>])}/>
            </Card>
          )}
        </>
      )}

      {tab==="paidout"&&(
        <>
          <div style={{display:"flex",justifyContent:"flex-end",marginBottom:12}}><Btn primary onClick={()=>setShowPaid(!showPaid)}>+ Record Supplier Payment</Btn></div>
          {showPaid&&(
            <Card title="Record Payment to Supplier" action={<Btn small onClick={()=>setShowPaid(false)}>✕</Btn>}>
              <Grid cols={2}>
                <Fld label="Supplier" required><select style={inp} value={pForm.supplier} onChange={e=>setPForm(f=>({...f,supplier:e.target.value}))}><option value="">— Select —</option>{suppliers.map(s=><option key={s.id}>{s.name}</option>)}</select></Fld>
                <Fld label="Date"><input style={inp} type="date" value={pForm.date} onChange={e=>setPForm(f=>({...f,date:e.target.value}))}/></Fld>
                <Fld label="Amount ($)" required><input style={inp} type="number" value={pForm.amount} onChange={e=>setPForm(f=>({...f,amount:e.target.value}))} placeholder="50000"/></Fld>
                <Fld label="Method"><select style={inp} value={pForm.method} onChange={e=>setPForm(f=>({...f,method:e.target.value}))}><option>Bank Transfer</option><option>Cash</option><option>Cheque</option><option>Card</option></select></Fld>
                <Fld label="Linked SO/Reference"><input style={inp} value={pForm.linkedRef} onChange={e=>setPForm(f=>({...f,linkedRef:e.target.value}))} placeholder="SR088"/></Fld>
                <Fld label="Notes"><input style={inp} value={pForm.notes} onChange={e=>setPForm(f=>({...f,notes:e.target.value}))} placeholder="Optional"/></Fld>
              </Grid>
              <div style={{display:"flex",gap:8,justifyContent:"flex-end"}}>
                <Btn onClick={()=>setShowPaid(false)}>Cancel</Btn>
                <Btn primary loading={saving} onClick={recordPaid}>✓ Record Payment</Btn>
              </div>
            </Card>
          )}
          <Card>
            <Tbl heads={["Payment #","Supplier","Date","Amount","Method","Linked Ref","Actions"]}
              rows={supplierPayments.map(p=>[
                p.id,p.supplier,p.date,`$${p.amount.toLocaleString()}`,p.method,p.linkedRef||"—",
                <Btn small danger onClick={()=>{if(window.confirm(`Delete payment ${p.id}?`))delPaid(p.id);}}>✕</Btn>
              ])}
            />
            {supplierPayments.length===0&&<div style={{color:"#999",fontSize:13,padding:8}}>No supplier payments recorded yet.</div>}
          </Card>
        </>
      )}
    </>
  );
}

// ── Service Orders ────────────────────────────────────────────
