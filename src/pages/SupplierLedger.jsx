import { useState } from "react";
import { C, sb, Badge, MetricCard, Card, Tbl, Btn, Fld, inp, Grid, DateRangeFilter, AirportSearch, inDateRange } from "../components/ui";
import {
  createSupplierPayment,
  deleteSupplierPayment,
  createSupplierInvoice,
  deleteSupplierInvoice
} from "../lib/supabase";
import { printSupplierSOA, fmtVolume } from "../lib/docTemplates";
import { dlCSV } from "../lib/csv";

export default function SupplierLedger({supplierInvoices,setSupplierInvoices,supplierPayments,setSupplierPayments,supplierAllocations,setSupplierAllocations,suppliers,fuelReleases,toast}){
  const [tab,setTab]=useState("invoices");
  const [showForm,setShowForm]=useState(false);
  const [showPayForm,setShowPayForm]=useState(false);
  const [saving,setSaving]=useState(false);
  const [supplier,setSupplier]=useState("All");
  const [dateFrom,setDateFrom]=useState(""); const [dateTo,setDateTo]=useState("");

  const blankInv={supplier:"",date:new Date().toISOString().slice(0,10),dueDate:"",airport:"",soRef:"",fuelRelease:"",volume:"",volumeUnit:"L",supplierRate:"",amount:"",currency:"USD",notes:""};
  const blankPay={supplier:"",date:new Date().toISOString().slice(0,10),amount:"",method:"Bank Transfer",linkedRef:"",notes:""};
  const [form,setForm]=useState(blankInv);
  const [pForm,setPForm]=useState(blankPay);
  const uf=(k,v)=>setForm(f=>({...f,[k]:v}));
  const pf=(k,v)=>setPForm(f=>({...f,[k]:v}));

  // Auto-calc amount from volume × rate
  const calcAmount=()=>{
    const v=parseFloat(form.volume)||0, r=parseFloat(form.supplierRate)||0;
    if(v&&r) uf("amount",(v*r).toFixed(2));
  };

  const scopedInv=supplier==="All"?supplierInvoices:supplierInvoices.filter(i=>i.supplier===supplier);
  const filteredInv=scopedInv.filter(i=>inDateRange(i.date,dateFrom,dateTo));
  const scopedPay=supplier==="All"?supplierPayments:supplierPayments.filter(p=>p.supplier===supplier);
  const filteredPay=scopedPay.filter(p=>inDateRange(p.date,dateFrom,dateTo));

  // Metrics
  const totalBilled=filteredInv.reduce((s,i)=>s+i.amount,0);
  const totalPaidOut=filteredPay.reduce((s,p)=>s+p.amount,0);
  const outstanding=Math.max(0,totalBilled-totalPaidOut);

  const getInvPaid=(invId)=>(supplierAllocations||[]).filter(a=>a.supplierInvoiceId===invId).reduce((s,a)=>s+a.amount,0);
  const getInvStatus=(inv)=>{
    const paid=getInvPaid(inv.id);
    if(paid<=0)return inv.dueDate&&new Date(inv.dueDate)<new Date()?"Overdue":"Unpaid";
    if(paid>=inv.amount)return "Paid";
    return "Partial";
  };

  const createInv=async()=>{
    if(!form.supplier||!form.amount||!form.date){toast("Fill supplier, date and amount","error");return;}
    setSaving(true);
    try{
      const id=`SINV-${Date.now()}`;
      const saved=await createSupplierInvoice({...form,id,volume:parseFloat(form.volume)||0,supplierRate:parseFloat(form.supplierRate)||0,amount:parseFloat(form.amount)});
      setSupplierInvoices(prev=>[{...form,id,volume:parseFloat(form.volume)||0,supplierRate:parseFloat(form.supplierRate)||0,amount:parseFloat(form.amount),status:"Unpaid"},...prev]);
      setForm(blankInv); setShowForm(false); toast("Supplier invoice added");
    }catch(e){toast(e.message,"error");}
    setSaving(false);
  };

  const delInv=async(id)=>{
    if(!confirm("Delete this supplier invoice?"))return;
    try{await deleteSupplierInvoice(id);setSupplierInvoices(prev=>prev.filter(i=>i.id!==id));toast("Deleted");}
    catch(e){toast(e.message,"error");}
  };

  const createPay=async()=>{
    if(!pForm.supplier||!pForm.amount||!pForm.date){toast("Fill supplier, date and amount","error");return;}
    setSaving(true);
    try{
      const id=`SUP-PAY-${Date.now()}`;
      const saved=await createSupplierPayment({...pForm,id,amount:parseFloat(pForm.amount)});
      setSupplierPayments(prev=>[{...pForm,id,amount:parseFloat(pForm.amount)},...prev]);
      setPForm(blankPay); setShowPayForm(false); toast("Payment recorded");
    }catch(e){toast(e.message,"error");}
    setSaving(false);
  };

  const delPay=async(id)=>{
    if(!confirm("Delete this payment?"))return;
    try{await deleteSupplierPayment(id);setSupplierPayments(prev=>prev.filter(p=>p.id!==id));toast("Deleted");}
    catch(e){toast(e.message,"error");}
  };

  const supList=[...new Set([...supplierInvoices.map(i=>i.supplier),...supplierPayments.map(p=>p.supplier)])].filter(Boolean).sort();

  return (
    <>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:20,flexWrap:"wrap",gap:10}}>
        <div><div style={{fontSize:18,fontWeight:700}}>Supplier Ledger</div><div style={{fontSize:13,color:"#888"}}>Invoices received from suppliers · payments made</div></div>
        <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}>
          <select style={{...inp,width:"auto"}} value={supplier} onChange={e=>setSupplier(e.target.value)}>
            <option value="All">All Suppliers</option>
            {supList.map(s=><option key={s} value={s}>{s}</option>)}
          </select>
          <DateRangeFilter from={dateFrom} to={dateTo} onFrom={setDateFrom} onTo={setDateTo} onClear={()=>{setDateFrom("");setDateTo("");}}/>
          <Btn onClick={()=>dlCSV(["Date","Supplier","Ref","Amount","Status"],filteredInv.map(i=>[i.date,i.supplier,i.id,`$${i.amount.toFixed(0)}`,getInvStatus(i)]),"supplier_ledger.csv")}>⬇ Export CSV</Btn>
        </div>
      </div>

      <Grid cols={3}>
        <MetricCard label="Total Billed by Suppliers" value={`$${totalBilled.toLocaleString()}`} accent={C.navy}/>
        <MetricCard label="Total Paid Out"            value={`$${totalPaidOut.toLocaleString()}`} accent={C.green}/>
        <MetricCard label="Outstanding to Suppliers"  value={`$${outstanding.toLocaleString()}`}  accent={outstanding>0?C.red:C.green}/>
      </Grid>

      {/* Tabs */}
      <div style={{display:"flex",gap:8,marginBottom:16,borderBottom:"1px solid #eee"}}>
        <button onClick={()=>setTab("invoices")} style={{padding:"8px 16px",border:"none",background:"none",cursor:"pointer",fontSize:13,fontWeight:tab==="invoices"?700:400,color:tab==="invoices"?C.blue:"#888",borderBottom:tab==="invoices"?`2px solid ${C.blue}`:"2px solid transparent"}}>Supplier Invoices</button>
        <button onClick={()=>setTab("payments")} style={{padding:"8px 16px",border:"none",background:"none",cursor:"pointer",fontSize:13,fontWeight:tab==="payments"?700:400,color:tab==="payments"?C.amber:"#888",borderBottom:tab==="payments"?`2px solid ${C.amber}`:"2px solid transparent"}}>Payments Made</button>
        <button onClick={()=>setTab("ledger")}   style={{padding:"8px 16px",border:"none",background:"none",cursor:"pointer",fontSize:13,fontWeight:tab==="ledger"?700:400,color:tab==="ledger"?C.green:"#888",borderBottom:tab==="ledger"?`2px solid ${C.green}`:"2px solid transparent"}}>SOA / Ledger</button>
      </div>

      {/* Supplier Invoices Tab */}
      {tab==="invoices"&&(
        <>
          <div style={{display:"flex",justifyContent:"flex-end",marginBottom:12}}>
            <Btn primary onClick={()=>setShowForm(!showForm)}>+ Add Supplier Invoice</Btn>
          </div>
          {showForm&&(
            <Card title="New Supplier Invoice" action={<Btn small onClick={()=>setShowForm(false)}>✕</Btn>}>
              <Grid cols={3}>
                <Fld label="Supplier *"><select style={inp} value={form.supplier} onChange={e=>uf("supplier",e.target.value)}>
                  <option value="">Select supplier</option>
                  {(suppliers||[]).map(s=><option key={s.id} value={s.name}>{s.name}</option>)}
                </select></Fld>
                <Fld label="Invoice Date *"><input style={inp} type="date" value={form.date} onChange={e=>uf("date",e.target.value)}/></Fld>
                <Fld label="Due Date"><input style={inp} type="date" value={form.dueDate} onChange={e=>uf("dueDate",e.target.value)}/></Fld>
                <Fld label="Airport"><AirportSearch value={form.airport} onChange={v=>uf("airport",v)}/></Fld>
                <Fld label="SO Reference"><input style={inp} value={form.soRef} onChange={e=>uf("soRef",e.target.value)} placeholder="SR088"/></Fld>
                <Fld label="Fuel Release Ref"><input style={inp} value={form.fuelRelease} onChange={e=>uf("fuelRelease",e.target.value)} placeholder="FR-001"/></Fld>
                <Fld label="Volume"><input style={inp} type="number" value={form.volume} onChange={e=>{uf("volume",e.target.value);}} onBlur={calcAmount} placeholder="0"/></Fld>
                <Fld label="Unit"><select style={inp} value={form.volumeUnit} onChange={e=>uf("volumeUnit",e.target.value)}><option value="L">Liters</option><option value="USG">US Gallons</option></select></Fld>
                <Fld label="Supplier Rate ($/unit)"><input style={inp} type="number" value={form.supplierRate} onChange={e=>uf("supplierRate",e.target.value)} onBlur={calcAmount} step="0.001"/></Fld>
                <Fld label="Total Amount (USD) *"><input style={{...inp,fontWeight:700}} type="number" value={form.amount} onChange={e=>uf("amount",e.target.value)} step="0.01"/></Fld>
                <Fld label="Currency"><select style={inp} value={form.currency} onChange={e=>uf("currency",e.target.value)}><option>USD</option><option>AED</option><option>EUR</option><option>GBP</option></select></Fld>
                <Fld label="Notes"><input style={inp} value={form.notes} onChange={e=>uf("notes",e.target.value)} placeholder="Any notes"/></Fld>
              </Grid>
              <div style={{marginTop:12}}><Btn primary loading={saving} onClick={createInv}>✓ Add Invoice</Btn></div>
            </Card>
          )}
          <Card>
            <Tbl heads={["Date","Due","Supplier","Ref","Airport","Volume","Amount","Status","Actions"]}
              rows={filteredInv.map(i=>{
                const st=getInvStatus(i);
                const paid=getInvPaid(i.id);
                return [
                  i.date,
                  i.dueDate||"—",
                  i.supplier,
                  <span style={{fontSize:12}}>{i.id}{i.soRef?<span style={{color:"#888"}}> · {i.soRef}</span>:""}</span>,
                  i.airport||"—",
                  i.volume>0?fmtVolume(i.volume,i.volumeUnit):"—",
                  <div><div style={{fontWeight:600}}>${i.amount.toLocaleString()}</div>{paid>0&&paid<i.amount&&<div style={{fontSize:11,color:"#888"}}>Paid: ${paid.toLocaleString()}</div>}</div>,
                  sb(st==="Overdue"?"Overdue":st==="Unpaid"?"Pending":st==="Partial"?"Partial":"Paid"),
                  <Btn small danger onClick={()=>delInv(i.id)}>✕</Btn>
                ];
              })}
            />
            {filteredInv.length===0&&<div style={{color:"#999",fontSize:13,padding:8}}>No supplier invoices yet.</div>}
          </Card>
        </>
      )}

      {/* Payments Made Tab */}
      {tab==="payments"&&(
        <>
          <div style={{display:"flex",justifyContent:"flex-end",marginBottom:12}}>
            <Btn primary onClick={()=>setShowPayForm(!showPayForm)}>+ Record Payment</Btn>
          </div>
          {showPayForm&&(
            <Card title="Record Payment to Supplier" action={<Btn small onClick={()=>setShowPayForm(false)}>✕</Btn>}>
              <Grid cols={3}>
                <Fld label="Supplier *"><select style={inp} value={pForm.supplier} onChange={e=>pf("supplier",e.target.value)}>
                  <option value="">Select supplier</option>
                  {(suppliers||[]).map(s=><option key={s.id} value={s.name}>{s.name}</option>)}
                </select></Fld>
                <Fld label="Date *"><input style={inp} type="date" value={pForm.date} onChange={e=>pf("date",e.target.value)}/></Fld>
                <Fld label="Amount (USD) *"><input style={inp} type="number" value={pForm.amount} onChange={e=>pf("amount",e.target.value)} step="0.01"/></Fld>
                <Fld label="Method"><select style={inp} value={pForm.method} onChange={e=>pf("method",e.target.value)}><option>Bank Transfer</option><option>Wire Transfer</option><option>Cheque</option><option>Cash</option></select></Fld>
                <Fld label="Reference / Invoice Ref"><input style={inp} value={pForm.linkedRef} onChange={e=>pf("linkedRef",e.target.value)} placeholder="SINV-001 or SO ref"/></Fld>
                <Fld label="Notes"><input style={inp} value={pForm.notes} onChange={e=>pf("notes",e.target.value)}/></Fld>
              </Grid>
              <div style={{marginTop:12}}><Btn primary loading={saving} onClick={createPay}>✓ Record Payment</Btn></div>
            </Card>
          )}
          <Card>
            <Tbl heads={["Date","Supplier","Amount","Method","Reference","Notes","Actions"]}
              rows={filteredPay.map(p=>[
                p.date, p.supplier,
                <span style={{fontWeight:600}}>${p.amount.toLocaleString()}</span>,
                p.method||"—", p.linkedRef||"—",
                <span style={{fontSize:12,color:"#888"}}>{p.notes||"—"}</span>,
                <Btn small danger onClick={()=>delPay(p.id)}>✕</Btn>
              ])}
            />
            {filteredPay.length===0&&<div style={{color:"#999",fontSize:13,padding:8}}>No supplier payments recorded yet.</div>}
          </Card>
        </>
      )}

      {/* SOA / Ledger Tab */}
      {tab==="ledger"&&(
        <>
          {/* Quick print buttons for each supplier */}
          {supList.length>0&&(
            <Card title="Print Supplier SOA" style={{marginBottom:16}}>
              <div style={{display:"flex",flexWrap:"wrap",gap:8,padding:"4px 0"}}>
                {(supplier==="All"?supList:[supplier]).map(sup=>(
                  <Btn key={sup} small icon="⎙" onClick={()=>printSupplierSOA(sup,supplierInvoices,supplierPayments)}>{sup}</Btn>
                ))}
              </div>
            </Card>
          )}
          {supList.length===0&&<div style={{color:"#999",fontSize:13,padding:8}}>No supplier activity yet.</div>}
          {(supplier==="All"?supList:[supplier]).map(sup=>{
              const supInvs=filteredInv.filter(i=>i.supplier===sup);
              const supPays=filteredPay.filter(p=>p.supplier===sup);
              if(supInvs.length===0&&supPays.length===0) return null;
              const totalInv=supInvs.reduce((s,i)=>s+i.amount,0);
              const totalPd=supPays.reduce((s,p)=>s+p.amount,0);
              const bal=totalInv-totalPd;
              const entries=[
                ...supInvs.map(i=>({date:i.date,type:"invoice",ref:i.id,desc:`Invoice${i.airport?" — "+i.airport:""}${i.soRef?" ("+i.soRef+")":""}`,debit:i.amount,credit:0})),
                ...supPays.map(p=>({date:p.date,type:"payment",ref:p.id,desc:`Payment — ${p.method||""}${p.linkedRef?" ("+p.linkedRef+")":""}`,debit:0,credit:p.amount})),
              ].sort((a,b)=>new Date(a.date)-new Date(b.date));
              let running=0;
              return (
                <Card key={sup} style={{marginBottom:16}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
                    <div style={{fontWeight:700,fontSize:15}}>{sup}</div>
                    <div style={{display:"flex",gap:12,alignItems:"center"}}>
                      <span style={{fontSize:13}}>Billed: <strong>${totalInv.toLocaleString()}</strong></span>
                      <span style={{fontSize:13}}>Paid: <strong style={{color:C.green}}>${totalPd.toLocaleString()}</strong></span>
                      <span style={{fontSize:13}}>Balance: <strong style={{color:bal>0?C.red:C.green}}>${bal.toLocaleString()}</strong></span>
                      <Btn small icon="⎙" onClick={()=>printSupplierSOA(sup,supplierInvoices,supplierPayments)}>Print SOA</Btn>
                    </div>
                  </div>
                  <Tbl heads={["Date","Type","Reference","Description","Debit (owed)","Credit (paid)","Balance"]}
                    rows={entries.map(e=>{
                      running+=e.debit-e.credit;
                      return [
                        e.date,
                        <Badge type={e.type==="invoice"?"warning":"success"}>{e.type==="invoice"?"Invoice":"Payment"}</Badge>,
                        <span style={{fontSize:12,fontFamily:"monospace"}}>{e.ref}</span>,
                        <span style={{fontSize:12,color:"#666"}}>{e.desc}</span>,
                        e.debit>0?<span style={{color:C.red,fontWeight:600}}>${e.debit.toLocaleString()}</span>:"—",
                        e.credit>0?<span style={{color:C.green,fontWeight:600}}>${e.credit.toLocaleString()}</span>:"—",
                        <span style={{fontWeight:600,color:running>0?C.red:C.green}}>${running.toLocaleString()}</span>
                      ];
                    })}
                  />
                </Card>
              );
            })}
        </>
      )}
    </>
  );
}

// ── Quotations ─────────────────────────────────────────────────
