import { useState, useRef, useEffect } from "react";
import { auth, db } from "./firebase";
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from "firebase/auth";
import {
  collection, query, where, getDocs, getDoc,
  onSnapshot, orderBy, doc, updateDoc, addDoc,
  Timestamp,
} from "firebase/firestore";

// ── STATUS CONFIG (matches backend exactly) ───────────────
const STATUS_ORDER = [
  "printed",
  "dispatched",
  "in_transit",
  "out_for_delivery",
  "delivered",
];

const STATUS_LABELS = {
  printed:          "Printed",
  dispatched:       "Dispatched",
  in_transit:       "In Transit",
  out_for_delivery: "Out for Delivery",
  delivered:        "Delivered",
  failed_delivery:  "Failed Delivery",
};

const STATUS_MESSAGES = {
  dispatched:       "Your PhilID has been dispatched from PSA!",
  in_transit:       "Your PhilID is now In Transit.",
  out_for_delivery: "Your PhilID is Out for Delivery today!",
  delivered:        "Your PhilID has been delivered. Welcome to PhilSys!",
  failed_delivery:  "Delivery attempt failed. Please reschedule your delivery.",
};

const STATUS_COLORS = {
  printed:          { bg: "#EBF4FF", color: "#1635B8" },
  dispatched:       { bg: "#F0FFF4", color: "#276749" },
  in_transit:       { bg: "#FFFBEB", color: "#D69E2E" },
  out_for_delivery: { bg: "#FFF7ED", color: "#c2570a" },
  delivered:        { bg: "#F0FFF4", color: "#276749" },
  failed_delivery:  { bg: "#FFF5F5", color: "#C53030" },
};

// ── CSS ───────────────────────────────────────────────────
const css = `
@import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500&display=swap');
*{box-sizing:border-box;margin:0;padding:0;}
:root{
  --navy:#0A1F6B;--blue:#1635B8;--sky:#3182CE;--gold:#FFD700;
  --red:#C53030;--darkred:#742A2A;--amber:#D69E2E;--green:#276749;
  --bg:#EEF1F8;--white:#fff;--dark:#0f172a;--muted:#64748b;
  --border:#e2e8f0;--faint:#F7FAFC;
  --blue-light:#EBF4FF;--green-light:#F0FFF4;--amber-light:#FFFBEB;--red-light:#FFF5F5;
  font-family:'Plus Jakarta Sans',sans-serif;
}
body{background:var(--bg);display:flex;flex-direction:column;align-items:center;min-height:100vh;padding:24px 16px 40px;}

/* ── PHONE SHELL (user) ── */
.shell{width:375px;min-height:700px;background:var(--white);border-radius:40px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 32px 80px rgba(10,31,107,0.22),0 0 0 1px rgba(10,31,107,0.1);}

/* ── ADMIN SHELL (wide dashboard) ── */
.admin-shell{width:820px;min-height:700px;background:var(--white);border-radius:24px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 32px 80px rgba(10,31,107,0.18),0 0 0 1px rgba(10,31,107,0.08);}
.admin-layout{display:flex;flex:1;overflow:hidden;}
.admin-sidebar{width:220px;background:var(--navy);display:flex;flex-direction:column;flex-shrink:0;padding:28px 0;}
.sidebar-logo{display:flex;align-items:center;gap:10px;padding:0 20px 28px;border-bottom:1px solid rgba(255,255,255,.1);}
.sidebar-logo .ph-circle{width:32px;height:32px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;color:var(--blue);flex-shrink:0;}
.sidebar-logo .ph-name{font-size:15px;font-weight:800;color:#fff;}
.sidebar-logo .ph-name em{color:var(--gold);font-style:normal;}
.sidebar-badge{font-size:9px;background:var(--gold);color:var(--navy);font-weight:700;padding:2px 6px;border-radius:4px;margin-top:2px;}
.sidebar-nav{display:flex;flex-direction:column;gap:2px;padding:16px 12px;flex:1;}
.nav-item{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:10px;cursor:pointer;font-size:13px;font-weight:600;color:rgba(255,255,255,.6);transition:.15s;}
.nav-item:hover{background:rgba(255,255,255,.08);color:#fff;}
.nav-item.active{background:rgba(255,255,255,.15);color:#fff;}
.nav-item svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0;}
.sidebar-footer{padding:12px 20px;border-top:1px solid rgba(255,255,255,.1);}
.admin-main{flex:1;display:flex;flex-direction:column;overflow:hidden;background:var(--bg);}
.admin-topbar{background:#fff;padding:16px 24px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;flex-shrink:0;}
.admin-page{flex:1;overflow-y:auto;padding:20px 24px;display:flex;flex-direction:column;gap:16px;}
.admin-page::-webkit-scrollbar{width:4px;}
.admin-page::-webkit-scrollbar-thumb{background:#CBD5E0;border-radius:2px;}

/* ── STAT CARDS ── */
.stat-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;}
.stat-card{background:#fff;border-radius:14px;padding:16px;border:1px solid var(--border);}
.stat-icon{width:36px;height:36px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:16px;margin-bottom:10px;}
.stat-val{font-size:24px;font-weight:800;color:var(--dark);}
.stat-lbl{font-size:11px;color:var(--muted);font-weight:600;margin-top:2px;}

/* ── TABLE ── */
.table-card{background:#fff;border-radius:14px;border:1px solid var(--border);overflow:hidden;}
.table-header{display:flex;justify-content:space-between;align-items:center;padding:14px 16px;border-bottom:1px solid var(--border);}
.table-title{font-size:14px;font-weight:700;color:var(--dark);}
table{width:100%;border-collapse:collapse;}
th{text-align:left;padding:10px 12px;font-size:10px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.5px;background:var(--faint);border-bottom:1px solid var(--border);}
td{padding:11px 12px;font-size:12px;color:#475569;border-bottom:1px solid var(--border);}
tr:last-child td{border-bottom:none;}
tr:hover td{background:#FAFBFF;}
.mono{font-family:'JetBrains Mono',monospace;font-size:11px;}

/* ── STATUS BADGE ── */
.badge{display:inline-block;padding:3px 8px;border-radius:6px;font-size:10px;font-weight:700;}

/* ── DETAIL PANEL ── */
.detail-overlay{position:absolute;top:0;right:0;width:340px;height:100%;background:#fff;border-left:1px solid var(--border);display:flex;flex-direction:column;z-index:10;overflow:hidden;}
.detail-head{padding:16px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;flex-shrink:0;}
.detail-body{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:12px;}
.detail-body::-webkit-scrollbar{display:none;}
.detail-section{font-size:10px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.6px;margin-bottom:4px;}
.detail-row{display:flex;justify-content:space-between;align-items:flex-start;padding:8px 0;border-bottom:1px solid var(--border);font-size:12px;}
.detail-row:last-child{border-bottom:none;}
.dl{color:var(--muted);}
.dv{font-weight:600;color:var(--dark);text-align:right;max-width:180px;word-break:break-all;}

/* ── FORM ── */
.form-group{display:flex;flex-direction:column;gap:5px;}
.form-lbl{font-size:11px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.5px;}
.form-inp{width:100%;height:38px;background:var(--faint);border:1.5px solid var(--border);border-radius:10px;padding:0 12px;font-size:13px;font-family:inherit;color:var(--dark);outline:none;transition:.2s;}
.form-inp:focus{border-color:var(--blue);background:var(--blue-light);}
.form-select{width:100%;height:38px;background:var(--faint);border:1.5px solid var(--border);border-radius:10px;padding:0 12px;font-size:13px;font-family:inherit;color:var(--dark);outline:none;}

/* ── BUTTONS ── */
.btn-primary{height:40px;background:linear-gradient(90deg,var(--navy),var(--blue));border:none;border-radius:10px;color:#fff;font-size:13px;font-weight:700;cursor:pointer;font-family:inherit;padding:0 18px;transition:.15s;}
.btn-primary:active{transform:scale(.98);}
.btn-primary:disabled{opacity:.5;cursor:not-allowed;}
.btn-sm{height:30px;padding:0 12px;font-size:11px;font-weight:700;border-radius:8px;cursor:pointer;font-family:inherit;border:none;transition:.15s;}
.btn-blue{background:var(--blue-light);color:var(--blue);}
.btn-green{background:var(--green-light);color:var(--green);}
.btn-red{background:var(--red-light);color:var(--red);}
.btn-amber{background:var(--amber-light);color:var(--amber);}
.btn-outline-sm{height:30px;padding:0 12px;font-size:11px;font-weight:700;border-radius:8px;cursor:pointer;font-family:inherit;background:var(--faint);border:1px solid var(--border);color:#475569;}

/* ── USER PHONE STYLES ── */
.grad-header{background:linear-gradient(165deg,var(--navy),var(--blue) 70%);position:relative;overflow:hidden;flex-shrink:0;}
.grad-header::after{content:'';position:absolute;top:-50px;right:-50px;width:200px;height:200px;border-radius:50%;background:rgba(255,255,255,.06);}
.logo-row{display:flex;align-items:center;gap:10px;margin-bottom:20px;}
.ph-circle{width:34px;height:34px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;color:var(--blue);}
.ph-name{font-size:17px;font-weight:800;color:#fff;}
.ph-name em{color:var(--gold);font-style:normal;}
.pill{width:56px;height:5px;background:var(--gold);border-radius:3px;margin-bottom:14px;}
.body-white{flex:1;padding:28px 24px 20px;display:flex;flex-direction:column;gap:14px;background:#fff;overflow-y:auto;}
.body-white::-webkit-scrollbar{display:none;}
.body-bg{flex:1;background:#EEF1F8;display:flex;flex-direction:column;overflow:hidden;}
.scroll{flex:1;overflow-y:auto;padding:18px 16px 10px;display:flex;flex-direction:column;gap:12px;}
.scroll::-webkit-scrollbar{display:none;}
.lbl{font-size:11px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.6px;margin-bottom:5px;}
.inp{width:100%;height:46px;background:#EEF3FF;border:1.5px solid #C7D7F8;border-radius:12px;padding:0 14px;font-size:14px;font-family:inherit;color:var(--dark);outline:none;transition:.2s;}
.inp:focus{border-color:var(--blue);background:#EBF4FF;box-shadow:0 0 0 3px rgba(22,53,184,.12);}
.btn-login{width:100%;height:48px;background:linear-gradient(90deg,var(--navy),var(--blue));border:none;border-radius:14px;color:#fff;font-size:15px;font-weight:700;cursor:pointer;font-family:inherit;}
.btn-bio{width:100%;height:44px;border:1.5px solid var(--border);border-radius:12px;background:var(--faint);font-size:13px;font-weight:600;color:#475569;cursor:pointer;font-family:inherit;display:flex;align-items:center;justify-content:center;gap:8px;}
.or-row{display:flex;align-items:center;gap:10px;font-size:12px;color:var(--muted);}
.or-line{flex:1;height:1px;background:var(--border);}
.link-row{text-align:center;font-size:13px;color:var(--muted);}
.link-row strong{color:var(--blue);cursor:pointer;font-weight:700;}
.forgot{text-align:right;font-size:12px;color:var(--blue);font-weight:600;cursor:pointer;}
.psa-note{text-align:center;font-size:11px;color:#CBD5E0;}
.card{background:#fff;border-radius:16px;padding:14px 16px;border:1px solid var(--border);}
.card-lbl{font-size:11px;font-weight:700;color:var(--muted);letter-spacing:.4px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;}
.card-lbl a{color:var(--blue);font-size:11px;cursor:pointer;}
.stepper{display:flex;align-items:center;}
.step-wrap{display:flex;align-items:center;flex:1;}
.step-wrap:last-child{flex:none;}
.step-col{display:flex;flex-direction:column;align-items:center;gap:4px;}
.step-dot{width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;}
.step-dot.done{background:var(--blue);}
.step-dot.active{background:#fff;border:2.5px solid var(--blue);}
.step-dot.pending{background:#E2E8F0;}
.step-dot svg{width:13px;height:13px;}
.step-lbl{font-size:8px;color:var(--muted);text-align:center;font-weight:600;max-width:52px;}
.step-line{flex:1;height:2px;margin:0 2px;margin-bottom:16px;}
.step-line.done{background:var(--blue);}
.step-line.pending{background:#E2E8F0;}
.info-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;}
.info-cell{background:#F8FAFF;border-radius:10px;padding:10px 12px;border:1px solid #E8EEFF;}
.ic-icon{font-size:18px;margin-bottom:4px;}
.ic-lbl{font-size:10px;color:var(--muted);font-weight:600;text-transform:uppercase;letter-spacing:.3px;}
.ic-val{font-size:12px;font-weight:700;color:var(--dark);margin-top:2px;word-break:break-all;}
.tl-item{display:flex;gap:12px;}
.tl-left{display:flex;flex-direction:column;align-items:center;width:26px;flex-shrink:0;}
.tl-dot-u{width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;}
.tl-dot-u.done{background:var(--blue);}
.tl-dot-u.active{background:#fff;border:2.5px solid var(--blue);}
.tl-dot-u.pending{background:#E2E8F0;}
.tl-dot-u svg{width:12px;height:12px;}
.tl-line-u{width:2px;flex:1;margin:3px 0;}
.tl-line-u.done{background:var(--blue);}
.tl-line-u.pending{background:#E2E8F0;}
.tl-content{padding:0 0 18px;}
.tl-title{font-size:13px;font-weight:700;color:var(--dark);}
.tl-desc{font-size:11px;color:var(--muted);margin-top:2px;}
.tl-time{font-size:10px;color:#94a3b8;margin-top:2px;font-family:'JetBrains Mono',monospace;}
.tl-badge{display:inline-block;padding:2px 8px;border-radius:6px;font-size:10px;font-weight:700;margin-top:4px;}
.notif-card{background:#fff;border-radius:12px;padding:12px;display:flex;gap:10px;border:1px solid var(--border);position:relative;cursor:pointer;}
.notif-card.unread-blue{border-left:3px solid var(--blue);}
.notif-card.unread-amber{border-left:3px solid var(--amber);}
.notif-dot{position:absolute;top:12px;right:12px;width:8px;height:8px;border-radius:50%;background:var(--blue);}
.notif-ico{width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:16px;flex-shrink:0;}
.chips{display:flex;gap:6px;margin-top:12px;overflow-x:auto;}
.chips::-webkit-scrollbar{display:none;}
.chip{padding:5px 12px;border-radius:20px;font-size:11px;font-weight:700;border:1px solid var(--border);color:var(--muted);background:var(--faint);cursor:pointer;white-space:nowrap;}
.chip.active{background:var(--blue);color:#fff;border-color:var(--blue);}
.fail-card{background:linear-gradient(135deg,var(--darkred),var(--red));border-radius:16px;padding:18px;position:relative;overflow:hidden;}
.fail-card::after{content:'';position:absolute;top:-40px;right:-40px;width:140px;height:140px;border-radius:50%;background:rgba(255,255,255,.06);}
.fail-x{width:36px;height:36px;border-radius:50%;background:rgba(255,255,255,.2);display:flex;align-items:center;justify-content:center;font-size:18px;color:#fff;margin-bottom:10px;}
.u-detail-row{display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border);font-size:13px;}
.u-detail-row:last-child{border-bottom:none;}
.dr-lbl{color:var(--muted);}
.dr-val{font-weight:700;color:var(--dark);font-family:'JetBrains Mono',monospace;font-size:11px;text-align:right;max-width:180px;word-break:break-all;}
.dr-val.normal{font-family:inherit;font-size:13px;}
.dr-val.red{color:var(--red);font-family:inherit;}
.empty{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:48px 24px;gap:12px;text-align:center;}
.empty-icon{font-size:52px;opacity:.35;}
.empty-title{font-size:16px;font-weight:700;color:var(--dark);}
.empty-sub{font-size:13px;color:var(--muted);line-height:1.5;}
.loading{display:flex;align-items:center;justify-content:center;padding:48px;color:var(--muted);font-size:13px;}
.bnav{height:64px;background:#fff;border-top:1px solid var(--border);display:flex;align-items:center;justify-content:space-around;flex-shrink:0;padding-bottom:6px;}
.bn{display:flex;flex-direction:column;align-items:center;gap:2px;flex:1;cursor:pointer;padding:4px;position:relative;}
.bn svg{width:20px;height:20px;fill:none;stroke:#94a3b8;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;transition:.2s;}
.bn.active svg{stroke:var(--blue);}
.bn-label{font-size:10px;font-weight:600;color:#94a3b8;}
.bn.active .bn-label{color:var(--blue);}
.bn-badge{position:absolute;top:2px;right:16px;width:8px;height:8px;border-radius:50%;background:var(--red);}
.avatar{position:absolute;top:52px;right:22px;width:40px;height:40px;border-radius:50%;background:var(--gold);display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:800;color:var(--navy);cursor:pointer;z-index:2;}
.back-row{display:flex;align-items:center;gap:12px;padding:52px 22px 14px;background:#fff;border-bottom:1px solid var(--border);flex-shrink:0;}
.back-btn{width:32px;height:32px;border-radius:50%;background:var(--faint);border:1px solid var(--border);display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:16px;color:#475569;line-height:1;}
.group-lbl{font-size:10px;font-weight:800;color:var(--muted);letter-spacing:.8px;text-transform:uppercase;padding:4px 0 2px;}
.u-btn-secondary{width:100%;height:42px;border:1.5px solid var(--border);border-radius:12px;background:var(--faint);font-size:13px;color:#475569;font-weight:600;cursor:pointer;font-family:inherit;display:flex;align-items:center;justify-content:center;gap:6px;}
.u-btn-danger{width:100%;height:42px;border:1.5px solid #FEB2B2;border-radius:12px;background:var(--red-light);font-size:13px;color:var(--red);font-weight:700;cursor:pointer;font-family:inherit;display:flex;align-items:center;justify-content:center;gap:6px;}
.u-btn-red{width:100%;height:46px;background:linear-gradient(90deg,var(--darkred),var(--red));border:none;border-radius:12px;color:#fff;font-size:14px;font-weight:700;cursor:pointer;font-family:inherit;display:flex;align-items:center;justify-content:center;gap:6px;}

/* outer */
.outer{display:flex;flex-direction:column;align-items:center;gap:16px;width:100%;}
.app-label{font-size:13px;font-weight:700;color:var(--muted);letter-spacing:.6px;}
.toast{position:fixed;bottom:110px;left:50%;transform:translateX(-50%) translateY(16px);background:var(--dark);color:#fff;font-size:12px;font-weight:600;padding:10px 18px;border-radius:20px;opacity:0;transition:.25s;pointer-events:none;white-space:nowrap;z-index:999;}
.toast.show{opacity:1;transform:translateX(-50%) translateY(0);}
.search-inp{height:34px;background:var(--faint);border:1.5px solid var(--border);border-radius:10px;padding:0 12px;font-size:12px;font-family:inherit;color:var(--dark);outline:none;width:200px;}
.search-inp:focus{border-color:var(--blue);}
`;

// ── HELPERS ───────────────────────────────────────────────
function formatDate(val) {
  if (!val) return "—";
  try {
    if (val?.toDate) return val.toDate().toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
    if (val?.seconds) return new Date(val.seconds * 1000).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
  } catch {}
  return String(val);
}

function formatDateTime(val) {
  if (!val) return "—";
  try {
    if (val?.toDate) return val.toDate().toLocaleString("en-PH", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
    if (val?.seconds) return new Date(val.seconds * 1000).toLocaleString("en-PH", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
  } catch {}
  return String(val);
}

function StatusBadge({ status }) {
  const sc = STATUS_COLORS[status] || { bg: "#EDF2F7", color: "#4A5568" };
  return (
    <span className="badge" style={{ background: sc.bg, color: sc.color }}>
      {STATUS_LABELS[status] || status}
    </span>
  );
}

// ── HOOKS ─────────────────────────────────────────────────
function useTrackingRecord(user) {
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) { setLoading(false); return; }
    async function fetch() {
      try {
        const q = query(collection(db, "trackingRecords"), where("userId", "==", user.uid));
        const snap = await getDocs(q);
        if (!snap.empty) {
          setRecord({ id: snap.docs[0].id, ...snap.docs[0].data() }); return;
        }
        const q2 = query(collection(db, "trackingRecords"), where("userEmail", "==", user.email));
        const snap2 = await getDocs(q2);
        setRecord(snap2.empty ? null : { id: snap2.docs[0].id, ...snap2.docs[0].data() });
      } catch { setRecord(null); }
      setLoading(false);
    }
    fetch();
  }, [user]);

  return { record, loading };
}

function useNotifications(user) {
  const [notifications, setNotifications] = useState([]);
  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, "notifications"), where("userId", "==", user.uid), orderBy("timestamp", "desc"));
    return onSnapshot(q, snap => setNotifications(snap.docs.map(d => ({ id: d.id, ...d.data() }))));
  }, [user]);
  return notifications;
}

function useAllRecords() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    async function fetch() {
      try {
        const snap = await getDocs(collection(db, "trackingRecords"));
        setRecords(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      } catch { setRecords([]); }
      setLoading(false);
    }
    fetch();
  }, []);
  return { records, setRecords, loading };
}

// ── STEP ICON ─────────────────────────────────────────────
function StepIcon({ state, cls }) {
  const base = cls || "step-dot";
  if (state === "done") return <div className={`${base} done`}><svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg></div>;
  if (state === "active") return <div className={`${base} active`}><svg viewBox="0 0 24 24" fill="none" stroke="var(--blue)" strokeWidth="2.5"><circle cx="12" cy="12" r="4" /></svg></div>;
  return <div className={`${base} pending`}><svg viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2"><circle cx="12" cy="12" r="4" /></svg></div>;
}

function stepState(stepKey, current) {
  const ci = STATUS_ORDER.indexOf(current);
  const si = STATUS_ORDER.indexOf(stepKey);
  if (ci === -1) return "pending";
  if (si < ci) return "done";
  if (si === ci) return "active";
  return "pending";
}

// ══════════════════════════════════════════════════════════
// ADMIN SCREENS
// ══════════════════════════════════════════════════════════

function AdminDashboard({ records }) {
  const counts = {
    total: records.length,
    inTransit: records.filter(r => r.currentStatus === "in_transit").length,
    delivered: records.filter(r => r.currentStatus === "delivered").length,
    failed: records.filter(r => r.currentStatus === "failed_delivery").length,
  };
  const recent = [...records].sort((a, b) => {
    const ta = a.scheduledDeliveryDate?.seconds || 0;
    const tb = b.scheduledDeliveryDate?.seconds || 0;
    return tb - ta;
  }).slice(0, 6);

  return (
    <>
      <div className="stat-grid">
        {[
          ["📦", counts.total, "Total Records", "#EBF4FF"],
          ["🚚", counts.inTransit, "In Transit", "#FFFBEB"],
          ["✅", counts.delivered, "Delivered", "#F0FFF4"],
          ["⚠️", counts.failed, "Failed Delivery", "#FFF5F5"],
        ].map(([icon, val, lbl, bg]) => (
          <div className="stat-card" key={lbl}>
            <div className="stat-icon" style={{ background: bg }}>{icon}</div>
            <div className="stat-val">{val}</div>
            <div className="stat-lbl">{lbl}</div>
          </div>
        ))}
      </div>
      <div className="table-card">
        <div className="table-header">
          <div className="table-title">Recent Records</div>
        </div>
        <table>
          <thead><tr><th>Tracking No.</th><th>Registrant</th><th>Status</th><th>Scheduled</th></tr></thead>
          <tbody>
            {recent.map(r => (
              <tr key={r.id}>
                <td className="mono">{r.trackingNumber}</td>
                <td>{r.registrantName}</td>
                <td><StatusBadge status={r.currentStatus} /></td>
                <td>{formatDate(r.scheduledDeliveryDate)}</td>
              </tr>
            ))}
            {recent.length === 0 && <tr><td colSpan={4} style={{ textAlign: "center", color: "var(--muted)", padding: 24 }}>No records found</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

function AdminRecords({ records, setRecords, showToast }) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [updating, setUpdating] = useState(false);
  const [newStatus, setNewStatus] = useState("");
  const [newLocation, setNewLocation] = useState("");

  const filtered = records.filter(r =>
    r.trackingNumber?.toLowerCase().includes(search.toLowerCase()) ||
    r.registrantName?.toLowerCase().includes(search.toLowerCase()) ||
    r.currentStatus?.toLowerCase().includes(search.toLowerCase())
  );

  async function updateStatus() {
    if (!selected || !newStatus || !newLocation) { showToast("Fill in status and location"); return; }
    setUpdating(true);
    try {
      const ref = doc(db, "trackingRecords", selected.id);
      const now = Timestamp.now();
      await updateDoc(ref, {
        currentStatus: newStatus,
        statusHistory: [
          ...(selected.statusHistory || []),
          { status: newStatus, timestamp: now, location: newLocation },
        ],
      });
      // Create notification
      if (selected.userId) {
        await addDoc(collection(db, "notifications"), {
          userId: selected.userId,
          message: STATUS_MESSAGES[newStatus] || "Your delivery status has been updated.",
          timestamp: now,
          isRead: false,
          relatedTrackingNumber: selected.trackingNumber,
          relatedStatus: newStatus,
        });
      }
      // Create delivery log
      await addDoc(collection(db, "deliveryLogs"), {
        trackingNumber: selected.trackingNumber,
        action: `Status updated to ${newStatus}`,
        newStatus,
        timestamp: now,
        location: newLocation,
      });
      // Update local state
      const updated = { ...selected, currentStatus: newStatus, statusHistory: [...(selected.statusHistory || []), { status: newStatus, timestamp: now, location: newLocation }] };
      setSelected(updated);
      setRecords(prev => prev.map(r => r.id === selected.id ? updated : r));
      showToast("✅ Status updated successfully!");
      setNewStatus(""); setNewLocation("");
    } catch (e) {
      showToast("❌ Error: " + e.message);
    }
    setUpdating(false);
  }

  return (
    <div style={{ display: "flex", gap: 16, flex: 1, overflow: "hidden", position: "relative" }}>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 12, overflow: "hidden" }}>
        <div className="table-card" style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
          <div className="table-header">
            <div className="table-title">All Tracking Records ({records.length})</div>
            <input className="search-inp" placeholder="Search name, tracking, status..." value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <div style={{ overflow: "auto", flex: 1 }}>
            <table>
              <thead>
                <tr>
                  <th>Tracking No.</th>
                  <th>Registrant</th>
                  <th>Status</th>
                  <th>Courier</th>
                  <th>Scheduled</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(r => (
                  <tr key={r.id} style={{ cursor: "pointer" }}>
                    <td className="mono">{r.trackingNumber}</td>
                    <td>{r.registrantName}</td>
                    <td><StatusBadge status={r.currentStatus} /></td>
                    <td>{r.courierName || "—"}</td>
                    <td>{formatDate(r.scheduledDeliveryDate)}</td>
                    <td>
                      <button className="btn-sm btn-blue" onClick={() => { setSelected(r); setNewStatus(r.currentStatus || ""); setNewLocation(""); }}>
                        View
                      </button>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr><td colSpan={6} style={{ textAlign: "center", color: "var(--muted)", padding: 32 }}>No records found</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Detail Panel */}
      {selected && (
        <div style={{ width: 320, background: "#fff", borderRadius: 14, border: "1px solid var(--border)", display: "flex", flexDirection: "column", overflow: "hidden", flexShrink: 0 }}>
          <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--dark)" }}>Record Detail</div>
            <button className="btn-outline-sm" onClick={() => setSelected(null)}>✕ Close</button>
          </div>
          <div style={{ flex: 1, overflowY: "auto", padding: 14, display: "flex", flexDirection: "column", gap: 14 }}>
            {/* Info */}
            <div>
              <div className="detail-section">Info</div>
              {[
                ["Tracking No.", selected.trackingNumber],
                ["Registrant", selected.registrantName],
                ["Courier", selected.courierName],
                ["Address", selected.deliveryAddress],
                ["Scheduled", formatDate(selected.scheduledDeliveryDate)],
                ["Rescheduled", formatDate(selected.rescheduledDate)],
              ].map(([l, v]) => (
                <div className="detail-row" key={l}>
                  <span className="dl">{l}</span>
                  <span className="dv">{v || "—"}</span>
                </div>
              ))}
              <div className="detail-row">
                <span className="dl">Status</span>
                <StatusBadge status={selected.currentStatus} />
              </div>
            </div>

            {/* Update Status */}
            <div style={{ background: "var(--faint)", borderRadius: 10, padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
              <div className="detail-section">Update Status</div>
              <div className="form-group">
                <label className="form-lbl">New Status</label>
                <select className="form-select" value={newStatus} onChange={e => setNewStatus(e.target.value)}>
                  <option value="">— Select —</option>
                  {Object.entries(STATUS_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-lbl">Location</label>
                <input className="form-inp" placeholder="e.g. CDO Sorting Hub" value={newLocation} onChange={e => setNewLocation(e.target.value)} />
              </div>
              <button className="btn-primary" style={{ width: "100%" }} onClick={updateStatus} disabled={updating}>
                {updating ? "Updating..." : "Update Status"}
              </button>
            </div>

            {/* Status History */}
            {selected.statusHistory?.length > 0 && (
              <div>
                <div className="detail-section">Status History</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
                  {[...selected.statusHistory].reverse().map((h, i) => (
                    <div key={i} style={{ padding: "8px 0", borderBottom: "1px solid var(--border)", fontSize: 12 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <StatusBadge status={h.status} />
                        <span style={{ fontSize: 10, color: "var(--muted)", fontFamily: "monospace" }}>{formatDateTime(h.timestamp)}</span>
                      </div>
                      {h.location && <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 3 }}>📍 {h.location}</div>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function AdminNotifications({ showToast }) {
  const [notifs, setNotifs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, "notifications"), orderBy("timestamp", "desc"));
    return onSnapshot(q, snap => {
      setNotifs(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    }, () => setLoading(false));
  }, []);

  async function markRead(id) {
    try { await updateDoc(doc(db, "notifications", id), { isRead: true }); } catch {}
  }

  async function markAllRead() {
    const unread = notifs.filter(n => !n.isRead);
    await Promise.all(unread.map(n => updateDoc(doc(db, "notifications", n.id), { isRead: true })));
    showToast("All marked as read");
  }

  const unread = notifs.filter(n => !n.isRead).length;

  return (
    <div className="table-card" style={{ flex: 1 }}>
      <div className="table-header">
        <div className="table-title">Notifications ({notifs.length}) {unread > 0 && <span className="badge" style={{ background: "var(--red-light)", color: "var(--red)", marginLeft: 8 }}>{unread} unread</span>}</div>
        {unread > 0 && <button className="btn-outline-sm" onClick={markAllRead}>Mark all read</button>}
      </div>
      {loading ? <div className="loading">Loading...</div> : (
        <table>
          <thead><tr><th>Message</th><th>User ID</th><th>Tracking No.</th><th>Time</th><th>Status</th></tr></thead>
          <tbody>
            {notifs.map(n => (
              <tr key={n.id} onClick={() => !n.isRead && markRead(n.id)} style={{ cursor: n.isRead ? "default" : "pointer", background: n.isRead ? "transparent" : "#FAFCFF" }}>
                <td style={{ maxWidth: 220, fontWeight: n.isRead ? 400 : 600 }}>{n.message}</td>
                <td className="mono" style={{ fontSize: 10 }}>{n.userId?.slice(0, 12)}...</td>
                <td className="mono">{n.relatedTrackingNumber || "—"}</td>
                <td style={{ fontSize: 11 }}>{formatDateTime(n.timestamp)}</td>
                <td>{n.isRead ? <span className="badge" style={{ background: "#F1F5F9", color: "#64748b" }}>Read</span> : <span className="badge" style={{ background: "var(--blue-light)", color: "var(--blue)" }}>Unread</span>}</td>
              </tr>
            ))}
            {notifs.length === 0 && <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--muted)", padding: 32 }}>No notifications</td></tr>}
          </tbody>
        </table>
      )}
    </div>
  );
}

function AdminLogs() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    async function fetch() {
      try {
        const snap = await getDocs(query(collection(db, "deliveryLogs"), orderBy("timestamp", "desc")));
        setLogs(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      } catch { setLogs([]); }
      setLoading(false);
    }
    fetch();
  }, []);

  const filtered = logs.filter(l =>
    l.trackingNumber?.toLowerCase().includes(search.toLowerCase()) ||
    l.action?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="table-card" style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
      <div className="table-header">
        <div className="table-title">Delivery Logs ({logs.length})</div>
        <input className="search-inp" placeholder="Search tracking no, action..." value={search} onChange={e => setSearch(e.target.value)} />
      </div>
      {loading ? <div className="loading">Loading logs...</div> : (
        <div style={{ overflow: "auto", flex: 1 }}>
          <table>
            <thead><tr><th>Tracking No.</th><th>Action</th><th>New Status</th><th>Location</th><th>Timestamp</th></tr></thead>
            <tbody>
              {filtered.map(l => (
                <tr key={l.id}>
                  <td className="mono">{l.trackingNumber}</td>
                  <td>{l.action}</td>
                  <td><StatusBadge status={l.newStatus} /></td>
                  <td>{l.location || "—"}</td>
                  <td style={{ fontSize: 11, fontFamily: "monospace" }}>{formatDateTime(l.timestamp)}</td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={5} style={{ textAlign: "center", color: "var(--muted)", padding: 32 }}>No logs found</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function AdminPanel({ user, showToast, switchToUser }) {
  const [page, setPage] = useState("dashboard");
  const { records, setRecords, loading } = useAllRecords();

  const navItems = [
    { id: "dashboard", label: "Dashboard", icon: <svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /></svg> },
    { id: "records", label: "Tracking Records", icon: <svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg> },
    { id: "notifications", label: "Notifications", icon: <svg viewBox="0 0 24 24"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></svg> },
    { id: "logs", label: "Delivery Logs", icon: <svg viewBox="0 0 24 24"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12" /></svg> },
  ];

  async function doSignOut() {
    await signOut(auth);
  }

  return (
    <div className="admin-shell">
      <div className="admin-layout">
        {/* Sidebar */}
        <div className="admin-sidebar">
          <div className="sidebar-logo">
            <div className="ph-circle">PH</div>
            <div>
              <div className="ph-name">Phil<em>Sys</em></div>
              <div className="sidebar-badge">ADMIN</div>
            </div>
          </div>
          <div className="sidebar-nav">
            {navItems.map(item => (
              <div key={item.id} className={`nav-item ${page === item.id ? "active" : ""}`} onClick={() => setPage(item.id)}>
                {item.icon}
                {item.label}
              </div>
            ))}
          </div>
          <div className="sidebar-footer">
            <div style={{ fontSize: 11, color: "rgba(255,255,255,.4)", marginBottom: 8, wordBreak: "break-all" }}>{user?.email}</div>
            <button className="btn-sm btn-red" style={{ width: "100%", marginBottom: 6 }} onClick={doSignOut}>Sign Out</button>
          </div>
        </div>

        {/* Main */}
        <div className="admin-main">
          <div className="admin-topbar">
            <div style={{ fontSize: 16, fontWeight: 700, color: "var(--dark)" }}>
              {navItems.find(n => n.id === page)?.label}
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span style={{ fontSize: 12, color: "var(--muted)" }}>Admin Panel</span>
            </div>
          </div>
          <div className="admin-page">
            {loading && page !== "notifications" && page !== "logs" ? (
              <div className="loading">Loading data...</div>
            ) : page === "dashboard" ? (
              <AdminDashboard records={records} />
            ) : page === "records" ? (
              <AdminRecords records={records} setRecords={setRecords} showToast={showToast} />
            ) : page === "notifications" ? (
              <AdminNotifications showToast={showToast} />
            ) : page === "logs" ? (
              <AdminLogs />
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════
// USER SCREENS
// ══════════════════════════════════════════════════════════

function Logo() {
  return (
    <div className="logo-row">
      <div className="ph-circle">PH</div>
      <div className="ph-name">Phil<em>Sys</em></div>
    </div>
  );
}

function BottomNav({ active, goTo, unreadCount }) {
  return (
    <div className="bnav">
      {[
        ["home", "Home", <svg viewBox="0 0 24 24"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></svg>],
        ["tracking", "Track", <svg viewBox="0 0 24 24"><rect x="1" y="3" width="15" height="13" /><polygon points="16 8 20 8 23 11 23 16 16 16 16 8" /><circle cx="5.5" cy="18.5" r="2.5" /><circle cx="18.5" cy="18.5" r="2.5" /></svg>],
        ["notifications", "Alerts", <svg viewBox="0 0 24 24"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></svg>],
        ["profile", "Profile", <svg viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>],
      ].map(([id, label, icon]) => (
        <div key={id} className={`bn ${active === id ? "active" : ""}`} onClick={() => goTo(id)}>
          {icon}
          {id === "notifications" && unreadCount > 0 && <div className="bn-badge" />}
          <div className="bn-label">{label}</div>
        </div>
      ))}
    </div>
  );
}

function LoginScreen({ goTo, showToast, setUser }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function doLogin() {
    if (!email || !password) { showToast("Please enter email and password"); return; }
    setLoading(true);
    try {
      const result = await signInWithEmailAndPassword(auth, email, password);
      setUser(result.user);
    } catch (e) {
      showToast("Invalid credentials. Try again.");
    }
    setLoading(false);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "hidden" }}>
      <div className="grad-header" style={{ padding: "56px 28px 36px" }}>
        <Logo />
        <div className="pill" />
        <div style={{ fontSize: 26, fontWeight: 800, color: "#fff", lineHeight: 1.15 }}>Welcome back</div>
        <div style={{ fontSize: 13, color: "rgba(255,255,255,.65)", marginTop: 4 }}>Sign in to track your National ID</div>
      </div>
      <div className="body-white">
        <div>
          <div className="lbl">Email</div>
          <input className="inp" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="your@email.com" />
        </div>
        <div>
          <div className="lbl">Password</div>
          <input className="inp" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" onKeyDown={e => e.key === "Enter" && doLogin()} />
        </div>
        <div className="forgot">Forgot password?</div>
        <button className="btn-login" onClick={doLogin} disabled={loading}>{loading ? "Signing in..." : "Sign In to Track"}</button>
        <div className="or-row"><div className="or-line" /><span>or</span><div className="or-line" /></div>
        <button className="btn-bio" onClick={() => showToast("Biometric login coming soon")}>🪪 Biometric Login</button>
        <div className="link-row">Don't have an account? <strong onClick={() => goTo("signup")}>Sign Up Now</strong></div>
        <div className="psa-note">Powered by Philippine Statistics Authority</div>
      </div>
    </div>
  );
}

function SignUpScreen({ goTo }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "hidden" }}>
      <div className="grad-header" style={{ padding: "56px 28px 28px" }}>
        <Logo /><div className="pill" />
        <div style={{ fontSize: 24, fontWeight: 800, color: "#fff", marginTop: 12 }}>Create Account</div>
        <div style={{ fontSize: 13, color: "rgba(255,255,255,.6)", marginTop: 3 }}>Link your PhilSys record to start tracking</div>
      </div>
      <div className="body-white">
        {[["Full Name","text","Juan dela Cruz"],["Email Address","email","juan@example.com"],["Phone Number","tel","09XXXXXXXXX"],["Registrant ID","text","PHID-2024-XXXXX"],["Create Password","password","Password"],["Confirm Password","password","Re-enter password"]].map(([lbl,type,ph]) => (
          <div key={lbl}><div className="lbl">{lbl}</div><input className="inp" type={type} placeholder={ph} /></div>
        ))}
        <button className="btn-login" onClick={() => goTo("login")}>Create Account</button>
        <div className="link-row">Already have an account? <strong onClick={() => goTo("login")}>Sign In</strong></div>
      </div>
    </div>
  );
}

function HomeScreen({ goTo, showToast, user, unreadCount }) {
  const { record, loading } = useTrackingRecord(user);

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "hidden" }}>
      <div className="grad-header" style={{ padding: "52px 22px 44px" }}>
        <div style={{ fontSize: 12, color: "rgba(255,255,255,.7)", position: "relative" }}>Good morning,</div>
        <div style={{ fontSize: 20, fontWeight: 800, color: "#fff", marginTop: 2, position: "relative", paddingRight: 50 }}>{user?.email}</div>
        <div className="avatar">{user?.email?.[0]?.toUpperCase()}</div>
      </div>
      <div className="body-bg" style={{ marginTop: -18, borderRadius: "20px 20px 0 0" }}>
        <div className="scroll">
          {loading ? <div className="loading">⏳ Loading...</div> : record ? (
            <>
              <div className="card">
                <div className="card-lbl">Delivery Progress <a onClick={() => goTo("tracking")}>Details →</a></div>
                <div className="stepper">
                  {STATUS_ORDER.map((s, i) => {
                    const state = stepState(s, record.currentStatus);
                    const isLast = i === STATUS_ORDER.length - 1;
                    const nextState = !isLast ? stepState(STATUS_ORDER[i + 1], record.currentStatus) : null;
                    return (
                      <div key={s} className="step-wrap" style={{ flex: isLast ? "none" : 1 }}>
                        <div className="step-col">
                          <StepIcon state={state} />
                          <div className="step-lbl">{STATUS_LABELS[s]}</div>
                        </div>
                        {!isLast && <div className={`step-line ${nextState !== "pending" ? "done" : "pending"}`} />}
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="card">
                <div className="card-lbl">{record.rescheduledDate ? "Rescheduled Delivery" : "Scheduled Delivery"}</div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
                  <div>
                    <div style={{ fontSize: 10, color: "var(--muted)" }}>Arriving on</div>
                    <div style={{ fontSize: 18, fontWeight: 800, color: "var(--dark)" }}>{formatDate(record.rescheduledDate || record.scheduledDeliveryDate)}</div>
                  </div>
                  <div style={{ fontSize: 12, color: "var(--blue)", fontWeight: 600 }}>🚚 {record.courierName || "—"}</div>
                </div>
              </div>
              <div className="info-grid">
                {[
                  ["📋","Tracking No.", record.trackingNumber, { fontFamily:"'JetBrains Mono',monospace", fontSize:10 }],
                  ["📦","Status", STATUS_LABELS[record.currentStatus] || record.currentStatus, { color: record.currentStatus === "failed_delivery" ? "var(--red)" : "var(--blue)" }],
                  ["👤","Registrant", record.registrantName, {}],
                  ["📍","Address", record.deliveryAddress, { fontSize:10 }],
                ].map(([icon,lbl,val,style]) => (
                  <div className="info-cell" key={lbl}>
                    <div className="ic-icon">{icon}</div>
                    <div className="ic-lbl">{lbl}</div>
                    <div className="ic-val" style={style}>{val || "—"}</div>
                  </div>
                ))}
              </div>
              {record.currentStatus === "failed_delivery" && (
                <div style={{ background: "var(--red-light)", border: "1px solid #FEB2B2", borderRadius: 12, padding: "12px 14px" }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "var(--red)" }}>⚠️ Delivery Failed</div>
                  <div style={{ fontSize: 12, color: "#742A2A", marginTop: 4, lineHeight: 1.5 }}>{STATUS_MESSAGES.failed_delivery}</div>
                  <button className="u-btn-danger" style={{ marginTop: 10 }} onClick={() => goTo("delivery-alert")}>View Options →</button>
                </div>
              )}
            </>
          ) : (
            <div className="card">
              <div className="empty">
                <div className="empty-icon">📭</div>
                <div className="empty-title">No Delivery Record Yet</div>
                <div className="empty-sub">Your PhilSys ID has not been dispatched yet. Check back here once your ID is on its way.</div>
              </div>
            </div>
          )}
        </div>
        <BottomNav active="home" goTo={goTo} unreadCount={unreadCount} />
      </div>
    </div>
  );
}

function TrackingScreen({ goTo, user }) {
  const { record, loading } = useTrackingRecord(user);
  const history = record?.statusHistory || [];

  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "hidden" }}>
      <div className="grad-header" style={{ padding: "52px 22px 28px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
          <div onClick={() => goTo("home")} style={{ width:30,height:30,borderRadius:"50%",background:"rgba(255,255,255,.15)",display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",fontSize:18,cursor:"pointer" }}>‹</div>
          <span style={{ fontSize:15,fontWeight:700,color:"#fff" }}>ID Tracking</span>
        </div>
        <div style={{ fontSize:22,fontWeight:800,color:"#fff" }}>{record ? (STATUS_LABELS[record.currentStatus] || record.currentStatus) : "No Record"}</div>
        <div style={{ fontSize:12,color:"rgba(255,255,255,.6)",marginTop:4,fontFamily:"'JetBrains Mono',monospace" }}>{record?.trackingNumber || "—"}</div>
      </div>
      <div className="body-bg" style={{ marginTop:-10,borderRadius:"20px 20px 0 0" }}>
        <div className="scroll">
          {loading ? <div className="loading">⏳ Loading...</div> : record ? (
            <>
              <div className="card">
                <div className="card-lbl">Delivery Details</div>
                {[["Tracking No.",record.trackingNumber,"mono"],["Registrant",record.registrantName,"normal"],["Courier",record.courierName,"normal"],["Scheduled",formatDate(record.scheduledDeliveryDate),"normal"],["Rescheduled",formatDate(record.rescheduledDate),"normal"],["Address",record.deliveryAddress,"normal"],["Status",STATUS_LABELS[record.currentStatus]||record.currentStatus,record.currentStatus==="failed_delivery"?"red":"normal"]].map(([lbl,val,type]) => (
                  <div className="u-detail-row" key={lbl}>
                    <span className="dr-lbl">{lbl}</span>
                    <span className={`dr-val ${type==="normal"?"normal":type==="red"?"red":""}`}>{val||"—"}</span>
                  </div>
                ))}
              </div>
              {history.length > 0 && (
                <div className="card">
                  <div className="card-lbl">Status History</div>
                  <div style={{ display:"flex",flexDirection:"column" }}>
                    {history.map((h, i) => {
                      const isLast = i === history.length - 1;
                      return (
                        <div className="tl-item" key={i}>
                          <div className="tl-left">
                            <div className={`tl-dot-u ${isLast ? "active" : "done"}`}>
                              {isLast ? <svg viewBox="0 0 24 24" fill="none" stroke="var(--blue)" strokeWidth="2.5"><circle cx="12" cy="12" r="4" /></svg> : <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>}
                            </div>
                            {!isLast && <div className="tl-line-u done" />}
                          </div>
                          <div className="tl-content">
                            <div className="tl-title">{STATUS_LABELS[h.status] || h.status}</div>
                            {h.location && <div className="tl-desc">{h.location}</div>}
                            <div className="tl-time">{formatDateTime(h.timestamp)}</div>
                            <div className="tl-badge" style={isLast?{background:"var(--blue-light)",color:"var(--blue)"}:{background:"#F0FFF4",color:"var(--green)"}}>{isLast?"Current":"Complete"}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {record.currentStatus === "failed_delivery" && (
                <button className="u-btn-danger" onClick={() => goTo("delivery-alert")}>⚠️ View Delivery Alert</button>
              )}
            </>
          ) : (
            <div className="card"><div className="empty"><div className="empty-icon">🚚</div><div className="empty-title">No Tracking Info</div><div className="empty-sub">Your ID has not been dispatched yet.</div></div></div>
          )}
        </div>
        <BottomNav active="tracking" goTo={goTo} unreadCount={0} />
      </div>
    </div>
  );
}

function NotificationsScreen({ goTo, user }) {
  const notifications = useNotifications(user);
  const [activeChip, setActiveChip] = useState("All");

  async function markRead(id) {
    try { await updateDoc(doc(db, "notifications", id), { isRead: true }); } catch {}
  }

  async function markAllRead() {
    await Promise.all(notifications.filter(n => !n.isRead).map(n => updateDoc(doc(db, "notifications", n.id), { isRead: true })));
  }

  const unreadCount = notifications.filter(n => !n.isRead).length;
  const filtered = activeChip === "Unread" ? notifications.filter(n => !n.isRead) : notifications;

  function notifIcon(msg) {
    if (!msg) return "🔔";
    if (msg.includes("dispatched")) return "📦";
    if (msg.includes("Transit") || msg.includes("transit")) return "🚚";
    if (msg.includes("Delivery") || msg.includes("Out for")) return "🏠";
    if (msg.includes("delivered") || msg.includes("Welcome")) return "✅";
    if (msg.includes("failed") || msg.includes("reschedule")) return "⚠️";
    return "🔔";
  }

  return (
    <div style={{ display:"flex",flexDirection:"column",flex:1,overflow:"hidden" }}>
      <div style={{ background:"#fff",padding:"52px 22px 14px",borderBottom:"1px solid var(--border)",flexShrink:0 }}>
        <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center" }}>
          <div style={{ fontSize:22,fontWeight:800,color:"var(--dark)" }}>Notifications</div>
          {unreadCount > 0 && <div style={{ fontSize:12,color:"var(--blue)",fontWeight:600,cursor:"pointer" }} onClick={markAllRead}>Mark all read</div>}
        </div>
        <div className="chips">
          {["All","Unread"].map(c=><div key={c} className={`chip ${activeChip===c?"active":""}`} onClick={()=>setActiveChip(c)}>{c}</div>)}
        </div>
      </div>
      <div style={{ flex:1,background:"#EEF1F8",padding:"12px 16px",display:"flex",flexDirection:"column",gap:6,overflowY:"auto" }}>
        {filtered.length === 0 ? (
          <div className="empty" style={{ marginTop:40 }}>
            <div className="empty-icon">🔔</div>
            <div className="empty-title">No Notifications</div>
            <div className="empty-sub">Delivery updates will appear here automatically.</div>
          </div>
        ) : filtered.map(n => (
          <div key={n.id} className={`notif-card ${!n.isRead ? (n.message?.includes("failed") ? "unread-amber" : "unread-blue") : ""}`} onClick={()=>markRead(n.id)}>
            {!n.isRead && <div className="notif-dot" />}
            <div className="notif-ico" style={{ background:n.isRead?"#F1F5F9":"var(--blue-light)" }}>{notifIcon(n.message)}</div>
            <div>
              <div style={{ fontSize:12,fontWeight:n.isRead?500:700,color:"var(--dark)" }}>{STATUS_LABELS[n.relatedStatus]||"Delivery Update"}</div>
              <div style={{ fontSize:11,color:"var(--muted)",marginTop:2,lineHeight:1.4 }}>{n.message}</div>
              <div style={{ fontSize:10,color:"#94a3b8",marginTop:3 }}>{formatDateTime(n.timestamp)}</div>
            </div>
          </div>
        ))}
      </div>
      <BottomNav active="notifications" goTo={goTo} unreadCount={0} />
    </div>
  );
}

function DeliveryAlertScreen({ goTo, showToast, user }) {
  const { record } = useTrackingRecord(user);
  return (
    <div style={{ display:"flex",flexDirection:"column",flex:1,overflow:"hidden" }}>
      <div className="back-row">
        <div className="back-btn" onClick={()=>goTo("tracking")}>‹</div>
        <div style={{ fontSize:17,fontWeight:800,color:"var(--dark)" }}>Delivery Alert</div>
      </div>
      <div style={{ flex:1,background:"#fff",overflowY:"auto",padding:"16px 20px",display:"flex",flexDirection:"column",gap:12 }}>
        <div className="fail-card">
          <div className="fail-x">✕</div>
          <div style={{ fontSize:10,color:"rgba(255,255,255,.65)",textTransform:"uppercase",letterSpacing:".6px" }}>Delivery Status</div>
          <div style={{ fontSize:20,fontWeight:800,color:"#fff",marginTop:2 }}>Delivery Failed</div>
          <div style={{ fontSize:12,color:"rgba(255,255,255,.75)",marginTop:6,lineHeight:1.5 }}>{STATUS_MESSAGES.failed_delivery}</div>
        </div>
        <div>
          {[["Tracking No.", record?.trackingNumber,"mono"],["Registrant",record?.registrantName,"normal"],["Address",record?.deliveryAddress,"normal"],["Courier",record?.courierName,"normal"],["Scheduled",formatDate(record?.scheduledDeliveryDate),"normal"]].map(([lbl,val,type])=>(
            <div className="u-detail-row" key={lbl}>
              <span className="dr-lbl">{lbl}</span>
              <span className={`dr-val ${type==="normal"?"normal":""}`}>{val||"—"}</span>
            </div>
          ))}
        </div>
        <div style={{ display:"flex",flexDirection:"column",gap:8 }}>
          <button className="u-btn-red" onClick={()=>showToast("Rescheduling delivery...")}>📅 Reschedule Delivery</button>
          <button className="u-btn-secondary" onClick={()=>showToast("Locating nearest post office...")}>🏢 Pick Up at Post Office</button>
          <button className="u-btn-secondary" onClick={()=>showToast("Address update requested")}>📍 Update Delivery Address</button>
          <button className="u-btn-danger" onClick={()=>showToast("Connecting to PSA Support...")}>📞 Contact PSA Support</button>
        </div>
        <div style={{ fontSize:11,color:"#94a3b8",textAlign:"center",lineHeight:1.5 }}>Your package will be held at the post office for 7 days before returning to PSA.</div>
      </div>
    </div>
  );
}

function ProfileScreen({ goTo, user }) {
  async function doSignOut() { await signOut(auth); }
  return (
    <div style={{ display:"flex",flexDirection:"column",flex:1,overflow:"hidden" }}>
      <div className="grad-header" style={{ padding:"52px 22px 36px" }}>
        <div style={{ width:64,height:64,borderRadius:"50%",background:"var(--gold)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:26,fontWeight:800,color:"var(--navy)",marginBottom:12 }}>{user?.email?.[0]?.toUpperCase()}</div>
        <div style={{ fontSize:18,fontWeight:800,color:"#fff" }}>{user?.email}</div>
        <div style={{ fontSize:12,color:"rgba(255,255,255,.6)",marginTop:3 }}>PhilSys Registrant</div>
      </div>
      <div className="body-bg" style={{ marginTop:-18,borderRadius:"20px 20px 0 0" }}>
        <div className="scroll">
          <div className="card">
            <div className="card-lbl">Account Info</div>
            {[["📧","Email",user?.email],["🆔","User ID",user?.uid]].map(([icon,lbl,val])=>(
              <div className="u-detail-row" key={lbl}>
                <span className="dr-lbl">{icon} {lbl}</span>
                <span className="dr-val normal" style={{ fontSize:11 }}>{val||"—"}</span>
              </div>
            ))}
          </div>
          <div className="card">
            <div style={{ display:"flex",flexDirection:"column",gap:8 }}>
              <button className="u-btn-secondary">🔑 Change Password</button>
              <button className="u-btn-danger" onClick={doSignOut}>🚪 Sign Out</button>
            </div>
          </div>
          <div style={{ textAlign:"center",fontSize:11,color:"#CBD5E0" }}>Powered by Philippine Statistics Authority</div>
        </div>
        <BottomNav active="profile" goTo={goTo} unreadCount={0} />
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════
// ROOT APP — checks role after login
// ══════════════════════════════════════════════════════════
export default function App() {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null); // "admin" | "user" | null
  const [authLoading, setAuthLoading] = useState(true);
  const [screen, setScreen] = useState("login");
  const [toast, setToast] = useState("");
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimer = useRef(null);
  const notifications = useNotifications(user && role === "user" ? user : null);
  const unreadCount = notifications.filter(n => !n.isRead).length;

  // Listen to auth state
  useEffect(() => {
    return onAuthStateChanged(auth, async (u) => {
      if (u) {
        setUser(u);
        // Check role in Firestore users collection
        try {
          const userDoc = await getDoc(doc(db, "users", u.uid));
          if (userDoc.exists() && userDoc.data().role === "admin") {
            setRole("admin");
          } else {
            setRole("user");
            setScreen("home");
          }
        } catch {
          setRole("user");
          setScreen("home");
        }
      } else {
        setUser(null);
        setRole(null);
        setScreen("login");
      }
      setAuthLoading(false);
    });
  }, []);

  function showToast(msg) {
    setToast(msg);
    setToastVisible(true);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastVisible(false), 2200);
  }

  function goTo(s) { setScreen(s); }

  const props = { goTo, showToast, user, setUser, unreadCount };

  if (authLoading) {
    return (
      <>
        <style>{css}</style>
        <div className="outer">
          <div className="shell" style={{ alignItems: "center", justifyContent: "center" }}>
            <div style={{ fontSize: 32, marginBottom: 16 }}>🇵🇭</div>
            <div style={{ fontSize: 14, color: "var(--muted)" }}>Loading PhilSys...</div>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <style>{css}</style>
      <div className="outer">
        <div className="app-label">PhilSys — Philippine Identification System</div>

        {/* ADMIN VIEW */}
        {user && role === "admin" && (
          <AdminPanel user={user} showToast={showToast} />
        )}

        {/* USER VIEW */}
        {(!user || role === "user") && (
          <div className="shell">
            {screen === "login"          && <LoginScreen {...props} />}
            {screen === "signup"         && <SignUpScreen {...props} />}
            {screen === "home"           && <HomeScreen {...props} />}
            {screen === "tracking"       && <TrackingScreen {...props} />}
            {screen === "notifications"  && <NotificationsScreen {...props} />}
            {screen === "delivery-alert" && <DeliveryAlertScreen {...props} />}
            {screen === "profile"        && <ProfileScreen {...props} />}
          </div>
        )}
      </div>
      <div className={`toast ${toastVisible ? "show" : ""}`}>{toast}</div>
    </>
  );
}
