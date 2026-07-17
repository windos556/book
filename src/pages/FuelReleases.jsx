import { useState } from "react";
import { C, sb, Card, Tbl, Btn, Fld, inp, Grid, DateRangeFilter, AirportSearch, LegsEditor, VolumeField, inDateRange } from "../components/ui";
import {
  createFuelRelease,
  confirmFuelRelease,
  deleteFuelRelease,
  insertNotification,
  getNextSORef
} from "../lib/supabase";
import { printFuelRelease, fmtVolume, apDisplay } from "../lib/docTemplates";

export default function FuelReleases({fuelReleases,setFuelReleases,serviceOrders,suppliers,prices,toast,userId}){
  const [showForm,setShowForm]=useState(false);
  const [saving,setSaving]=useState(false);
  const [dateFrom,setDateFrom]=useState(""); const [dateTo,setDateTo]=useState("");
  const [form,setForm]=useState({soRef:"",client:"",operator:"",airport:"DXB",icao:"",destinationIcao:"",supplier:"",aircraft:"",acType:"",volume:"",volumeUnit:"L",qtyByRequest:false,dateTime:"",flight:"",grade:"Jet A-1",destination:"",purpose:"PAX",handler:"ALL",legs:[]});

  // Auto-fill from linked Service Order when selected — keeps SO and Fuel Release in sync
  const onSORefChange=(soRef)=>{
    const so=serviceOrders.find(s=>s.id===soRef);
    if(so){
      setForm(f=>({...f,soRef,client:so.client,operator:so.operator||so.client||f.operator,airport:so.airport,icao:so.icao||f.icao,destinationIcao:so.destinationIcao||f.destinationIcao,
        supplier:so.supplier||f.supplier,acType:so.acType||f.acType,aircraft:so.aircraft||f.aircraft,
        purpose:so.purpose||f.purpose,handler:so.handler||f.handler,volume:so.volume||f.volume,volumeUnit:so.volumeUnit||f.volumeUnit,
        legs:(so.legs&&so.legs.length)?so.legs:f.legs}));
    } else {
      setForm(f=>({...f,soRef}));
    }
  };

  const create=async()=>{
    if(!form.aircraft){toast("Aircraft Reg is required","error");return;}
    if(!form.qtyByRequest&&!form.volume){toast("Enter a volume, or check 'As per Captain's Request'","error");return;}
    setSaving(true);
    try {
      const id = await getNextSORef();
      const fr={id,...form,volume:form.qtyByRequest?0:parseFloat(form.volume),status:"Pending"};
      const saved=await createFuelRelease(fr);
      setFuelReleases(prev=>[saved,...prev]);
      await insertNotification({id:`N${Date.now()}`,type:"action",title:"Fuel Release Issued",body:`${id} pending at ${form.airport} for ${form.aircraft}`,link:"fuel_releases"},userId);
      setShowForm(false); toast(`${id} issued`);
    } catch(e){toast(e.message,"error");}
    setSaving(false);
  };

  const confirm=async(id)=>{
    try {
      await confirmFuelRelease(id);
      setFuelReleases(prev=>prev.map(f=>f.id===id?{...f,status:"Completed"}:f));
      toast(`${id} confirmed`);
    } catch(e){ toast(`Confirm failed: ${e.message}`,"error"); }
  };

  const del=async(id)=>{
    try {
      await deleteFuelRelease(id);
      setFuelReleases(prev=>prev.filter(f=>f.id!==id));
      toast(`${id} deleted`);
    } catch(e){ toast(`Delete failed: ${e.message}`,"error"); }
  };

  return (
    <>
      <div style={{display:"flex",justifyContent:"space-between",marginBottom:20}}>
        <div><div style={{fontSize:18,fontWeight:700}}>Fuel Releases</div></div>
        <Btn primary onClick={()=>setShowForm(!showForm)}>+ Issue Release</Btn>
      </div>
      {showForm&&(
        <Card title="New Fuel Release" action={<Btn small onClick={()=>setShowForm(false)}>✕</Btn>}>
          <Grid cols={2}>
            <Fld label="Service Order"><select style={inp} value={form.soRef} onChange={e=>onSORefChange(e.target.value)}><option value="">— Select SO —</option>{serviceOrders.map(s=><option key={s.id}>{s.id}</option>)}</select></Fld>
            <Fld label="Client (billing)" required><input style={inp} value={form.client} onChange={e=>setForm(f=>({...f,client:e.target.value,operator:f.operator||e.target.value}))} placeholder="Fly Khiva Group"/></Fld>
            <Fld label="Operator (airline name on document)"><input style={inp} value={form.operator} onChange={e=>setForm(f=>({...f,operator:e.target.value}))} placeholder="e.g. FLY KHIVA"/></Fld>
            <Fld label="Airport"><AirportSearch value={form.airport} icaoValue={form.icao} onSelect={(iata,icao)=>setForm(f=>({...f,airport:iata,icao:icao||f.icao}))}/></Fld>
            <Fld label="ICAO Code"><input style={inp} value={form.icao} onChange={e=>setForm(f=>({...f,icao:e.target.value.toUpperCase()}))} placeholder="VHHH"/></Fld>
            <Fld label="Supplier"><input style={inp} value={form.supplier} onChange={e=>setForm(f=>({...f,supplier:e.target.value}))} placeholder="e.g. AFSC Refuelling Ltd"/></Fld>
            <Fld label="A/C Type"><input style={inp} value={form.acType} onChange={e=>setForm(f=>({...f,acType:e.target.value}))} placeholder="B763"/></Fld>
            <Fld label="Aircraft Reg" required><input style={inp} value={form.aircraft} onChange={e=>setForm(f=>({...f,aircraft:e.target.value}))} placeholder="A6-EMK"/></Fld>
            <div>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4}}>
                <label style={{fontSize:12,color:"#666"}}>Volume {form.qtyByRequest?"(optional)":""}</label>
                <label style={{display:"flex",alignItems:"center",gap:5,fontSize:11,color:"#666",cursor:"pointer"}}>
                  <input type="checkbox" checked={form.qtyByRequest} onChange={e=>setForm(f=>({...f,qtyByRequest:e.target.checked,volume:e.target.checked?"":f.volume}))}/>
                  As per Captain's Request
                </label>
              </div>
              {form.qtyByRequest
                ? <div style={{padding:"8px 10px",border:"1px solid #ddd",borderRadius:6,fontSize:13,color:"#888",background:"#f7f9fc"}}>AS PER CAPTAIN'S REQUEST</div>
                : <VolumeField liters={form.volume} unit={form.volumeUnit}
                    onUnitChange={u=>setForm(f=>({...f,volumeUnit:u}))} onLitersChange={v=>setForm(f=>({...f,volume:v}))} />}
            </div>
            <Fld label="Release Date/Time"><input style={inp} type="datetime-local" value={form.dateTime} onChange={e=>setForm(f=>({...f,dateTime:e.target.value}))}/></Fld>
            <Fld label="Flight / Callsign"><input style={inp} value={form.flight} onChange={e=>setForm(f=>({...f,flight:e.target.value}))} placeholder="2U8023/51"/></Fld>
            <Fld label="Fuel Grade"><select style={inp} value={form.grade} onChange={e=>setForm(f=>({...f,grade:e.target.value}))}><option>Jet A-1</option><option>Avgas 100LL</option></select></Fld>
            <Fld label="Destination (ICAO)"><input style={inp} value={form.destination} onChange={e=>setForm(f=>({...f,destination:e.target.value.toUpperCase()}))} placeholder="UACC"/></Fld>
            <Fld label="Flight Purpose"><select style={inp} value={form.purpose} onChange={e=>setForm(f=>({...f,purpose:e.target.value}))}><option>PAX</option><option>CARGO</option><option>FERRY</option><option>CHARTER</option></select></Fld>
            <Fld label="Handler"><input style={inp} value={form.handler} onChange={e=>setForm(f=>({...f,handler:e.target.value}))} placeholder="ALL"/></Fld>
            <LegsEditor legs={form.legs} onChange={legs=>setForm(f=>({...f,legs}))}/>
          </Grid>
          <div style={{display:"flex",gap:8,justifyContent:"flex-end"}}><Btn onClick={()=>setShowForm(false)}>Cancel</Btn><Btn primary loading={saving} onClick={create}>✓ Issue</Btn></div>
        </Card>
      )}
      <Card title="Fuel Releases" action={<DateRangeFilter from={dateFrom} to={dateTo} onFrom={setDateFrom} onTo={setDateTo} onClear={()=>{setDateFrom("");setDateTo("");}}/>}>
        <Tbl heads={["Release #","SO #","Airport","Supplier","Volume","Aircraft","Flight","Date/Time","Status","Actions"]}
          rows={fuelReleases.filter(f=>inDateRange(f.dateTime,dateFrom,dateTo)).map(f=>[f.id,f.soRef,apDisplay(f),f.supplier,f.qtyByRequest?<span style={{fontSize:11,color:"#888",fontStyle:"italic"}}>As per Captain's Request</span>:fmtVolume(f.volume,f.volumeUnit),f.aircraft,f.flight,f.dateTime,sb(f.status),
            <div style={{display:"flex",gap:3}}>
              <Btn small icon="⎙" onClick={()=>printFuelRelease(f)}>Print</Btn>
              {f.status==="Pending"&&<Btn small primary onClick={()=>confirm(f.id)}>✓ Confirm</Btn>}
              <Btn small danger onClick={()=>{if(window.confirm(`Delete ${f.id}?`))del(f.id);}}>✕</Btn>
            </div>
          ])}
        />
      </Card>
    </>
  );
}

// ── SOA / Ledger (standalone component so it can hold its own filter state) ──
