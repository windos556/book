import { C, MetricCard, Card, Grid } from "../components/ui";
import { invoiceTotal, invoicePaidAmount } from "../lib/docTemplates";

export default function Analytics({invoices,expenses,serviceOrders,fuelReleases,prices,allocations=[],clients=[]}){
  const rev=invoices.reduce((s,i)=>s+invoiceTotal(i),0);
  const totalPaid=invoices.reduce((s,i)=>s+invoicePaidAmount(i.id,allocations),0);
  const outstanding=rev-totalPaid;
  // Fuel cost = supplier cost * volume across all invoices
  const fuelCost=invoices.reduce((s,i)=>s+(i.supplierCost>0?i.volume*i.supplierCost:0),0);
  // Operating expenses from expenses table (exclude fuel cost category to avoid double-count)
  const opEx=expenses.filter(e=>e.category!=="Fuel Cost").reduce((s,e)=>s+e.amount,0);
  const totalCosts=fuelCost+opEx;
  const profit=rev-totalCosts;
  // Agent margin = (clientRate - supplierCost) / clientRate, only on invoices with both rates
  const mgnInvs=invoices.filter(i=>i.clientRate>0&&i.supplierCost>0);
  const avgMgn=mgnInvs.length>0?mgnInvs.reduce((s,i)=>s+((i.clientRate-i.supplierCost)/i.clientRate*100),0)/mgnInvs.length:0;
  // Total agent margin $ = sum of (clientRate - supplierCost) * volume on priced invoices
  const totalAgentMargin=invoices.reduce((s,i)=>s+(i.clientRate>0&&i.supplierCost>0?i.volume*(i.clientRate-i.supplierCost):0),0);
  // Build last 6 months of real revenue from invoices
  const now=new Date();
  const last6=Array.from({length:6},(_,k)=>{const d=new Date(now.getFullYear(),now.getMonth()-5+k,1);return{year:d.getFullYear(),month:d.getMonth(),label:d.toLocaleString("en",{month:"short"})+" "+String(d.getFullYear()).slice(2)};});
  const revData=last6.map(({year,month})=>invoices.filter(i=>{if(!i.date)return false;const d=new Date(i.date);return d.getFullYear()===year&&d.getMonth()===month;}).reduce((s,i)=>s+invoiceTotal(i),0));
  const months=last6.map(m=>m.label);
  const maxV=Math.max(...revData,1000);

  return (
    <>
      <div style={{fontSize:18,fontWeight:700,marginBottom:20}}>Analytics & KPIs</div>
      <Grid cols={4}>
        <MetricCard label="Total Revenue"    value={`$${(rev/1000).toFixed(0)}K`}    up accent={C.blue}/>
        <MetricCard label="Outstanding"      value={`$${(outstanding/1000).toFixed(0)}K`} accent={outstanding>0?C.red:C.green}/>
        <MetricCard label="Agent Margin"     value={`$${(totalAgentMargin/1000).toFixed(0)}K`} up accent={C.green}/>
        <MetricCard label="Avg Margin %"     value={`${avgMgn.toFixed(1)}%`}        up accent={C.purple}/>
      </Grid>
      <Card title="Revenue Trend — Last 6 Months">
        <div style={{display:"flex",alignItems:"flex-end",gap:8,height:180,paddingBottom:24}}>
          <div style={{display:"flex",flexDirection:"column",justifyContent:"space-between",height:156,marginRight:4,fontSize:10,color:"#bbb",textAlign:"right"}}>
            {[1,0.75,0.5,0.25,0].map(f=><span key={f}>${maxV>0?(maxV*f/1000).toFixed(0)+"K":"0"}</span>)}
          </div>
          {months.map((m,i)=>(
            <div key={m} style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center"}}>
              <div style={{width:"100%",height:156,display:"flex",alignItems:"flex-end",justifyContent:"center"}}>
                <div style={{width:"70%",background:C.blue,borderRadius:"3px 3px 0 0",height:`${revData[i]/maxV*100}%`,transition:"height .4s ease"}} title={`$${(revData[i]/1000).toFixed(0)}K`}/>
              </div>
              <div style={{fontSize:11,color:"#999",marginTop:4}}>{m}</div>
            </div>
          ))}
        </div>
      </Card>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16}}>
        <Card title="Revenue by Airport">
          {[...new Set(invoices.map(i=>i.airport).filter(Boolean))].sort().map(a=>{const r=invoices.filter(i=>i.airport===a).reduce((s,i)=>s+invoiceTotal(i),0);if(!r)return null;return(
            <div key={a} style={{display:"flex",alignItems:"center",gap:10,padding:"7px 0",fontSize:13}}>
              <div style={{width:36,color:"#666",fontWeight:500}}>{a}</div>
              <div style={{flex:1,height:10,background:"#f2f2f2",borderRadius:99,overflow:"hidden"}}><div style={{width:`${(r/rev*100).toFixed(0)}%`,height:"100%",background:C.blue,borderRadius:99}}/></div>
              <div style={{minWidth:60,textAlign:"right",fontWeight:600,fontSize:12}}>${(r/1000).toFixed(0)}K</div>
            </div>
          );})}
        </Card>
        <Card title="P&L Summary">
          {[["Total Revenue",`$${rev.toLocaleString()}`,"#111"],["Fuel Costs",`($${fuelCost.toLocaleString()})`,C.red],["Operating Expenses",`($${opEx.toLocaleString()})`,C.amber],["Net Profit",`$${profit.toLocaleString()}`,profit>=0?C.green:C.red]].map(([k,v,c])=>(
            <div key={k} style={{display:"flex",justifyContent:"space-between",padding:"7px 0",borderBottom:"1px solid #f2f2f2",fontSize:13}}>
              <span style={{color:"#666"}}>{k}</span><strong style={{color:c}}>{v}</strong>
            </div>
          ))}
          <div style={{display:"flex",justifyContent:"space-between",padding:"10px 0 0",fontWeight:700}}><span>Net Margin</span><span style={{color:profit>=0?C.green:C.red}}>{rev>0?((profit/rev)*100).toFixed(1):0}%</span></div><div style={{display:"flex",justifyContent:"space-between",padding:"4px 0 0",fontSize:12,color:"#888"}}><span>Agent Margin</span><span>${totalAgentMargin.toLocaleString()} ({rev>0?((totalAgentMargin/rev)*100).toFixed(1):0}%)</span></div>
        </Card>
      </div>
    </>
  );
}
// ── PDF Import Page ───────────────────────────────────────────
