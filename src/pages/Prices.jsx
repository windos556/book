import { useState } from "react";
import { C, Card, Tbl, Btn, Fld, inp, Grid, DateRangeFilter, AirportSearch, UnitToggle, inDateRange } from "../components/ui";
import {
  createSupplierPrice,
  deleteSupplierPrice,
  approveSupplierPrice,
  createClientPrice,
  deleteClientPrice
} from "../lib/supabase";

export default function Prices({supplierPrices,setSupplierPrices,clientPrices,setClientPrices,suppliers,toast}){
  const [spForm,setSpForm]=useState({airport:"",icao:"",supplier:"",cost:"",unit:"L",validity:"",notes:"",remarks:"INTL FLTS"});
  const [cpForm,setCpForm]=useState({airport:"",icao:"",rate:"",unit:"L",validity:"",notes:"",remarks:"INTL FLTS"});
  const [savingSp,setSavingSp]=useState(false);
  const [savingCp,setSavingCp]=useState(false);
  const [spDateFrom,setSpDateFrom]=useState(""); const [spDateTo,setSpDateTo]=useState("");
  const [cpDateFrom,setCpDateFrom]=useState(""); const [cpDateTo,setCpDateTo]=useState("");
  const [cmpSupplier,setCmpSupplier]=useState("All");
  const [cmpAirport,setCmpAirport]=useState("All");

  const addSupplierPrice=async()=>{
    if(!spForm.airport||!spForm.supplier||!spForm.cost){toast("Airport, supplier & cost required","error");return;}
    setSavingSp(true);
    try{
      const saved=await createSupplierPrice({...spForm,cost:parseFloat(spForm.cost)});
      setSupplierPrices(prev=>[...prev,saved]);
      setSpForm({airport:"",icao:"",supplier:"",cost:"",unit:"L",validity:"",notes:"",remarks:"INTL FLTS"});
      toast(`Supplier price added for ${spForm.airport}`);
    }catch(e){toast(e.message,"error");}
    setSavingSp(false);
  };
  const delSupplierPrice=async(id)=>{
    try{await deleteSupplierPrice(id);setSupplierPrices(prev=>prev.filter(p=>p.id!==id));toast("Removed");}
    catch(e){toast(e.message,"error");}
  };
  const approveSp=async(id)=>{
    try{const saved=await approveSupplierPrice(id);setSupplierPrices(prev=>prev.map(p=>p.id===id?saved:p));toast("Price approved");}
    catch(e){toast(e.message,"error");}
  };

  const addClientPrice=async()=>{
    if(!cpForm.airport||!cpForm.rate){toast("Airport & rate required","error");return;}
    setSavingCp(true);
    try{
      const saved=await createClientPrice({...cpForm,rate:parseFloat(cpForm.rate)});
      setClientPrices(prev=>[...prev,saved]);
      setCpForm({airport:"",icao:"",rate:"",unit:"L",validity:"",notes:"",remarks:"INTL FLTS"});
      toast(`Client price added for ${cpForm.airport}`);
    }catch(e){toast(e.message,"error");}
    setSavingCp(false);
  };
  const delClientPrice=async(id)=>{
    try{await deleteClientPrice(id);setClientPrices(prev=>prev.filter(p=>p.id!==id));toast("Removed");}
    catch(e){toast(e.message,"error");}
  };

  return (
    <>
      <div style={{marginBottom:20}}><div style={{fontSize:18,fontWeight:700}}>Price Settings</div><div style={{fontSize:13,color:"#888"}}>Supplier costs (multiple suppliers per airport) and your client selling price</div></div>

      <Card title="Add Supplier Price">
        <Grid cols={3}>
          <Fld label="Airport" required><AirportSearch value={spForm.airport} icaoValue={spForm.icao} onSelect={(iata,icao)=>setSpForm(f=>({...f,airport:iata,icao:icao||f.icao}))}/></Fld>
          <Fld label="ICAO Code"><input style={inp} value={spForm.icao} onChange={e=>setSpForm(f=>({...f,icao:e.target.value.toUpperCase()}))} placeholder="VHHH"/></Fld>
          <Fld label="Supplier" required><select style={inp} value={spForm.supplier} onChange={e=>setSpForm(f=>({...f,supplier:e.target.value}))}><option value="">— Select —</option>{suppliers.map(s=><option key={s.id}>{s.name}</option>)}</select></Fld>
          <Fld label="Cost" required>
            <div style={{display:"flex",gap:6}}>
              <input style={inp} type="number" step="0.001" value={spForm.cost} onChange={e=>setSpForm(f=>({...f,cost:e.target.value}))} placeholder="4.32"/>
              <UnitToggle unit={spForm.unit} onChange={u=>setSpForm(f=>({...f,unit:u}))}/>
            </div>
          </Fld>
          <Fld label="Validity"><input style={inp} value={spForm.validity} onChange={e=>setSpForm(f=>({...f,validity:e.target.value}))} placeholder="01-30 JUNE"/></Fld>
          <Fld label="Notes" style={{gridColumn:"span 2"}}><input style={inp} value={spForm.notes} onChange={e=>setSpForm(f=>({...f,notes:e.target.value}))} placeholder="Min hydrant fee 250 USD"/></Fld>
          <Fld label="Remarks (reused on every quotation for this airport)"><input style={inp} value={spForm.remarks} onChange={e=>setSpForm(f=>({...f,remarks:e.target.value}))} placeholder="INTL FLTS"/></Fld>
        </Grid>
        <div style={{display:"flex",justifyContent:"flex-end"}}><Btn primary loading={savingSp} onClick={addSupplierPrice}>+ Add Supplier Price</Btn></div>
      </Card>

      {supplierPrices.some(p=>p.status==="pending") && (
        <Card title="⏳ Pending Supplier-Submitted Prices">
          <Tbl heads={["Airport","ICAO","Supplier","Cost","Validity","Remarks","Actions"]}
            rows={supplierPrices.filter(p=>p.status==="pending").map(p=>[
              <strong>{p.airport}</strong>,p.icao||"—",p.supplier,
              `$${p.cost}/${p.unit}`,
              p.validity||"—",
              <span style={{fontSize:11,color:"#888"}}>{p.remarks||"—"}</span>,
              <div style={{display:"flex",gap:3}}>
                <Btn small primary onClick={()=>approveSp(p.id)}>✓ Approve</Btn>
                <Btn small danger onClick={()=>{if(window.confirm("Reject and remove this submission?"))delSupplierPrice(p.id);}}>✕ Reject</Btn>
              </div>
            ])}
          />
        </Card>
      )}

      <Card title="Supplier Comparison — by Airport">
        <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center",marginBottom:14}}>
          <span style={{fontSize:12,color:"#666",fontWeight:500}}>Filter:</span>
          <select style={{...inp,width:"auto",fontSize:12}} value={cmpSupplier} onChange={e=>setCmpSupplier(e.target.value)}>
            <option value="All">All Suppliers</option>
            {[...new Set(supplierPrices.filter(p=>p.status!=="pending").map(p=>p.supplier))].sort().map(s=><option key={s}>{s}</option>)}
          </select>
          <select style={{...inp,width:"auto",fontSize:12}} value={cmpAirport} onChange={e=>setCmpAirport(e.target.value)}>
            <option value="All">All Airports</option>
            {[...new Set(supplierPrices.filter(p=>p.status!=="pending").map(p=>p.airport))].sort().map(a=><option key={a}>{a}</option>)}
          </select>
          {(cmpSupplier!=="All"||cmpAirport!=="All")&&<button onClick={()=>{setCmpSupplier("All");setCmpAirport("All");}} style={{fontSize:11,color:"#e05",background:"none",border:"none",cursor:"pointer",padding:"2px 6px"}}>✕ Clear</button>}
        </div>
        {(()=>{
          const byAirport={};
          supplierPrices
            .filter(p=>p.status!=="pending")
            .filter(p=>cmpSupplier==="All"||p.supplier===cmpSupplier)
            .filter(p=>cmpAirport==="All"||p.airport===cmpAirport)
            .forEach(p=>{
            const key=`${p.icao||""}/${p.airport}`;
            if(!byAirport[key])byAirport[key]={airport:p.airport,icao:p.icao,rows:[]};
            byAirport[key].rows.push(p);
          });
          const groups=Object.values(byAirport).sort((a,b)=>a.airport.localeCompare(b.airport));
          if(groups.length===0)return <div style={{color:"#999",fontSize:13,padding:8}}>No prices match this filter.</div>;
          return groups.map(g=>{
            const cheapestId=g.rows.reduce((min,r)=>r.cost<(min?.cost??Infinity)?r:min,null)?.id;
            return (
              <div key={g.airport+g.icao} style={{marginBottom:18}}>
                <div style={{fontWeight:700,fontSize:13,marginBottom:6}}>{g.icao?`${g.icao}/`:""}{g.airport}</div>
                <Tbl heads={["Supplier","Cost","Validity","Notes"]}
                  rows={g.rows.sort((a,b)=>a.cost-b.cost).map(r=>[
                    <span style={{fontWeight:r.id===cheapestId?700:400,color:r.id===cheapestId?C.green:"#222"}}>{r.supplier}{r.id===cheapestId?" ✓ lowest":""}</span>,
                    `$${r.cost}/${r.unit}`,
                    r.validity||"—",
                    <span style={{fontSize:11,color:"#888"}}>{r.notes||"—"}</span>,
                  ])}
                />
              </div>
            );
          });
        })()}
      </Card>

      <Card title="Supplier Prices" action={<DateRangeFilter from={spDateFrom} to={spDateTo} onFrom={setSpDateFrom} onTo={setSpDateTo} onClear={()=>{setSpDateFrom("");setSpDateTo("");}}/>}>
        <Tbl heads={["Airport","ICAO","Supplier","Cost","Validity","Notes","Remarks","Actions"]}
          rows={supplierPrices.filter(p=>p.status!=="pending"&&inDateRange(p.createdAt,spDateFrom,spDateTo)).map(p=>[
            <strong>{p.airport}</strong>,p.icao||"—",p.supplier,
            `$${p.cost}/${p.unit}`,
            p.validity||"—",
            <span style={{fontSize:11,color:"#888"}}>{p.notes||"—"}</span>,
            <span style={{fontSize:11,color:"#888"}}>{p.remarks||"—"}</span>,
            <Btn small danger onClick={()=>{if(window.confirm("Remove this price?"))delSupplierPrice(p.id);}}>✕</Btn>
          ])}
        />
        {supplierPrices.filter(p=>p.status!=="pending").length===0&&<div style={{color:"#999",fontSize:13,padding:8}}>No supplier prices yet — add one above.</div>}
      </Card>

      <Card title="Add Client Price (your selling price)">
        <Grid cols={3}>
          <Fld label="Airport" required><AirportSearch value={cpForm.airport} icaoValue={cpForm.icao} onSelect={(iata,icao)=>setCpForm(f=>({...f,airport:iata,icao:icao||f.icao}))}/></Fld>
          <Fld label="ICAO Code"><input style={inp} value={cpForm.icao} onChange={e=>setCpForm(f=>({...f,icao:e.target.value.toUpperCase()}))} placeholder="VHHH"/></Fld>
          <Fld label="Rate" required>
            <div style={{display:"flex",gap:6}}>
              <input style={inp} type="number" step="0.001" value={cpForm.rate} onChange={e=>setCpForm(f=>({...f,rate:e.target.value}))} placeholder="4.50"/>
              <UnitToggle unit={cpForm.unit} onChange={u=>setCpForm(f=>({...f,unit:u}))}/>
            </div>
          </Fld>
          <Fld label="Validity"><input style={inp} value={cpForm.validity} onChange={e=>setCpForm(f=>({...f,validity:e.target.value}))} placeholder="01-30 JUNE"/></Fld>
          <Fld label="Notes" style={{gridColumn:"span 3"}}><input style={inp} value={cpForm.notes} onChange={e=>setCpForm(f=>({...f,notes:e.target.value}))} placeholder="Standard intl flights rate"/></Fld>
          <Fld label="Remarks (reused on every quotation for this airport)" style={{gridColumn:"span 3"}}><input style={inp} value={cpForm.remarks} onChange={e=>setCpForm(f=>({...f,remarks:e.target.value}))} placeholder="INTL FLTS"/></Fld>
        </Grid>
        <div style={{display:"flex",justifyContent:"flex-end"}}><Btn primary loading={savingCp} onClick={addClientPrice}>+ Add Client Price</Btn></div>
      </Card>

      <Card title="Client Prices (used to auto-fill new invoices)" action={<DateRangeFilter from={cpDateFrom} to={cpDateTo} onFrom={setCpDateFrom} onTo={setCpDateTo} onClear={()=>{setCpDateFrom("");setCpDateTo("");}}/>}>
        <Tbl heads={["Airport","ICAO","Rate","Validity","Notes","Remarks","Actions"]}
          rows={clientPrices.filter(p=>inDateRange(p.createdAt,cpDateFrom,cpDateTo)).map(p=>[
            <strong>{p.airport}</strong>,p.icao||"—",
            `$${p.rate}/${p.unit}`,
            p.validity||"—",
            <span style={{fontSize:11,color:"#888"}}>{p.notes||"—"}</span>,
            <span style={{fontSize:11,color:"#888"}}>{p.remarks||"—"}</span>,
            <Btn small danger onClick={()=>{if(window.confirm("Remove this price?"))delClientPrice(p.id);}}>✕</Btn>
          ])}
        />
        {clientPrices.length===0&&<div style={{color:"#999",fontSize:13,padding:8}}>No client prices yet — add one above.</div>}
      </Card>
    </>
  );
}

