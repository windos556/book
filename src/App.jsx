import { useState, useCallback, useEffect, useRef } from "react";
import {
  supabase,
  signOut,
  getProfile,
  fetchInvoices,
  fetchPayments,
  fetchPaymentAllocations,
  fetchClientCredits,
  fetchSupplierPayments,
  fetchSupplierInvoices,
  fetchSupplierAllocations,
  fetchServiceOrders,
  fetchFuelReleases,
  fetchClients,
  fetchSuppliers,
  fetchPrices,
  fetchSupplierPrices,
  fetchClientPrices,
  fetchExpenses,
  fetchQuotations,
  fetchNotifications,
  insertNotification,
  fetchEmailLog,
  logEmail,
  subscribeInvoices,
  subscribeNotifications
} from "./lib/supabase";
import { apDisplay, invoiceTotal, invoicePaidAmount, fullInvoiceStatus } from "./lib/docTemplates";
import { C, sb, Badge, MetricCard, Card, Tbl, Btn, Grid, Toast } from "./components/ui";
import { dlCSV } from "./lib/csv";

import LoginScreen from "./components/LoginScreen";
import NotificationBell from "./components/NotificationBell";
import EmailModal from "./components/EmailModal";

import Invoices from "./pages/Invoices";
import Payments from "./pages/Payments";
import ServiceOrders from "./pages/ServiceOrders";
import FuelReleases from "./pages/FuelReleases";
import SOAPage from "./pages/SOAPage";
import SupplierLedger from "./pages/SupplierLedger";
import Quotations from "./pages/Quotations";
import Clients from "./pages/Clients";
import UserManagement from "./pages/UserManagement";
import MySupplierPrices from "./pages/MySupplierPrices";
import Prices from "./pages/Prices";
import Expenses from "./pages/Expenses";
import Analytics from "./pages/Analytics";
import PDFImport from "./pages/PDFImport";
import { PORTALS } from "./config/portals";

// ── Main App Shell ───────────────────────────────────────────
export default function App() {
  // Auth
  const [user,setUser]=useState(null);
  const [authChecked,setAuthChecked]=useState(false);

  // Data — each piece of state is its own array, no monolithic DB object
  const [invoices,setInvoices]=useState([]);
  const [serviceOrders,setServiceOrders]=useState([]);
  const [fuelReleases,setFuelReleases]=useState([]);
  const [clients,setClients]=useState([]);
  const [suppliers,setSuppliers]=useState([]);
  const [prices,setPrices]=useState({});
  const [supplierPrices,setSupplierPrices]=useState([]);
  const [clientPrices,setClientPrices]=useState([]);
  const [payments,setPayments]=useState([]);
  const [allocations,setAllocations]=useState([]);
  const [clientCredits,setClientCredits]=useState({});
  const [supplierPayments,setSupplierPayments]=useState([]);
  const [supplierInvoices,setSupplierInvoices]=useState([]);
  const [supplierAllocations,setSupplierAllocations]=useState([]);
  const [expenses,setExpenses]=useState([]);
  const [quotations,setQuotations]=useState([]);
  const [notifs,setNotifs]=useState([]);
  const [emailLog,setEmailLog]=useState([]);
  const [loading,setLoading]=useState(true);

  // UI
  const isAdmin = user && (user.email==="admin@fuelops.ae" || user.email==="taha.tutcs@gmail.com");
  const isSuperAdmin = user && user.email==="taha.tutcs@gmail.com";
  const [portal,setPortal]=useState("client");
  const [page,setPage]=useState("dashboard");
  const [toast,setToast]=useState(null);
  const [globalEmail,setGlobalEmail]=useState(null);
  const toastTimer=useRef();

  // ── Check Supabase session on mount ──────────────────────────
  useEffect(()=>{
    supabase.auth.getSession().then(async({data:{session}})=>{
      if(session){
        try{
          const profile=await getProfile(session.user.id);
          const isAdminUser = session.user.email==="admin@fuelops.ae" || session.user.email==="taha.tutcs@gmail.com";
          const safePortal = profile.portal||"client";
          const finalPortal = (safePortal==="admin" && !isAdminUser) ? "client" : safePortal;
          setUser({...profile,email:session.user.email,sessionUserId:session.user.id});
          setPortal(finalPortal);
          setPage(PORTALS[finalPortal].nav[0].items[0].id);
        }catch{setUser(null);}
      }
      setAuthChecked(true);
    });

    // Listen for auth state changes (sign in / sign out)
    const {data:{subscription}}=supabase.auth.onAuthStateChange(async(event,session)=>{
      if(event==="SIGNED_OUT"){setUser(null);setInvoices([]);setClients([]);}
    });
    return()=>subscription.unsubscribe();
  },[]);

  // ── Load all data once user is authenticated ──────────────────
  useEffect(()=>{
    if(!user)return;
    setLoading(true);
    Promise.all([
      fetchInvoices(),
      fetchServiceOrders(),
      fetchFuelReleases(),
      fetchClients(),
      fetchSuppliers(),
      fetchPrices(),
      fetchSupplierPrices(),
      fetchClientPrices(),
      fetchExpenses(),
      fetchQuotations(),
      fetchNotifications(user.sessionUserId),
      fetchEmailLog(),
      fetchPayments(),
      fetchPaymentAllocations(),
      fetchClientCredits(),
      fetchSupplierPayments(),
      fetchSupplierInvoices().catch(()=>[]),
      fetchSupplierAllocations().catch(()=>[]),
    ]).then(([inv,so,fr,cl,sup,pr,spr,cpr,exp,qt,ntf,elog,pay,alloc,cred,suppay,supinv,supalc])=>{
      setInvoices(inv); setServiceOrders(so); setFuelReleases(fr);
      setClients(cl); setSuppliers(sup); setPrices(pr);
      setSupplierPrices(spr); setClientPrices(cpr);
      setExpenses(exp); setQuotations(qt); setNotifs(ntf); setEmailLog(elog);
      setPayments(pay); setAllocations(alloc); setClientCredits(cred); setSupplierPayments(suppay);
      setSupplierInvoices(supinv||[]); setSupplierAllocations(supalc||[]);
      setLoading(false);
    }).catch(e=>{showToast(e.message,"error"); setLoading(false);});
  },[user]);

  // ── Real-time subscriptions ───────────────────────────────────
  useEffect(()=>{
    if(!user)return;
    const ch1=subscribeInvoices(({new:record})=>{
      if(record)setInvoices(prev=>{const exists=prev.find(i=>i.id===record.id);return exists?prev.map(i=>i.id===record.id?{...i,...record}:i):[record,...prev];});
    });
    const ch2=subscribeNotifications(user.sessionUserId,({new:record})=>{
      if(record)setNotifs(prev=>[record,...prev]);
    });
    return()=>{supabase.removeChannel(ch1);supabase.removeChannel(ch2);};
  },[user]);

  // ── Generate overdue / partial-payment notifications ───────────
  // Runs once data is loaded. Skips invoices that already have a
  // matching notification logged, so refreshing doesn't spam duplicates.
  useEffect(()=>{
    if(!user||loading||invoices.length===0)return;
    const alreadyNotifiedIds=new Set(
      notifs.filter(n=>n.id?.startsWith("N-PAY-")).map(n=>n.id.replace("N-PAY-",""))
    );
    const toCreate=[];
    for(const inv of invoices){
      if(alreadyNotifiedIds.has(inv.id))continue;
      const clientObj=clients.find(c=>c.name===inv.client);
      const status=fullInvoiceStatus(inv,allocations,clientObj);
      if(status==="Pending"||status==="Paid")continue; // only flag overdue / partial / overdue-partial
      const paid=invoicePaidAmount(inv.id,allocations);
      const total=invoiceTotal(inv);
      const remaining=total-paid;
      let title,body;
      if(status==="Overdue"){
        title=`Overdue: ${inv.id}`;
        body=`${inv.client} — $${remaining.toLocaleString()} overdue for ${inv.id} (${inv.airport})`;
      }else if(status==="Partial"){
        title=`Partial Payment: ${inv.id}`;
        body=`${inv.client} paid $${paid.toLocaleString()} of $${total.toLocaleString()} for ${inv.id} — $${remaining.toLocaleString()} remaining`;
      }else{
        title=`Overdue (Partial): ${inv.id}`;
        body=`${inv.client} — $${remaining.toLocaleString()} still owed and overdue for ${inv.id} (partially paid $${paid.toLocaleString()})`;
      }
      toCreate.push({id:`N-PAY-${inv.id}`,type:"warning",title,body,link:"invoices"});
    }
    if(toCreate.length>0){
      Promise.all(toCreate.map(n=>insertNotification(n,user.sessionUserId))).then(()=>{
        setNotifs(prev=>[...toCreate.map(n=>({...n,time:new Date().toISOString(),read:false})),...prev]);
      }).catch(()=>{});
    }
  },[loading,invoices,allocations,clients,user]);

  const showToast=useCallback((msg,type="success")=>{
    setToast({msg,type});clearTimeout(toastTimer.current);
    toastTimer.current=setTimeout(()=>setToast(null),4000);
  },[]);

  const nav=useCallback(id=>setPage(id),[]);
  const login=async(u)=>{
    const isAdminUser = u.email==="admin@fuelops.ae" || u.email==="taha.tutcs@gmail.com";
    const safePortal = (u.portal==="admin" && !isAdminUser) ? "client" : (u.portal||"client");
    setUser(u);setPortal(safePortal);setPage(PORTALS[safePortal].nav[0].items[0].id);
  };
  const logout=async()=>{await signOut();setUser(null);};

  const handleEmailSend=async({to,subject,body,htmlBody})=>{
    await logEmail({to,subject,body,htmlBody,type:"General"},user?.sessionUserId);
    const fresh=await fetchEmailLog();setEmailLog(fresh);
    setGlobalEmail(null);showToast(`Email sent to ${to}`);
  };

  if(!authChecked)return <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:"100vh",fontFamily:"system-ui",fontSize:14,color:"#888"}}>⏳</div>;
  if(!user)return <LoginScreen onLogin={login}/>;

  // Security: lock user to their assigned portal only (superadmin can switch freely)
  const assignedPortal = user.portal||"client";
  const allowedPortal = isSuperAdmin ? portal : assignedPortal;
  if(portal!==allowedPortal){
    setPortal(allowedPortal);
    setPage(PORTALS[allowedPortal]?.nav[0]?.items[0]?.id||"dashboard");
    return <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:"100vh",fontFamily:"system-ui",fontSize:14,color:"#888"}}>⏳</div>;
  }
  // Security: verify current page belongs to allowed portal's nav
  const allowedPages=PORTALS[allowedPortal]?.nav.flatMap(s=>s.items.map(i=>i.id))||[];
  if(!allowedPages.includes(page)&&page!=="user_management"){
    setPage(PORTALS[allowedPortal]?.nav[0]?.items[0]?.id||"dashboard");
  }

  const portalData=PORTALS[portal];

  // ── Data-level security: scope data to the logged-in user's identity ──
  // Supplier portal: only sees their own prices, fuel releases, supplier invoices & payments
  // Client portal:   only sees their own invoices, payments, allocations, SOA
  // Finance/Admin:   sees everything
  const linkedSupplier = user.linked_supplier || user.linkedSupplier || null;
  const linkedClient   = user.linked_client   || user.linkedClient   || null;

  const scopedInvoices       = (portal==="client"   && linkedClient)   ? invoices.filter(i=>i.client===linkedClient)           : invoices;
  const scopedPayments       = (portal==="client"   && linkedClient)   ? payments.filter(p=>p.client===linkedClient)           : payments;
  const scopedAllocations    = (portal==="client"   && linkedClient)   ? allocations.filter(a=>scopedInvoices.some(i=>i.id===a.invoiceId)) : allocations;
  const scopedFuelReleases   = (portal==="supplier" && linkedSupplier) ? fuelReleases.filter(f=>f.supplier===linkedSupplier)   : fuelReleases;
  const scopedSupplierPrices = (portal==="supplier" && linkedSupplier) ? supplierPrices.filter(p=>p.supplier===linkedSupplier) : supplierPrices;
  const scopedSupInvoices    = (portal==="supplier" && linkedSupplier) ? supplierInvoices.filter(i=>i.supplier===linkedSupplier) : supplierInvoices;
  const scopedSupPayments    = (portal==="supplier" && linkedSupplier) ? supplierPayments.filter(p=>p.supplier===linkedSupplier) : supplierPayments;

  const sharedProps={
    invoices:scopedInvoices, setInvoices,
    serviceOrders, setServiceOrders,
    fuelReleases:scopedFuelReleases, setFuelReleases,
    clients, setClients,
    suppliers, setSuppliers,
    prices, setPrices,
    supplierPrices:scopedSupplierPrices, setSupplierPrices,
    clientPrices, setClientPrices,
    expenses, setExpenses,
    quotations, setQuotations,
    payments:scopedPayments, setPayments,
    allocations:scopedAllocations, setAllocations,
    clientCredits, setClientCredits,
    supplierPayments:scopedSupPayments, setSupplierPayments,
    supplierInvoices:scopedSupInvoices, setSupplierInvoices,
    supplierAllocations, setSupplierAllocations,
    toast:showToast, nav, userId:user.sessionUserId,
    linkedClient, linkedSupplier,
  };

  const PAGES={
    dashboard:()=>{
      const statusList=invoices.map(i=>({inv:i,status:fullInvoiceStatus(i,allocations,clients.find(c=>c.name===i.client))}));
      const overdueCount=statusList.filter(x=>x.status.includes("Overdue")).length;
      const pendingCount=statusList.filter(x=>x.status==="Pending").length;
      const totalRevenue=invoices.reduce((s,i)=>s+invoiceTotal(i),0);
      const totalMargin=invoices.reduce((s,i)=>{if(!(i.clientRate>0&&i.supplierCost>0))return s;return s+i.volume*(i.clientRate-i.supplierCost);},0);
      return (
      <>
        <div style={{display:"flex",justifyContent:"space-between",marginBottom:20}}>
          <div><div style={{fontSize:18,fontWeight:700}}>Dashboard</div><div style={{fontSize:13,color:"#888"}}>Live data — Supabase connected</div></div>
          <Btn primary onClick={()=>nav("invoices")}>+ New Invoice</Btn>
        </div>
        <Grid cols={4}>
          <MetricCard label="Revenue"       value={`$${(totalRevenue/1000).toFixed(0)}K`} up accent={C.blue}/>
          <MetricCard label="Agent Margin"  value={`$${(totalMargin/1000).toFixed(0)}K`} up accent={C.green}/>
          <MetricCard label="Pending"       value={pendingCount} accent={C.amber} change={overdueCount>0?`▲ ${overdueCount} overdue`:"● No overdue"} up={overdueCount===0}/>
          <MetricCard label="Active Orders" value={serviceOrders.filter(s=>!["Invoiced","Payment"].includes(s.stage)).length} accent={C.purple}/>
        </Grid>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16}}>
          <Card title="Recent Invoices" action={<Btn small onClick={()=>nav("invoices")}>View all</Btn>}>
            <Tbl heads={["Invoice #","Client","Total","Status"]} rows={[...invoices].sort((a,b)=>new Date(b.date||0)-new Date(a.date||0)).slice(0,4).map(i=>[i.id,i.client,`$${invoiceTotal(i).toLocaleString()}`,sb(fullInvoiceStatus(i,allocations,clients.find(c=>c.name===i.client)))])}/>
          </Card>
          <Card title="SO Pipeline" action={<Btn small onClick={()=>nav("service_orders")}>Manage</Btn>}>
            <Tbl heads={["Order","Stage","Airport"]} rows={serviceOrders.slice(0,4).map(s=>[s.id,sb(s.stage),apDisplay(s)])}/>
          </Card>
        </div>
      </>
      );
    },
    analytics:()=><Analytics invoices={invoices} expenses={expenses} serviceOrders={serviceOrders} fuelReleases={fuelReleases} prices={prices} allocations={allocations} clients={clients}/>,
    invoices:()=><Invoices {...sharedProps} adminView={true}/>,
    payments:()=><Payments {...sharedProps}/>,
    service_orders:()=><ServiceOrders {...sharedProps}/>,
    fuel_releases:()=><FuelReleases {...sharedProps}/>,
    expenses:()=><Expenses {...sharedProps}/>,
    clients:()=><Clients clients={clients} setClients={setClients} toast={showToast} setEmailModal={setGlobalEmail}/>,
    prices:()=><Prices supplierPrices={supplierPrices} setSupplierPrices={setSupplierPrices} clientPrices={clientPrices} setClientPrices={setClientPrices} suppliers={suppliers} toast={showToast}/>,
    user_management:()=><UserManagement suppliers={suppliers} clients={clients} isSuperAdmin={isSuperAdmin} toast={showToast}/>,
    email_log:()=>(
      <>
        <div style={{fontSize:18,fontWeight:700,marginBottom:20}}>Email Log <Badge type="info">{emailLog.length}</Badge></div>
        <Card><Tbl heads={["Time","To","Subject","Preview"]} rows={emailLog.map(e=>[new Date(e.time).toLocaleString("en-GB",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}),e.to,e.subject,<span style={{fontSize:12,color:"#999"}}>{e.body?.slice(0,60)}…</span>])}/></Card>
      </>
    ),
    quotations:()=><Quotations {...sharedProps}/>,
    supplier_ledger:()=><SupplierLedger supplierInvoices={supplierInvoices} setSupplierInvoices={setSupplierInvoices} supplierPayments={supplierPayments} setSupplierPayments={setSupplierPayments} supplierAllocations={supplierAllocations} setSupplierAllocations={setSupplierAllocations} suppliers={suppliers} fuelReleases={fuelReleases} toast={showToast}/>,
    soa:()=><SOAPage invoices={invoices} clients={clients} allocations={allocations} payments={payments}/>,
    cl_dashboard:()=><Invoices {...sharedProps} adminView={false}/>,
    my_invoices:()=><Invoices {...sharedProps} adminView={false}/>,
    my_soa:()=>{
      const myClient=clients.find(c=>c.name===user.name);
      return myClient
        ? <SOAPage invoices={invoices} clients={clients} allocations={allocations} payments={payments} lockedClient={myClient.name}/>
        : <div style={{padding:20,color:"#888"}}>No client record matches your account yet — contact admin to link your account to a client.</div>;
    },
    sup_dashboard:()=><FuelReleases {...sharedProps}/>,
    fuel_release_list:()=><FuelReleases {...sharedProps}/>,
    my_prices:()=><MySupplierPrices supplierPrices={supplierPrices} setSupplierPrices={setSupplierPrices} linkedSupplier={user.linked_supplier} toast={showToast}/>,
    pdf_import:()=><PDFImport invoices={invoices} setInvoices={setInvoices} fuelReleases={fuelReleases} setFuelReleases={setFuelReleases} quotations={quotations} setQuotations={setQuotations} serviceOrders={serviceOrders} setServiceOrders={setServiceOrders} toast={showToast} userId={user.sessionUserId}/>,
  };

  const PageComp=PAGES[page];

  return (
    <div style={{display:"flex",height:"100vh",fontFamily:"system-ui,-apple-system,sans-serif",fontSize:14,color:"#111",background:"#f4f5f7"}}>
      {toast&&<Toast msg={toast.msg} type={toast.type} onClose={()=>setToast(null)}/>}
      {globalEmail&&<EmailModal prefill={globalEmail} onSend={handleEmailSend} onClose={()=>setGlobalEmail(null)}/>}

      {/* Sidebar */}
      <div style={{width:218,background:"#0F3460",borderRight:"none",display:"flex",flexDirection:"column",overflow:"hidden"}}>
        <div style={{padding:"14px 16px",borderBottom:"1px solid rgba(255,255,255,0.1)"}}>
          <div style={{display:"flex",alignItems:"center",gap:8}}>
            <img src="/logo.png" alt="Sky Rocket Jet Fuel" style={{height:36,width:"auto",objectFit:"contain",flexShrink:0}} onError={e=>{e.target.style.display="none";e.target.nextSibling.style.display="flex";}} />
            <div style={{display:"none",alignItems:"center",justifyContent:"center",width:36,height:36,background:"rgba(255,255,255,0.15)",borderRadius:6,fontSize:11,fontWeight:800,color:"#fff",letterSpacing:0.5,border:"1px solid rgba(255,255,255,0.25)"}}>SR</div>
            <div><div style={{fontSize:13,fontWeight:700,color:"#fff",lineHeight:1.2}}>Sky Rocket</div><div style={{fontSize:10,color:"rgba(255,255,255,0.5)"}}>Jet Fuel · {portalData.label}</div></div>
          </div>
        </div>
        <div style={{padding:"8px 10px",borderBottom:"1px solid rgba(255,255,255,0.1)",display:"flex",gap:5}}>
          <button onClick={()=>setGlobalEmail({to:"",subject:"",body:"",type:"general"})} style={{flex:1,padding:"5px",border:"1px solid rgba(255,255,255,0.15)",borderRadius:6,background:"rgba(255,255,255,0.08)",color:"rgba(255,255,255,0.8)",cursor:"pointer",fontSize:11}}>Email</button>
          <button onClick={()=>dlCSV(["Invoice #","Date","Client","Total","Status"],invoices.map(i=>[i.id,i.date,i.client,`$${(i.volume*i.clientRate).toFixed(0)}`,i.status]),"fuelops.csv")} style={{flex:1,padding:"5px",border:"1px solid rgba(255,255,255,0.15)",borderRadius:6,background:"rgba(255,255,255,0.08)",color:"rgba(255,255,255,0.8)",cursor:"pointer",fontSize:11}}>Export</button>
        </div>
        <div style={{flex:1,overflowY:"auto",padding:"8px 0"}}>
          {portalData.nav.map(sec=>(
            <div key={sec.section} style={{marginBottom:4}}>
              <div style={{fontSize:9,fontWeight:600,color:"#ccc",padding:"4px 16px 2px",textTransform:"uppercase",letterSpacing:".06em"}}>{sec.section}</div>
              {sec.items.map(item=>(
                <div key={item.id} onClick={()=>nav(item.id)}
                  style={{display:"flex",alignItems:"center",gap:8,padding:"7px 16px",cursor:"pointer",fontSize:13,background:page===item.id?"rgba(255,255,255,0.12)":"transparent",color:page===item.id?"#fff":"rgba(255,255,255,0.65)",fontWeight:page===item.id?600:400,borderLeft:page===item.id?"2px solid rgba(255,255,255,0.8)":"2px solid transparent"}}>
                  <span style={{fontSize:14}}>{item.icon}</span><span>{item.label}</span>
                  {item.id==="invoices"&&invoices.filter(i=>i.status==="Overdue").length>0&&<span style={{marginLeft:"auto",background:C.red,color:"#fff",borderRadius:99,fontSize:9,fontWeight:700,padding:"1px 5px"}}>{invoices.filter(i=>i.status==="Overdue").length}</span>}
                </div>
              ))}
            </div>
          ))}
        </div>
        <div style={{padding:10,borderTop:"1px solid #eee"}}>
          <div style={{fontSize:9,color:"#ccc",marginBottom:6,textTransform:"uppercase",letterSpacing:".06em"}}>My Portal</div>
          {Object.entries(PORTALS).filter(([key])=>isSuperAdmin||key===user.portal).map(([key,p])=>{
            const active=portal===key;
            const allowed=isSuperAdmin||key===user.portal;
            return(
            <button key={key} disabled={!allowed} onClick={()=>{if(allowed){setPortal(key);setPage(PORTALS[key].nav[0].items[0].id);}}}
              style={{display:"flex",alignItems:"center",gap:6,padding:"5px 8px",borderRadius:6,fontSize:11,cursor:allowed?"pointer":"not-allowed",border:active?`1px solid ${p.color}`:"1px solid #eee",background:active?"#E6F1FB":"#fff",color:active?p.color:allowed?"#666":"#ccc",width:"100%",marginBottom:3,fontWeight:active?600:400,opacity:allowed?1:0.4}}>
              <span>{p.icon}</span>{p.label}
            </button>);
          })}
        </div>
      </div>

      {/* Main */}
      <div style={{flex:1,display:"flex",flexDirection:"column",overflow:"hidden"}}>
        <div style={{background:"#fff",borderBottom:"1px solid #eee",padding:"10px 24px",display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0}}>
          <div style={{display:"flex",alignItems:"center",gap:10}}>
            <img src="/logo.png" alt="Sky Rocket" style={{height:28,width:"auto",objectFit:"contain"}} onError={e=>e.target.style.display="none"}/>
            <div style={{fontSize:13,color:"#888"}}>
              Sky Rocket Jet Fuel · <span style={{color:"#111",fontWeight:500}}>{portalData.label}</span>
              {loading&&<span style={{marginLeft:10,color:"#bbb",fontSize:12}}>loading…</span>}
              {!loading&&<span style={{marginLeft:10,color:"#0F6E56",fontSize:11}}>● Live</span>}
            </div>
          </div>
          <div style={{display:"flex",alignItems:"center",gap:12}}>
            <NotificationBell notifs={notifs} setNotifs={setNotifs} userId={user.sessionUserId} nav={nav}/>
            <div style={{display:"flex",alignItems:"center",gap:8}}>
              <div style={{width:30,height:30,borderRadius:99,background:C.blue,color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,fontWeight:700}}>{user.avatar||"?"}</div>
              <div><div style={{fontSize:13,fontWeight:600,lineHeight:1.2}}>{user.name}</div><div style={{fontSize:11,color:"#aaa"}}>{user.role}</div></div>
              <button onClick={logout} style={{marginLeft:4,fontSize:11,color:"#aaa",background:"none",border:"1px solid #eee",borderRadius:6,padding:"4px 8px",cursor:"pointer"}}>Sign out</button>
            </div>
          </div>
        </div>
        <div style={{flex:1,overflowY:"auto",padding:"24px 28px"}}>
          {loading
            ?<div style={{display:"flex",alignItems:"center",justifyContent:"center",height:"50vh",color:"#bbb",fontSize:14}}>⏳ Loading from Supabase…</div>
            :PageComp?<PageComp/>:<div style={{textAlign:"center",padding:"4rem",color:"#bbb"}}><div style={{fontSize:36,marginBottom:8}}>—</div>Coming soon</div>
          }
        </div>
      </div>
    </div>
  );
}
