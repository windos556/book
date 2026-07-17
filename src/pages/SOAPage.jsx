import { useState } from "react";
import { C, sb, MetricCard, Card, Tbl, Btn, inp, Grid, DateRangeFilter, inDateRange } from "../components/ui";
import { printSOA, invoiceTotal, invoicePaidAmount, fullInvoiceStatus } from "../lib/docTemplates";
import { dlCSV } from "../lib/csv";

export default function SOAPage({invoices,clients,allocations,payments,lockedClient=null}){
  const [client,setClient]=useState(lockedClient||"All");
  const [dateFrom,setDateFrom]=useState(""); const [dateTo,setDateTo]=useState("");

  const scoped = lockedClient
    ? invoices.filter(i=>i.client===lockedClient)
    : (client==="All" ? invoices : invoices.filter(i=>i.client===client));
  const filtered = scoped.filter(i=>inDateRange(i.date,dateFrom,dateTo));

  const totalBilled=filtered.reduce((s,i)=>s+invoiceTotal(i),0);
  const totalPaid=filtered.reduce((s,i)=>s+invoicePaidAmount(i.id,allocations),0);

  return (
    <>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:20,flexWrap:"wrap",gap:10}}>
        <div><div style={{fontSize:18,fontWeight:700}}>{lockedClient?"My Statement":"SOA / Ledger"}</div></div>
        <div style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap"}}>
          {!lockedClient && (
            <select style={{...inp,width:"auto"}} value={client} onChange={e=>setClient(e.target.value)}>
              <option value="All">All Clients</option>
              {clients.map(c=><option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
          )}
          <DateRangeFilter from={dateFrom} to={dateTo} onFrom={setDateFrom} onTo={setDateTo} onClear={()=>{setDateFrom("");setDateTo("");}}/>
          <Btn onClick={()=>dlCSV(["Date","Invoice","Total","Paid","Status"],filtered.map(i=>[i.date,i.id,`$${invoiceTotal(i).toFixed(0)}`,`$${invoicePaidAmount(i.id,allocations).toFixed(0)}`,fullInvoiceStatus(i,allocations,clients.find(c=>c.name===i.client))]),"soa.csv")}>⬇ Export CSV</Btn>
        </div>
      </div>
      <Grid cols={3}>
        <MetricCard label="Total Billed"  value={`$${totalBilled.toLocaleString()}`}/>
        <MetricCard label="Total Paid"    value={`$${totalPaid.toLocaleString()}`}/>
        <MetricCard label="Outstanding"   value={`$${(totalBilled-totalPaid).toLocaleString()}`}/>
      </Grid>
      {!lockedClient && (
        <Card title="Statement of Account — Print by Client">
          <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
            {clients.map(c=>(
              <Btn key={c.id} small icon="⎙" onClick={()=>printSOA(c.name,invoices,c.creditLimit||100000,c,allocations,payments)}>{c.name}</Btn>
            ))}
            {clients.length===0&&<span style={{color:"#999",fontSize:13}}>Add clients first to print their SOA.</span>}
          </div>
        </Card>
      )}
      {lockedClient && (
        <div style={{marginBottom:16}}>
          <Btn icon="⎙" onClick={()=>{
            const c=clients.find(c=>c.name===lockedClient);
            printSOA(lockedClient,invoices,c?.creditLimit||100000,c,allocations,payments);
          }}>Print My Statement</Btn>
        </div>
      )}
      <Card title="Ledger">
        <Tbl heads={client==="All"&&!lockedClient
          ? ["Date","Client","Description","Total","Paid","Remaining","Status","Payment Notes"]
          : ["Date","Description","Total","Paid","Remaining","Status","Payment Notes"]}
          rows={filtered.map(i=>{
            const amt=invoiceTotal(i);
            const paid=invoicePaidAmount(i.id,allocations);
            const remaining=Math.max(0,amt-paid);
            const clientObj=clients.find(c=>c.name===i.client);
            const invAllocs=allocations.filter(a=>a.invoiceId===i.id);
            const noteText=invAllocs.map(a=>{
              const p=payments.find(p=>p.id===a.paymentId);
              const d=p?new Date(p.date).toLocaleDateString("en-GB",{day:"2-digit",month:"short"}):"";
              return `$${a.amount.toLocaleString()} on ${d}`;
            }).join(", ")||"—";
            const row=[i.date];
            if(client==="All"&&!lockedClient) row.push(i.client);
            row.push(`${i.id} — ${i.airport}`,`$${amt.toLocaleString()}`,paid>0?`$${paid.toLocaleString()}`:"—",
              remaining>0?<span style={{color:C.red,fontWeight:600}}>${remaining.toLocaleString()}</span>:<span style={{color:C.green}}>$0</span>,
              sb(fullInvoiceStatus(i,allocations,clientObj)),<span style={{fontSize:11,color:"#888"}}>{noteText}</span>);
            return row;
          })}
        />
        {filtered.length===0&&<div style={{color:"#999",fontSize:13,padding:8}}>No invoices match this filter.</div>}
      </Card>
    </>
  );
}

// ── Supplier Ledger (bills received + payments made to suppliers) ─
