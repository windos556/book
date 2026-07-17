import { useState } from "react";
import { Badge, MetricCard, Card, Tbl, Btn, Fld, inp, Grid } from "../components/ui";
import {
  createExpense,
  deleteExpense
} from "../lib/supabase";

export default function Expenses({expenses,setExpenses,toast}){
  const [showForm,setShowForm]=useState(false);
  const [saving,setSaving]=useState(false);
  const [form,setForm]=useState({date:new Date().toISOString().slice(0,10),category:"Fuel Cost",vendor:"",description:"",amount:"",ref:""});
  const create=async()=>{
    if(!form.vendor||!form.amount){toast("Vendor & amount required","error");return;}
    setSaving(true);
    const id=`EXP-${Date.now()}`;
    try{const saved=await createExpense({id,...form,amount:parseFloat(form.amount)});setExpenses(prev=>[saved,...prev]);setShowForm(false);toast(`${id} recorded`);}
    catch(e){toast(e.message,"error");} setSaving(false);
  };
  const del=async(id)=>{try{await deleteExpense(id);setExpenses(prev=>prev.filter(e=>e.id!==id));toast("Removed");}catch(e){toast(`Delete failed: ${e.message}`,"error");}};
  const total=expenses.reduce((s,e)=>s+e.amount,0);
  return (
    <>
      <div style={{display:"flex",justifyContent:"space-between",marginBottom:20}}><div style={{fontSize:18,fontWeight:700}}>Expenses</div><Btn primary onClick={()=>setShowForm(!showForm)}>+ Add</Btn></div>
      <Grid cols={3}><MetricCard label="Total" value={`$${total.toLocaleString()}`}/><MetricCard label="Fuel Costs" value={`$${expenses.filter(e=>e.category==="Fuel Cost").reduce((s,e)=>s+e.amount,0).toLocaleString()}`}/><MetricCard label="Operating" value={`$${expenses.filter(e=>e.category!=="Fuel Cost").reduce((s,e)=>s+e.amount,0).toLocaleString()}`}/></Grid>
      {showForm&&<Card title="New Expense" action={<Btn small onClick={()=>setShowForm(false)}>✕</Btn>}>
        <Grid cols={2}>
          <Fld label="Date"><input style={inp} type="date" value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))}/></Fld>
          <Fld label="Category"><select style={inp} value={form.category} onChange={e=>setForm(f=>({...f,category:e.target.value}))}><option>Fuel Cost</option><option>Airport Fee</option><option>Logistics</option><option>Admin</option></select></Fld>
          <Fld label="Vendor" required><input style={inp} value={form.vendor} onChange={e=>setForm(f=>({...f,vendor:e.target.value}))}/></Fld>
          <Fld label="Amount ($)" required><input style={inp} type="number" value={form.amount} onChange={e=>setForm(f=>({...f,amount:e.target.value}))}/></Fld>
          <Fld label="Description"><input style={inp} value={form.description} onChange={e=>setForm(f=>({...f,description:e.target.value}))}/></Fld>
          <Fld label="Reference"><input style={inp} value={form.ref} onChange={e=>setForm(f=>({...f,ref:e.target.value}))}/></Fld>
        </Grid>
        <div style={{display:"flex",gap:8,justifyContent:"flex-end"}}><Btn onClick={()=>setShowForm(false)}>Cancel</Btn><Btn primary loading={saving} onClick={create}>✓ Record</Btn></div>
      </Card>}
      <Card><Tbl heads={["Date","Category","Vendor","Description","Amount","Ref","Actions"]}
        rows={expenses.map(e=>[e.date,<Badge type="gray">{e.category}</Badge>,e.vendor,e.description,<strong>${e.amount?.toLocaleString()}</strong>,e.ref,
          <Btn small danger onClick={()=>{if(window.confirm("Delete?"))del(e.id);}}>✕</Btn>
        ])}
      /></Card>
    </>
  );
}

// ── Analytics ─────────────────────────────────────────────────
