import { useState } from "react";
import { litersToUSG, usgToLiters } from "../lib/docTemplates";
import AIRPORTS_DATA from "../lib/airports.json";

// ── Shared design-system primitives ─────────────────────────────
// Colors, form controls, and layout building blocks used across all pages.

export const C={blue:"#0F3460",green:"#0A5740",purple:"#3B2D8F",amber:"#9A6010",red:"#8B2020",navy:"#071A38",navyLight:"#1A3A5C",navyBorder:"#1E4A7A"};

// Toggle between Liters / USG. Parent stores the canonical liter value;
// this just controls which unit is shown/typed.
export const UnitToggle=({unit,onChange})=>(
  <div style={{display:"inline-flex",border:"1px solid #ddd",borderRadius:6,overflow:"hidden",fontSize:11}}>
    {["L","USG"].map(u=>(
      <button key={u} type="button" onClick={()=>onChange(u)}
        style={{padding:"4px 9px",border:"none",cursor:"pointer",fontWeight:600,
          background:unit===u?"#185FA5":"#f5f5f5",color:unit===u?"#fff":"#666"}}>
        {u}
      </button>
    ))}
  </div>
);

// Volume input + unit toggle. Value passed/returned is always in LITERS.
export const VolumeField=({label="Volume",liters,unit,onUnitChange,onLitersChange,style})=>{
  const displayValue = unit==="USG" ? (liters?litersToUSG(liters).toFixed(0):"") : (liters||"");
  return (
    <div style={style}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4}}>
        <label style={{fontSize:12,color:"#666"}}>{label}</label>
        <UnitToggle unit={unit||"L"} onChange={onUnitChange}/>
      </div>
      <input
        type="number"
        value={displayValue}
        onChange={e=>{
          const raw = parseFloat(e.target.value)||0;
          const litersVal = unit==="USG" ? usgToLiters(raw) : raw;
          onLitersChange(litersVal);
        }}
        style={{width:"100%",padding:"8px 10px",border:"1px solid #ddd",borderRadius:6,fontSize:13}}
        placeholder={unit==="USG"?"e.g. 12000":"e.g. 45000"}
      />
    </div>
  );
};

// Multi-leg flight schedule editor — matches "SCHEDULE (UTC)" table on real Fuel Release docs
export const emptyLeg=()=>({flight:"",date1:"",date2:"",code:"",from:"",depTime:"",to:"",arrTime:"",plusDay:false});
export const LegsEditor=({legs=[],onChange})=>{
  const update=(i,field,val)=>{
    const next=legs.map((l,idx)=>idx===i?{...l,[field]:val}:l);
    onChange(next);
  };
  const addLeg=()=>onChange([...legs,emptyLeg()]);
  const removeLeg=i=>onChange(legs.filter((_,idx)=>idx!==i));
  const cellStyle={width:"100%",padding:"5px 6px",border:"1px solid #ddd",borderRadius:4,fontSize:11.5};
  return (
    <div style={{gridColumn:"span 2",marginTop:4}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
        <label style={{fontSize:12,color:"#666"}}>Schedule (UTC) — flight legs</label>
        <Btn small onClick={addLeg}>+ Add Leg</Btn>
      </div>
      {legs.length>0&&(
        <div style={{overflowX:"auto"}}>
          <table style={{width:"100%",borderCollapse:"collapse",fontSize:11}}>
            <thead><tr style={{color:"#888"}}>
              <th style={{textAlign:"left",padding:"2px 4px"}}>Flight</th>
              <th style={{textAlign:"left",padding:"2px 4px"}}>Date</th>
              <th style={{textAlign:"left",padding:"2px 4px"}}>Date</th>
              <th style={{textAlign:"left",padding:"2px 4px"}}>Code</th>
              <th style={{textAlign:"left",padding:"2px 4px"}}>From</th>
              <th style={{textAlign:"left",padding:"2px 4px"}}>Dep</th>
              <th style={{textAlign:"left",padding:"2px 4px"}}>To</th>
              <th style={{textAlign:"left",padding:"2px 4px"}}>Arr</th>
              <th style={{textAlign:"left",padding:"2px 4px"}}>+1</th>
              <th></th>
            </tr></thead>
            <tbody>
              {legs.map((leg,i)=>(
                <tr key={i}>
                  <td style={{padding:2}}><input style={cellStyle} value={leg.flight} onChange={e=>update(i,"flight",e.target.value)} placeholder="2U8023"/></td>
                  <td style={{padding:2}}><input style={cellStyle} value={leg.date1} onChange={e=>update(i,"date1",e.target.value)} placeholder="18JUN26"/></td>
                  <td style={{padding:2}}><input style={cellStyle} value={leg.date2} onChange={e=>update(i,"date2",e.target.value)} placeholder="18JUN26"/></td>
                  <td style={{padding:2}}><input style={cellStyle} value={leg.code} onChange={e=>update(i,"code",e.target.value)} placeholder="0004000"/></td>
                  <td style={{padding:2}}><input style={{...cellStyle,width:50}} value={leg.from} onChange={e=>update(i,"from",e.target.value.toUpperCase())} placeholder="NQZ"/></td>
                  <td style={{padding:2}}><input style={{...cellStyle,width:50}} value={leg.depTime} onChange={e=>update(i,"depTime",e.target.value)} placeholder="9:00"/></td>
                  <td style={{padding:2}}><input style={{...cellStyle,width:50}} value={leg.to} onChange={e=>update(i,"to",e.target.value.toUpperCase())} placeholder="HKG"/></td>
                  <td style={{padding:2}}><input style={{...cellStyle,width:50}} value={leg.arrTime} onChange={e=>update(i,"arrTime",e.target.value)} placeholder="16:00"/></td>
                  <td style={{padding:2,textAlign:"center"}}><input type="checkbox" checked={!!leg.plusDay} onChange={e=>update(i,"plusDay",e.target.checked)}/></td>
                  <td style={{padding:2}}><Btn small danger onClick={()=>removeLeg(i)}>✕</Btn></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

// Searchable airport picker — ~8,000 major world airports (any with an IATA code).
// Type 2-3 letters of IATA/ICAO/city/name to filter. If not found, type a custom
// code directly — it's accepted as-is and gets added to extraAirports so it shows
// up in the dropdown for next time.
let extraAirports=[]; // custom airports added this session, shared across all pickers
export const AirportSearch=({value,icaoValue,onSelect,placeholder="Search airport (e.g. MCT, Muscat)"})=>{
  const [query,setQuery]=useState(value||"");
  const [open,setOpen]=useState(false);
  const wrapRef=useRef(null);

  useEffect(()=>{ setQuery(value||""); },[value]);

  useEffect(()=>{
    const onClickOutside=e=>{ if(wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown",onClickOutside);
    return ()=>document.removeEventListener("mousedown",onClickOutside);
  },[]);

  const allAirports = [...extraAirports, ...AIRPORTS_DATA];
  const q = query.trim().toUpperCase();
  const results = q.length>=1 ? allAirports.filter(a=>
    a.iata.startsWith(q) || a.icao.startsWith(q) ||
    a.city.toUpperCase().includes(q) || a.name.toUpperCase().includes(q)
  ).slice(0,30) : [];

  const pick=(a)=>{
    setQuery(a.iata);
    setOpen(false);
    onSelect(a.iata,a.icao);
  };

  const useCustom=()=>{
    const code=q.slice(0,4); // accept up to 4 chars typed as a custom IATA-style code
    if(!code) return;
    if(!allAirports.some(a=>a.iata===code)){
      extraAirports=[{iata:code,icao:icaoValue||"",name:"Custom entry",city:"",country:""},...extraAirports];
    }
    setOpen(false);
    onSelect(code, icaoValue||"");
  };

  return (
    <div ref={wrapRef} style={{position:"relative"}}>
      <input
        style={{width:"100%",padding:"8px 10px",border:"1px solid #ddd",borderRadius:6,fontSize:13}}
        value={query}
        onChange={e=>{ setQuery(e.target.value); setOpen(true); }}
        onFocus={()=>setOpen(true)}
        placeholder={placeholder}
      />
      {open && q.length>=1 && (
        <div style={{position:"absolute",top:"100%",left:0,right:0,zIndex:50,background:"#fff",border:"1px solid #ddd",borderRadius:6,marginTop:2,maxHeight:260,overflowY:"auto",boxShadow:"0 4px 14px rgba(0,0,0,.1)"}}>
          {results.map((a,i)=>(
            <div key={a.iata+i} onClick={()=>pick(a)} style={{padding:"7px 10px",cursor:"pointer",fontSize:12.5,borderBottom:"1px solid #f3f3f3",display:"flex",justifyContent:"space-between",gap:8}}
              onMouseDown={e=>e.preventDefault()}>
              <span><strong>{a.iata}</strong>{a.icao?` / ${a.icao}`:""} — {a.name}{a.city?`, ${a.city}`:""}</span>
              <span style={{color:"#999"}}>{a.country}</span>
            </div>
          ))}
          {results.length===0 && (
            <div style={{padding:"8px 10px",fontSize:12,color:"#888"}}>
              No match. <span style={{color:"#2563eb",cursor:"pointer",fontWeight:600}} onMouseDown={e=>{e.preventDefault();useCustom();}}>Use "{q}" as custom airport →</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// Simple From–To date range filter, reused across Releases, Prices, Invoices, Quotations, SOA
export const DateRangeFilter=({from,to,onFrom,onTo,onClear})=>{
  const active = !!(from||to);
  return (
    <div style={{display:"flex",alignItems:"center",gap:6,flexWrap:"wrap"}}>
      <span style={{fontSize:11,color:"#888",fontWeight:600}}>From</span>
      <input type="date" value={from||""} onChange={e=>onFrom(e.target.value)}
        style={{padding:"6px 8px",border:"1px solid #ddd",borderRadius:6,fontSize:12.5}}/>
      <span style={{fontSize:11,color:"#888",fontWeight:600}}>To</span>
      <input type="date" value={to||""} onChange={e=>onTo(e.target.value)}
        style={{padding:"6px 8px",border:"1px solid #ddd",borderRadius:6,fontSize:12.5}}/>
      {active && (
        <span onClick={onClear} style={{fontSize:11.5,color:"#2563eb",cursor:"pointer",fontWeight:600,marginLeft:2}}>Clear</span>
      )}
    </div>
  );
};
// Checks whether a record's date field falls within [from,to] (inclusive). Either bound can be empty.
export const inDateRange=(dateVal,from,to)=>{
  if(!from && !to) return true;
  if(!dateVal) return false;
  const d = String(dateVal).slice(0,10); // normalize to YYYY-MM-DD whether it's a date or timestamp
  if(from && d<from) return false;
  if(to && d>to) return false;
  return true;
};

export const Badge=({type,children})=>{
  const s={success:{bg:"#E1F5EE",col:"#085041"},warning:{bg:"#FAEEDA",col:"#633806"},danger:{bg:"#FCEBEB",col:"#501313"},info:{bg:"#E6F1FB",col:"#042C53"},gray:{bg:"#F1EFE8",col:"#444"}};
  const{bg,col}=s[type]||s.gray;
  return <span style={{background:bg,color:col,padding:"2px 8px",borderRadius:99,fontSize:11,fontWeight:500,whiteSpace:"nowrap"}}>{children}</span>;
};
export const sb=s=>{const m={Paid:"success",Pending:"warning",Overdue:"danger","Overdue (Partial)":"danger",Partial:"info",Sent:"info",Accepted:"success",Expired:"danger",Completed:"success","PO Sent":"warning","Fuel Release":"info",Delivered:"success",Invoiced:"info","SO Created":"warning","PO to Supplier":"info"};return <Badge type={m[s]||"gray"}>{s}</Badge>;};

export const MetricCard=({label,value,change,up,accent})=>(
  <div style={{background:"#fff",borderRadius:10,padding:"14px 16px",border:"1px solid #eee",borderLeft:accent?`3px solid ${accent}`:undefined}}>
    <div style={{fontSize:12,color:"#888",marginBottom:4}}>{label}</div>
    <div style={{fontSize:22,fontWeight:700,color:"#111"}}>{value}</div>
    {change&&<div style={{fontSize:11,marginTop:3,color:up?"#0F6E56":"#A32D2D"}}>{change}</div>}
  </div>
);

export const Card=({title,children,action})=>(
  <div style={{background:"#fff",borderRadius:12,border:"1px solid #eee",padding:"16px 20px",marginBottom:16}}>
    {title&&<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}><div style={{fontWeight:600,fontSize:14}}>{title}</div>{action}</div>}
    {children}
  </div>
);

export const Tbl=({heads,rows})=>(
  <div style={{overflowX:"auto"}}>
    <table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}>
      <thead><tr>{heads.map((h,i)=><th key={i} style={{textAlign:"left",fontSize:11,fontWeight:500,color:"#999",padding:"0 12px 8px",borderBottom:"1px solid #eee",textTransform:"uppercase",letterSpacing:".04em",whiteSpace:"nowrap"}}>{h}</th>)}</tr></thead>
      <tbody>{rows.length===0
        ?<tr><td colSpan={heads.length} style={{padding:"28px 12px",textAlign:"center",color:"#bbb",fontSize:13}}>No records</td></tr>
        :rows.map((row,ri)=><tr key={ri}>{row.map((cell,ci)=><td key={ci} style={{padding:"10px 12px",borderBottom:ri<rows.length-1?"1px solid #f2f2f2":"none",color:"#222",verticalAlign:"middle"}}>{cell}</td>)}</tr>)
      }</tbody>
    </table>
  </div>
);

export const Btn=({children,primary,small,danger,ghost,onClick,disabled,loading,icon})=>(
  <button onClick={onClick} disabled={disabled||loading} style={{display:"inline-flex",alignItems:"center",gap:5,padding:small?"5px 10px":"7px 14px",borderRadius:8,fontSize:small?12:13,border:primary||danger?"none":"1px solid #ddd",background:danger?C.red:primary?C.blue:ghost?"transparent":"#fff",color:primary||danger?"#fff":ghost?C.blue:"#333",cursor:disabled?"not-allowed":"pointer",fontWeight:400,opacity:disabled||loading?0.6:1}}>
    {loading?"⏳ ":icon?icon+" ":""}{children}
  </button>
);

export const Fld=({label,children,required,style})=>(
  <div style={{display:"flex",flexDirection:"column",gap:4,...style}}>
    <label style={{fontSize:12,color:"#666",fontWeight:500}}>{label}{required&&<span style={{color:C.red}}> *</span>}</label>
    {children}
  </div>
);

export const inp={width:"100%",padding:"7px 10px",border:"1px solid #ddd",borderRadius:8,fontSize:13,background:"#fff",color:"#111",boxSizing:"border-box"};
export const Grid=({cols=2,gap=12,children})=><div style={{display:"grid",gridTemplateColumns:`repeat(${cols},1fr)`,gap,marginBottom:16}}>{children}</div>;

export const Toast=({msg,type,onClose})=>(
  <div style={{position:"fixed",bottom:24,right:24,zIndex:9999,background:type==="error"?C.red:"#0F6E56",color:"#fff",padding:"12px 18px",borderRadius:10,fontSize:13,maxWidth:360,display:"flex",gap:10,alignItems:"flex-start",boxShadow:"0 4px 20px rgba(0,0,0,0.2)"}}>
    <span>{type==="error"?"✕":"✓"}</span><span style={{flex:1}}>{msg}</span><span style={{cursor:"pointer",opacity:.7}} onClick={onClose}>✕</span>
  </div>
);

export const Modal=({title,children,onClose,wide})=>(
  <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.45)",zIndex:1000,display:"flex",alignItems:"center",justifyContent:"center"}} onClick={e=>e.target===e.currentTarget&&onClose()}>
    <div style={{background:"#fff",borderRadius:14,padding:"22px 24px",width:wide?720:520,maxHeight:"90vh",overflowY:"auto",boxShadow:"0 8px 40px rgba(0,0,0,0.18)"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:18}}>
        <div style={{fontWeight:700,fontSize:15}}>{title}</div>
        <span onClick={onClose} style={{cursor:"pointer",fontSize:18,color:"#aaa"}}>✕</span>
      </div>
      {children}
    </div>
  </div>
);
// ── Saved login helpers (localStorage) ───────────────────────
