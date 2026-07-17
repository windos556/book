import { useState } from "react";
import { C, sb, Card, Tbl, Btn, Fld, inp, Grid, AirportSearch, LegsEditor, VolumeField } from "../components/ui";
import {
  createServiceOrder,
  updateServiceOrderStage,
  deleteServiceOrder,
  insertNotification,
  getNextSORef
} from "../lib/supabase";
import { fmtVolume, apDisplay } from "../lib/docTemplates";

export default function ServiceOrders({serviceOrders,setServiceOrders,clients,suppliers,prices,toast,userId,nav}){
  const [showForm,setShowForm]=useState(false);
  const [saving,setSaving]=useState(false);
  const [form,setForm]=useState({client:"",operator:"",airport:"DXB",icao:"",destinationIcao:"",supplier:"",volume:"",volumeUnit:"L",date:new Date().toISOString().slice(0,10),acType:"",aircraft:"",purpose:"PAX",handler:"ALL",legs:[]});
  const stages=["Quote","SO Created","PO to Supplier","Fuel Release","Delivery","Invoiced","Payment"];

  const create=async()=>{
    if(!form.client){toast("Select a client","error");return;}
    setSaving(true);
    try {
      const id = await getNextSORef();
      const so={id,client:form.client,operator:form.operator||form.client,airport:form.airport,icao:form.icao,destinationIcao:form.destinationIcao,supplier:form.supplier||"",date:form.date,volume:parseFloat(form.volume)||0,volumeUnit:form.volumeUnit,stage:"SO Created",acType:form.acType,aircraft:form.aircraft,purpose:form.purpose,handler:form.handler,legs:form.legs};
      const saved=await createServiceOrder(so);
      setServiceOrders(prev=>[saved,...prev]);
      await insertNotification({id:`N${Date.now()}`,type:"action",title:"New Service Order",body:`${id} for ${form.client} at ${form.airport}`,link:"service_orders"},userId);
      setShowForm(false); toast(`${id} created`);
    } catch(e){toast(e.message,"error");}
    setSaving(false);
  };

  const advance=async(id)=>{
    const order=serviceOrders.find(s=>s.id===id);
    const map={"SO Created":"PO to Supplier","PO to Supplier":"Fuel Release","Fuel Release":"Delivered","Delivered":"Invoiced","Invoiced":"Payment"};
    const next=map[order.stage]||order.stage;
    if(next===order.stage){toast("Already at final stage");return;}
    await updateServiceOrderStage(id,next);
    setServiceOrders(prev=>prev.map(s=>s.id===id?{...s,stage:next}:s));
    toast(`${id} → ${next}`);
  };

  const del=async(id)=>{
    try {
      await deleteServiceOrder(id);
      setServiceOrders(prev=>prev.filter(s=>s.id!==id));
      toast(`${id} deleted`);
    } catch(e){ toast(`Delete failed: ${e.message}`,"error"); }
  };

  return (
    <>
      <div style={{display:"flex",justifyContent:"space-between",marginBottom:20}}>
        <div><div style={{fontSize:18,fontWeight:700}}>Service Orders</div><div style={{fontSize:13,color:"#888"}}>Fulfilment pipeline</div></div>
        <Btn primary onClick={()=>setShowForm(!showForm)}>+ New Service Order</Btn>
      </div>
      <div style={{display:"flex",marginBottom:20,overflowX:"auto"}}>
        {stages.map((s,i)=>(
          <div key={s} style={{padding:"7px 14px",fontSize:12,border:"1px solid #ddd",display:"flex",alignItems:"center",gap:5,background:i<3?"#E1F5EE":i===3?"#E6F1FB":"#fff",color:i<3?"#085041":i===3?"#042C53":"#888",borderRadius:i===0?"8px 0 0 8px":i===stages.length-1?"0 8px 8px 0":0,borderLeft:i>0?"none":undefined}}>
            {i<3?"●":i===3?"◉":"○"} {s}
          </div>
        ))}
      </div>
      {showForm&&(
        <Card title="New Service Order" action={<Btn small onClick={()=>setShowForm(false)}>✕</Btn>}>
          <Grid cols={2}>
            <Fld label="Client" required><select style={inp} value={form.client} onChange={e=>setForm(f=>({...f,client:e.target.value,operator:f.operator||e.target.value}))}><option value="">— Select —</option>{clients.map(c=><option key={c.id}>{c.name}</option>)}</select></Fld>
            <Fld label="Operator (airline name on document)"><input style={inp} value={form.operator} onChange={e=>setForm(f=>({...f,operator:e.target.value}))} placeholder="e.g. FLY KHIVA"/></Fld>
            <Fld label="Airport"><AirportSearch value={form.airport} icaoValue={form.icao} onSelect={(iata,icao)=>setForm(f=>({...f,airport:iata,icao:icao||f.icao}))}/></Fld>
            <Fld label="ICAO Code"><input style={inp} value={form.icao} onChange={e=>setForm(f=>({...f,icao:e.target.value.toUpperCase()}))} placeholder="VHHH"/></Fld>
            <Fld label="Destination ICAO"><input style={inp} value={form.destinationIcao} onChange={e=>setForm(f=>({...f,destinationIcao:e.target.value.toUpperCase()}))} placeholder="UACC"/></Fld>
            <Fld label="Supplier (optional)"><input style={inp} value={form.supplier} onChange={e=>setForm(f=>({...f,supplier:e.target.value}))} placeholder="e.g. AFSC Refuelling Ltd"/></Fld>
            <VolumeField label="Volume (optional)" liters={form.volume} unit={form.volumeUnit}
              onUnitChange={u=>setForm(f=>({...f,volumeUnit:u}))} onLitersChange={v=>setForm(f=>({...f,volume:v}))} />
            <Fld label="A/C Type"><input style={inp} value={form.acType} onChange={e=>setForm(f=>({...f,acType:e.target.value}))} placeholder="B763"/></Fld>
            <Fld label="A/C Reg."><input style={inp} value={form.aircraft} onChange={e=>setForm(f=>({...f,aircraft:e.target.value}))} placeholder="UK67014"/></Fld>
            <Fld label="Flight Purpose"><select style={inp} value={form.purpose} onChange={e=>setForm(f=>({...f,purpose:e.target.value}))}><option>PAX</option><option>CARGO</option><option>FERRY</option><option>CHARTER</option></select></Fld>
            <Fld label="Handler"><input style={inp} value={form.handler} onChange={e=>setForm(f=>({...f,handler:e.target.value}))} placeholder="ALL"/></Fld>
            <Fld label="Date"><input style={inp} type="date" value={form.date} onChange={e=>setForm(f=>({...f,date:e.target.value}))}/></Fld>
            <LegsEditor legs={form.legs} onChange={legs=>setForm(f=>({...f,legs}))}/>
          </Grid>
          <div style={{display:"flex",gap:8,justifyContent:"flex-end"}}><Btn onClick={()=>setShowForm(false)}>Cancel</Btn><Btn primary loading={saving} onClick={create}>✓ Create SO</Btn></div>
        </Card>
      )}
      <Card>
        <Tbl heads={["SO #","Client","Airport","Supplier","Volume","Date","Stage","Actions"]}
          rows={serviceOrders.map(s=>[s.id,s.client,apDisplay(s),s.supplier,fmtVolume(s.volume,s.volumeUnit),s.date,sb(s.stage),
            <div style={{display:"flex",gap:3}}>
              <Btn small primary onClick={()=>advance(s.id)}>Advance →</Btn>
              {s.stage==="Fuel Release"&&<Btn small onClick={()=>nav("fuel_releases")}>Fuel Release</Btn>}
              {s.stage==="Delivered"&&<Btn small onClick={()=>nav("invoices")}>Invoice</Btn>}
              <Btn small danger onClick={()=>{if(window.confirm(`Delete ${s.id}?`))del(s.id);}}>✕</Btn>
            </div>
          ])}
        />
      </Card>
    </>
  );
}

// ── Fuel Releases ─────────────────────────────────────────────
