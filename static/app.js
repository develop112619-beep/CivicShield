const app = document.getElementById("app");
const accounts = {
  inspector: { email:"inspector@civicshield.gov", password:"inspector", name:"Arjun Mehta" },
  constructor: { email:"builder@greenbuild.com", password:"builder", name:"ABC Builders" },
  public: { email:"citizen@example.com", password:"citizen", name:"Citizen" }
};
const state = {
  role: "inspector",
  session: JSON.parse(localStorage.getItem("civicshield-session") || "null"),
  reviewStep: 0,
  wizardStep: 0,
  wizardData: {},
  wizardDocuments: [],
  wizardDraftId: null,
  applications: [],
  reports: []
};

async function api(path, options={}) {
  try {
    const res = await fetch(path, {headers:{"Content-Type":"application/json"}, ...options});
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.detail || `Request failed (${res.status})`);
    }
    return await res.json();
  } catch (err) {
    console.error(`CivicShield API error: ${err.message}`);
    toast(err.message || "Unable to complete the request.");
    return null;
  }
}

function statusClass(status) {
  return String(status).toLowerCase().replaceAll(" ","-");
}
function toast(message) {
  const root = document.getElementById("toast-root");
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => el.remove(), 2800);
}
function escapeHtml(value="") {
  return String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;" }[c]));
}

function route() {
  const hash = location.hash.replace("#","");
  if (!state.session) {
    if (hash.startsWith("/public")) return renderPublic();
    if (hash.startsWith("/constructor/register")) return renderConstructorRegister();
    if (hash.startsWith("/constructor")) return renderConstructorLogin();
    if (hash.startsWith("/inspector")) return renderInspectorLogin();
    return renderLanding();
  }
  if (hash.startsWith("/inspector") && state.session.role !== "inspector") {
    location.hash = `/${state.session.role}/dashboard`;
    return;
  }
  if (hash.startsWith("/constructor") && state.session.role !== "constructor") {
    location.hash = `/${state.session.role}/dashboard`;
    return;
  }
  if (hash.startsWith("/inspector")) return renderInspector();
  if (hash.startsWith("/constructor")) return renderConstructor();
  if (hash.startsWith("/public")) return renderPublic();
  renderLanding();
}

function renderLanding() {
  app.innerHTML = `
  <main class="login-page">
    <section class="login-brand">
      <div class="brand-mark"><div class="brand-seal">CS</div><span>CivicShield</span></div>
      <div class="hero-copy">
        <div class="status approved" style="background:rgba(255,255,255,.12);color:white">Municipal operations network</div>
        <h1>Build responsibly.<br>Protect the community.</h1>
        <p>One secure platform for construction approvals, field monitoring, and transparent citizen participation.</p>
        <div class="trust-row">
          <div class="trust-item"><strong>3 Roles</strong><span>Connected workflows</span></div>
          <div class="trust-item"><strong>24/7</strong><span>Public monitoring</span></div>
          <div class="trust-item"><strong>Audited</strong><span>Every decision</span></div>
        </div>
      </div>
    </section>
    <section class="login-panel">
      <div class="login-card">
        <h2>Welcome to CivicShield</h2><p>Choose a portal to continue.</p>
        <div class="role-portal-strip" style="border:1px solid var(--line);border-radius:10px;overflow:hidden">
          <button class="portal-tile" data-go="/inspector/login"><strong>Inspector</strong><span>Municipal review portal</span></button>
          <button class="portal-tile" data-go="/constructor/login"><strong>Constructor</strong><span>Application workspace</span></button>
          <button class="portal-tile" data-go="/public"><strong>Public</strong><span>Search & report</span></button>
        </div>
      </div>
    </section>
  </main>`;
  document.querySelectorAll("[data-go]").forEach(b => b.onclick=()=>location.hash=b.dataset.go);
}

function loginTemplate(role, title, subtitle) {
  const account = accounts[role];
  const roleTabs = "<div class='role-tabs'>" +
    "<button class='role-tab " + (role==="inspector"?"active":"") + "' data-role='inspector'>Inspector</button>" +
    "<button class='role-tab " + (role==="constructor"?"active":"") + "' data-role='constructor'>Constructor</button>" +
    "<button class='role-tab " + (role==="public"?"active":"") + "' data-role='public'>Citizen</button></div>";
  const publicContent = `<button class="primary full" id="enter-public">Continue to public portal</button>
    <div class="login-foot">No account is required to report a public concern.</div>`;
  const constructorRegister = role==="constructor"?
    '<div class="login-foot">New constructor? <button type="button" id="register-link">Create an account</button></div>':"";
  const loginContent = `<form id="login-form">
    <div class="field"><label>Email address</label><input name="email" type="email" value="${account.email}" required></div>
    <div class="field password-wrap"><label>Password</label><input name="password" type="password" value="${account.password}" required><button type="button" id="show-password">◉</button></div>
    <div class="login-options"><label><input type="checkbox" checked> Remember me</label><button type="button" class="back-link">Forgot password?</button></div>
    <button class="primary full" type="submit">Sign in securely</button>${constructorRegister}</form>`;
  app.innerHTML = `
  <main class="login-page">
    <section class="login-brand">
      <div class="brand-mark"><div class="brand-seal">CS</div><span>CivicShield</span></div>
      <div class="hero-copy">
        <div class="status approved" style="background:rgba(255,255,255,.12);color:white">${role==="public"?"Citizen services":"Authorized access"}</div>
        <h1>${role==="inspector"?"Review with confidence.":role==="constructor"?"Plan. Submit. Build.":"Monitor your community."}</h1>
        <p>${role==="inspector"?"A unified command center for applications, field inspections, and construction monitoring.":role==="constructor"?"Manage projects and approvals from submission to construction clearance.":"Explore approved construction and report potential concerns to your municipal team."}</p>
      </div>
    </section>
    <section class="login-panel">
      <div class="login-card">
        ${role==="public"?"":"<button class='back-link' data-back>← Back to portals</button>"}
        <h2>${title}</h2><p>${subtitle}</p>
        ${role==="public"?"":roleTabs}
        ${role==="public"?publicContent:loginContent}
      </div>
    </section>
  </main>`;
  const back=document.querySelector("[data-back]");
  if(back)back.onclick=()=>location.hash="";
  document.querySelectorAll("[data-role]").forEach(b=>b.onclick=()=>{
    const r=b.dataset.role;
    location.hash=r==="public"?"/public":`/${r}/login`;
  });
  const password=document.querySelector("#show-password");
  if(password)password.onclick=()=>{
    const input=document.querySelector("input[name=password]");
    input.type=input.type==="password"?"text":"password";
  };
  const publicButton=document.querySelector("#enter-public");
  if(publicButton)publicButton.onclick=()=>{ state.session={role:"public",name:"Citizen",email:accounts.public.email}; localStorage.setItem("civicshield-session",JSON.stringify(state.session)); location.hash="/public"; };
  const register=document.querySelector("#register-link");
  if(register)register.onclick=()=>location.hash="/constructor/register";
  const form=document.querySelector("#login-form");
  if(form)form.onsubmit=async e=>{
    e.preventDefault();
    const fd=new FormData(form);
    const result=await api("/api/auth/login",{method:"POST",body:JSON.stringify({email:fd.get("email"),password:fd.get("password"),role})});
    const ok=result?.ok;
    if(!ok){toast("Invalid demo credentials");return;}
    state.session={role,name:result.name||account.name,company:result.company||account.name,email:fd.get("email")};
    localStorage.setItem("civicshield-session",JSON.stringify(state.session));
    location.hash=`/${role}/dashboard`;
  };
  const forgot=document.querySelector(".login-options .back-link");
  if(forgot)forgot.onclick=()=>showDialog("Password help","For this local demo, use the demo account password shown in the project README. No password reset email service is configured.");
}

function renderInspectorLogin(){ loginTemplate("inspector","Inspector sign in","Use your authorized municipal account."); }
function renderConstructorLogin(){ loginTemplate("constructor","Constructor workspace","Sign in to manage your construction applications."); }
function renderConstructorRegister(){
  app.innerHTML=`<main class="login-page"><section class="login-brand"><div class="brand-mark"><div class="brand-seal">CS</div><span>CivicShield</span></div><div class="hero-copy"><h1>Start your project journey.</h1><p>Create a constructor account to submit applications and follow municipal decisions.</p></div></section><section class="login-panel"><div class="login-card"><button class="back-link" id="register-back">← Back to sign in</button><h2>Create constructor account</h2><p>Register your organization before submitting a project.</p><form id="register-form"><div class="field"><label>Your name</label><input name="name" required></div><div class="field"><label>Company / organization</label><input name="company" required></div><div class="field"><label>Email</label><input name="email" type="email" required></div><div class="field"><label>Phone</label><input name="phone" type="tel" required></div><div class="field"><label>Registration number</label><input name="registration_number"></div><div class="field"><label>Password (at least 8 characters)</label><input name="password" type="password" minlength="8" required></div><button class="primary full" type="submit">Create account</button></form></div></section></main>`;
  document.querySelector("#register-back").onclick=()=>location.hash="/constructor/login";
  document.querySelector("#register-form").onsubmit=async event=>{
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const result=await api("/api/auth/register",{method:"POST",body:JSON.stringify(Object.fromEntries(form.entries()))});
    if(!result)return;
    state.session={role:"constructor",name:result.name,company:result.company,email:result.email};
    localStorage.setItem("civicshield-session",JSON.stringify(state.session));
    toast("Constructor account created");
    location.hash="/constructor/dashboard";
  };
}

function shell(role, title, nav, content) {
  const names={inspector:"Arjun Mehta",constructor:"ABC Builders",public:"Citizen"};
  const roleLabel={inspector:"Inspector • Zone 4",constructor:"ABC Builders • License CS-8841",public:"Public visitor"};
  app.innerHTML=`<main class="shell">
    <aside class="sidebar">
      <div class="brand-mark"><div class="brand-seal">CS</div><span>CivicShield</span></div>
      <nav class="nav">${nav.map(n=>`<button class="${n.active?"active":""}" data-nav="${n.href}"><span class="nav-icon">${n.icon}</span><span>${n.label}</span></button>`).join("")}</nav>
      <div class="side-bottom"><button class="profile-row profile-button" data-logout><div class="avatar">${(state.session?.name||names[role]).slice(0,1)}</div><div><strong>${escapeHtml(state.session?.name||names[role])}</strong><small>${roleLabel[role]}</small></div><span class="logout-label">Sign out</span></button></div>
    </aside>
    <section class="main">
      <header class="topbar"><div style="display:flex;align-items:center;gap:10px"><button class="icon-btn mobile-menu" aria-label="Toggle navigation">☰</button><h1>${title}</h1></div><div class="top-actions"><button class="icon-btn" title="Help" aria-label="Help" data-help>?</button><button class="icon-btn has-dot" title="Notifications" aria-label="Notifications" data-notifications>♢</button><div class="avatar" style="width:34px;height:34px">${(state.session?.name||names[role]).slice(0,1)}</div></div></header>
      <div class="content">${content}</div>
    </section>
  </main>`;
  document.querySelectorAll("[data-nav]").forEach(b=>b.onclick=()=>location.hash=b.dataset.nav);
  const notice=document.querySelector("[data-notifications]");
  if(notice)notice.onclick=()=>toast("No new notifications");
  const help=document.querySelector("[data-help]");
  if(help)help.onclick=()=>showDialog("CivicShield help","Use the left navigation to open each workspace. Application actions are recorded in the demo database.");
  const menu=document.querySelector(".mobile-menu");
  if(menu)menu.onclick=()=>document.querySelector(".sidebar")?.classList.toggle("sidebar-open");
  const logout=document.querySelector("[data-logout]");
  if(logout)logout.onclick=()=>{state.session=null;localStorage.removeItem("civicshield-session");location.hash="";route()};
}

function showDialog(title, message) {
  const old=document.querySelector(".modal-backdrop");
  if(old)old.remove();
  const modal=document.createElement("div");
  modal.className="modal-backdrop";
  modal.innerHTML=`<section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title"><button class="modal-close" aria-label="Close">×</button><h2 id="modal-title">${escapeHtml(title)}</h2><p>${escapeHtml(message)}</p><button class="primary modal-done">Done</button></section>`;
  document.body.appendChild(modal);
  modal.querySelectorAll(".modal-close,.modal-done").forEach(button=>button.onclick=()=>modal.remove());
  modal.onclick=event=>{if(event.target===modal)modal.remove()};
}

async function ensureInspectorData() {
  if(state.applications.length) return;
  const data=await api("/api/inspector/dashboard");
  state.applications=data?.applications||[
    {id:"CS-2026-1842",name:"Green Residency",constructor:"ABC Builders",zone:"Zone 4",status:"Under Review",floors:4,area:8500,address:"Lakeview Road, Ward 12",updated:"04 Dec 2026"},
    {id:"CS-2026-1838",name:"Sanjay Heights",constructor:"UrbanAxis Ltd.",zone:"Zone 2",status:"Submitted",floors:6,area:11200,address:"Central Avenue, Ward 6",updated:"03 Dec 2026"},
    {id:"CS-2026-1829",name:"Nirmal Plaza",constructor:"Nirmal Constructions",zone:"Zone 4",status:"Correction Required",floors:3,area:6200,address:"Riverside Lane, Ward 11",updated:"02 Dec 2026"},
    {id:"CS-2026-1804",name:"Cedar Business Park",constructor:"Cedar Infra",zone:"Zone 7",status:"Approved",floors:8,area:24000,address:"Market Road, Ward 19",updated:"01 Dec 2026"}
  ];
  state.reports=data?.reports||[
    {id:"RPT-7781",building:"Green Residency",description:"Possible additional structure observed near the east elevation.",risk:84,priority:"High",status:"New",created:"04 Dec 2026"},
    {id:"RPT-7712",building:"Cedar Business Park",description:"Dust and debris blocking the public drain.",risk:58,priority:"Medium",status:"Under Review",created:"03 Dec 2026"}
  ];
}

async function renderInspector(){
  await ensureInspectorData();
  const hash=location.hash;
  if(hash.includes("/applications/")&&!hash.endsWith("/applications")) return renderInspectorReview(hash.split("/").pop());
  if(hash.includes("/reports/")) return renderReportCase(hash.split("/").pop());
  if(hash.includes("/applications")) return renderInspectorApplications();
  if(hash.includes("/reports")) return renderInspectorReports();
  if(hash.includes("/buildings")) return renderInspectorBuildings();
  if(hash.includes("/construction-watch")) return renderInspectorWatch();
  if(hash.includes("/route")) return renderInspectorRoute();
  renderInspectorDashboard();
}

function inspectorNav(active){
  return [
    {icon:"⌂",label:"Overview",href:"/inspector/dashboard",active:active==="dashboard"},
    {icon:"▦",label:"Applications",href:"/inspector/applications",active:active==="applications"},
    {icon:"◎",label:"Citizen reports",href:"/inspector/reports",active:active==="reports"},
    {icon:"◫",label:"Buildings",href:"/inspector/buildings",active:active==="buildings"},
    {icon:"◉",label:"Construction watch",href:"/inspector/construction-watch",active:active==="watch"},
    {icon:"↗",label:"Inspection route",href:"/inspector/route",active:active==="route"},
    {icon:"◷",label:"Analytics",href:"/inspector/analytics",active:active==="analytics"}
  ];
}

function renderInspectorDashboard(){
  const pendingStatuses=["Submitted","Under Review"];
  const resolvedReportStatuses=["Verified Issue","No Violation"];
  const pendingApplications=state.applications.filter(application=>pendingStatuses.includes(application.status));
  const activeReports=state.reports.filter(report=>!resolvedReportStatuses.includes(report.status));
  const highPriorityReports=activeReports.filter(report=>report.priority==="High").length;
  const resolvedReports=state.reports.length-activeReports.length;
  const approvedProjects=state.applications.filter(application=>application.status==="Approved").length;
  const rows=pendingApplications.slice(0,5).map(a=>`<tr><td><strong>${escapeHtml(a.name)}</strong><br><small>${escapeHtml(a.id)}</small></td><td>${escapeHtml(a.zone)}</td><td>${escapeHtml(a.constructor)}</td><td><span class="status ${statusClass(a.status)}">${escapeHtml(a.status)}</span></td><td>${escapeHtml(a.updated)}</td><td><button class="table-action" data-review="${escapeHtml(a.id)}">Review</button></td></tr>`).join("")||'<tr><td colspan="6">No applications are awaiting review.</td></tr>';
  const applicationStatuses=[
    {label:"Submitted",status:"Submitted"},
    {label:"Under review",status:"Under Review"},
    {label:"Corrections required",status:"Correction Required"},
    {label:"Approved",status:"Approved"},
    {label:"Rejected",status:"Rejected"}
  ].map(item=>({label:item.label,status:item.status,count:state.applications.filter(application=>application.status===item.status).length}));
  const maxStatusCount=Math.max(1,...applicationStatuses.map(item=>item.count));
  const activity=[
    ...state.applications.map(application=>({type:"Application",id:application.id,detail:`${application.name} · ${application.status}`,date:application.updated,timestamp:Date.parse(application.updated)||0})),
    ...state.reports.map(report=>({type:"Citizen report",id:report.id,detail:`${report.building} · ${report.status}`,date:report.created,timestamp:Date.parse(report.created)||0}))
  ].sort((a,b)=>b.timestamp-a.timestamp).slice(0,3);
  const today=new Intl.DateTimeFormat("en-IN",{weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(new Date());
  shell("inspector","Municipal Command Center",inspectorNav("dashboard"),`
    <div class="section-head"><div><h2>Good morning, Arjun</h2><p>Municipal operations overview • ${escapeHtml(today)}</p></div><button class="primary" data-reports>View urgent reports</button></div>
    <div class="metrics">
      <div class="metric"><div class="metric-label"><span>Pending applications</span><span>•••</span></div><div class="metric-value">${pendingApplications.length}</div><div class="metric-note">Submitted or under review</div></div>
      <div class="metric"><div class="metric-label"><span>Active reviews</span><span>•••</span></div><div class="metric-value">${state.applications.filter(application=>application.status==="Under Review").length}</div><div class="metric-note">Currently under municipal review</div></div>
      <div class="metric"><div class="metric-label"><span>Citizen reports</span><span>•••</span></div><div class="metric-value">${state.reports.length}</div><div class="metric-note">${activeReports.length} open · ${resolvedReports} resolved · ${highPriorityReports} high priority</div></div>
      <div class="metric"><div class="metric-label"><span>Approved projects</span><span>•••</span></div><div class="metric-value">${approvedProjects}</div><div class="metric-note">Eligible for construction monitoring</div></div>
    </div>
    <div class="grid-2">
      <div><div class="panel"><div class="panel-head"><h3>Applications awaiting review</h3><button class="table-action" data-apps>View all</button></div><div class="table-wrap"><table><thead><tr><th>Project</th><th>Zone</th><th>Constructor</th><th>Status</th><th>Updated</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></div>
      <div class="panel"><div class="panel-head"><h3>Application status</h3><span class="status approved">${state.applications.length} records</span></div><div class="panel-body status-summary">${applicationStatuses.map(item=>`<div class="status-summary-row"><span>${escapeHtml(item.label)}</span><div class="status-summary-track"><span style="width:${item.count/maxStatusCount*100}%"></span></div><strong>${item.count}</strong></div>`).join("")}</div></div></div>
      <div><div class="panel"><div class="panel-head"><h3>Zone map</h3><button class="table-action" data-expand-map>Expand</button></div><div class="panel-body"><div class="map"><i class="map-pin green" style="left:24%;top:38%"></i><i class="map-pin amber" style="left:68%;top:27%"></i><i class="map-pin" style="left:57%;top:62%"></i></div></div></div>
      <div class="panel"><div class="panel-head"><h3>Recent activity</h3></div><div class="panel-body">${activity.length?activity.map(item=>`<div class="activity-item"><i class="activity-dot"></i><div><p>${escapeHtml(item.type)} <strong>${escapeHtml(item.id)}</strong> · ${escapeHtml(item.detail)}</p><small>${escapeHtml(item.date)}</small></div></div>`).join(""):'<p class="muted">No recent activity is recorded.</p>'}</div></div></div>
    </div>`);
  document.querySelectorAll("[data-review]").forEach(b=>b.onclick=()=>location.hash=`/inspector/applications/${b.dataset.review}`);
  const apps=document.querySelector("[data-apps]");if(apps)apps.onclick=()=>location.hash="/inspector/applications";
  const reports=document.querySelector("[data-reports]");if(reports)reports.onclick=()=>location.hash="/inspector/reports";
  const expand=document.querySelector("[data-expand-map]");
  if(expand)expand.onclick=()=>location.hash="/inspector/route";
}

function renderInspectorApplications(){
  const rows=state.applications.map(a=>`<tr><td><strong>${a.name}</strong><br><small>${a.id}</small></td><td>${a.zone}</td><td>${a.constructor}</td><td>${a.floors} floors</td><td><span class="status ${statusClass(a.status)}">${a.status}</span></td><td><button class="table-action" data-review="${a.id}">Open review</button></td></tr>`).join("");
  shell("inspector","Applications",inspectorNav("applications"),`
    <div class="section-head"><div><h2>Construction applications</h2><p>Review, verify, and record municipal decisions.</p></div><div><button class="secondary" data-export-apps>Export CSV</button> <button class="primary" data-toggle-filters>Filters</button></div></div>
    <div class="panel"><div class="panel-head"><h3>All applications</h3><div style="display:flex;gap:8px"><input id="application-search" style="border:1px solid var(--line);border-radius:7px;padding:8px" placeholder="Search applications"><select id="application-status" class="secondary hidden"><option value="">All statuses</option><option>Under Review</option><option>Submitted</option><option>Correction Required</option><option>Approved</option><option>Rejected</option></select></div></div><div class="table-wrap"><table><thead><tr><th>Project</th><th>Zone</th><th>Constructor</th><th>Proposal</th><th>Status</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></div>`);
  document.querySelectorAll("[data-review]").forEach(b=>b.onclick=()=>location.hash=`/inspector/applications/${b.dataset.review}`);
  const search=document.querySelector("#application-search"), status=document.querySelector("#application-status");
  const filterRows=()=>document.querySelectorAll(".table-wrap tbody tr").forEach(row=>{
    const text=row.innerText.toLowerCase();
    row.classList.toggle("hidden",!text.includes(search.value.toLowerCase())||(status.value&&!text.includes(status.value.toLowerCase())));
  });
  search.oninput=filterRows;
  status.onchange=filterRows;
  document.querySelector("[data-toggle-filters]").onclick=()=>status.classList.toggle("hidden");
  document.querySelector("[data-export-apps]").onclick=()=>{
    const csv=[["Project","Application ID","Zone","Constructor","Floors","Area","Status"],...state.applications.map(a=>[a.name,a.id,a.zone,a.constructor,a.floors,a.area,a.status])].map(row=>row.map(value=>`"${String(value).replaceAll('"','""')}"`).join(",")).join("\r\n");
    const link=document.createElement("a");link.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));link.download="civicshield-applications.csv";link.click();URL.revokeObjectURL(link.href);
  };
}

function renderInspectorReview(id){
  const appData=state.applications.find(a=>a.id===id)||state.applications[0];
  const steps=["Constructor","Land information","Land documents","Building details","Plans & documents","GIS verification","AI analysis","Final decision"];
  const stepContent=[
    `<div class="info-grid"><div class="info-item"><label>Constructor</label><strong>${appData.constructor}</strong></div><div class="info-item"><label>Company registration</label><strong>BLD-2024-8841</strong></div><div class="info-item"><label>Registered email</label><strong>projects@${appData.constructor.toLowerCase().replaceAll(" ","")}.com</strong></div><div class="info-item"><label>Phone</label><strong>+91 98765 44321</strong></div><div class="info-item"><label>Application ID</label><strong>${appData.id}</strong></div><div class="info-item"><label>Submitted</label><strong>${appData.updated}</strong></div></div>`,
    `<div class="grid-2"><div class="info-grid"><div class="info-item"><label>Survey number</label><strong>SN-74/14</strong></div><div class="info-item"><label>Plot number</label><strong>Plot 18A</strong></div><div class="info-item"><label>Land area</label><strong>2,400 sq ft</strong></div><div class="info-item"><label>Land use</label><strong>Mixed residential</strong></div><div class="info-item"><label>Coordinates</label><strong>12.9716, 77.5946</strong></div><div class="info-item"><label>Ownership</label><strong>Freehold</strong></div></div><div class="map"><i class="map-pin" style="left:55%;top:48%"></i></div></div>`,
    `<div>${["Ownership / sale deed","Survey and land record","Municipal tax receipt","Land conversion document","Building proposal index"].map((d,i)=>`<div class="document-row"><div class="doc-icon">PDF</div><div class="doc-info"><strong>${d}</strong><small>Uploaded ${appData.updated} • 1.${i+1} MB</small></div><span class="status ${i===4?"correction":"verified"}">${i===4?"Needs review":"Verified"}</span><div class="verification"><button class="secondary" data-preview="${escapeHtml(d)}">Preview</button></div></div>`).join("")}</div>`,
    `<div class="info-grid"><div class="info-item"><label>Building name</label><strong>${appData.name}</strong></div><div class="info-item"><label>Building type</label><strong>Residential apartment</strong></div><div class="info-item"><label>Proposed floors</label><strong>${appData.floors}</strong></div><div class="info-item"><label>Built-up area</label><strong>${appData.area.toLocaleString()} sq ft</strong></div><div class="info-item"><label>Setback</label><strong>3.5 m all sides</strong></div><div class="info-item"><label>Parking</label><strong>12 covered spaces</strong></div></div>`,
    `<div>${["Building plan","Site plan","Structural stability certificate","Floor plan","Parking layout"].map((d,i)=>`<div class="document-row"><div class="doc-icon">${i===2?"PDF":"DWG"}</div><div class="doc-info"><strong>${d}</strong><small>Uploaded ${appData.updated}</small></div><span class="status verified">Verified</span><div class="verification"><button class="secondary" data-preview="${escapeHtml(d)}">Preview</button></div></div>`).join("")}</div>`,
    `<div class="gis-list"><div class="gis-row"><span>Nearest drain</span><strong>42 m</strong></div><div class="gis-row"><span>Nearest lake</span><strong>180 m</strong></div><div class="gis-row"><span>Restricted zone</span><strong>350 m</strong></div><div class="gis-row"><span>Main road</span><strong>18 m</strong></div><div class="gis-row"><span>Nearby approved construction</span><strong>4 properties</strong></div><div class="map" style="height:180px;margin-top:12px"><i class="map-pin green" style="left:22%;top:31%"></i><i class="map-pin amber" style="left:75%;top:55%"></i><i class="map-pin" style="left:52%;top:46%"></i></div></div>`,
    `<div class="grid-2"><div><span class="status correction">Review required</span><h3 style="margin:12px 0 6px">Preliminary advisory analysis</h3><p style="font-size:13px;color:var(--muted)">Land area: 2,400 sq ft<br>Proposed floors: ${appData.floors}<br>Proposed built-up area: ${appData.area.toLocaleString()} sq ft</p><p style="font-size:13px">⚠ Construction near drainage feature<br>✓ Required document set uploaded</p></div><div class="decision-box"><strong>AI result</strong><h4>Potential compliance issue detected</h4><p style="font-size:12px;color:var(--muted)">Authorized inspector verification required.</p></div></div>`,
    `<div class="decision-box"><h4>Final application review</h4><div class="info-grid"><div>Constructor details <strong>✓</strong></div><div>Land details <strong>✓</strong></div><div>Land documents <strong>✓</strong></div><div>Building plans <strong>✓</strong></div><div>GIS analysis <strong>✓</strong></div><div>Inspector notes <strong>✓</strong></div></div><div class="field" style="margin-top:15px"><label>Approval remarks</label><textarea id="review-remarks" rows="3" placeholder="Record official observations and conditions"></textarea></div></div>`
  ];
  const i=state.reviewStep;
  shell("inspector",`Application • ${appData.id}`,inspectorNav("applications"),`
    <div class="section-head"><div><h2>${appData.name}</h2><p>${appData.zone} • ${appData.address}</p></div><span class="status ${statusClass(appData.status)}">${appData.status}</span></div>
    <div class="review-layout">
      <aside class="step-list">${steps.map((s,n)=>`<button class="step ${n===i?"active":""} ${n<i?"done":""}" data-step="${n}"><span class="step-num">${n<i?"✓":n+1}</span><span>${s}</span></button>`).join("")}</aside>
      <section class="panel"><div class="panel-head"><h3>${steps[i]}</h3><span>Step ${i+1} of ${steps.length}</span></div><div class="panel-body">${stepContent[i]}</div></section>
      <aside class="panel"><div class="panel-head"><h3>Inspector decision</h3></div><div class="panel-body"><div class="decision-box" style="margin-bottom:12px"><strong>Application ID</strong><p>${appData.id}</p><strong>Current status</strong><p>${appData.status}</p></div><div class="decision-actions"><button class="primary" data-decision="Approve">Approve</button><button class="amber-btn" data-decision="Correction">Request correction</button><button class="danger" data-decision="Reject">Reject</button></div></aside>
    </div>`);
  document.querySelectorAll("[data-step]").forEach(b=>b.onclick=()=>{state.reviewStep=Number(b.dataset.step);renderInspectorReview(id)});
  document.querySelectorAll("[data-preview]").forEach(b=>b.onclick=()=>showDialog(b.dataset.preview,"This is demo document metadata. No source file was provided for this sample record."));
  document.querySelectorAll("[data-decision]").forEach(b=>b.onclick=async()=>{
    const decision=b.dataset.decision;
    const remarks=document.querySelector("#review-remarks")?.value||"Reviewed and recorded through CivicShield.";
    const result=await api(`/api/inspector/applications/${id}/decision`,{method:"POST",body:JSON.stringify({decision,remarks})});
    const status=decision==="Approve"?"Approved":decision==="Reject"?"Rejected":"Correction Required";
    appData.status=result?.status||status;toast(`Decision recorded: ${status}`);
    state.reviewStep=0;renderInspector();
  });
}

function renderInspectorReports(){
  const cards=state.reports.map(r=>`<div class="project-card"><div style="display:flex;justify-content:space-between"><span class="status ${r.priority==="High"?"rejected":"correction"}">${r.priority} priority</span><strong>${r.risk}/100</strong></div><h3 style="margin-top:12px">${r.building}</h3><p>${r.description}</p><div class="project-foot"><small>${r.id} • ${r.created}</small><button class="table-action" data-case="${r.id}">Open case</button></div></div>`).join("");
  shell("inspector","Citizen reports",inspectorNav("reports"),`
    <div class="section-head"><div><h2>Citizen problem reports</h2><p>Advisory AI indicators require authorized inspector verification.</p></div><button class="primary" data-create-inspection>Create inspection</button></div>
    <div class="grid-3">${cards}</div>`);
  document.querySelectorAll("[data-case]").forEach(b=>b.onclick=()=>location.hash=`/inspector/reports/${b.dataset.case}`);
  document.querySelector("[data-create-inspection]").onclick=()=>location.hash="/inspector/route";
}

function renderReportCase(id){
  const r=state.reports.find(x=>x.id===id)||state.reports[0];
  if(!r){
    shell("inspector","Report not found",inspectorNav("reports"),`<div class="panel empty-state"><h3>Report not found</h3><p>This report may have been removed or is no longer available.</p><button class="primary" id="back-to-reports">Back to citizen reports</button></div>`);
    document.querySelector("#back-to-reports").onclick=()=>location.hash="/inspector/reports";
    return;
  }
  const building=state.applications.find(application=>application.name.toLowerCase()===String(r.building).toLowerCase());
  const floorsLabel=building?.status==="Approved"?"Approved floors":"Proposed floors";
  const areaLabel=building?.status==="Approved"?"Approved area":"Proposed area";
  const rewardSummary=r.reward_issued?`${r.reward_points} credits issued`:
    r.status==="Verified Issue"&&!r.reporter_email?"Verified; no contact email, so no credits issued":
    r.status==="Verified Issue"?"Verified; reward not recorded":
    r.status==="No Violation"?"No violation; no credits issued":"Pending inspector verification";
  const analysisSummary=r.status==="Verified Issue"?"Inspector verification confirmed this report.":
    r.status==="No Violation"?"The inspector recorded no violation.":"Potential issue detected — inspector verification required.";
  shell("inspector",`Case • ${r.id}`,inspectorNav("reports"),`
    <div class="section-head"><div><h2>${r.building}</h2><p>Citizen report • ${r.created} • ${r.id}</p></div><div><span class="status rejected">${r.priority} priority</span> <span class="status ${statusClass(r.status||"New")}">${escapeHtml(r.status||"New")}</span></div></div>
    <div class="grid-2"><div><div class="panel"><div class="panel-head"><h3>Site evidence</h3></div><div class="panel-body"><div class="empty-state"><p>No photo is stored for this demo report.</p><small>Report attachments are not persisted.</small></div></div></div><div class="panel"><div class="panel-head"><h3>Case information</h3></div><div class="panel-body"><div class="info-grid"><div class="info-item"><label>Building</label><strong>${escapeHtml(r.building)}</strong></div><div class="info-item"><label>Zone</label><strong>${escapeHtml(building?.zone||"Not available")}</strong></div><div class="info-item"><label>${floorsLabel}</label><strong>${building?`${building.floors} floors`:"Not available"}</strong></div><div class="info-item"><label>${areaLabel}</label><strong>${building?`${Number(building.area).toLocaleString()} sq ft`:"Not available"}</strong></div><div class="info-item"><label>Citizen contact</label><strong>${escapeHtml(r.reporter_email||"Not provided")}</strong></div><div class="info-item"><label>Reward</label><strong>${escapeHtml(rewardSummary)}</strong></div></div></div></div></div>
    <div><div class="panel"><div class="panel-head"><h3>AI comparison</h3></div><div class="panel-body"><div class="risk-ring"><strong>${r.risk}</strong></div><div class="risk-score-box"><h3>Risk indicator</h3><p>${escapeHtml(analysisSummary)}</p></div></div></div><div class="decision-actions"><button class="primary" id="verified-issue">Verified issue</button><button class="secondary" id="no-violation">No violation</button><button class="amber-btn" id="field-inspection">Schedule field inspection</button></div></div></div>`);
  const actions={
    "verified-issue":"Verified Issue",
    "no-violation":"No Violation",
    "field-inspection":"Field Inspection Scheduled"
  };
  Object.entries(actions).forEach(([buttonId,decision])=>{
    const button=document.getElementById(buttonId);
    if(button)button.onclick=async()=>{
      const result=await api(`/api/inspector/reports/${id}/decision`,{method:"POST",body:JSON.stringify({status:decision})});
      if(!result)return;
      r.status=decision;
      r.reward_issued=Boolean(r.reward_issued||result.pointsAwarded);
      r.reward_points=result.pointsAwarded||r.reward_points||0;
      if(decision==="Verified Issue"&&result.pointsAwarded)toast(`${decision}: ${result.pointsAwarded} credits awarded to the citizen.`);
      else if(decision==="Verified Issue")toast("Issue verified; credits were already issued or no reward email was recorded.");
      else if(decision==="No Violation")toast("No violation recorded. No reward credits were issued.");
      else toast("Field inspection scheduled. Credits remain pending verification.");
      renderReportCase(id);
    };
  });
}

function renderInspectorBuildings(){
  const rows=state.applications.filter(a=>a.status==="Approved").concat(state.applications).slice(0,6).map(a=>`<tr><td><strong>${a.name}</strong></td><td>${a.zone}</td><td>${a.floors} floors</td><td>${a.area.toLocaleString()} sq ft</td><td><span class="status approved">${a.status==="Approved"?"Approved":"Under construction"}</span></td></tr>`).join("");
  shell("inspector","Buildings",inspectorNav("buildings"),`<div class="section-head"><div><h2>Municipal building register</h2><p>Approved and monitored properties.</p></div></div><div class="panel"><div class="table-wrap"><table><thead><tr><th>Building</th><th>Zone</th><th>Floors</th><th>Approved area</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table></div></div>`);
}
function renderInspectorWatch(){
  shell("inspector","Construction watch",inspectorNav("watch"),`<div class="section-head"><div><h2>Construction watch</h2><p>Approved projects under active field monitoring.</p></div><button class="primary" data-schedule-observation>Schedule observation</button></div><div class="grid-3">${["Green Residency","Cedar Business Park","Silver Oak Towers"].map((n,i)=>`<div class="project-card"><span class="status watch">Active watch</span><h3 style="margin-top:12px">${n}</h3><p>Observation ${i+1} of 8 • Next field visit in ${i+3} days</p><div class="project-foot"><small>${[72,48,61][i]}% complete</small><button class="table-action" data-open-watch="${escapeHtml(n)}">Open watch</button></div></div>`).join("")}</div>`);
  document.querySelector("[data-schedule-observation]").onclick=()=>location.hash="/inspector/route";
  document.querySelectorAll("[data-open-watch]").forEach(button=>button.onclick=()=>showDialog(`${button.dataset.openWatch} construction watch`,"Review the approved project, recent observations, and upcoming field inspection from the Buildings and Inspection Route sections."));
}
function renderInspectorRoute(){
  shell("inspector","Inspection route",inspectorNav("route"),`<div class="section-head"><div><h2>Today’s field route</h2><p>Thursday, 12 December • 4 scheduled inspections</p></div><button class="primary" data-optimize-route>Optimize route</button></div><div class="grid-2"><div class="panel"><div class="panel-head"><h3>Route stops</h3></div><div class="panel-body"><div class="activity-item"><strong style="color:var(--green)">09:30</strong><div><p>Green Residency</p><small>Citizen report verification</small></div></div><div class="activity-item"><strong style="color:var(--green)">11:15</strong><div><p>Nirmal Plaza</p><small>Correction follow-up</small></div></div><div class="activity-item"><strong style="color:var(--green)">14:00</strong><div><p>Cedar Business Park</p><small>Construction observation</small></div></div></div></div><div class="panel"><div class="panel-head"><h3>Route map</h3></div><div class="panel-body"><div class="map" style="height:300px"><i class="map-pin" style="left:30%;top:38%"></i><i class="map-pin amber" style="left:52%;top:22%"></i><i class="map-pin green" style="left:68%;top:68%"></i></div></div></div></div>`);
  document.querySelector("[data-optimize-route]").onclick=()=>showDialog("Route optimized","Stops are ordered by scheduled inspection time. Connect municipal GIS routing to calculate live travel times.");
}

function renderConstructor(){
  const hash=location.hash.replace("#","");
  if(hash.includes("/application/new"))return renderConstructorWizard();
  if(hash.includes("/application/")&&hash.includes("/status"))return renderConstructorStatus(hash.split("/")[3]);
  if(hash==="/constructor/applications")return renderConstructorApplications();
  if(hash.includes("/notifications"))return renderConstructorNotifications();
  renderConstructorDashboard();
}
function constructorNav(active){
  return [{icon:"⌂",label:"Overview",href:"/constructor/dashboard",active:active==="dashboard"},{icon:"▦",label:"Applications",href:"/constructor/applications",active:active==="applications"},{icon:"＋",label:"New application",href:"/constructor/application/new",active:active==="new"},{icon:"♢",label:"Notifications",href:"/constructor/notifications",active:active==="notifications"}];
}
async function constructorProjects(){
  const company=state.session?.company||state.session?.name||"ABC Builders";
  const result=await api(`/api/constructor/applications?company=${encodeURIComponent(company)}`);
  return (result||[]).map(p=>({
    name:p.name,id:p.id,status:p.status,zone:p.zone,date:p.updated
  }));
}
async function renderConstructorDashboard(){
  const cards=await constructorProjects();
  const counts={
    total:cards.length,
    review:cards.filter(c=>["Submitted","Under Review","Documents Verification","Land Verification","Building Verification","Field Verification"].includes(c.status)).length,
    correction:cards.filter(c=>c.status==="Correction Required").length,
    approved:cards.filter(c=>c.status==="Approved").length,
    drafts:cards.filter(c=>c.status==="Draft").length,
    rejected:cards.filter(c=>c.status==="Rejected").length
  };
  const company=state.session?.company||state.session?.name||"Constructor";
  shell("constructor","Constructor Workspace",constructorNav("dashboard"),`
    <div class="section-head"><div><h2>Welcome, ${escapeHtml(company)}</h2><p>Track applications and manage project submissions.</p></div><button class="primary" id="new-app">＋ New application</button></div>
    ${cards.some(c=>c.status==="Approved")?`<div class="approved-banner"><strong>✓ ${cards.filter(c=>c.status==="Approved").length} approved project${counts.approved===1?"":"s"}</strong><span>Construction may begin only according to each approved application and municipal conditions.</span></div>`:""}
    <div class="metrics"><div class="metric"><div class="metric-label">All projects</div><div class="metric-value">${counts.total}</div></div><div class="metric"><div class="metric-label">Submitted / under review</div><div class="metric-value">${counts.review}</div></div><div class="metric"><div class="metric-label">Corrections required</div><div class="metric-value">${counts.correction}</div></div><div class="metric"><div class="metric-label">Approved</div><div class="metric-value" style="color:var(--green)">${counts.approved}</div></div></div>
    <div class="section-head"><div><h2>Your projects</h2><p>${counts.drafts} draft${counts.drafts===1?"":"s"} · ${counts.rejected} rejected</p></div><button class="secondary" data-all-applications>View all applications</button></div>
    ${cards.length?`<div class="grid-3">${cards.map(c=>`<div class="project-card"><span class="status ${statusClass(c.status)}">${escapeHtml(c.status)}</span><h3 style="margin-top:12px">${escapeHtml(c.name)}</h3><p>${escapeHtml(c.id)}<br>${escapeHtml(c.zone)} • Updated ${escapeHtml(c.date)}</p><div class="project-foot"><small>${escapeHtml(c.status)}</small><button class="table-action" data-status="${escapeHtml(c.id)}">View status</button></div></div>`).join("")}</div>`:`<div class="panel empty-state"><h3>No projects yet</h3><p>Create a construction application to see its submission status and progress here.</p><button class="primary" data-start-first-project>Create your first application</button></div>`}`);
  document.querySelector("#new-app").onclick=()=>location.hash="/constructor/application/new";
  const all=document.querySelector("[data-all-applications]");if(all)all.onclick=()=>location.hash="/constructor/applications";
  const first=document.querySelector("[data-start-first-project]");if(first)first.onclick=()=>location.hash="/constructor/application/new";
  document.querySelectorAll("[data-status]").forEach(button=>button.onclick=()=>location.hash=`/constructor/application/${button.dataset.status}/status`);
}
async function renderConstructorApplications(){
  const cards=await constructorProjects();
  shell("constructor","My applications",constructorNav("applications"),`
    <div class="section-head"><div><h2>My applications</h2><p>Review current status and any required next steps.</p></div><button class="primary" data-new-application>＋ New application</button></div>
    ${cards.length?`<div class="panel"><div class="table-wrap"><table><thead><tr><th>Project</th><th>Application ID</th><th>Zone</th><th>Status</th><th>Last updated</th><th></th></tr></thead><tbody>${cards.map(c=>`<tr><td><strong>${escapeHtml(c.name)}</strong></td><td>${escapeHtml(c.id)}</td><td>${escapeHtml(c.zone)}</td><td><span class="status ${statusClass(c.status)}">${escapeHtml(c.status)}</span></td><td>${escapeHtml(c.date)}</td><td><button class="table-action" data-status="${escapeHtml(c.id)}">View status</button></td></tr>`).join("")}</tbody></table></div></div>`:`<div class="panel empty-state"><h3>No applications found</h3><p>Your submitted applications will appear here.</p><button class="primary" data-new-application>Create application</button></div>`}`);
  document.querySelector("[data-new-application]").onclick=()=>location.hash="/constructor/application/new";
  document.querySelectorAll("[data-status]").forEach(button=>button.onclick=()=>location.hash=`/constructor/application/${button.dataset.status}/status`);
}
async function renderConstructorStatus(id){
  const data=await api(`/api/constructor/applications/${id}`);
  const project=data||{id,name:id==="CS-2026-1842"?"Green Residency":"Project application",status:"Under Review",zone:"Zone 4",floors:4,area:8500,address:"Lakeview Road, Ward 12",updated:"12 Dec 2026"};
  const correction=project.status==="Correction Required";
  const editable=correction||project.status==="Draft";
  shell("constructor",`Application • ${project.id}`,constructorNav("applications"),`
    <div class="section-head"><div><h2>${escapeHtml(project.name)}</h2><p>${escapeHtml(project.id)} • ${escapeHtml(project.zone)}</p></div><span class="status ${statusClass(project.status)}">${escapeHtml(project.status)}</span></div>
    ${project.status==="Approved"?`<div class="approved-banner"><strong>✓ APPROVED — CONSTRUCTION MAY BEGIN</strong><span>Proceed according to the approved application and applicable municipal requirements.</span></div>`:""}
    ${editable?`<div class="decision-box" style="margin-bottom:16px"><strong>${correction?"Correction required":"Draft saved"}</strong><p>${correction?"Please review the inspector's notes and submit corrected information.":"Continue completing this application and submit it for review."}</p><button class="${correction?"amber-btn":"primary"}" id="edit-correction">${correction?"Edit and resubmit":"Continue draft"}</button></div>`:""}
    <div class="grid-2"><div class="panel"><div class="panel-head"><h3>Application summary</h3></div><div class="panel-body"><div class="info-grid"><div class="info-item"><label>Building</label><strong>${escapeHtml(project.name)}</strong></div><div class="info-item"><label>Proposed floors</label><strong>${project.floors}</strong></div><div class="info-item"><label>Built-up area</label><strong>${Number(project.area).toLocaleString()} sq ft</strong></div><div class="info-item"><label>Location</label><strong>${escapeHtml(project.address||project.zone)}</strong></div></div></div></div><div class="panel"><div class="panel-head"><h3>Review progress</h3></div><div class="panel-body"><div class="activity-item"><strong>✓</strong><div><p>Application saved</p><small>${escapeHtml(project.updated)}</small></div></div><div class="activity-item"><strong>${project.status==="Draft"?"•":"✓"}</strong><div><p>Submitted for review</p><small>${project.status==="Draft"?"Not submitted":project.status}</small></div></div><div class="activity-item"><strong>${project.status==="Approved"?"✓":"•"}</strong><div><p>Inspector decision</p><small>${escapeHtml(project.status)}</small></div></div></div></div></div>
    <button class="secondary" id="back-applications">← Back to applications</button>`);
  document.querySelector("#back-applications").onclick=()=>location.hash="/constructor/applications";
  const edit=document.querySelector("#edit-correction");
  if(edit)edit.onclick=()=>{
    state.wizardDraftId=id;
    state.wizardData={...(project.details||{}),projectName:project.name,zone:project.zone,
      floors:project.floors,area:project.area,address:project.address};
    state.wizardDocuments=(project.documents||[]).map(doc=>({name:doc.name,fileName:doc.file_name,size:doc.file_size}));
    state.wizardLoaded=true;
    location.hash="/constructor/application/new";
  };
}
function renderConstructorWizard(){
  const titles=["Project details","Land details","Ownership details","Documents"];
  const i=state.wizardStep;
  if(!state.wizardLoaded){
    const saved=JSON.parse(localStorage.getItem("civicshield-constructor-draft")||"null");
    if(saved){state.wizardData=saved.data||{};state.wizardDocuments=saved.documents||[];state.wizardDraftId=saved.id||null;}
    state.wizardLoaded=true;
  }
  const value=(key,fallback)=>escapeHtml(state.wizardData[key]??fallback);
  let body="";
  if(i===0)body=`<div class="form-grid"><div class="field"><label>Project name</label><input data-wizard="projectName" value="${value("projectName","Green Residency")}" required></div><div class="field"><label>Building type</label><select data-wizard="buildingType"><option ${value("buildingType","Residential apartment")==="Residential apartment"?"selected":""}>Residential apartment</option><option ${value("buildingType","")==="Commercial"?"selected":""}>Commercial</option><option ${value("buildingType","")==="Mixed use"?"selected":""}>Mixed use</option></select></div><div class="field"><label>Purpose</label><select data-wizard="purpose"><option ${value("purpose","Residential")==="Residential"?"selected":""}>Residential</option><option ${value("purpose","")==="Commercial"?"selected":""}>Commercial</option></select></div><div class="field"><label>Proposed floors</label><input data-wizard="floors" type="number" min="1" value="${value("floors","4")}" required></div><div class="field"><label>Built-up area (sq ft)</label><input data-wizard="area" type="number" min="1" value="${value("area","8500")}" required></div><div class="field"><label>Estimated start date</label><input data-wizard="startDate" type="date" value="${value("startDate","2026-12-15")}"></div></div>`;
  if(i===1)body=`<div class="form-grid"><div class="field"><label>Survey number</label><input data-wizard="surveyNumber" value="${value("surveyNumber","SN-74/14")}"></div><div class="field"><label>Plot number</label><input data-wizard="plotNumber" value="${value("plotNumber","Plot 18A")}"></div><div class="field"><label>Land area (sq ft)</label><input data-wizard="landArea" type="number" value="${value("landArea","2400")}"></div><div class="field"><label>City / zone</label><input data-wizard="zone" value="${value("zone","Zone 4")}"></div><div class="field span-2"><label>Address</label><input data-wizard="address" value="${value("address","Lakeview Road, Ward 12")}"></div><div class="field"><label>Latitude</label><input data-wizard="latitude" value="${value("latitude","12.9716")}"></div><div class="field"><label>Longitude</label><input data-wizard="longitude" value="${value("longitude","77.5946")}"></div></div><div class="map" style="height:180px;margin-top:8px"><i class="map-pin" style="left:55%;top:48%"></i></div>`;
  if(i===2)body=`<div class="form-grid"><div class="field"><label>Owner name</label><input data-wizard="ownerName" value="${value("ownerName","Lakeview Properties Ltd.")}"></div><div class="field"><label>Ownership type</label><select data-wizard="ownershipType"><option ${value("ownershipType","Company")==="Company"?"selected":""}>Company</option><option ${value("ownershipType","")==="Individual"?"selected":""}>Individual</option></select></div><div class="field"><label>Registration / reference number</label><input data-wizard="registrationNumber" value="${value("registrationNumber","PROP-8841")}"></div><div class="field"><label>Property details</label><input data-wizard="propertyDetails" value="${value("propertyDetails","Freehold residential plot")}"></div></div>`;
  if(i===3)body=`<div>${["Ownership document","Sale deed","Survey document","Tax document","Building plan","Site plan","Structural document"].map((d,index)=>{const selected=state.wizardDocuments.find(doc=>doc.name===d);return `<div class="upload-zone" style="padding:12px;margin-bottom:8px;text-align:left"><strong>${d}</strong><div class="document-upload-action"><span id="file-name-${index}">${selected?escapeHtml(selected.fileName):"No file selected"}</span><label for="document-${index}">Choose file</label><input type="file" id="document-${index}" data-document-name="${escapeHtml(d)}" accept=".pdf,.jpg,.jpeg,.png,.dwg"></div></div>`}).join("")}<p class="muted">Selected file names and sizes are saved with the application in this demo.</p></div>`;
  shell("constructor","New construction application",constructorNav("new"),`
    <div class="section-head"><div><h2>Create construction application</h2><p>Complete all required sections before submission.</p></div><button class="secondary" id="save-draft">Save draft</button></div>
    <div class="wizard"><div class="wizard-progress">${titles.map((t,n)=>`<div class="wizard-step ${n===i?"active":""} ${n<i?"done":""}"><span>${n<i?"✓":n+1}</span><div>${t}</div></div>`).join("")}</div><div class="panel"><div class="panel-head"><h3>${titles[i]}</h3><span>Step ${i+1} of ${titles.length}</span></div><div class="panel-body">${body}</div></div><div style="display:flex;justify-content:space-between">${i>0?`<button class="secondary" id="prev-step">Back</button>`:'<span></span>'}<button class="primary" id="next-step">${i===titles.length-1?"Submit for review":"Continue"}</button></div></div>`);
  const collect=()=>document.querySelectorAll("[data-wizard]").forEach(input=>state.wizardData[input.dataset.wizard]=input.value);
  const saveDraft=async()=>{
    collect();
    const data=wizardPayload();
    if(!data.name){toast("Enter a project name before saving.");return null;}
    const result=state.wizardDraftId?
      await api(`/api/constructor/applications/${state.wizardDraftId}`,{method:"PUT",body:JSON.stringify(data)}):
      await api("/api/constructor/applications",{method:"POST",body:JSON.stringify(data)});
    if(!result)return null;
    state.wizardDraftId=result.id;
    localStorage.setItem("civicshield-constructor-draft",JSON.stringify({id:result.id,data:state.wizardData,documents:state.wizardDocuments}));
    return result;
  };
  document.querySelector("#save-draft").onclick=async()=>{if(await saveDraft())toast("Draft saved to your applications.");};
  const prev=document.querySelector("#prev-step");
  if(prev)prev.onclick=()=>{collect();state.wizardStep=Math.max(0,i-1);renderConstructorWizard()};
  document.querySelectorAll("[data-document-name]").forEach(input=>input.onchange=()=>{
    const file=input.files[0];if(!file)return;
    state.wizardDocuments=state.wizardDocuments.filter(doc=>doc.name!==input.dataset.documentName);
    state.wizardDocuments.push({name:input.dataset.documentName,fileName:file.name,size:file.size});
    document.querySelector(`#file-name-${input.id.split("-")[1]}`).textContent=file.name;
  });
  document.querySelector("#next-step").onclick=async()=>{
    collect();
    if(i<titles.length-1){state.wizardStep=i+1;renderConstructorWizard();return;}
    if(!state.wizardData.projectName||Number(state.wizardData.floors)<1||Number(state.wizardData.area)<1||!state.wizardData.address){
      toast("Check the project name, land address, floor count, and building area.");return;
    }
    const draft=await saveDraft();
    if(!draft)return;
    const submitted=await api(`/api/constructor/applications/${draft.id}/submit`,{method:"POST",body:"{}"});
    if(!submitted)return;
    state.wizardStep=0;state.wizardData={};state.wizardDocuments=[];state.wizardDraftId=null;state.wizardLoaded=false;
    localStorage.removeItem("civicshield-constructor-draft");
    toast("Application submitted — under review.");
    location.hash="/constructor/applications";
  };
}
function wizardPayload(){
  return {
    name:state.wizardData.projectName||"",
    constructor:state.session?.company||state.session?.name||"ABC Builders",
    zone:state.wizardData.zone||"Zone 4",
    floors:Number(state.wizardData.floors||0),
    area:Number(state.wizardData.area||0),
    address:state.wizardData.address||"",
    details:state.wizardData,
    documents:state.wizardDocuments
  };
}
function renderConstructorNotifications(){
  shell("constructor","Notifications",constructorNav("notifications"),`<div class="section-head"><div><h2>Notifications</h2><p>Updates and required actions for your applications.</p></div></div><div class="panel"><div class="panel-body"><div class="activity-item"><i class="activity-dot"></i><div><p><strong>Green Residency</strong> — application under inspection review</p><small>18 minutes ago</small></div></div><div class="activity-item"><i class="activity-dot"></i><div><p><strong>Nirmal Plaza</strong> — correction request received</p><small>Yesterday</small></div></div></div></div>`);
}

function publicNav(active=""){
  return `<header class="public-nav"><div class="brand-mark"><div class="brand-seal" style="border-color:#b5c8c1;color:var(--forest);background:#edf4f1">CS</div><span>CivicShield</span></div><nav class="public-nav-links"><a href="#/public">Buildings</a><a href="#/public/map">Public map</a><a class="report-nav-link" href="#/public/report">Report an issue</a><a class="rewards-nav-link" href="#/public/rewards">My rewards</a></nav></header>`;
}
function renderPublic(){
  const hash=location.hash.replace("#","");
  if(hash.includes("/buildings/"))return renderPublicBuilding(hash.split("/").pop());
  if(hash.includes("/report"))return renderPublicReport(hash);
  if(hash.includes("/rewards"))return renderPublicRewards();
  if(hash.includes("/map"))return renderPublicMap();
  renderPublicBuildings();
}
function publicShell(title,content){
  app.innerHTML=`<main>${publicNav()}</main>`;
  const main=app.querySelector("main");
  main.insertAdjacentHTML("beforeend",content);
}
async function renderPublicBuildings(){
  const records=await api("/api/public/buildings");
  if(!records)return;
  const buildings=records.map(record=>({
    id:record.id,name:record.name,address:record.address,zone:record.zone,
    floors:record.floors,area:record.area,status:record.status,
    surveyNumber:record.survey_number||"Not provided"
  }));
  publicShell("Public buildings",`
    <section class="public-hero"><p>CIVIC CONSTRUCTION DIRECTORY</p><h1>Explore approved construction</h1><p>Presentation demo records. Survey references are illustrative and should be confirmed against municipal records.</p><div class="public-search"><input id="public-search" placeholder="Search by building, road, project ID, or survey number"><button id="search-building" type="button">Search</button></div><button class="primary report-hero-button" id="hero-report">Report an issue</button></section>
    <section class="public-content"><div class="section-head"><div><h2>Approved projects nearby</h2><p id="public-result-count" aria-live="polite">Showing ${buildings.length} public project${buildings.length===1?"":"s"}</p></div><select class="secondary" id="public-zone"><option value="">All zones</option>${[...new Set(buildings.map(b=>b.zone))].map(zone=>`<option>${escapeHtml(zone)}</option>`).join("")}</select></div>${buildings.length?`<div class="building-grid">${buildings.map(b=>`<article class="building-card" data-building-card data-zone="${escapeHtml(b.zone)}" data-search="${escapeHtml([b.name,b.address,b.id,b.zone,b.surveyNumber].join(" "))}"><div class="building-image"></div><div class="building-card-body"><span class="status approved">Approved</span><h3 style="margin-top:10px">${escapeHtml(b.name)}</h3><p>${escapeHtml(b.address)}</p><p class="survey-reference"><strong>Survey No.</strong> ${escapeHtml(b.surveyNumber)}</p><div class="building-specs"><div><strong>${b.floors}</strong><small>Approved floors</small></div><div><strong>${Number(b.area).toLocaleString()} sq ft</strong><small>Approved area</small></div></div><button class="secondary full" data-building="${escapeHtml(b.id)}">View building</button></div></article>`).join("")}</div><div id="public-no-results" class="panel empty-state hidden"><h3>No matching projects</h3><p>Try a building name, road, project ID, zone, or survey number.</p><button class="secondary" id="clear-public-search" type="button">Clear search</button></div>`:`<div class="panel empty-state"><h3>No approved buildings are listed yet</h3><p>You can still report a concern about a construction site.</p><button class="primary" data-empty-report>Report an issue</button></div>`}</section>`);
  document.querySelectorAll("[data-building]").forEach(button=>button.onclick=()=>location.hash=`/public/buildings/${encodeURIComponent(button.dataset.building)}`);
  const reportButton=document.querySelector("#hero-report")||document.querySelector("[data-empty-report]");
  if(reportButton)reportButton.onclick=()=>location.hash="/public/report";
  const search=document.querySelector("#public-search"),zone=document.querySelector("#public-zone");
  const filterBuildings=()=>{
    const query=search.value.trim().toLowerCase();
    let visible=0;
    document.querySelectorAll("[data-building-card]").forEach(card=>{
      const matchText=card.dataset.search.toLowerCase().includes(query);
      const matchZone=!zone.value||card.dataset.zone===zone.value;
      card.classList.toggle("hidden",!matchText||!matchZone);
      if(matchText&&matchZone)visible++;
    });
    document.querySelector("#public-result-count").textContent=`Showing ${visible} public project${visible===1?"":"s"}`;
    const noResults=document.querySelector("#public-no-results");
    if(noResults)noResults.classList.toggle("hidden",visible>0);
  };
  document.querySelector("#search-building").onclick=filterBuildings;
  search.oninput=filterBuildings;
  search.onkeydown=event=>{if(event.key==="Enter"){event.preventDefault();filterBuildings();}};
  zone.onchange=filterBuildings;
  const clearSearch=document.querySelector("#clear-public-search");
  if(clearSearch)clearSearch.onclick=()=>{search.value="";zone.value="";filterBuildings();search.focus();};
}
async function renderPublicBuilding(id){
  const records=await api("/api/public/buildings");
  if(!records)return;
  const building=records.find(record=>record.id===decodeURIComponent(id));
  if(!building){
    publicShell("Building profile",`<section class="public-content"><div class="panel empty-state"><h3>Building not found</h3><p>Only approved projects are listed in the public directory.</p><button class="primary" id="back-to-buildings">Back to buildings</button></div></section>`);
    document.querySelector("#back-to-buildings").onclick=()=>location.hash="/public";
    return;
  }
  publicShell("Building profile",`<section class="public-content"><button class="back-link" id="back-to-buildings">← Back to buildings</button><div class="grid-2"><div><div class="building-image" style="height:330px"></div><div class="panel" style="margin-top:16px"><div class="panel-body"><h2>${escapeHtml(building.name)}</h2><p class="muted">${escapeHtml(building.address)} • ${escapeHtml(building.zone)}</p><div class="building-specs"><div><strong>${building.floors}</strong><small>Floors</small></div><div><strong>${Number(building.area).toLocaleString()} sq ft</strong><small>Approved area</small></div><div><strong>${escapeHtml(building.survey_number||"Not provided")}</strong><small>Survey number (sample)</small></div><div><strong>Approved</strong><small>Application status</small></div></div></div></div></div><div><div class="panel"><div class="panel-head"><h3>Project status</h3></div><div class="panel-body"><span class="status approved">APPROVED</span><p style="font-size:13px">Construction may begin according to the approved application and applicable municipal requirements.</p><div class="activity-item"><strong>✓</strong><div><p>Application approved</p><small>${escapeHtml(building.updated)}</small></div></div></div></div><div class="panel"><div class="panel-head"><h3>Location</h3></div><div class="panel-body"><div class="map" style="height:210px"><i class="map-pin" style="left:55%;top:48%"></i></div></div></div><button class="primary full" id="report-public">Report a suspected issue</button></div></div></section>`);
  document.querySelector("#back-to-buildings").onclick=()=>location.hash="/public";
  document.querySelector("#report-public").onclick=()=>location.hash="/public/report";
}
function renderPublicMap(){
  publicShell("Public map",`<section class="public-content"><div class="section-head"><div><h2>Public construction map</h2><p>Approved and monitored projects.</p></div></div><div class="panel"><div class="panel-body"><div class="map" style="height:520px"><i class="map-pin green" style="left:25%;top:38%"></i><i class="map-pin green" style="left:68%;top:26%"></i><i class="map-pin amber" style="left:52%;top:68%"></i></div></div></div></section>`);
}
function renderPublicReport(hash){
  const isTracking=hash.includes("/report/");
  if(isTracking)return renderPublicTracking(hash.split("/").pop());
  publicShell("Report an issue",`
    <section class="public-content"><button class="back-link" id="report-back">← Back to public portal</button><div class="section-head"><div><h2>Report a suspected construction issue</h2><p>Your report will be reviewed by authorized municipal inspectors.</p></div></div><div class="report-layout"><div class="panel"><div class="panel-head"><h3>Report details</h3></div><div class="panel-body"><div class="field"><label>Building or location</label><input id="report-building" value="Green Residency" required></div><div class="field"><label>Describe the issue</label><textarea id="report-description" rows="4" placeholder="Describe what you observed, including nearby landmarks..." required></textarea></div><div class="field"><label>Email for report updates and verified-report credits</label><input id="reporter-email" type="email" value="${escapeHtml(localStorage.getItem("civicshield-citizen-email")||(state.session?.role==="public"?state.session.email:""))}" placeholder="you@example.com" required></div><div class="photo-box" id="photo-box"><div><strong>Upload or take a photograph</strong><p style="font-size:12px;color:var(--muted)">Clear photographs help inspectors verify the report.</p><button class="secondary" id="upload-photo" type="button">Choose photo</button><input type="file" accept="image/*" id="photo-input" class="hidden"></div></div></div></div><aside><div class="panel"><div class="panel-head"><h3>Before you submit</h3></div><div class="panel-body" style="font-size:13px;color:var(--muted)"><p>• Do not trespass or enter active construction areas.</p><p>• AI results are advisory; inspectors make the decision.</p><p>• <strong>100 credits are awarded only after an inspector verifies a valid issue.</strong></p><p>Credits are demo vouchers, not direct utility bill payments.</p></div></div><button class="primary full" id="submit-report">Submit report</button></aside></div></section>`);
  document.querySelector("#report-back").onclick=()=>location.hash="/public";
  const photo=document.querySelector("#upload-photo"),input=document.querySelector("#photo-input"),box=document.querySelector("#photo-box");
  photo.onclick=()=>input.click();
  input.onchange=e=>{const file=e.target.files[0];if(!file)return;const reader=new FileReader();reader.onload=()=>box.innerHTML=`<img class="photo-preview" src="${reader.result}" alt="Uploaded report photograph">`;reader.readAsDataURL(file)};
  document.querySelector("#submit-report").onclick=async()=>{
    const building=document.querySelector("#report-building").value;
    const description=document.querySelector("#report-description").value.trim();
    const reporterEmail=document.querySelector("#reporter-email").value.trim().toLowerCase();
    if(!building.trim()||!description||!reporterEmail){toast("Enter the location, description, and email for reward credits.");return;}
    const result=await api("/api/public/reports",{method:"POST",body:JSON.stringify({building,description,reporter_email:reporterEmail})});
    if(!result)return;
    localStorage.setItem("civicshield-citizen-email",reporterEmail);
    if(result?.id)location.hash=`/public/report/${result.id}`;
  };
}
async function renderPublicTracking(id){
  const data=await api(`/api/public/reports/${id}`);
  if(!data)return;
  const creditMessage=data.reward_issued?`${data.reward_points} credits earned after inspector verification.`:"Credits will be issued only if an inspector verifies a valid issue.";
  publicShell("Report tracking",`<section class="public-content"><div style="max-width:760px;margin:auto"><button class="back-link" id="submit-another-report">← Submit another report</button><div class="panel"><div class="panel-head"><h3>Report ${escapeHtml(id)}</h3><span class="status ${statusClass(data.status)}">${escapeHtml(data.status)}</span></div><div class="panel-body"><div class="grid-2"><div><h2 style="margin-top:0">${escapeHtml(data.building)}</h2><p style="color:var(--muted);font-size:13px">${escapeHtml(data.description)}</p><div class="activity-item"><strong>✓</strong><div><p>Report received</p><small>${escapeHtml(data.created)}</small></div></div><div class="activity-item"><strong>•</strong><div><p>Inspector verification</p><small>${escapeHtml(creditMessage)}</small></div></div><button class="secondary" id="track-rewards">View my rewards</button></div><aside><div class="risk-ring"><strong>${data.risk}</strong></div><div class="risk-score-box"><h3>${escapeHtml(data.priority)} priority indicator</h3><p>Potential issue detected — inspector verification required.</p></div></aside></div></div></div></div></section>`);
  document.querySelector("#submit-another-report").onclick=()=>location.hash="/public/report";
  document.querySelector("#track-rewards").onclick=()=>location.hash="/public/rewards";
}

async function renderPublicRewards(){
  const knownEmail=localStorage.getItem("civicshield-citizen-email")||(state.session?.role==="public"?state.session.email:"");
  publicShell("Citizen rewards",`<section class="public-content"><div class="section-head"><div><h2>Citizen credits & vouchers</h2><p>Credits are added only after an inspector verifies a valid report.</p></div></div><div class="reward-policy"><strong>Demo reward rule</strong><span>100 credits per verified report · 10 credits = ₹1 voucher value · redeem on electricity, water, gas, or other utility bills.</span><small>These are prototype vouchers only; utility providers are not connected.</small></div><div class="panel"><div class="panel-body"><div class="field"><label>Email used on your report</label><div class="inline-field"><input id="rewards-email" type="email" value="${escapeHtml(knownEmail)}" placeholder="you@example.com"><button class="primary" id="load-rewards">Load credits</button></div></div></div></div><div id="reward-account"></div></section>`);
  const emailInput=document.querySelector("#rewards-email");
  const load=async()=>{
    const email=emailInput.value.trim().toLowerCase();
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){toast("Enter a valid email address.");return;}
    localStorage.setItem("civicshield-citizen-email",email);
    const result=await api(`/api/public/rewards/${encodeURIComponent(email)}`);
    if(!result)return;
    const maxRedeem=Math.floor(result.points/100)*100;
    document.querySelector("#reward-account").innerHTML=`
      <div class="metrics"><div class="metric"><div class="metric-label">Available credits</div><div class="metric-value">${result.points}</div></div><div class="metric"><div class="metric-label">Voucher value</div><div class="metric-value">₹${Math.floor(result.points/10)}</div></div><div class="metric"><div class="metric-label">Verified reports</div><div class="metric-value">${result.ledger.length}</div></div></div>
      <div class="grid-2"><div class="panel"><div class="panel-head"><h3>Redeem credits</h3></div><div class="panel-body"><div class="field"><label>Utility bill</label><select id="voucher-service"><option>Electricity</option><option>Water</option><option>Gas</option><option>Other utility</option></select></div><div class="field"><label>Credits to redeem (100 credits = ₹10)</label><input id="voucher-points" type="number" min="100" step="100" max="${result.points}" value="${maxRedeem||100}" ${maxRedeem<100?"disabled":""}></div><button class="primary" id="redeem-voucher" ${maxRedeem<100?"disabled":""}>Create discount voucher</button>${maxRedeem<100?`<p class="muted">Earn at least 100 credits from an inspector-verified report to redeem.</p>`:""}</div></div>
      <div class="panel"><div class="panel-head"><h3>Credit history</h3></div><div class="panel-body">${result.ledger.length?result.ledger.map(item=>`<div class="activity-item"><i class="activity-dot"></i><div><p>Verified report ${escapeHtml(item.report_id)} <strong>+${item.points} credits</strong></p><small>${escapeHtml(item.created)}</small></div></div>`).join(""):`<p class="muted">No verified reports have earned credits yet.</p>`}</div></div></div>
      <div class="panel"><div class="panel-head"><h3>My vouchers</h3></div><div class="panel-body">${result.vouchers.length?result.vouchers.map(voucher=>`<div class="voucher-row"><div><strong>${escapeHtml(voucher.code)}</strong><small>${escapeHtml(voucher.service)} bill · ${voucher.points} credits</small></div><span class="status approved">₹${voucher.amount_rupees} · ${escapeHtml(voucher.status)}</span></div>`).join(""):`<p class="muted">Your redeemed vouchers will appear here.</p>`}</div></div>`;
    const redeem=document.querySelector("#redeem-voucher");
    if(redeem)redeem.onclick=async()=>{
      const points=Number(document.querySelector("#voucher-points").value);
      const service=document.querySelector("#voucher-service").value;
      const voucher=await api(`/api/public/rewards/${encodeURIComponent(email)}/redeem`,{method:"POST",body:JSON.stringify({points,service})});
      if(!voucher)return;
      toast(`Voucher ${voucher.code} created for ₹${voucher.amountRupees}`);
      load();
    };
  };
  document.querySelector("#load-rewards").onclick=load;
  if(knownEmail)await load();
}

window.addEventListener("hashchange",route);
route();
