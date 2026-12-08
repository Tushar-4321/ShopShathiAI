import React, { useEffect, useMemo, useState } from "react";
import { LayoutDashboard, Package, ShoppingCart, Users, Receipt, Bot, Settings, Menu, Search, Plus, Trash2, Pencil, RefreshCw, Send, Store, AlertTriangle, TrendingUp, IndianRupee, Boxes, X, LogOut } from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";

const API = import.meta.env.VITE_API_URL || "http://localhost:8080";
async function request(path, options={}) {
  const r = await fetch(`${API}${path}`, { ...options, headers:{ "Content-Type":"application/json", ...(options.headers||{}) } });
  const data = await r.json().catch(()=>({}));
  if (!r.ok) throw new Error(data.error || "Request failed");
  return data;
}
const money = n => new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:0}).format(Number(n||0));
const nav = [
  ["Dashboard",LayoutDashboard],["Products",Package],["Sales",ShoppingCart],["Customers",Users],["Expenses",Receipt],["AI Assistant",Bot],["Settings",Settings]
];

function App(){
  const [page,setPage]=useState("Dashboard"), [mobile,setMobile]=useState(false), [busy,setBusy]=useState(false), [error,setError]=useState(""), [toast,setToast]=useState("");
  const [dashboard,setDashboard]=useState(null), [business,setBusiness]=useState(null);
  const [products,setProducts]=useState([]), [customers,setCustomers]=useState([]), [sales,setSales]=useState([]), [expenses,setExpenses]=useState([]);
  const [search,setSearch]=useState(""), [modal,setModal]=useState(null), [form,setForm]=useState({}), [chat,setChat]=useState([]), [question,setQuestion]=useState("");
  const [saleItems,setSaleItems]=useState([{product_id:"",quantity:1}]), [saleCustomer,setSaleCustomer]=useState("");
  const load=async()=>{
    setBusy(true);setError("");
    try{
      const [d,b,p,c,s,e]=await Promise.all([request("/api/dashboard"),request("/api/business"),request("/api/products"),request("/api/customers"),request("/api/sales"),request("/api/expenses")]);
      setDashboard(d);setBusiness(b);setProducts(p);setCustomers(c);setSales(s);setExpenses(e);
    }catch(err){setError(err.message+" — check that the backend and MySQL database are running.");}
    finally{setBusy(false);}
  };
  useEffect(()=>{load();},[]);
  const notify=m=>{setToast(m);setTimeout(()=>setToast(""),2800);};
  const openAdd=(kind,item=null)=>{setForm(item?{...item}:{name:"",category:"",price:"",stock:0,phone:"",title:"",amount:"",expense_date:new Date().toISOString().slice(0,10)});setModal({kind,item});};
  const save=async()=>{
    try{
      const {kind,item}=modal || {kind:"Business",item:null};
      if(kind==="Business"){await request("/api/business",{method:"PUT",body:JSON.stringify(form)});}
      else {const plural = kind === "Product" ? "products" : kind === "Customer" ? "customers" : "expenses"; const path="/api/"+plural; await request(path+(item?"/"+item.id:""),{method:item?"PUT":"POST",body:JSON.stringify(form)});}
      setModal(null);notify("Saved successfully");await load();
    }catch(e){notify(e.message);}
  };
  const remove=async(kind,id)=>{
    if(!confirm("Delete this record? This cannot be undone."))return;
    try{await request(`/api/${kind.toLowerCase()}/${id}`,{method:"DELETE"});notify("Deleted");await load();}catch(e){notify(e.message);}
  };
  const recordSale=async()=>{
    try{
      const items=saleItems.map(i=>({product_id:Number(i.product_id),quantity:Number(i.quantity)}));
      const result=await request("/api/sales",{method:"POST",body:JSON.stringify({customer_id:saleCustomer?Number(saleCustomer):null,items})});
      setModal(null);setSaleItems([{product_id:"",quantity:1}]);setSaleCustomer("");notify(`Sale recorded: ${money(result.total_amount)}`);await load();
    }catch(e){notify(e.message);}
  };
  const sendChat=async(text=question)=>{
    if(!text.trim())return;const q=text.trim();setChat(c=>[...c,{role:"user",text:q}]);setQuestion("");
    try{const r=await request("/api/ai/chat",{method:"POST",body:JSON.stringify({message:q})});setChat(c=>[...c,{role:"assistant",text:r.reply,mode:r.mode}]);}
    catch(e){setChat(c=>[...c,{role:"assistant",text:e.message}]);}
  };
  const filtered=(rows,keys)=>rows.filter(r=>keys.some(k=>String(r[k]??"").toLowerCase().includes(search.toLowerCase())));
  const table=(columns,rows,kind)=> <div className="table-wrap"><table><thead><tr>{columns.map(c=><th key={c.key}>{c.label}</th>)}<th>Actions</th></tr></thead><tbody>{filtered(rows,columns.map(c=>c.key)).map(row=><tr key={row.id}>{columns.map(c=><td key={c.key}>{c.render?c.render(row):row[c.key]}</td>)}<td><div className="actions"><button className="icon-btn" onClick={()=>openAdd(kind.slice(0,-1),row)} title="Edit"><Pencil size={15}/></button><button className="icon-btn danger" onClick={()=>remove(kind,row.id)} title="Delete"><Trash2 size={15}/></button></div></td></tr>)}</tbody></table>{!rows.length&&<div className="empty">No records yet. Add your first {kind.slice(0,-1)}.</div>}</div>;
  const stat=(label,value,Icon,sub)=> <div className="stat-card"><div className="stat-top"><span>{label}</span><span className="stat-icon"><Icon size={18}/></span></div><strong>{value}</strong><small>{sub}</small></div>;
  const pageContent=()=>{
    if(page==="Dashboard")return <><div className="page-head"><div><p className="eyebrow">OVERVIEW</p><h1>Good business starts here.</h1><p className="muted">Here's what's happening with your shop today.</p></div><button className="secondary" onClick={load}><RefreshCw size={16}/> Refresh</button></div>
      <div className="stats">{stat("Total sales",money(dashboard?.sales),IndianRupee,"All recorded sales")}{stat("Expenses",money(dashboard?.expenses),Receipt,"All recorded expenses")}{stat("Sales minus expenses",money(dashboard?.difference),TrendingUp,"Not net profit")}{stat("Products",dashboard?.products??0,Boxes,"In your inventory")}</div>
      <div className="dashboard-grid"><section className="panel chart-panel"><div className="panel-head"><div><h3>Sales activity</h3><p className="muted">Recorded sales over recent months</p></div><span className="tag">Sales</span></div><div className="chart">{(dashboard?.monthly||[]).length?<ResponsiveContainer width="100%" height="100%"><AreaChart data={dashboard.monthly}><defs><linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#5578ed" stopOpacity={.28}/><stop offset="100%" stopColor="#5578ed" stopOpacity={0}/></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edf0f5"/><XAxis dataKey="month" axisLine={false} tickLine={false}/><YAxis axisLine={false} tickLine={false}/><Tooltip formatter={v=>money(v)}/><Area type="monotone" dataKey="total" stroke="#5578ed" fill="url(#salesFill)" strokeWidth={3}/></AreaChart></ResponsiveContainer>:<div className="empty">Your sales chart will appear after you record sales.</div>}</div></section>
      <section className="panel"><div className="panel-head"><div><h3>Low stock alerts</h3><p className="muted">Products with 5 or fewer units</p></div><AlertTriangle size={18} color="#d18a24"/></div>{(dashboard?.lowStock||[]).length?dashboard.lowStock.map(p=><div className="stock-row" key={p.id}><span>{p.name}</span><b className="stock-count">{p.stock} left</b></div>):<div className="empty compact">No low-stock products.</div>}</section></div>
      <section className="panel"><div className="panel-head"><div><h3>Recent sales</h3><p className="muted">Latest recorded transactions</p></div><button className="text-btn" onClick={()=>setPage("Sales")}>View all</button></div>{table([{key:"id",label:"Sale ID",render:r=>`#${r.id}`},{key:"customer",label:"Customer",render:r=>r.customer||"Walk-in"},{key:"sale_date",label:"Date",render:r=>new Date(r.sale_date).toLocaleDateString("en-IN")},{key:"total_amount",label:"Amount",render:r=>money(r.total_amount)}],dashboard?.recent||[],"sales")}</section></>;
    if(page==="Products")return <><div className="page-head"><div><p className="eyebrow">INVENTORY</p><h1>Products</h1><p className="muted">Manage your products, pricing and stock levels.</p></div><button className="primary" onClick={()=>openAdd("Product")}><Plus size={17}/> Add product</button></div><div className="panel">{table([{key:"name",label:"Product"},{key:"category",label:"Category"},{key:"price",label:"Price",render:r=>money(r.price)},{key:"stock",label:"Stock",render:r=><span className={r.stock<=5?"low":"good"}>{r.stock} units</span>}],products,"products")}</div></>;
    if(page==="Customers")return <><div className="page-head"><div><p className="eyebrow">RELATIONSHIPS</p><h1>Customers</h1><p className="muted">Keep customer details in one place.</p></div><button className="primary" onClick={()=>openAdd("Customer")}><Plus size={17}/> Add customer</button></div><div className="panel">{table([{key:"name",label:"Customer"},{key:"phone",label:"Phone"},{key:"created_at",label:"Added",render:r=>new Date(r.created_at).toLocaleDateString("en-IN")}],customers,"customers")}</div></>;
    if(page==="Expenses")return <><div className="page-head"><div><p className="eyebrow">CASH OUTFLOW</p><h1>Expenses</h1><p className="muted">Track where your business money goes.</p></div><button className="primary" onClick={()=>openAdd("Expense")}><Plus size={17}/> Add expense</button></div><div className="panel">{table([{key:"title",label:"Description"},{key:"category",label:"Category"},{key:"amount",label:"Amount",render:r=>money(r.amount)},{key:"expense_date",label:"Date",render:r=>new Date(r.expense_date).toLocaleDateString("en-IN")}],expenses,"expenses")}</div></>;
    if(page==="Sales")return <><div className="page-head"><div><p className="eyebrow">REVENUE</p><h1>Sales</h1><p className="muted">Record transactions and automatically update stock.</p></div><button className="primary" onClick={()=>setModal({kind:"Sale"})}><Plus size={17}/> Record sale</button></div><div className="panel">{table([{key:"id",label:"Sale ID",render:r=>`#${r.id}`},{key:"customer",label:"Customer",render:r=>r.customer||"Walk-in"},{key:"sale_date",label:"Date",render:r=>new Date(r.sale_date).toLocaleString("en-IN")},{key:"total_amount",label:"Total",render:r=>money(r.total_amount)}],sales,"sales")}</div></>;
    if(page==="AI Assistant")return <><div className="page-head"><div><p className="eyebrow">YOUR BUSINESS COMPANION</p><h1>AI Assistant</h1><p className="muted">Ask questions about the figures recorded in your shop.</p></div><span className="tag">Data-grounded</span></div><div className="chat-panel"><div className="chat-intro"><div className="bot-avatar"><Bot/></div><h2>How can I help your business?</h2><p className="muted">I can summarize your recorded sales, expenses and stock.</p><div className="suggestions">{["Summarise my business performance","Which products have low stock?","How much have I spent?"].map(q=><button key={q} onClick={()=>sendChat(q)}>{q}</button>)}</div></div><div className="messages">{chat.map((m,i)=><div className={`message ${m.role}`} key={i}><div>{m.text}</div>{m.mode&&<small>{m.mode==="AI"?"Gemini AI":"Database summary"}</small>}</div>)}</div><form className="chat-input" onSubmit={e=>{e.preventDefault();sendChat();}}><input value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Ask about your business..." /><button className="primary" aria-label="Send"><Send size={17}/></button></form><p className="footnote">AI answers depend on your database records. Without a Gemini key, the assistant provides a clearly labelled database summary.</p></div></>;
    return <><div className="page-head"><div><p className="eyebrow">PREFERENCES</p><h1>Settings</h1><p className="muted">Manage your business profile.</p></div></div><div className="panel form-panel"><h3>Business profile</h3><p className="muted">These details identify your demo business.</p><form onSubmit={e=>{e.preventDefault();save();}} className="form-grid">{["business_name","business_type","owner_name","phone"].map(k=><label>{k.replace("_"," ").replace(/\b\w/g,c=>c.toUpperCase())}<input value={form[k]??business?.[k]??""} onChange={e=>setForm({...form,[k]:e.target.value})}/></label>)}<button className="primary">Save business profile</button></form></div></>;
  };
  useEffect(()=>{if(page==="Settings"&&business)setForm({...business});},[page,business]);
  const modalFields=modal?.kind==="Product"?["name","category","price","stock"]:modal?.kind==="Customer"?["name","phone"]:modal?.kind==="Expense"?["title","amount","category","expense_date"]:[];
  return <div className="app-shell">
    <aside className={`sidebar ${mobile?"show":""}`}><div className="brand"><div className="brand-mark"><Store size={21}/></div><div><b>ShopSaathi</b><small>AI BUSINESS SUITE</small></div><button className="close-mobile" onClick={()=>setMobile(false)}><X/></button></div><div className="business-switch"><div className="business-avatar">MS</div><div><b>{business?.business_name||"My Shop"}</b><small>Demo workspace</small></div></div><p className="nav-label">WORKSPACE</p><nav>{nav.map(([n,Icon])=><button key={n} className={page===n?"active":""} onClick={()=>{setPage(n);setMobile(false);setSearch("");}}><Icon size={18}/>{n}{n==="AI Assistant"&&<span className="new-pill">AI</span>}</button>)}</nav><div className="sidebar-bottom"><div className="help-card"><Bot size={19}/><b>Business insights</b><p>Make better decisions with your shop data.</p><button onClick={()=>setPage("AI Assistant")}>Ask ShopSaathi →</button></div><div className="profile"><div className="profile-avatar">S</div><div><b>{business?.owner_name||"Shop Owner"}</b><small>Business owner</small></div><LogOut size={16}/></div></div></aside>
    {mobile&&<div className="scrim" onClick={()=>setMobile(false)}></div>}
    <main className="main"><header className="topbar"><button className="mobile-menu" onClick={()=>setMobile(true)}><Menu/></button><div className="crumb">Workspace <span>/</span> <b>{page}</b></div><div className="top-actions"><div className="searchbox"><Search size={16}/><input placeholder="Search this page..." value={search} onChange={e=>setSearch(e.target.value)}/></div><button className="avatar-small" onClick={()=>setPage("Settings")}>S</button></div></header><div className="content">{error&&<div className="error-banner">{error}<button onClick={load}>Retry</button></div>}{busy&&<div className="loading"><RefreshCw size={15}/> Syncing business data...</div>}{pageContent()}</div><footer>© 2026 ShopSaathi AI <span>Built for small businesses · Demo workspace</span></footer></main>
    {toast&&<div className="toast">{toast}</div>}
    {modal&&<div className="modal-backdrop" onClick={()=>setModal(null)}><div className="modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><p className="eyebrow">SHOPSAATHI</p><h2>{modal.kind==="Sale"?"Record a sale":`${modal.item?"Edit":"Add"} ${modal.kind.toLowerCase()}`}</h2></div><button className="icon-btn" onClick={()=>setModal(null)}><X/></button></div>
      {modal.kind==="Sale"?<><label>Customer (optional)<select value={saleCustomer} onChange={e=>setSaleCustomer(e.target.value)}><option value="">Walk-in customer</option>{customers.map(c=><option value={c.id}>{c.name}</option>)}</select></label>{saleItems.map((it,i)=><div className="sale-line" key={i}><label>Product<select value={it.product_id} onChange={e=>setSaleItems(a=>a.map((v,j)=>j===i?{...v,product_id:e.target.value}:v))}><option value="">Choose product</option>{products.map(p=><option value={p.id}>{p.name} · {money(p.price)} · {p.stock} left</option>)}</select></label><label>Qty<input type="number" min="1" value={it.quantity} onChange={e=>setSaleItems(a=>a.map((v,j)=>j===i?{...v,quantity:e.target.value}:v))}/></label><button className="icon-btn danger" onClick={()=>setSaleItems(a=>a.filter((_,j)=>j!==i))}><Trash2 size={16}/></button></div>)}<button className="text-btn" onClick={()=>setSaleItems(a=>[...a,{product_id:"",quantity:1}])}>+ Add another product</button><div className="modal-actions"><button className="secondary" onClick={()=>setModal(null)}>Cancel</button><button className="primary" onClick={recordSale}>Save sale</button></div></>:<form onSubmit={e=>{e.preventDefault();save();}}>{modalFields.map(k=><label>{k.replace("_"," ").replace(/\b\w/g,c=>c.toUpperCase())}<input type={k==="price"||k==="amount"?"number":k==="stock"?"number":k==="expense_date"?"date":"text"} min={["price","amount"].includes(k)?"0.01":k==="stock"?"0":undefined} step={["price","amount"].includes(k)?"0.01":undefined} required={["name","title","price","amount"].includes(k)} value={form[k]??""} onChange={e=>setForm({...form,[k]:e.target.value})}/></label>)}<div className="modal-actions"><button type="button" className="secondary" onClick={()=>setModal(null)}>Cancel</button><button className="primary">Save</button></div></form>}
    </div></div>}
  </div>;
}
export default App;
