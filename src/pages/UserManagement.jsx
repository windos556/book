import { useState, useCallback, useEffect } from "react";
import { Badge, Card, Tbl, Btn, Fld, inp, Grid } from "../components/ui";
import {
  adminListUsers,
  adminCreateUser,
  adminUpdateUser,
  adminDeleteUser
} from "../lib/supabase";
import { PORTAL_OPTIONS } from "../config/portals";

export default function UserManagement({suppliers,clients,isSuperAdmin,toast}){
  const [users,setUsers]=useState([]);
  const [loading,setLoading]=useState(true);
  const [loadError,setLoadError]=useState("");
  const [saving,setSaving]=useState(false);
  const [editUser,setEditUser]=useState(null);
  const [form,setForm]=useState({email:"",password:"",name:"",portal:"client",linkedSupplier:"",linkedClient:""});
  const uf=(k,v)=>setForm(f=>({...f,[k]:v}));

  const load=useCallback(async()=>{
    setLoading(true); setLoadError("");
    try{const u=await adminListUsers();setUsers(u);}
    catch(e){
      const msg = e?.message || (typeof e==="string"?e:JSON.stringify(e,null,2)) || "Unknown error";
      setLoadError(msg);
    }
    setLoading(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);  // no deps — toast is stable enough, but including it causes infinite re-load

  useEffect(()=>{load();},[load]);

  const openNew=()=>{
    setForm({email:"",password:"",name:"",portal:"client",linkedSupplier:"",linkedClient:""});
    setEditUser({});
  };
  const openEdit=(u)=>{
    setForm({email:u.email,password:"",name:u.name,portal:u.portal,linkedSupplier:u.linkedSupplier||"",linkedClient:u.linkedClient||""});
    setEditUser(u);
  };

  const save=async()=>{
    if(!form.email){toast("Email required","error");return;}
    if(!editUser?.id && !form.password){toast("Password required for new users","error");return;}
    setSaving(true);
    try{
      if(editUser?.id){
        await adminUpdateUser(editUser.id,{name:form.name,portal:form.portal,linkedSupplier:form.linkedSupplier,linkedClient:form.linkedClient,password:form.password||undefined});
        toast("User updated");
      } else {
        await adminCreateUser({email:form.email,password:form.password,name:form.name,portal:form.portal,linkedSupplier:form.linkedSupplier,linkedClient:form.linkedClient});
        toast("User created");
      }
      setEditUser(null);
      await load();
    }catch(e){toast(e.message,"error");}
    setSaving(false);
  };

  const del=async(u)=>{
    if(!window.confirm(`Delete ${u.email}? This is permanent.`))return;
    try{await adminDeleteUser(u.id);setUsers(prev=>prev.filter(x=>x.id!==u.id));toast("User deleted");}
    catch(e){toast(e.message,"error");}
  };

  if(!isSuperAdmin) return <div style={{padding:24,color:"#888"}}>Access restricted — super-admin only.</div>;

  // Pre-flight: tell the user clearly if the service role key is missing
  const hasServiceKey = !!import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY;

  const portalBadgeType={admin:"info",finance:"success",supplier:"warning",client:"gray"};

  return (
    <>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20}}>
        <div>
          <div style={{fontSize:18,fontWeight:700}}>User Management</div>
          <div style={{fontSize:13,color:"#888"}}>Create logins, assign roles and portal access, link to clients or suppliers.</div>
        </div>
        <Btn primary icon="+" onClick={openNew}>New User</Btn>
      </div>

      {!hasServiceKey && (
        <div style={{color:"#c00",padding:16,background:"#fff5f5",borderRadius:8,border:"1px solid #fcc",marginBottom:16}}>
          <strong>⚠ VITE_SUPABASE_SERVICE_ROLE_KEY is not set.</strong><br/>
          <span style={{fontSize:13}}>Add it in Vercel → Project → Settings → Environment Variables, then redeploy. The key starts with <code>eyJhbGci...</code></span>
        </div>
      )}

      {/* User list */}
      {loading ? <div style={{color:"#888",padding:16}}>Loading users…</div>
        : loadError ? (
          <div style={{color:"#c00",padding:20,background:"#fff5f5",borderRadius:8,border:"1px solid #fcc"}}>
            <div style={{fontWeight:700,marginBottom:8}}>⚠ Failed to load users</div>
            <div style={{fontSize:13,fontFamily:"monospace",wordBreak:"break-all"}}>{loadError}</div>
            <div style={{marginTop:12}}><Btn onClick={load}>↺ Retry</Btn></div>
          </div>
        ) : (
        <Card>
          <Tbl heads={["Name","Email","Portal / Role","Linked To","Last Sign-In","Actions"]}
            rows={users.map(u=>[
              <strong>{u.name||"—"}</strong>,
              <span style={{fontSize:12.5}}>{u.email}</span>,
              <Badge type={portalBadgeType[u.portal]||"gray"}>{PORTAL_OPTIONS.find(p=>p.value===u.portal)?.label||u.portal}</Badge>,
              u.linkedSupplier ? <span style={{fontSize:11,color:"#888"}}>{u.linkedSupplier}</span>
                : u.linkedClient ? <span style={{fontSize:11,color:"#888"}}>{u.linkedClient}</span>
                : <span style={{fontSize:11,color:"#ccc"}}>—</span>,
              <span style={{fontSize:11,color:"#999"}}>{u.lastSignIn?new Date(u.lastSignIn).toLocaleDateString("en-GB"):"Never"}</span>,
              <div style={{display:"flex",gap:3}}>
                <Btn small onClick={()=>openEdit(u)}>Edit</Btn>
                <Btn small danger onClick={()=>del(u)}>✕</Btn>
              </div>
            ])}
          />
        </Card>
      )}

      {/* Create / Edit modal */}
      {editUser!==null && (
        <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.45)",zIndex:1000,display:"flex",alignItems:"center",justifyContent:"center"}}>
          <div style={{background:"#fff",borderRadius:14,padding:28,width:520,maxHeight:"90vh",overflowY:"auto",boxShadow:"0 8px 40px rgba(0,0,0,0.18)"}}>
            <div style={{fontSize:16,fontWeight:700,marginBottom:18}}>{editUser?.id?"Edit User":"Create New User"}</div>
            <Grid cols={2}>
              <Fld label="Full Name" required><input style={inp} value={form.name} onChange={e=>uf("name",e.target.value)} placeholder="Mediterranean Aviation"/></Fld>
              <Fld label="Email" required><input style={inp} type="email" value={form.email} onChange={e=>uf("email",e.target.value)} placeholder="ops@med-aviation.com" disabled={!!editUser?.id}/></Fld>
              <Fld label={editUser?.id?"New Password (leave blank to keep)":"Password"} required={!editUser?.id}>
                <input style={inp} type="password" value={form.password} onChange={e=>uf("password",e.target.value)} placeholder="••••••••"/>
              </Fld>
              <Fld label="Portal / Role" required>
                <select style={inp} value={form.portal} onChange={e=>uf("portal",e.target.value)}>
              {PORTAL_OPTIONS.map(p=><option key={p.value} value={p.value}>{p.icon} {p.label}</option>)}
                </select>
              </Fld>
              {form.portal==="supplier" && (
                <Fld label="Link to Supplier" style={{gridColumn:"span 2"}}>
                  <select style={inp} value={form.linkedSupplier} onChange={e=>uf("linkedSupplier",e.target.value)}>
                    <option value="">— Not linked —</option>
                    {suppliers.map(s=><option key={s.id} value={s.name}>{s.name}</option>)}
                  </select>
                  <div style={{fontSize:11,color:"#888",marginTop:3}}>This supplier will only see and submit prices for this company.</div>
                </Fld>
              )}
              {form.portal==="client" && (
                <Fld label="Link to Client" style={{gridColumn:"span 2"}}>
                  <select style={inp} value={form.linkedClient} onChange={e=>uf("linkedClient",e.target.value)}>
                    <option value="">— Not linked —</option>
                    {clients.map(c=><option key={c.id} value={c.name}>{c.name}</option>)}
                  </select>
                  <div style={{fontSize:11,color:"#888",marginTop:3}}>This client will only see their own invoices and SOA.</div>
                </Fld>
              )}
            </Grid>
            <div style={{display:"flex",gap:8,justifyContent:"flex-end",marginTop:18}}>
              <Btn onClick={()=>setEditUser(null)}>Cancel</Btn>
              <Btn primary loading={saving} onClick={save}>{editUser?.id?"Save Changes":"Create User"}</Btn>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ── My Prices (Supplier Portal) ──────────────────────────────

