import React from "react";
import {
  Activity, BarChart3, Cpu, Globe2, Lightbulb, FileText,
  MousePointerClick, Settings, ShieldAlert, ShieldCheck, Wifi
} from "lucide-react";
import brandLogo from "../../Assets/browseledger-logo.png";

const pages = [
  ["overview", "Overview", Activity],
  ["websites", "Websites", Globe2],
  ["activity", "Browsing activity", MousePointerClick],
  ["time", "Time analytics", BarChart3],
  ["network", "Network usage", Wifi],
  ["ads", "Ads & trackers", ShieldAlert],
  ["resources", "Browser resources", Cpu],
  ["insights", "Insights", Lightbulb],
  ["reports", "Reports", FileText],
  ["settings", "Settings", Settings]
];

export default function Sidebar({ activePage, onPageChange }) {
  return <aside className="sidebar">
    <div className="brand"><div className="brand-mark"><img className="brand-logo" src={brandLogo} alt="" /></div><div><strong>BrowseLedger</strong><small>Browser insights</small></div></div>
    <div className="side-label">WORKSPACE</div>
    {pages.map(([page, label, Icon]) =>
      <button key={page} className={`nav-item ${activePage === page ? "active" : ""}`} onClick={() => onPageChange(page)}>
        <Icon size={17} /> {label}
      </button>
    )}
    <div className="sidebar-bottom">
      <div className="privacy-card"><ShieldCheck size={19} /><strong>Your data stays here</strong><p>Activity records are stored locally in this browser.</p></div>
      <div className="version">BrowseLedger v0.1.0</div>
    </div>
  </aside>;
}
