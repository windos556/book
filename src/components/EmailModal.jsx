import { useState } from "react";
import { Btn, Fld, inp, Modal } from "../components/ui";
import { aiDraftEmail } from "../lib/ai";

export default function EmailModal({prefill,onSend,onClose}){
  const [to,setTo]=useState(prefill?.to||"");
  const [subj,setSubj]=useState(prefill?.subject||"");
  const [body,setBody]=useState(prefill?.body||"");
  const [preview,setPreview]=useState(null);
  const [loading,setLoading]=useState(false);
  const draft=async()=>{setLoading(true);const r=await aiDraftEmail({to,subject:subj,body,type:prefill?.type||"general"});setPreview(r.htmlBody);setBody(r.plainText);setLoading(false);};
  return (
    <Modal title="Compose Email" onClose={onClose} wide>
      <div style={{display:"flex",flexDirection:"column",gap:12}}>
        <Fld label="To" required><input style={inp} value={to} onChange={e=>setTo(e.target.value)} /></Fld>
        <Fld label="Subject" required><input style={inp} value={subj} onChange={e=>setSubj(e.target.value)} /></Fld>
        <Fld label="Context"><textarea style={{...inp,height:80,resize:"vertical"}} value={body} onChange={e=>setBody(e.target.value)} /></Fld>
        {preview&&<div style={{border:"1px solid #e0e8f4",borderRadius:8,padding:14,fontSize:13,background:"#f9fbff",maxHeight:160,overflowY:"auto"}} dangerouslySetInnerHTML={{__html:preview}}/>}
        <div style={{display:"flex",gap:8,justifyContent:"flex-end"}}>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn onClick={draft} loading={loading} disabled={!to||!subj}>AI Draft</Btn>
          <Btn primary onClick={()=>onSend({to,subject:subj,body,htmlBody:preview})} disabled={!to||!subj}>Send & Log</Btn>
        </div>
      </div>
    </Modal>
  );
}

// ── Invoices Page ─────────────────────────────────────────────
