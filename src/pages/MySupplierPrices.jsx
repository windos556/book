import { useState } from "react";
import { Badge, Card, Tbl, Btn, Fld, inp, Grid, AirportSearch, UnitToggle } from "../components/ui";
import {
  createSupplierPrice,
  deleteSupplierPrice
} from "../lib/supabase";

export default function MySupplierPrices({supplierPrices,setSupplierPrices,linkedSupplier,toast}){
  const [form,setForm]=useState({airport:"",icao:"",cost:"",unit:"L",validity:"",notes:"",remarks:"INTL FLTS"});
  const [saving,setSaving]=useState(false);

  const mine = supplierPrices.filter(p=>p.supplier===linkedSupplier);

  const submit=async()=>{
    if(!form.airport||!form.cost){toast("Airport & cost required","error");return;}
    setSaving(true);
    try{
      const saved=await createSupplierPrice({...form,supplier:linkedSupplier,cost:parseFloat(form.cost),status:"pending",submittedBy:linkedSupplier});
      setSupplierPrices(prev=>[...prev,saved]);
      setForm({airport:"",icao:"",cost:"",unit:"L",validity:"",notes:"",remarks:"INTL FLTS"});
      toast("Price submitted — pending admin approval");
    }catch(e){toast(e.message,"error");}
    setSaving(false);
  };

  const del=async(id)=>{
    try{await deleteSupplierPrice(id);setSupplierPrices(prev=>prev.filter(p=>p.id!==id));toast("Removed");}
    catch(e){toast(e.message,"error");}
  };

  if(!linkedSupplier){
    return <div style={{padding:20,color:"#888"}}>Your account isn't linked to a supplier yet — contact admin to set this up.</div>;
  }

  return (
    <>
      <div style={{fontSize:18,fontWeight:700,marginBottom:4}}>My Prices</div>
      <div style={{fontSize:13,color:"#888",marginBottom:20}}>{linkedSupplier} — submitted prices go in as pending until admin approves them.</div>

      <Card title="Submit a Price">
        <Grid cols={3}>
          <Fld label="Airport" required><AirportSearch value={form.airport} icaoValue={form.icao} onSelect={(iata,icao)=>setForm(f=>({...f,airport:iata,icao:icao||f.icao}))}/></Fld>
          <Fld label="ICAO Code"><input style={inp} value={form.icao} onChange={e=>setForm(f=>({...f,icao:e.target.value.toUpperCase()}))} placeholder="VHHH"/></Fld>
          <Fld label="Cost" required>
            <div style={{display:"flex",gap:6}}>
              <input style={inp} type="number" step="0.001" value={form.cost} onChange={e=>setForm(f=>({...f,cost:e.target.value}))} placeholder="3.10"/>
              <UnitToggle unit={form.unit} onChange={u=>setForm(f=>({...f,unit:u}))}/>
            </div>
          </Fld>
          <Fld label="Validity"><input style={inp} value={form.validity} onChange={e=>setForm(f=>({...f,validity:e.target.value}))} placeholder="01-30 JUNE"/></Fld>
          <Fld label="Notes" style={{gridColumn:"span 3"}}><input style={inp} value={form.notes} onChange={e=>setForm(f=>({...f,notes:e.target.value}))} placeholder="Optional notes"/></Fld>
          <Fld label="Remarks" style={{gridColumn:"span 3"}}><input style={inp} value={form.remarks} onChange={e=>setForm(f=>({...f,remarks:e.target.value}))} placeholder="INTL FLTS"/></Fld>
        </Grid>
        <div style={{display:"flex",justifyContent:"flex-end"}}><Btn primary loading={saving} onClick={submit}>+ Submit Price</Btn></div>
      </Card>

      <Card title="My Submitted Prices">
        <Tbl heads={["Airport","ICAO","Cost","Validity","Remarks","Status","Actions"]}
          rows={mine.map(p=>[
            <strong>{p.airport}</strong>,p.icao||"—",
            `$${p.cost}/${p.unit}`,
            p.validity||"—",
            <span style={{fontSize:11,color:"#888"}}>{p.remarks||"—"}</span>,
            p.status==="pending"?<Badge type="warning">Pending Approval</Badge>:<Badge type="success">Approved</Badge>,
            <Btn small danger onClick={()=>{if(window.confirm("Remove this price?"))del(p.id);}}>✕</Btn>
          ])}
        />
        {mine.length===0&&<div style={{color:"#999",fontSize:13,padding:8}}>No prices submitted yet — add one above.</div>}
      </Card>
    </>
  );
}

