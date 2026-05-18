import { useState, useRef, useEffect } from "react";
import { auth, db } from "./firebase";
import {
  signInWithEmailAndPassword, signOut, onAuthStateChanged, createUserWithEmailAndPassword,
} from "firebase/auth";
import {
  collection, query, where, getDocs, getDoc,
  onSnapshot, orderBy, doc, updateDoc, addDoc,
  deleteDoc, Timestamp,
} from "firebase/firestore";

// ── STATUS CONFIG ─────────────────────────────────────────
const STATUS_ORDER = ["printed","dispatched","in_transit","out_for_delivery","delivered"];
const STATUS_LABELS = {
  printed:"Printed", dispatched:"Dispatched", in_transit:"In Transit",
  out_for_delivery:"Out for Delivery", delivered:"Delivered", failed_delivery:"Failed Delivery",
};
const STATUS_MESSAGES = {
  dispatched:"Your PhilID has been dispatched from PSA!",
  in_transit:"Your PhilID is now In Transit.",
  out_for_delivery:"Your PhilID is Out for Delivery today!",
  delivered:"Your PhilID has been delivered. Welcome to PhilSys!",
  failed_delivery:"Delivery attempt failed. Please reschedule your delivery.",
};
const STATUS_COLORS = {
  printed:         {bg:"#EBF4FF",color:"#1635B8"},
  dispatched:      {bg:"#F0FFF4",color:"#276749"},
  in_transit:      {bg:"#EBF4FF",color:"#1635B8"},
  out_for_delivery:{bg:"#FFFBEB",color:"#D69E2E"},
  delivered:       {bg:"#F0FFF4",color:"#276749"},
  failed_delivery: {bg:"#FFF5F5",color:"#C53030"},
};

// ── CSS ───────────────────────────────────────────────────
const css = `
@import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500&display=swap');
*{box-sizing:border-box;margin:0;padding:0;}
:root{
  --navy:#0A1F6B;--blue:#1635B8;--gold:#FFD700;--purple:#4B2AAD;
  --red:#C53030;--darkred:#742A2A;--amber:#D69E2E;--green:#276749;
  --bg:#EEF1F8;--white:#fff;--dark:#0f172a;--muted:#64748b;
  --border:#e2e8f0;--faint:#F7FAFC;
  --blue-light:#EBF4FF;--green-light:#F0FFF4;--amber-light:#FFFBEB;--red-light:#FFF5F5;
  font-family:'Plus Jakarta Sans',sans-serif;
}
body{background:var(--bg);display:flex;flex-direction:column;align-items:center;min-height:100vh;padding:24px 16px 40px;}

/* User phone shell (iPhone style) */
.shell{width:375px;min-height:700px;background:var(--white);border-radius:44px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 32px 80px rgba(10,31,107,0.22),0 0 0 1px rgba(10,31,107,0.1);position:relative;}

/* Admin panel – full width, no phone frame */
.admin-panel{width:100%;max-width:1280px;margin:0 auto;background:#F8FAFE;border-radius:32px;overflow:hidden;box-shadow:0 20px 35px -12px rgba(0,0,0,0.1);}

/* Admin header - purple gradient */
.admin-hdr{
  background:linear-gradient(135deg,#1B0F6B 0%,#2D1B8E 35%,#5B21B6 70%,#7C3AED 100%);
  padding:44px 32px 24px;position:relative;overflow:hidden;
}
.admin-hdr::after{content:'';position:absolute;top:-20px;right:-20px;width:170px;height:170px;border-radius:50%;background:rgba(255,255,255,.07);}
.admin-avatar{position:absolute;top:44px;right:32px;width:44px;height:44px;border-radius:50%;background:var(--gold);display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:800;color:#1B0F6B;z-index:3;}
.admin-pill{width:64px;height:24px;background:var(--gold);border-radius:12px;margin-bottom:16px;}
.admin-title{font-size:28px;font-weight:800;color:#fff;letter-spacing:-.3px;}
.admin-sub{font-size:14px;color:rgba(255,255,255,.6);margin-top:4px;}

/* Admin tabs */
.admin-tabs{display:flex;gap:8px;margin-top:28px;border-bottom:1px solid rgba(255,255,255,0.2);padding-bottom:0;}
.tab-btn{padding:10px 24px;border-radius:30px 30px 0 0;font-size:14px;font-weight:700;cursor:pointer;border:none;font-family:inherit;background:transparent;color:rgba(255,255,255,0.7);transition:.2s;}
.tab-btn.active{background:#fff;color:#1B0F6B;box-shadow:0 -2px 6px rgba(0,0,0,0.05);}
.tab-btn:not(.active):hover{background:rgba(255,255,255,0.1);color:#fff;}

/* Admin body */
.admin-body{padding:28px 32px;background:#F8FAFE;min-height:500px;}

/* Stat cards – 4 columns */
.stat-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:20px;margin-bottom:32px;}
.stat-card{background:#fff;border-radius:24px;padding:20px;border:1px solid var(--border);box-shadow:0 2px 8px rgba(0,0,0,0.03);}
.stat-change{font-size:12px;font-weight:700;margin-bottom:12px;display:inline-block;padding:2px 8px;border-radius:20px;}
.stat-change.pos{background:#E6F7EC;color:#276749;}
.stat-change.neg{background:#FFEBEB;color:#C53030;}
.stat-ico{width:44px;height:44px;border-radius:16px;display:flex;align-items:center;justify-content:center;margin-bottom:16px;}
.stat-val{font-size:32px;font-weight:800;color:var(--dark);letter-spacing:-.5px;}
.stat-lbl{font-size:13px;color:var(--muted);font-weight:600;margin-top:6px;}

/* Activity cards */
.act-card{background:#fff;border-radius:20px;padding:18px;border:1px solid var(--border);margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;cursor:pointer;transition:0.1s;}
.act-name{font-size:16px;font-weight:700;color:var(--dark);}
.act-trk{font-size:12px;color:var(--blue);font-family:'JetBrains Mono',monospace;margin-top:4px;}
.act-footer{display:flex;justify-content:space-between;align-items:center;margin-top:10px;}
.act-loc{font-size:12px;color:var(--muted);display:flex;align-items:center;gap:4px;}
.act-eta{font-size:12px;color:var(--muted);}

/* Deliveries search + cards */
.search-wrap{display:flex;gap:12px;margin-bottom:24px;}
.search-bar{flex:1;height:48px;background:#fff;border:1px solid var(--border);border-radius:30px;display:flex;align-items:center;padding:0 18px;gap:10px;}
.search-bar input{flex:1;border:none;outline:none;font-size:14px;background:transparent;}
.filter-btn{width:48px;height:48px;background:#fff;border:1px solid var(--border);border-radius:30px;display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:20px;}
.del-card{background:#fff;border-radius:20px;padding:18px;border:1px solid var(--border);margin-bottom:14px;}
.del-top-row{display:flex;justify-content:space-between;align-items:flex-start;}
.del-name-badge{display:flex;align-items:center;gap:10px;flex-wrap:wrap;}
.del-name{font-size:16px;font-weight:700;color:var(--dark);}
.del-trk{font-size:12px;color:var(--blue);font-family:monospace;margin-top:6px;}
.del-reg{font-size:12px;color:var(--muted);margin-top:2px;}
.del-footer{display:flex;justify-content:space-between;align-items:center;margin-top:12px;}
.del-loc{font-size:12px;color:var(--muted);display:flex;align-items:center;gap:4px;}
.three-dot{width:32px;height:32px;display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:20px;border-radius:50%;}
.three-dot:hover{background:var(--faint);}
.badge{display:inline-block;padding:4px 12px;border-radius:30px;font-size:11px;font-weight:700;}

/* Users tab */
.users-hero{background:#fff;border-radius:28px;padding:32px;border:1px solid var(--border);text-align:center;margin-bottom:24px;}
.users-icon-wrap{width:72px;height:72px;border-radius:50%;background:var(--blue-light);margin:0 auto 16px;display:flex;align-items:center;justify-content:center;}
.users-title{font-size:20px;font-weight:800;color:var(--dark);}
.users-sub{font-size:14px;color:var(--muted);margin:8px 0 16px;}
.btn-white{background:var(--blue);color:#fff;border:none;padding:12px 28px;border-radius:40px;font-weight:700;cursor:pointer;}
.users-count-card{background:linear-gradient(135deg,#0A1F6B,#1635B8);border-radius:28px;padding:24px;margin-bottom:24px;color:#fff;}
.users-count-card .big-number{font-size:48px;font-weight:800;margin-top:8px;}

/* Analytics bars */
.bar-wrap{display:flex;flex-direction:column;gap:16px;margin-bottom:24px;}
.bar-row{display:flex;flex-direction:column;gap:6px;}
.bar-meta{display:flex;justify-content:space-between;font-size:13px;font-weight:600;}
.bar-track{height:10px;background:#E2E8F0;border-radius:8px;overflow:hidden;}
.bar-fill{height:100%;border-radius:8px;}
.ana-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:24px;}
.ana-card{background:#fff;border-radius:20px;padding:20px;border:1px solid var(--border);}
.ana-lbl{font-size:12px;font-weight:700;color:var(--muted);text-transform:uppercase;}
.ana-val{font-size:32px;font-weight:800;color:var(--dark);margin-top:8px;}
.ana-unit{font-size:12px;color:var(--muted);}

/* Bottom navigation for admin */
.admin-bnav{height:68px;background:#fff;border-top:1px solid var(--border);display:flex;align-items:center;justify-content:space-around;flex-shrink:0;padding-bottom:8px;}
.abn{display:flex;flex-direction:column;align-items:center;gap:3px;flex:1;cursor:pointer;padding:6px 4px;position:relative;}
.abn-icon-wrap{width:28px;height:28px;display:flex;align-items:center;justify-content:center;}
.abn-label{font-size:11px;font-weight:600;color:var(--muted);}
.abn.active .abn-label{color:var(--blue);}
.abn-dot{width:5px;height:5px;border-radius:50%;background:var(--blue);margin-top:1px;}

/* Modal */
.modal-bg{position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;justify-content:center;z-index:100;}
.modal{background:#fff;border-radius:24px 24px 0 0;width:100%;max-width:375px;max-height:90vh;overflow-y:auto;display:flex;flex-direction:column;}
.modal::-webkit-scrollbar{display:none;}
.modal-handle{width:36px;height:4px;background:#E2E8F0;border-radius:2px;margin:12px auto 4px;}
.modal-head{padding:10px 20px 14px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--border);}
.modal-title{font-size:16px;font-weight:800;color:var(--dark);}
.modal-body{padding:18px 20px;display:flex;flex-direction:column;gap:14px;}
.modal-foot{padding:14px 20px 24px;display:flex;gap:10px;}
.form-group{display:flex;flex-direction:column;gap:5px;}
.form-lbl{font-size:11px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.5px;}
.form-inp{width:100%;height:44px;background:var(--faint);border:1.5px solid var(--border);border-radius:12px;padding:0 14px;font-size:14px;font-family:inherit;color:var(--dark);outline:none;transition:.2s;}
.form-inp:focus{border-color:var(--blue);background:var(--blue-light);}
.form-select{width:100%;height:44px;background:var(--faint);border:1.5px solid var(--border);border-radius:12px;padding:0 14px;font-size:14px;font-family:inherit;color:var(--dark);outline:none;cursor:pointer;}

/* Action sheet */
.action-sheet{background:#fff;border-radius:24px 24px 0 0;width:100%;max-width:375px;padding:16px 20px 32px;display:flex;flex-direction:column;gap:8px;}
.action-item{height:52px;border-radius:14px;border:none;font-size:15px;font-weight:600;cursor:pointer;font-family:inherit;display:flex;align-items:center;padding:0 18px;gap:12px;}
.action-item.blue{background:var(--blue-light);color:var(--blue);}
.action-item.green{background:var(--green-light);color:var(--green);}
.action-item.red{background:var(--red-light);color:var(--red);}
.action-item.gray{background:var(--faint);color:var(--muted);}

/* Buttons */
.btn-primary{width:100%;height:48px;background:linear-gradient(90deg,#1a0e6b,var(--blue));border:none;border-radius:14px;color:#fff;font-size:15px;font-weight:700;cursor:pointer;font-family:inherit;}
.btn-primary:disabled{opacity:.5;cursor:not-allowed;}
.btn-outline{width:100%;height:48px;border:1.5px solid var(--border);border-radius:14px;background:#fff;font-size:15px;font-weight:600;color:var(--muted);cursor:pointer;font-family:inherit;}
.btn-green{width:100%;height:48px;background:linear-gradient(90deg,#276749,#38A169);border:none;border-radius:14px;color:#fff;font-size:15px;font-weight:700;cursor:pointer;font-family:inherit;}
.btn-sm-red{height:28px;padding:0 10px;font-size:11px;font-weight:700;border-radius:8px;cursor:pointer;font-family:inherit;background:var(--red-light);color:var(--red);border:none;}

/* User phone styles */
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
.u-scroll{flex:1;overflow-y:auto;padding:18px 16px 10px;display:flex;flex-direction:column;gap:12px;}
.u-scroll::-webkit-scrollbar{display:none;}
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
.u-card{background:#fff;border-radius:16px;padding:14px 16px;border:1px solid var(--border);}
.u-card-lbl{font-size:11px;font-weight:700;color:var(--muted);letter-spacing:.4px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;}
.u-card-lbl a{color:var(--blue);font-size:11px;cursor:pointer;}
.stepper{display:flex;align-items:center;}
.step-wrap{display:flex;align-items:center;flex:1;}
.step-wrap:last-child{flex:none;}
.step-col{display:flex;flex-direction:column;align-items:center;gap:4px;}
.step-dot{width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;}
.step-dot.done{background:var(--blue);}
.step-dot.active{background:#fff;border:2.5px solid var(--blue);}
.step-dot.pending{background:#E2E8F0;}
.step-dot svg{width:12px;height:12px;}
.step-lbl{font-size:8px;color:var(--muted);text-align:center;font-weight:600;max-width:48px;}
.step-line{flex:1;height:2px;margin:0 2px;margin-bottom:14px;}
.step-line.done{background:var(--blue);}
.step-line.pending{background:#E2E8F0;}
.info-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;}
.info-cell{background:#F8FAFF;border-radius:10px;padding:10px 12px;border:1px solid #E8EEFF;}
.ic-icon{font-size:16px;margin-bottom:4px;}
.ic-lbl{font-size:10px;color:var(--muted);font-weight:600;text-transform:uppercase;letter-spacing:.3px;}
.ic-val{font-size:11px;font-weight:700;color:var(--dark);margin-top:2px;word-break:break-all;}
.u-detail-row{display:flex;justify-content:space-between;align-items:flex-start;padding:9px 0;border-bottom:1px solid var(--border);font-size:12px;}
.u-detail-row:last-child{border-bottom:none;}
.dr-lbl{color:var(--muted);flex-shrink:0;}
.dr-val{font-weight:700;color:var(--dark);font-family:'JetBrains Mono',monospace;font-size:11px;text-align:right;max-width:180px;word-break:break-all;}
.dr-val.normal{font-family:inherit;font-size:12px;}
.dr-val.red{color:var(--red);font-family:inherit;}
.fail-card{background:linear-gradient(135deg,var(--darkred),var(--red));border-radius:16px;padding:18px;position:relative;overflow:hidden;}
.fail-card::after{content:'';position:absolute;top:-40px;right:-40px;width:140px;height:140px;border-radius:50%;background:rgba(255,255,255,.06);}
.fail-x{width:36px;height:36px;border-radius:50%;background:rgba(255,255,255,.2);display:flex;align-items:center;justify-content:center;font-size:18px;color:#fff;margin-bottom:10px;}
.empty{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:40px 20px;gap:12px;text-align:center;}
.empty-icon{font-size:48px;opacity:.35;}
.empty-title{font-size:15px;font-weight:700;color:var(--dark);}
.empty-sub{font-size:12px;color:var(--muted);line-height:1.5;}
.loading{display:flex;align-items:center;justify-content:center;padding:40px;color:var(--muted);font-size:13px;}
.bnav{height:64px;background:#fff;border-top:1px solid var(--border);display:flex;align-items:center;justify-content:space-around;flex-shrink:0;padding-bottom:6px;}
.bn{display:flex;flex-direction:column;align-items:center;gap:2px;flex:1;cursor:pointer;padding:4px;position:relative;}
.bn svg{width:20px;height:20px;fill:none;stroke:#94a3b8;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;transition:.2s;}
.bn.active svg{stroke:var(--blue);}
.bn-label{font-size:10px;font-weight:600;color:#94a3b8;}
.bn.active .bn-label{color:var(--blue);}
.bn-badge{position:absolute;top:2px;right:16px;width:7px;height:7px;border-radius:50%;background:var(--red);}
.u-avatar{position:absolute;top:52px;right:22px;width:40px;height:40px;border-radius:50%;background:var(--gold);display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:800;color:var(--navy);cursor:pointer;z-index:2;}
.back-row{display:flex;align-items:center;gap:12px;padding:52px 22px 14px;background:#fff;border-bottom:1px solid var(--border);flex-shrink:0;}
.back-btn{width:32px;height:32px;border-radius:50%;background:var(--faint);border:1px solid var(--border);display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:16px;color:#475569;}
.u-btn-secondary{width:100%;height:42px;border:1.5px solid var(--border);border-radius:12px;background:var(--faint);font-size:13px;color:#475569;font-weight:600;cursor:pointer;font-family:inherit;display:flex;align-items:center;justify-content:center;gap:6px;}
.u-btn-danger{width:100%;height:42px;border:1.5px solid #FEB2B2;border-radius:12px;background:var(--red-light);font-size:13px;color:var(--red);font-weight:700;cursor:pointer;font-family:inherit;display:flex;align-items:center;justify-content:center;gap:6px;}
.u-btn-red{width:100%;height:46px;background:linear-gradient(90deg,var(--darkred),var(--red));border:none;border-radius:12px;color:#fff;font-size:14px;font-weight:700;cursor:pointer;font-family:inherit;display:flex;align-items:center;justify-content:center;gap:6px;}
.notif-card{background:#fff;border-radius:12px;padding:12px;display:flex;gap:10px;border:1px solid var(--border);position:relative;cursor:pointer;}
.notif-card.unread-blue{border-left:3px solid var(--blue);}
.notif-card.unread-amber{border-left:3px solid var(--amber);}
.notif-dot{position:absolute;top:10px;right:10px;width:7px;height:7px;border-radius:50%;background:var(--blue);}
.chips{display:flex;gap:6px;margin-top:12px;overflow-x:auto;}
.chips::-webkit-scrollbar{display:none;}
.chip{padding:5px 12px;border-radius:20px;font-size:11px;font-weight:700;border:1px solid var(--border);color:var(--muted);background:var(--faint);cursor:pointer;white-space:nowrap;}
.chip.active{background:var(--blue);color:#fff;border-color:var(--blue);}
.tl-item{display:flex;gap:12px;}
.tl-left{display:flex;flex-direction:column;align-items:center;width:24px;flex-shrink:0;}
.tl-dot{width:24px;height:24px;border-radius:50%;display:flex;align-items:center;justify-content:center;}
.tl-dot.done{background:var(--blue);}
.tl-dot.active{background:#fff;border:2.5px solid var(--blue);}
.tl-dot svg{width:11px;height:11px;}
.tl-line{width:2px;flex:1;margin:3px 0;background:#E2E8F0;}
.tl-line.done{background:var(--blue);}
.tl-content{padding:0 0 16px;}
.tl-title{font-size:12px;font-weight:700;color:var(--dark);}
.tl-desc{font-size:11px;color:var(--muted);margin-top:1px;}
.tl-time{font-size:10px;color:#94a3b8;margin-top:2px;font-family:'JetBrains Mono',monospace;}
.tl-badge{display:inline-block;padding:2px 7px;border-radius:6px;font-size:9px;font-weight:700;margin-top:3px;}

/* outer */
.outer{display:flex;flex-direction:column;align-items:center;gap:16px;width:100%;}
.app-label{font-size:13px;font-weight:700;color:var(--muted);letter-spacing:.6px;}
.toast{position:fixed;bottom:110px;left:50%;transform:translateX(-50%) translateY(16px);background:var(--dark);color:#fff;font-size:12px;font-weight:600;padding:10px 18px;border-radius:20px;opacity:0;transition:.25s;pointer-events:none;white-space:nowrap;z-index:999;}
.toast.show{opacity:1;transform:translateX(-50%) translateY(0);}
`;

// ── HELPERS ───────────────────────────────────────────────
function formatDate(val) {
  if (!val) return "—";
  try {
    if (val?.toDate) return val.toDate().toLocaleDateString("en-PH",{year:"numeric",month:"short",day:"numeric"});
    if (val?.seconds) return new Date(val.seconds*1000).toLocaleDateString("en-PH",{year:"numeric",month:"short",day:"numeric"});
  } catch {}
  return String(val);
}
function formatDateTime(val) {
  if (!val) return "—";
  try {
    if (val?.toDate) return val.toDate().toLocaleString("en-PH",{month:"short",day:"numeric",year:"numeric",hour:"2-digit",minute:"2-digit"});
    if (val?.seconds) return new Date(val.seconds*1000).toLocaleString("en-PH",{month:"short",day:"numeric",year:"numeric",hour:"2-digit",minute:"2-digit"});
  } catch {}
  return String(val);
}
function StatusBadge({status}) {
  const sc = STATUS_COLORS[status]||{bg:"#EDF2F7",color:"#4A5568"};
  return <span className="badge" style={{background:sc.bg,color:sc.color}}>{STATUS_LABELS[status]||status}</span>;
}
function stepState(stepKey,current) {
  const ci=STATUS_ORDER.indexOf(current), si=STATUS_ORDER.indexOf(stepKey);
  if(ci===-1)return"pending";
  if(si<ci)return"done"; if(si===ci)return"active"; return"pending";
}
function StepIcon({state}) {
  if(state==="done")return<div className="step-dot done"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg></div>;
  if(state==="active")return<div className="step-dot active"><svg viewBox="0 0 24 24" fill="none" stroke="var(--blue)" strokeWidth="2.5"><circle cx="12" cy="12" r="4"/></svg></div>;
  return<div className="step-dot pending"><svg viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2"><circle cx="12" cy="12" r="4"/></svg></div>;
}

// ── HOOKS ─────────────────────────────────────────────────
function useTrackingRecord(user) {
  const [record,setRecord]=useState(null);
  const [loading,setLoading]=useState(true);
  useEffect(()=>{
    if(!user){setLoading(false);return;}
    const q=query(collection(db,"trackingRecords"),where("registrantEmail","==",user.email));
    const unsub = onSnapshot(q, (snap) => {
      if (!snap.empty) setRecord({ id: snap.docs[0].id, ...snap.docs[0].data() });
      else setRecord(null);
      setLoading(false);
    }, (error) => {
      console.error(error);
      setLoading(false);
    });
    return unsub;
  },[user]);
  return{record,loading};
}
function useNotifications(user) {
  const [notifs,setNotifs]=useState([]);
  useEffect(()=>{
    if(!user)return;
    const q=query(collection(db,"notifications"),where("userEmail","==",user.email),orderBy("timestamp","desc"));
    return onSnapshot(q,snap=>setNotifs(snap.docs.map(d=>({id:d.id,...d.data()}))),()=>{});
  },[user]);
  return notifs;
}
function useAllRecords() {
  const [records,setRecords]=useState([]);
  const [loading,setLoading]=useState(true);
  useEffect(()=>{
    const unsub=onSnapshot(collection(db,"trackingRecords"),snap=>{
      setRecords(snap.docs.map(d=>({id:d.id,...d.data()})));
      setLoading(false);
    },async()=>{
      try{const snap=await getDocs(collection(db,"trackingRecords"));setRecords(snap.docs.map(d=>({id:d.id,...d.data()})));}catch{}
      setLoading(false);
    });
    return()=>unsub();
  },[]);
  return{records,loading};
}

// ══════════════════════════════════════════════════════════
// ADMIN MODALS
// ══════════════════════════════════════════════════════════

function AddRecordModal({onClose,showToast}) {
  const [form,setForm]=useState({registrantName:"",registrantEmail:"",trackingNumber:"",deliveryAddress:"",courierName:"",currentStatus:"printed",scheduledDeliveryDate:""});
  const [saving,setSaving]=useState(false);
  function set(k,v){setForm(f=>({...f,[k]:v}));}
  async function save(){
    const req=["registrantName","registrantEmail","trackingNumber","deliveryAddress","courierName","scheduledDeliveryDate"];
    for(const k of req){if(!form[k].trim()){showToast("Please fill in all fields");return;}}
    if(!form.registrantEmail.includes("@")){showToast("Enter a valid email");return;}
    setSaving(true);
    try{
      const now=Timestamp.now();
      await addDoc(collection(db,"trackingRecords"),{
        registrantName:form.registrantName.trim(),
        registrantEmail:form.registrantEmail.trim().toLowerCase(),
        trackingNumber:form.trackingNumber.trim().toUpperCase(),
        deliveryAddress:form.deliveryAddress.trim(),
        courierName:form.courierName.trim(),
        currentStatus:form.currentStatus,
        scheduledDeliveryDate:Timestamp.fromDate(new Date(form.scheduledDeliveryDate)),
        rescheduledDate:null,
        createdAt:now,
        statusHistory:[{status:form.currentStatus,timestamp:now,location:"PSA Central Office, Manila"}],
      });
      showToast("✅ Record added!");
      onClose();
    }catch(e){showToast("❌ "+e.message);}
    setSaving(false);
  }
  return(
    <div className="modal-bg" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="modal">
        <div className="modal-handle"/>
        <div className="modal-head">
          <div className="modal-title">Add New Record</div>
          <button className="btn-sm-red" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          <div style={{background:"var(--blue-light)",borderRadius:10,padding:"10px 12px",fontSize:12,color:"var(--blue)",lineHeight:1.5}}>
            📧 The registrant must sign up using the <strong>same email</strong> to see their delivery status.
          </div>
          {[["Registrant Full Name","registrantName","text","Juan dela Cruz"],["Registrant Email","registrantEmail","email","juan@email.com"],["Tracking Number","trackingNumber","text","PHID-2024-00001"],["Delivery Address","deliveryAddress","text","123 Rizal St., Davao City"],["Courier Name","courierName","text","PHLPost Rider - Davao City"]].map(([lbl,k,type,ph])=>(
            <div className="form-group" key={k}>
              <label className="form-lbl">{lbl}</label>
              <input className="form-inp" type={type} placeholder={ph} value={form[k]} onChange={e=>set(k,e.target.value)}/>
            </div>
          ))}
          <div className="form-group">
            <label className="form-lbl">Initial Status</label>
            <select className="form-select" value={form.currentStatus} onChange={e=>set("currentStatus",e.target.value)}>
              {Object.entries(STATUS_LABELS).map(([k,v])=><option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-lbl">Scheduled Delivery Date</label>
            <input className="form-inp" type="date" value={form.scheduledDeliveryDate} onChange={e=>set("scheduledDeliveryDate",e.target.value)}/>
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn-outline" style={{flex:1,height:48}} onClick={onClose}>Cancel</button>
          <button className="btn-primary" style={{flex:2}} onClick={save} disabled={saving}>{saving?"Saving...":"Add Record"}</button>
        </div>
      </div>
    </div>
  );
}

function UpdateStatusModal({record,onClose,showToast}) {
  const [status,setStatus]=useState(record.currentStatus||"printed");
  const [location,setLocation]=useState("");
  const [saving,setSaving]=useState(false);
  async function save(){
    if(!location.trim()){showToast("Enter current location");return;}
    setSaving(true);
    try{
      const now=Timestamp.now();
      await updateDoc(doc(db,"trackingRecords",record.id),{
        currentStatus:status,
        statusHistory:[...(record.statusHistory||[]),{status,timestamp:now,location:location.trim()}],
      });
      await addDoc(collection(db,"notifications"),{
        userEmail:record.registrantEmail,
        message:STATUS_MESSAGES[status]||"Your delivery status has been updated.",
        timestamp:now,isRead:false,
        relatedTrackingNumber:record.trackingNumber,
        relatedStatus:status,
      });
      await addDoc(collection(db,"deliveryLogs"),{
        trackingNumber:record.trackingNumber,
        registrantEmail:record.registrantEmail,
        action:`Status updated to ${STATUS_LABELS[status]}`,
        newStatus:status,timestamp:now,
        location:location.trim(),updatedBy:"admin",
      });
      showToast("✅ Status updated!");
      onClose();
    }catch(e){showToast("❌ "+e.message);}
    setSaving(false);
  }
  return(
    <div className="modal-bg" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="modal">
        <div className="modal-handle"/>
        <div className="modal-head">
          <div className="modal-title">Update Status</div>
          <button className="btn-sm-red" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 0"}}>
            <div>
              <div style={{fontSize:14,fontWeight:700,color:"var(--dark)"}}>{record.registrantName}</div>
              <div style={{fontSize:11,color:"var(--muted)",fontFamily:"monospace",marginTop:2}}>{record.trackingNumber}</div>
            </div>
            <StatusBadge status={record.currentStatus}/>
          </div>
          <div className="form-group">
            <label className="form-lbl">New Status</label>
            <select className="form-select" value={status} onChange={e=>setStatus(e.target.value)}>
              {Object.entries(STATUS_LABELS).map(([k,v])=><option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-lbl">Current Location</label>
            <input className="form-inp" placeholder="e.g. CDO Sorting Hub" value={location} onChange={e=>setLocation(e.target.value)}/>
          </div>
          <div style={{background:"var(--green-light)",borderRadius:10,padding:"10px 12px",fontSize:12,color:"var(--green)"}}>
            📬 Notification will be sent to <strong>{record.registrantEmail}</strong>
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn-outline" style={{flex:1,height:48}} onClick={onClose}>Cancel</button>
          <button className="btn-green" style={{flex:2}} onClick={save} disabled={saving}>{saving?"Updating...":"Update Status"}</button>
        </div>
      </div>
    </div>
  );
}

function ActionSheet({record,onClose,showToast,onUpdate,onDelete}) {
  return(
    <div className="modal-bg" onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div className="action-sheet">
        <div style={{textAlign:"center",paddingBottom:10}}>
          <div style={{fontSize:14,fontWeight:700,color:"var(--dark)"}}>{record.registrantName}</div>
          <div style={{fontSize:11,color:"var(--muted)",fontFamily:"monospace"}}>{record.trackingNumber}</div>
        </div>
        <button className="action-item blue" onClick={()=>{onClose();onUpdate();}}>✏️ Update Delivery Status</button>
        <button className="action-item green" onClick={()=>showToast("View detail coming soon")}>👁️ View Full Details</button>
        <button className="action-item red" onClick={async()=>{
          if(window.confirm(`Delete record for ${record.registrantName}?`)){
            try{await deleteDoc(doc(db,"trackingRecords",record.id));showToast("🗑️ Record deleted");onDelete();}
            catch(e){showToast("❌ "+e.message);}
          }
          onClose();
        }}>🗑️ Delete Record</button>
        <button className="action-item gray" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════
// ADMIN TABS
// ══════════════════════════════════════════════════════════

function OverviewTab({records,showToast}) {
  const [actionRecord,setActionRecord]=useState(null);
  const [updateRecord,setUpdateRecord]=useState(null);
  const counts={
    total:records.length,
    active:records.filter(r=>r.currentStatus!=="delivered"&&r.currentStatus!=="failed_delivery").length,
    inTransit:records.filter(r=>r.currentStatus==="in_transit").length,
    failed:records.filter(r=>r.currentStatus==="failed_delivery").length,
  };
  return(
    <>
      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-change pos">+12.5%</div>
          <div className="stat-ico" style={{background:"#EEF2FF"}}>📦</div>
          <div className="stat-val">{counts.total}</div>
          <div className="stat-lbl">Total Deliveries</div>
        </div>
        <div className="stat-card">
          <div className="stat-change pos">+8.2%</div>
          <div className="stat-ico" style={{background:"#F0FFF4"}}>👥</div>
          <div className="stat-val">{counts.active}</div>
          <div className="stat-lbl">Active Users</div>
        </div>
        <div className="stat-card">
          <div className="stat-change pos">+5.1%</div>
          <div className="stat-ico" style={{background:"#FFFBEB"}}>🚚</div>
          <div className="stat-val">{counts.inTransit}</div>
          <div className="stat-lbl">In Transit</div>
        </div>
        <div className="stat-card">
          <div className="stat-change neg">-2.3%</div>
          <div className="stat-ico" style={{background:"#FFF5F5"}}>⚠️</div>
          <div className="stat-val">{counts.failed}</div>
          <div className="stat-lbl">Failed Deliveries</div>
        </div>
      </div>
      <div className="sec-title">Recent Activity</div>
      {records.length===0?(
        <div className="u-card"><div className="empty"><div className="empty-icon">📭</div><div className="empty-title">No Records Yet</div><div className="empty-sub">Add records from the Deliveries tab.</div></div></div>
      ):records.slice(0,6).map(r=>(
        <div className="act-card" key={r.id} onClick={()=>setActionRecord(r)}>
          <div style={{flex:1}}>
            <div className="act-name">{r.registrantName}</div>
            <div className="act-trk">{r.trackingNumber}</div>
            <div className="act-footer">
              <div className="act-loc">📍 {r.deliveryAddress?.split(",").slice(-1)[0]?.trim()||"—"}</div>
              <div className="act-eta">ETA: {formatDate(r.scheduledDeliveryDate)}</div>
            </div>
          </div>
          <StatusBadge status={r.currentStatus}/>
        </div>
      ))}
      {actionRecord&&<ActionSheet record={actionRecord} onClose={()=>setActionRecord(null)} showToast={showToast} onUpdate={()=>setUpdateRecord(actionRecord)} onDelete={()=>setActionRecord(null)}/>}
      {updateRecord&&<UpdateStatusModal record={updateRecord} onClose={()=>setUpdateRecord(null)} showToast={showToast}/>}
    </>
  );
}

function DeliveriesTab({records,showToast,onAddRecord}) {
  const [search,setSearch]=useState("");
  const [actionRecord,setActionRecord]=useState(null);
  const [updateRecord,setUpdateRecord]=useState(null);
  const filtered=records.filter(r=>
    r.registrantName?.toLowerCase().includes(search.toLowerCase())||
    r.trackingNumber?.toLowerCase().includes(search.toLowerCase())||
    r.registrantEmail?.toLowerCase().includes(search.toLowerCase())
  );
  return(
    <>
      <div className="search-wrap">
        <div className="search-bar">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input placeholder="Search by tracking number or name" value={search} onChange={e=>setSearch(e.target.value)}/>
        </div>
        <div className="filter-btn" onClick={onAddRecord} title="Add Record">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
        </div>
      </div>
      {filtered.length===0?(
        <div className="u-card" style={{marginTop:8}}><div className="empty"><div className="empty-icon">🔍</div><div className="empty-title">{search?"No results found":"No Records Yet"}</div><div className="empty-sub">{search?"Try a different search term":"Tap + to add the first record"}</div></div></div>
      ):filtered.map(r=>(
        <div className="del-card" key={r.id}>
          <div className="del-top-row">
            <div style={{flex:1}}>
              <div className="del-name-badge">
                <span className="del-name">{r.registrantName}</span>
                <StatusBadge status={r.currentStatus}/>
              </div>
              <div className="del-trk">{r.trackingNumber}</div>
              <div className="del-reg">ID: {r.registrantEmail}</div>
            </div>
            <div className="three-dot" onClick={()=>setActionRecord(r)}>⋮</div>
          </div>
          <div className="del-footer">
            <div className="del-loc">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#C53030" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
              {r.deliveryAddress?.split(",").slice(-1)[0]?.trim()||"—"}
            </div>
            <div className="del-eta">ETA: {formatDate(r.scheduledDeliveryDate)}</div>
          </div>
        </div>
      ))}
      {actionRecord&&<ActionSheet record={actionRecord} onClose={()=>setActionRecord(null)} showToast={showToast} onUpdate={()=>setUpdateRecord(actionRecord)} onDelete={()=>setActionRecord(null)}/>}
      {updateRecord&&<UpdateStatusModal record={updateRecord} onClose={()=>setUpdateRecord(null)} showToast={showToast}/>}
    </>
  );
}

function UsersTab({records}) {
  const activeUsers=records.filter(r=>r.registrantEmail).length;
  return(
    <>
      <div className="users-hero">
        <div className="users-icon-wrap">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="var(--blue)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
            <circle cx="9" cy="7" r="4"/>
            <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
            <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
          </svg>
        </div>
        <div className="users-title">User Management</div>
        <div className="users-sub">View and manage registered users</div>
        <button className="btn-white" onClick={()=>alert("Opens Firebase Console → Authentication")}>View All Users</button>
      </div>
      <div className="users-count-card">
        <div style={{fontSize:11,color:"rgba(255,255,255,.6)",fontWeight:700,textTransform:"uppercase",letterSpacing:".6px"}}>Registered Users</div>
        <div className="big-number">{activeUsers}</div>
        <div style={{fontSize:12,color:"rgba(255,255,255,.55)",marginTop:4}}>+8.2% from last month</div>
      </div>
      {records.length>0&&(
        <div className="u-card">
          <div style={{fontSize:13,fontWeight:700,color:"var(--dark)",marginBottom:12}}>All Registrants</div>
          {records.map(r=>(
            <div className="u-detail-row" key={r.id} style={{padding:"10px 0"}}>
              <div>
                <div style={{fontSize:13,fontWeight:600,color:"var(--dark)"}}>{r.registrantName}</div>
                <div style={{fontSize:11,color:"var(--muted)",marginTop:1}}>{r.registrantEmail}</div>
              </div>
              <StatusBadge status={r.currentStatus}/>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function AnalyticsTab({records}) {
  const total=records.length||1;
  const delivered=records.filter(r=>r.currentStatus==="delivered").length;
  const inTransit=records.filter(r=>r.currentStatus==="in_transit").length;
  const failed=records.filter(r=>r.currentStatus==="failed_delivery").length;
  const others=records.filter(r=>!["delivered","in_transit","failed_delivery"].includes(r.currentStatus)).length;
  const successRate=Math.round((delivered/total)*1000)/10;
  const bars=[
    {label:"Delivered",val:delivered,color:"#276749"},
    {label:"In Transit",val:inTransit,color:"#1635B8"},
    {label:"Failed",val:failed,color:"#C53030"},
    {label:"Others",val:others,color:"#94a3b8"},
  ];
  return(
    <>
      <div className="u-card">
        <div style={{fontSize:14,fontWeight:700,color:"var(--dark)",marginBottom:16}}>Delivery Status Distribution</div>
        <div className="bar-wrap">
          {bars.map(b=>(
            <div className="bar-row" key={b.label}>
              <div className="bar-meta"><span>{b.label}</span><span>{b.val}</span></div>
              <div className="bar-track">
                <div className="bar-fill" style={{width:`${(b.val/total)*100}%`,background:b.color}}/>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="ana-grid">
        <div className="ana-card">
          <div className="ana-lbl">Avg. Delivery Time</div>
          <div className="ana-val">4.2</div>
          <div className="ana-unit">days</div>
        </div>
        <div className="ana-card">
          <div className="ana-lbl">Success Rate</div>
          <div className="ana-val" style={{color:"var(--green)"}}>{successRate}%</div>
          <div className="ana-unit">deliveries</div>
        </div>
      </div>
      <div className="u-card">
        <div style={{fontSize:13,fontWeight:700,color:"var(--dark)",marginBottom:10}}>Status Breakdown</div>
        {Object.entries(STATUS_LABELS).map(([k,v])=>{
          const count=records.filter(r=>r.currentStatus===k).length;
          return(
            <div className="u-detail-row" key={k}>
              <span className="dr-lbl"><StatusBadge status={k}/></span>
              <span style={{fontWeight:700,color:"var(--dark)"}}>{count}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}

// ── ADMIN PANEL ───────────────────────────────────────────
function AdminPanel({user,showToast}) {
  const [tab,setTab]=useState("overview");
  const [showAdd,setShowAdd]=useState(false);
  const [actionRecord,setActionRecord]=useState(null);
  const [updateRecord,setUpdateRecord]=useState(null);
  const {records,loading}=useAllRecords();
  const tabsList=[["overview","Overview"],["deliveries","Deliveries"],["users","Users"],["analytics","Analytics"]];

  return(
    <div className="admin-panel">
      <div className="admin-hdr">
        <div className="admin-avatar">{user?.email?.[0]?.toUpperCase()}</div>
        <div className="admin-pill"/>
        <div className="admin-title">PhilSys Control Panel</div>
        <div className="admin-sub">Delivery Management System</div>
        <div className="admin-tabs">
          {tabsList.map(([k,v])=>(
            <button key={k} className={`tab-btn ${tab===k?"active":""}`} onClick={()=>setTab(k)}>{v}</button>
          ))}
        </div>
      </div>
      <div className="admin-body">
        {loading?<div className="loading">Loading...</div>:
          tab==="overview"?<OverviewTab records={records} showToast={showToast}/>:
          tab==="deliveries"?<DeliveriesTab records={records} showToast={showToast} onAddRecord={()=>setShowAdd(true)}/>:
          tab==="users"?<UsersTab records={records}/>:
          <AnalyticsTab records={records}/>
        }
      </div>
      <div className="admin-bnav">
        <div className="abn active" onClick={()=>setTab("overview")}>
          <div className="abn-icon-wrap">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="12" width="4" height="9" fill="#1635B8" rx="1"/>
              <rect x="10" y="7" width="4" height="14" fill="#1635B8" rx="1"/>
              <rect x="17" y="3" width="4" height="18" fill="#1635B8" rx="1"/>
            </svg>
          </div>
          <div className="abn-label" style={{color:"var(--blue)"}}>Admin</div>
          <div className="abn-dot"/>
        </div>
        <div className="abn" onClick={()=>signOut(auth)}>
          <div className="abn-icon-wrap">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
              <polyline points="16 17 21 12 16 7"/>
              <line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
          </div>
          <div className="abn-label">Logout</div>
        </div>
      </div>
      {showAdd&&<AddRecordModal onClose={()=>setShowAdd(false)} showToast={showToast}/>}
      {actionRecord&&<ActionSheet record={actionRecord} onClose={()=>setActionRecord(null)} showToast={showToast} onUpdate={()=>{setUpdateRecord(actionRecord);setActionRecord(null);}} onDelete={()=>setActionRecord(null)}/>}
      {updateRecord&&<UpdateStatusModal record={updateRecord} onClose={()=>setUpdateRecord(null)} showToast={showToast}/>}
    </div>
  );
}

// ══════════════════════════════════════════════════════════
// USER SCREENS
// ══════════════════════════════════════════════════════════

function Logo() {
  return(
    <div className="logo-row">
      <div className="ph-circle">PH</div>
      <div className="ph-name">Phil<em>Sys</em></div>
    </div>
  );
}

function BottomNav({active,goTo,unreadCount}) {
  return(
    <div className="bnav">
      {[["home","Home",<svg viewBox="0 0 24 24"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>],
        ["tracking","Track",<svg viewBox="0 0 24 24"><rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>],
        ["notifications","Alerts",<svg viewBox="0 0 24 24"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>],
        ["profile","Profile",<svg viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>],
      ].map(([id,label,icon])=>(
        <div key={id} className={`bn ${active===id?"active":""}`} onClick={()=>goTo(id)}>
          {icon}
          {id==="notifications"&&unreadCount>0&&<div className="bn-badge"/>}
          <div className="bn-label">{label}</div>
        </div>
      ))}
    </div>
  );
}

// LOGIN SCREEN (uses 6-digit PIN, supports email or Registrant ID)
function LoginScreen({goTo,showToast,setUser}) {
  const [identifier, setIdentifier] = useState("");
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);

  async function doLogin() {
    if (!identifier.trim() || !pin.trim()) {
      showToast("Please enter your Registrant ID/Email and PIN");
      return;
    }
    if (!/^\d{6}$/.test(pin)) {
      showToast("PIN must be exactly 6 digits");
      return;
    }
    setLoading(true);
    try {
      let email = identifier.trim();
      if (!email.includes("@")) {
        // Look up by Registrant ID (trackingNumber)
        const q = query(collection(db, "trackingRecords"), where("trackingNumber", "==", identifier.toUpperCase()));
        const snap = await getDocs(q);
        if (snap.empty) {
          showToast("Registrant ID not found");
          setLoading(false);
          return;
        }
        email = snap.docs[0].data().registrantEmail;
        if (!email) {
          showToast("No email linked to this Registrant ID");
          setLoading(false);
          return;
        }
      }
      const r = await signInWithEmailAndPassword(auth, email, pin);
      setUser(r.user);
    } catch (err) {
      console.error(err);
      showToast("Invalid Registrant ID/Email or PIN");
    }
    setLoading(false);
  }

  return(
    <div style={{display:"flex",flexDirection:"column",flex:1,overflow:"hidden"}}>
      <div className="grad-header" style={{padding:"56px 28px 36px"}}>
        <Logo/><div className="pill"/>
        <div style={{fontSize:26,fontWeight:800,color:"#fff",lineHeight:1.15}}>Welcome back</div>
        <div style={{fontSize:13,color:"rgba(255,255,255,.65)",marginTop:4}}>Sign in to track your National ID</div>
      </div>
      <div className="body-white">
        <div>
          <div className="lbl">Registrant ID or Email</div>
          <input className="inp" type="text" value={identifier} onChange={e=>setIdentifier(e.target.value)} placeholder="e.g., REG-2024-123456 or your@email.com"/>
        </div>
        <div>
          <div className="lbl">PIN (6 digits)</div>
          <input className="inp" type="password" inputMode="numeric" pattern="[0-9]*" value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,'').slice(0,6))} placeholder="6‑digit PIN" onKeyDown={e=>e.key==="Enter"&&doLogin()}/>
        </div>
        <div className="forgot">Forgot PIN?</div>
        <button className="btn-login" onClick={doLogin} disabled={loading}>{loading?"Signing in...":"Sign In to Track"}</button>
        <div className="or-row"><div className="or-line"/><span>or use</span><div className="or-line"/></div>
        <button className="btn-bio" onClick={()=>showToast("Biometric login coming soon")}>🪪 Biometric Login (Face / Fingerprint)</button>
        <div className="link-row">Don't have an account? <strong onClick={()=>goTo("signup")}>Sign Up Now</strong></div>
        <div className="psa-note">Powered by Philippine Statistics Authority</div>
      </div>
    </div>
  );
}

// SIGNUP SCREEN (collects 6-digit PIN)
function SignUpScreen({goTo,showToast}) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [loading, setLoading] = useState(false);

  async function doSignUp() {
    if (!fullName.trim()) { showToast("Please enter your full name"); return; }
    if (!email.trim() || !email.includes("@")) { showToast("Please enter a valid email"); return; }
    const pinRegex = /^\d{6}$/;
    if (!pinRegex.test(pin)) { showToast("PIN must be exactly 6 numeric digits"); return; }
    if (pin !== confirmPin) { showToast("PINs do not match"); return; }

    setLoading(true);
    try {
      const result = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), pin);
      const q = query(collection(db, "trackingRecords"), where("registrantEmail", "==", email.trim().toLowerCase()));
      const snap = await getDocs(q);
      if (!snap.empty) {
        await updateDoc(doc(db, "trackingRecords", snap.docs[0].id), {
          userId: result.user.uid,
          registrantName: fullName.trim(),
        });
        showToast("✅ Account created! Your delivery record is linked.");
      } else {
        showToast("✅ Account created! No delivery record linked yet.");
      }
      // Auth state will automatically take user to home – no goTo needed
    } catch(e) {
      if (e.code === "auth/email-already-in-use") {
        showToast("This email is already registered. Please sign in.");
      } else if (e.code === "auth/invalid-email") {
        showToast("Invalid email address.");
      } else if (e.code === "auth/weak-password") {
        showToast("PIN must be at least 6 digits.");
      } else {
        showToast("Error: " + e.message);
      }
    }
    setLoading(false);
  }

  return(
    <div style={{display:"flex",flexDirection:"column",flex:1,overflow:"hidden"}}>
      <div className="grad-header" style={{padding:"56px 28px 28px"}}>
        <Logo/><div className="pill"/>
        <div style={{fontSize:24,fontWeight:800,color:"#fff",marginTop:12}}>Create Account</div>
        <div style={{fontSize:13,color:"rgba(255,255,255,.6)",marginTop:3}}>Use the email given to you by PSA</div>
      </div>
      <div className="body-white">
        <div style={{background:"var(--blue-light)",borderRadius:10,padding:"10px 12px",fontSize:12,color:"var(--blue)",lineHeight:1.5}}>
          📧 Use the <strong>same email</strong> the admin registered for your delivery record.
        </div>
        <div>
          <div className="lbl">Full Name</div>
          <input className="inp" type="text" placeholder="Juan dela Cruz" value={fullName} onChange={e=>setFullName(e.target.value)}/>
        </div>
        <div>
          <div className="lbl">Email Address</div>
          <input className="inp" type="email" placeholder="your PSA-registered email" value={email} onChange={e=>setEmail(e.target.value)}/>
        </div>
        <div>
          <div className="lbl">Create PIN (6 digits)</div>
          <input className="inp" type="password" inputMode="numeric" pattern="[0-9]*" value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,'').slice(0,6))} placeholder="6‑digit numeric PIN"/>
        </div>
        <div>
          <div className="lbl">Confirm PIN</div>
          <input className="inp" type="password" inputMode="numeric" pattern="[0-9]*" value={confirmPin} onChange={e=>setConfirmPin(e.target.value.replace(/\D/g,'').slice(0,6))} placeholder="Re-enter PIN"/>
        </div>
        <button className="btn-login" onClick={doSignUp} disabled={loading}>
          {loading ? "Creating Account..." : "Create Account"}
        </button>
        <div className="link-row">Already have an account? <strong onClick={()=>goTo("login")}>Sign In</strong></div>
        <div className="psa-note">Powered by Philippine Statistics Authority</div>
      </div>
    </div>
  );
}

// HOME SCREEN (unchanged from working version)
function HomeScreen({goTo,showToast,user,unreadCount}) {
  const {record,loading}=useTrackingRecord(user);
  return(
    <div style={{display:"flex",flexDirection:"column",flex:1,overflow:"hidden"}}>
      <div className="grad-header" style={{padding:"52px 22px 44px"}}>
        <div style={{fontSize:12,color:"rgba(255,255,255,.7)",position:"relative"}}>Good morning,</div>
        <div style={{fontSize:20,fontWeight:800,color:"#fff",marginTop:2,position:"relative",paddingRight:50}}>{user?.email}</div>
        <div className="u-avatar">{user?.email?.[0]?.toUpperCase()}</div>
      </div>
      <div className="body-bg" style={{marginTop:-18,borderRadius:"20px 20px 0 0"}}>
        <div className="u-scroll">
          {loading?<div className="loading">⏳ Loading...</div>:record?(
            <>
              <div className="u-card">
                <div className="u-card-lbl">Delivery Progress <a onClick={()=>goTo("tracking")}>Details →</a></div>
                <div className="stepper">
                  {STATUS_ORDER.map((s,i)=>{
                    const state=stepState(s,record.currentStatus);
                    const isLast=i===STATUS_ORDER.length-1;
                    const nextState=!isLast?stepState(STATUS_ORDER[i+1],record.currentStatus):null;
                    return(
                      <div key={s} className="step-wrap" style={{flex:isLast?"none":1}}>
                        <div className="step-col"><StepIcon state={state}/><div className="step-lbl">{STATUS_LABELS[s]}</div></div>
                        {!isLast&&<div className={`step-line ${nextState!=="pending"?"done":"pending"}`}/>}
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="u-card">
                <div className="u-card-lbl">{record.rescheduledDate?"Rescheduled":"Scheduled"} Delivery</div>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-end"}}>
                  <div><div style={{fontSize:10,color:"var(--muted)"}}>Arriving on</div><div style={{fontSize:18,fontWeight:800,color:"var(--dark)"}}>{formatDate(record.rescheduledDate||record.scheduledDeliveryDate)}</div></div>
                  <div style={{fontSize:12,color:"var(--blue)",fontWeight:600}}>🚚 {record.courierName||"—"}</div>
                </div>
              </div>
              <div className="info-grid">
                {[["📋","Tracking",record.trackingNumber,{fontFamily:"'JetBrains Mono',monospace",fontSize:9}],["📦","Status",STATUS_LABELS[record.currentStatus]||record.currentStatus,{color:record.currentStatus==="failed_delivery"?"var(--red)":"var(--blue)"}],["👤","Name",record.registrantName,{}],["📍","Address",record.deliveryAddress,{fontSize:10}]].map(([icon,lbl,val,style])=>(
                  <div className="info-cell" key={lbl}><div className="ic-icon">{icon}</div><div className="ic-lbl">{lbl}</div><div className="ic-val" style={style}>{val||"—"}</div></div>
                ))}
              </div>
              {record.currentStatus==="failed_delivery"&&(
                <div style={{background:"var(--red-light)",border:"1px solid #FEB2B2",borderRadius:12,padding:"12px 14px"}}>
                  <div style={{fontSize:13,fontWeight:700,color:"var(--red)"}}>⚠️ Delivery Failed</div>
                  <div style={{fontSize:12,color:"#742A2A",marginTop:4,lineHeight:1.5}}>{STATUS_MESSAGES.failed_delivery}</div>
                  <button className="u-btn-danger" style={{marginTop:10}} onClick={()=>goTo("delivery-alert")}>View Options →</button>
                </div>
              )}
            </>
          ):(
            <div className="u-card"><div className="empty"><div className="empty-icon">📭</div><div className="empty-title">No Delivery Record Found</div><div className="empty-sub">No record is linked to <strong>{user?.email}</strong>. Please make sure you used the email registered at the PSA office.</div></div></div>
          )}
        </div>
        <BottomNav active="home" goTo={goTo} unreadCount={unreadCount}/>
      </div>
    </div>
  );
}

// TRACKING SCREEN
function TrackingScreen({goTo,user}) {
  const {record,loading}=useTrackingRecord(user);
  const history=record?.statusHistory||[];
  return(
    <div style={{display:"flex",flexDirection:"column",flex:1,overflow:"hidden"}}>
      <div className="grad-header" style={{padding:"52px 22px 28px"}}>
        <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:14}}>
          <div onClick={()=>goTo("home")} style={{width:30,height:30,borderRadius:"50%",background:"rgba(255,255,255,.15)",display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",fontSize:18,cursor:"pointer"}}>‹</div>
          <span style={{fontSize:15,fontWeight:700,color:"#fff"}}>ID Tracking</span>
        </div>
        <div style={{fontSize:22,fontWeight:800,color:"#fff"}}>{record?(STATUS_LABELS[record.currentStatus]||record.currentStatus):"No Record"}</div>
        <div style={{fontSize:12,color:"rgba(255,255,255,.6)",marginTop:4,fontFamily:"'JetBrains Mono',monospace"}}>{record?.trackingNumber||"—"}</div>
      </div>
      <div className="body-bg" style={{marginTop:-10,borderRadius:"20px 20px 0 0"}}>
        <div className="u-scroll">
          {loading?<div className="loading">⏳ Loading...</div>:record?(
            <>
              <div className="u-card">
                <div className="u-card-lbl">Delivery Details</div>
                {[["Tracking No.",record.trackingNumber,"mono"],["Name",record.registrantName,"normal"],["Email",record.registrantEmail,"normal"],["Courier",record.courierName,"normal"],["Scheduled",formatDate(record.scheduledDeliveryDate),"normal"],["Rescheduled",formatDate(record.rescheduledDate),"normal"],["Address",record.deliveryAddress,"normal"],["Status",STATUS_LABELS[record.currentStatus]||record.currentStatus,record.currentStatus==="failed_delivery"?"red":"normal"]].map(([lbl,val,type])=>(
                  <div className="u-detail-row" key={lbl}><span className="dr-lbl">{lbl}</span><span className={`dr-val ${type==="normal"?"normal":type==="red"?"red":""}`}>{val||"—"}</span></div>
                ))}
              </div>
              {history.length>0&&(
                <div className="u-card">
                  <div className="u-card-lbl">Status History</div>
                  <div style={{display:"flex",flexDirection:"column"}}>
                    {[...history].reverse().map((h,i)=>{
                      const isLast=i===0;
                      return(
                        <div className="tl-item" key={i}>
                          <div className="tl-left">
                            <div className={`tl-dot ${isLast?"active":"done"}`}>
                              {isLast?<svg viewBox="0 0 24 24" fill="none" stroke="var(--blue)" strokeWidth="2.5"><circle cx="12" cy="12" r="4"/></svg>:<svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>}
                            </div>
                            {i<history.length-1&&<div className="tl-line done"/>}
                          </div>
                          <div className="tl-content">
                            <div className="tl-title">{STATUS_LABELS[h.status]||h.status}</div>
                            {h.location&&<div className="tl-desc">{h.location}</div>}
                            <div className="tl-time">{formatDateTime(h.timestamp)}</div>
                            <div className="tl-badge" style={isLast?{background:"var(--blue-light)",color:"var(--blue)"}:{background:"#F0FFF4",color:"var(--green)"}}>{isLast?"Current":"Complete"}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {record.currentStatus==="failed_delivery"&&<button className="u-btn-danger" onClick={()=>goTo("delivery-alert")}>⚠️ View Delivery Alert</button>}
            </>
          ):(
            <div className="u-card"><div className="empty"><div className="empty-icon">🚚</div><div className="empty-title">No Tracking Info</div><div className="empty-sub">Your ID has not been dispatched yet.</div></div></div>
          )}
        </div>
        <BottomNav active="tracking" goTo={goTo} unreadCount={0}/>
      </div>
    </div>
  );
}

// NOTIFICATIONS SCREEN
function NotificationsScreen({goTo,user}) {
  const notifications=useNotifications(user);
  const [chip,setChip]=useState("All");
  const unread=notifications.filter(n=>!n.isRead).length;
  async function markRead(id){try{await updateDoc(doc(db,"notifications",id),{isRead:true});}catch{}}
  async function markAll(){await Promise.all(notifications.filter(n=>!n.isRead).map(n=>updateDoc(doc(db,"notifications",n.id),{isRead:true})));}
  const filtered=chip==="Unread"?notifications.filter(n=>!n.isRead):notifications;
  function icon(msg){
    if(!msg)return"🔔";
    if(msg.includes("dispatched"))return"📦";
    if(msg.includes("Transit")||msg.includes("transit"))return"🚚";
    if(msg.includes("Out for"))return"🏠";
    if(msg.includes("delivered")||msg.includes("Welcome"))return"✅";
    if(msg.includes("failed")||msg.includes("reschedule"))return"⚠️";
    return"🔔";
  }
  return(
    <div style={{display:"flex",flexDirection:"column",flex:1,overflow:"hidden"}}>
      <div style={{background:"#fff",padding:"52px 22px 14px",borderBottom:"1px solid var(--border)",flexShrink:0}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{fontSize:22,fontWeight:800,color:"var(--dark)"}}>Notifications</div>
          {unread>0&&<div style={{fontSize:12,color:"var(--blue)",fontWeight:600,cursor:"pointer"}} onClick={markAll}>Mark all read</div>}
        </div>
        <div className="chips">{["All","Unread"].map(c=><div key={c} className={`chip ${chip===c?"active":""}`} onClick={()=>setChip(c)}>{c}</div>)}</div>
      </div>
      <div style={{flex:1,background:"#EEF1F8",padding:"12px 16px",display:"flex",flexDirection:"column",gap:6,overflowY:"auto"}}>
        {filtered.length===0?(
          <div className="empty" style={{marginTop:40}}><div className="empty-icon">🔔</div><div className="empty-title">No Notifications</div><div className="empty-sub">Delivery updates will appear here when the admin updates your status.</div></div>
        ):filtered.map(n=>(
          <div key={n.id} className={`notif-card ${!n.isRead?(n.message?.includes("failed")?"unread-amber":"unread-blue"):""}`} onClick={()=>markRead(n.id)}>
            {!n.isRead&&<div className="notif-dot"/>}
            <div style={{width:32,height:32,borderRadius:"50%",background:n.isRead?"#F1F5F9":"var(--blue-light)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:15,flexShrink:0}}>{icon(n.message)}</div>
            <div>
              <div style={{fontSize:12,fontWeight:n.isRead?500:700,color:"var(--dark)"}}>{STATUS_LABELS[n.relatedStatus]||"Delivery Update"}</div>
              <div style={{fontSize:11,color:"var(--muted)",marginTop:2,lineHeight:1.4}}>{n.message}</div>
              <div style={{fontSize:10,color:"#94a3b8",marginTop:3}}>{formatDateTime(n.timestamp)}</div>
            </div>
          </div>
        ))}
      </div>
      <BottomNav active="notifications" goTo={goTo} unreadCount={0}/>
    </div>
  );
}

// DELIVERY ALERT SCREEN
function DeliveryAlertScreen({goTo,showToast,user}) {
  const {record}=useTrackingRecord(user);
  return(
    <div style={{display:"flex",flexDirection:"column",flex:1,overflow:"hidden"}}>
      <div className="back-row"><div className="back-btn" onClick={()=>goTo("tracking")}>‹</div><div style={{fontSize:17,fontWeight:800,color:"var(--dark)"}}>Delivery Alert</div></div>
      <div style={{flex:1,background:"#fff",overflowY:"auto",padding:"16px 20px",display:"flex",flexDirection:"column",gap:12}}>
        <div className="fail-card">
          <div className="fail-x">✕</div>
          <div style={{fontSize:10,color:"rgba(255,255,255,.65)",textTransform:"uppercase",letterSpacing:".6px"}}>Delivery Status</div>
          <div style={{fontSize:20,fontWeight:800,color:"#fff",marginTop:2}}>Delivery Failed</div>
          <div style={{fontSize:12,color:"rgba(255,255,255,.75)",marginTop:6,lineHeight:1.5}}>{STATUS_MESSAGES.failed_delivery}</div>
        </div>
        <div>
          {[["Tracking No.",record?.trackingNumber,"mono"],["Name",record?.registrantName,"normal"],["Address",record?.deliveryAddress,"normal"],["Courier",record?.courierName,"normal"],["Scheduled",formatDate(record?.scheduledDeliveryDate),"normal"]].map(([lbl,val,type])=>(
            <div className="u-detail-row" key={lbl}><span className="dr-lbl">{lbl}</span><span className={`dr-val ${type==="normal"?"normal":""}`}>{val||"—"}</span></div>
          ))}
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:8}}>
          <button className="u-btn-red" onClick={()=>showToast("Rescheduling delivery...")}>📅 Reschedule Delivery</button>
          <button className="u-btn-secondary" onClick={()=>showToast("Locating nearest post office...")}>🏢 Pick Up at Post Office</button>
          <button className="u-btn-secondary" onClick={()=>showToast("Address update requested")}>📍 Update Delivery Address</button>
          <button className="u-btn-danger" onClick={()=>showToast("Connecting to PSA Support...")}>📞 Contact PSA Support</button>
        </div>
        <div style={{fontSize:11,color:"#94a3b8",textAlign:"center",lineHeight:1.5}}>Your package will be held at the post office for 7 days before returning to PSA.</div>
      </div>
    </div>
  );
}

// PROFILE SCREEN
function ProfileScreen({goTo,user}) {
  return(
    <div style={{display:"flex",flexDirection:"column",flex:1,overflow:"hidden"}}>
      <div className="grad-header" style={{padding:"52px 22px 36px"}}>
        <div style={{width:64,height:64,borderRadius:"50%",background:"var(--gold)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:26,fontWeight:800,color:"var(--navy)",marginBottom:12}}>{user?.email?.[0]?.toUpperCase()}</div>
        <div style={{fontSize:18,fontWeight:800,color:"#fff"}}>{user?.email}</div>
        <div style={{fontSize:12,color:"rgba(255,255,255,.6)",marginTop:3}}>PhilSys Registrant</div>
      </div>
      <div className="body-bg" style={{marginTop:-18,borderRadius:"20px 20px 0 0"}}>
        <div className="u-scroll">
          <div className="u-card">
            <div className="u-card-lbl">Account Info</div>
            {[["📧","Email",user?.email],["🆔","User ID",user?.uid]].map(([icon,lbl,val])=>(
              <div className="u-detail-row" key={lbl}><span className="dr-lbl">{icon} {lbl}</span><span className="dr-val normal" style={{fontSize:11}}>{val||"—"}</span></div>
            ))}
          </div>
          <div className="u-card">
            <div style={{display:"flex",flexDirection:"column",gap:8}}>
              <button className="u-btn-secondary">🔑 Change Password</button>
              <button className="u-btn-danger" onClick={()=>signOut(auth)}>🚪 Sign Out</button>
            </div>
          </div>
          <div style={{textAlign:"center",fontSize:11,color:"#CBD5E0"}}>Powered by Philippine Statistics Authority</div>
        </div>
        <BottomNav active="profile" goTo={goTo} unreadCount={0}/>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════
// ROOT APP
// ══════════════════════════════════════════════════════════
export default function App() {
  const [user,setUser]=useState(null);
  const [role,setRole]=useState(null);
  const [authLoading,setAuthLoading]=useState(true);
  const [screen,setScreen]=useState("login");
  const [toast,setToast]=useState("");
  const [toastVisible,setToastVisible]=useState(false);
  const toastTimer=useRef(null);
  const notifications=useNotifications(user&&role==="user"?user:null);
  const unreadCount=notifications.filter(n=>!n.isRead).length;

  useEffect(()=>{
    return onAuthStateChanged(auth,async u=>{
      if(u){
        setUser(u);
        try{
          const d=await getDoc(doc(db,"users",u.uid));
          if(d.exists()&&d.data().role==="admin"){setRole("admin");}
          else{setRole("user");setScreen("home");}
        }catch{setRole("user");setScreen("home");}
      }else{setUser(null);setRole(null);setScreen("login");}
      setAuthLoading(false);
    });
  },[]);

  function showToast(msg){
    setToast(msg);setToastVisible(true);
    clearTimeout(toastTimer.current);
    toastTimer.current=setTimeout(()=>setToastVisible(false),2500);
  }
  function goTo(s){setScreen(s);}
  const props={goTo,showToast,user,setUser,unreadCount};

  if(authLoading){
    return(
      <><style>{css}</style>
      <div className="outer"><div className="shell" style={{alignItems:"center",justifyContent:"center"}}>
        <div style={{fontSize:40,marginBottom:16}}>🇵🇭</div>
        <div style={{fontSize:14,color:"var(--muted)"}}>Loading PhilSys...</div>
      </div></div></>
    );
  }

  return(
    <><style>{css}</style>
    <div className="outer">
      <div className="app-label">PhilSys — Philippine Identification System</div>
      {user&&role==="admin"?(
        <AdminPanel user={user} showToast={showToast}/>
      ):(
        <div className="shell">
          {screen==="login"         &&<LoginScreen {...props}/>}
          {screen==="signup"        &&<SignUpScreen {...props}/>}
          {screen==="home"          &&<HomeScreen {...props}/>}
          {screen==="tracking"      &&<TrackingScreen {...props}/>}
          {screen==="notifications" &&<NotificationsScreen {...props}/>}
          {screen==="delivery-alert"&&<DeliveryAlertScreen {...props}/>}
          {screen==="profile"       &&<ProfileScreen {...props}/>}
        </div>
      )}
    </div>
    <div className={`toast ${toastVisible?"show":""}`}>{toast}</div>
    </>
  );
}