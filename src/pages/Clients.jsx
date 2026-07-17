import { useState } from "react";
import { C, Badge, Card, Tbl, Btn, Fld, inp, Grid } from "../components/ui";
import {
  createClientRecord,
  deleteClient
} from "../lib/supabase";

export default function Clients({clients,setClients,toast,setEmailModal}){
  const [showForm,setShowForm]=useState(false);
  const [saving,setSaving]=useState(false);
  const [form,setForm]=useState({name:"",contact:"",email:"",phone:"",paymentTerms:"Net 7"});
  const create=async()=>{
    if(!form.name||!form.email){toast("Name & email required","error");return;}
    setSaving(true);
    const id=`C${Date.now()}`;
    try{const saved=await createClientRecord({id,...form,airports:[]});setClients(prev=>[...prev,saved]);setShowForm(false);toast(`${form.name} added`);}
    catch(e){toast(e.message,"error");} setSaving(false);
  };
  const del=async(id)=>{try{await deleteClient(id);setClients(prev=>prev.filter(c=>c.id!==id));toast("Removed");}catch(e){toast(`Delete failed: ${e.message}`,"error");}};
  return (
    <>
      <div style={{display:"flex",justifyContent:"space-between",marginBottom:20}}><div style={{fontSize:18,fontWeight:700}}>Clients</div><Btn primary onClick={()=>setShowForm(!showForm)}>+ Add Client</Btn></div>
      {showForm&&<Card title="New Client" action={<Btn small onClick={()=>setShowForm(false)}>✕</Btn>}>
        <Grid cols={2}>
          <Fld label="Company Name" required><input style={inp} value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))}/></Fld>
          <Fld label="Contact"><input style={inp} value={form.contact} onChange={e=>setForm(f=>({...f,contact:e.target.value}))}/></Fld>
          <Fld label="Email" required><input style={inp} type="email" value={form.email} onChange={e=>setForm(f=>({...f,email:e.target.value}))}/></Fld>
          <Fld label="Phone"><input style={inp} value={form.phone} onChange={e=>setForm(f=>({...f,phone:e.target.value}))}/></Fld>
          <Fld label="Payment Terms"><select style={inp} value={form.paymentTerms} onChange={e=>setForm(f=>({...f,paymentTerms:e.target.value}))}><option>Net 7</option><option>Net 15</option><option>Net 30</option><option>Net 45</option><option>Net 60</option><option>Prepaid</option></select></Fld>
        </Grid>
        <div style={{display:"flex",gap:8,justifyContent:"flex-end"}}><Btn onClick={()=>setShowForm(false)}>Cancel</Btn><Btn primary loading={saving} onClick={create}>✓ Add</Btn></div>
      </Card>}
      <Card><Tbl heads={["ID","Company","Contact","Email","Terms","Actions"]}
        rows={clients.map(c=>[c.id,<strong>{c.name}</strong>,c.contact,c.email,<Badge type="gray">{c.paymentTerms}</Badge>,
          <div style={{display:"flex",gap:3}}>
            <Btn small onClick={()=>setEmailModal({to:c.email,subject:`Message — ${c.name}`,body:`Communication to ${c.name}`,type:"client"})}>Email</Btn>
            <Btn small danger onClick={()=>{if(window.confirm(`Remove ${c.name}?`))del(c.id);}}>✕</Btn>
          </div>
        ])}
      /></Card>
    </>
  );
}

// ── User Management (super-admin only: taha.tutcs@gmail.com) ──
