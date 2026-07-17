import { useState, useEffect, useRef } from "react";
import { C, Badge, Modal } from "../components/ui";
import {
  markNotificationRead,
  markAllNotificationsRead
} from "../lib/supabase";

export default function NotificationBell({notifs,setNotifs,userId,nav}){
  const [open,setOpen]=useState(false);
  const ref=useRef();
  const unread=notifs.filter(n=>!n.read).length;

  useEffect(()=>{
    const fn=e=>{if(ref.current&&!ref.current.contains(e.target))setOpen(false);};
    document.addEventListener("mousedown",fn); return()=>document.removeEventListener("mousedown",fn);
  },[]);

  const doMarkAll=async()=>{
    await markAllNotificationsRead(userId);
    setNotifs(ns=>ns.map(n=>({...n,read:true})));
  };
  const doMarkOne=async(id)=>{
    await markNotificationRead(id);
    setNotifs(ns=>ns.map(n=>n.id===id?{...n,read:true}:n));
  };
  const icon=t=>t==="overdue"?"▲":t==="action"?"●":"ℹ";
  const color=t=>t==="overdue"?C.red:t==="action"?C.amber:C.blue;

  return (
    <div ref={ref} style={{position:"relative"}}>
      <button onClick={()=>setOpen(o=>!o)} style={{position:"relative",background:"none",border:"1px solid #eee",borderRadius:8,padding:"6px 10px",cursor:"pointer",fontSize:16}}>
        ▲{unread>0&&<span style={{position:"absolute",top:-4,right:-4,background:C.red,color:"#fff",borderRadius:99,fontSize:9,fontWeight:700,padding:"2px 5px",lineHeight:1}}>{unread}</span>}
      </button>
      {open&&(
        <div style={{position:"absolute",right:0,top:"110%",width:340,background:"#fff",borderRadius:12,boxShadow:"0 8px 32px rgba(0,0,0,0.16)",border:"1px solid #eee",zIndex:500}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"12px 16px",borderBottom:"1px solid #f2f2f2"}}>
            <span style={{fontWeight:600,fontSize:14}}>Notifications{unread>0&&<> <Badge type="danger">{unread}</Badge></>}</span>
            <button onClick={doMarkAll} style={{fontSize:11,color:C.blue,background:"none",border:"none",cursor:"pointer"}}>Mark all read</button>
          </div>
          <div style={{maxHeight:320,overflowY:"auto"}}>
            {notifs.length===0
              ?<div style={{padding:"24px",textAlign:"center",color:"#bbb",fontSize:13}}>All clear ✓</div>
              :notifs.map(n=>(
                <div key={n.id} onClick={()=>{doMarkOne(n.id);nav(n.link);setOpen(false);}} style={{padding:"12px 16px",borderBottom:"1px solid #f8f8f8",cursor:"pointer",background:n.read?"#fff":"#f0f6ff",display:"flex",gap:10}}>
                  <span style={{fontSize:16,marginTop:1}}>{icon(n.type)}</span>
                  <div style={{flex:1}}>
                    <div style={{fontWeight:n.read?400:600,fontSize:13,color:color(n.type)}}>{n.title}</div>
                    <div style={{fontSize:12,color:"#666",marginTop:2}}>{n.body}</div>
                    <div style={{fontSize:11,color:"#bbb",marginTop:4}}>{new Date(n.time).toLocaleString("en-GB",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"})}</div>
                  </div>
                  {!n.read&&<span style={{width:8,height:8,borderRadius:99,background:C.blue,marginTop:4,flexShrink:0}}/>}
                </div>
              ))
            }
          </div>
        </div>
      )}
    </div>
  );
}

// ── Email Modal ───────────────────────────────────────────────
