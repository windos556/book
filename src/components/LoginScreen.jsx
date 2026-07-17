import { useState, useEffect } from "react";
import { C, Fld, inp } from "../components/ui";
import {
  signIn,
  getProfile
} from "../lib/supabase";
import { getSavedLogins } from "../lib/authLocal";
import { saveLogin } from "../lib/authLocal";

export default function LoginScreen({ onLogin }) {
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(false);
  const [showSuggestions,setShowSuggestions]=useState(false);
  const [isMobile,setIsMobile]=useState(window.innerWidth<=640);
  const savedLogins=getSavedLogins();
  const suggestions=savedLogins.filter(e=>e.toLowerCase().includes(email.toLowerCase())&&e!==email);

  useEffect(()=>{
    const fn=()=>setIsMobile(window.innerWidth<=640);
    window.addEventListener("resize",fn);
    return()=>window.removeEventListener("resize",fn);
  },[]);

  const handleLogin=async()=>{
    setError(""); setLoading(true);
    try{
      const{session}=await signIn(email,password);
      const profile=await getProfile(session.user.id);
      saveLogin(email);
      onLogin({...profile,email:session.user.email,sessionUserId:session.user.id});
    }catch(e){
      const msg=e?.message||e?.error_description||(typeof e==="string"?e:JSON.stringify(e))||"Invalid email or password";
      setError(msg); setLoading(false);
    }
  };

  return(
    <div style={{minHeight:"100vh",width:"100vw",background:"#fff",display:"flex",fontFamily:"system-ui,sans-serif",overflowX:"hidden"}}>
      {!isMobile&&(
        <div style={{width:400,flexShrink:0,background:"#0F3460",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:48}}>
          <img src="/logo.png" alt="Sky Rocket" style={{height:90,width:"auto",objectFit:"contain",marginBottom:28}} onError={e=>e.target.style.display="none"}/>
          <div style={{fontSize:22,fontWeight:800,color:"#fff",letterSpacing:1,textAlign:"center",lineHeight:1.3}}>SKY ROCKET<br/>JET FUEL</div>
          <div style={{fontSize:12,color:"rgba(255,255,255,0.5)",marginTop:10,textAlign:"center"}}>FuelOps ERP · Dubai, UAE</div>
          <div style={{marginTop:48,padding:"16px 20px",background:"rgba(255,255,255,0.07)",borderRadius:10,border:"1px solid rgba(255,255,255,0.1)",width:"100%"}}>
            <div style={{fontSize:10,color:"rgba(255,255,255,0.4)",fontWeight:600,letterSpacing:1,textTransform:"uppercase",marginBottom:10}}>Portal Access</div>
            {["Operations","Finance","Client Portal","Supplier Portal"].map(r=>(
              <div key={r} style={{display:"flex",alignItems:"center",gap:8,padding:"5px 0",borderBottom:"1px solid rgba(255,255,255,0.06)",fontSize:12,color:"rgba(255,255,255,0.6)"}}>
                <div style={{width:6,height:6,borderRadius:"50%",background:"rgba(255,255,255,0.3)",flexShrink:0}}/>{r}
              </div>
            ))}
          </div>
        </div>
      )}
      <div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",padding:isMobile?"24px 20px":"48px",overflowY:"auto",minWidth:0}}>
        <div style={{width:"100%",maxWidth:380}}>
          {isMobile&&(
            <div style={{textAlign:"center",marginBottom:28}}>
              <img src="/logo.png" alt="Sky Rocket" style={{height:64,width:"auto",objectFit:"contain"}} onError={e=>e.target.style.display="none"}/>
              <div style={{fontSize:18,fontWeight:700,color:"#0F3460",marginTop:8}}>SKY ROCKET JET FUEL</div>
              <div style={{fontSize:12,color:"#aaa"}}>FuelOps ERP · Dubai</div>
            </div>
          )}
          <div style={{marginBottom:28}}>
            <div style={{fontSize:isMobile?22:26,fontWeight:700,color:"#0F3460",marginBottom:6}}>Welcome back</div>
            <div style={{fontSize:14,color:"#888"}}>Sign in to your FuelOps account</div>
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:16}}>
            <div style={{position:"relative"}}>
              <Fld label="Email">
                <input style={{...inp,fontSize:14}} type="email" value={email}
                  onChange={e=>{setEmail(e.target.value);setShowSuggestions(true);}}
                  onFocus={()=>setShowSuggestions(true)}
                  onBlur={()=>setTimeout(()=>setShowSuggestions(false),150)}
                  onKeyDown={e=>e.key==="Enter"&&handleLogin()}
                  placeholder="you@fuelops.ae" autoFocus autoComplete="email"/>
              </Fld>
              {showSuggestions&&savedLogins.length>0&&(
                <div style={{position:"absolute",top:"100%",left:0,right:0,background:"#fff",border:"1px solid #dde",borderRadius:8,boxShadow:"0 8px 24px rgba(0,0,0,0.12)",zIndex:100,marginTop:2,overflow:"hidden"}}>
                  {(email?suggestions:savedLogins).map(e=>(
                    <div key={e} onMouseDown={()=>{setEmail(e);setShowSuggestions(false);}}
                      style={{display:"flex",alignItems:"center",gap:10,padding:"9px 14px",cursor:"pointer",fontSize:13,color:"#333",borderBottom:"1px solid #f0f0f0"}}
                      onMouseEnter={el=>el.currentTarget.style.background="#f5f8ff"}
                      onMouseLeave={el=>el.currentTarget.style.background="#fff"}>
                      <div style={{width:28,height:28,borderRadius:"50%",background:"#0F3460",color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:700,flexShrink:0}}>{e[0].toUpperCase()}</div>
                      {e}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <Fld label="Password">
              <input style={{...inp,fontSize:14}} type="password" value={password}
                onChange={e=>setPassword(e.target.value)}
                onKeyDown={e=>e.key==="Enter"&&handleLogin()}
                placeholder="••••••••" autoComplete="current-password"/>
            </Fld>
            {error&&<div style={{background:"#FCEBEB",color:C.red,padding:"10px 14px",borderRadius:8,fontSize:12,display:"flex",alignItems:"center",gap:8}}><span>⚠</span> {error}</div>}
            <button onClick={handleLogin} disabled={loading}
              style={{padding:"12px",background:"#0F3460",color:"#fff",border:"none",borderRadius:10,fontSize:15,fontWeight:600,cursor:loading?"not-allowed":"pointer",opacity:loading?.7:1,marginTop:4}}>
              {loading?"Signing in…":"Sign In →"}
            </button>
          </div>
          <div style={{marginTop:32,paddingTop:24,borderTop:"1px solid #f0f0f0",fontSize:12,color:"#bbb",textAlign:"center"}}>
            Sky Rocket Jet Fuel · FuelOps ERP v4 · Dubai
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Notification Bell ─────────────────────────────────────────
