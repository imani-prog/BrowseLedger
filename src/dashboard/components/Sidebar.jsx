import React from "react";
import {
  Activity, BarChart3, Cpu, Globe2, Lightbulb,
  Settings, ShieldAlert, ShieldCheck, Wifi, X
} from "lucide-react";
import brandLogo from "../../Assets/browseledger-logo.png";

const pages = [
  ["overview", "Overview", Activity],
  ["websites", "Sites & activity", Globe2],
  ["time", "Time analytics", BarChart3],
  ["network", "Network usage", Wifi],
  ["ads", "Ads & trackers", ShieldAlert],
  ["resources", "Browser resources", Cpu],
  ["insights", "Insights", Lightbulb],
  ["settings", "Settings", Settings]
];

export default function Sidebar({ activePage, onPageChange, mobileOpen = false, onClose }) {
  return <aside id="primary-navigation" className={`fixed inset-y-0 left-0 z-50 flex min-h-screen w-60.5 shrink-0 flex-col border-r border-slate-800 bg-slate-900 px-4.25 pt-6.75 pb-5 max-[1050px]:w-51.25 max-[760px]:w-72 max-[760px]:max-w-[calc(100vw-2rem)] max-[760px]:shadow-2xl max-[760px]:transition-transform max-[760px]:duration-200 ${mobileOpen ? "max-[760px]:visible max-[760px]:translate-x-0" : "max-[760px]:invisible max-[760px]:-translate-x-full"} group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white`}>
    <div className="flex items-center gap-2.75 px-2 pb-9.25">
      <div className="grid size-9.25 place-items-center rounded-[11px]"><img className="size-7.25 object-contain" src={brandLogo} alt="" /></div>
      <div><strong className="block text-[15px] tracking-[-0.3px] group-data-[theme=light]:text-gray-800">BrowseLedger</strong><small className="mt-0.75 block text-[13px] text-slate-400 group-data-[theme=light]:text-gray-600">Browser insights</small></div>
      <button type="button" className="ml-auto hidden size-9.5 shrink-0 cursor-pointer items-center justify-center rounded-[7px] border border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 max-[760px]:inline-flex group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" onClick={onClose} aria-label="Close navigation"><X size={18} /></button>
    </div>
    <div className="px-2.75 pb-3 text-[11px] font-extrabold tracking-[1.3px] text-slate-400 group-data-[theme=light]:text-gray-600">WORKSPACE</div>
    {pages.map(([page, label, Icon]) =>
      <button key={page} type="button" aria-current={activePage === page ? "page" : undefined} className={`my-0.5 flex h-10.5 w-full cursor-pointer items-center gap-3 rounded-lg border-0 px-2.75 text-left text-sm ${activePage === page ? "bg-slate-800 font-[650] text-indigo-100 group-data-[theme=light]:bg-indigo-50 group-data-[theme=light]:text-blue-900" : "bg-transparent text-slate-400 hover:bg-slate-800 hover:text-slate-200 group-data-[theme=light]:text-gray-600 group-data-[theme=light]:hover:bg-gray-100 group-data-[theme=light]:hover:text-gray-900"}`} onClick={() => { onPageChange(page); onClose?.(); }}>
        <Icon size={17} /> {label}
      </button>
    )}
    <div className="mt-auto">
      <div className="rounded-[10px] border border-slate-700 bg-slate-900 p-3.5 text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-gray-50 group-data-[theme=light]:text-gray-600">
        <ShieldCheck size={19} />
        <strong className="mt-2 mb-1 block text-[13px] text-slate-200 group-data-[theme=light]:text-gray-800">Your data stays here</strong>
        <p className="m-0 text-xs leading-[1.55] text-slate-400 group-data-[theme=light]:text-gray-600">BrowseLedger needs site access only to read page URLs and response sizes on this device. It never reads your browser history and never sends data anywhere.</p>
      </div>
      <div className="px-2 pt-4.25 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">BrowseLedger v0.1.0</div>
    </div>
  </aside>
}
