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
  return <aside className="fixed inset-y-0 left-0 flex min-h-screen w-60.5 shrink-0 flex-col border-r border-[#202c3e] bg-[#101a2a] px-4.25 pt-6.75 pb-5 max-[1050px]:w-51.25 max-[760px]:hidden group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:bg-white">
    <div className="flex items-center gap-2.75 px-2 pb-9.25">
      <div className="grid size-9.25 place-items-center rounded-[11px]"><img className="size-7.25 object-contain" src={brandLogo} alt="" /></div>
      <div><strong className="block text-[15px] tracking-[-0.3px] group-data-[theme=light]:text-[#1f2937]">BrowseLedger</strong><small className="mt-0.75 block text-[13px] text-[#8190a8] group-data-[theme=light]:text-[#6b7280]">Browser insights</small></div>
    </div>
    <div className="px-2.75 pb-3 text-[11px] font-extrabold tracking-[1.3px] text-[#74849e] group-data-[theme=light]:text-[#6b7280]">WORKSPACE</div>
    {pages.map(([page, label, Icon]) =>
      <button key={page} className={`my-0.5 flex h-10.5 w-full cursor-pointer items-center gap-3 rounded-lg border-0 px-2.75 text-left text-sm ${activePage === page ? "bg-[#1c2b43] font-[650] text-[#e7edff] group-data-[theme=light]:bg-[#eaf0fb] group-data-[theme=light]:text-[#23417a]" : "bg-transparent text-[#9ba9bd] hover:bg-[#17263a] hover:text-[#dbe5f7] group-data-[theme=light]:text-[#4b5563] group-data-[theme=light]:hover:bg-[#f3f4f6] group-data-[theme=light]:hover:text-[#111827]"}`} onClick={() => onPageChange(page)}>
        <Icon size={17} /> {label}
      </button>
    )}
    <div className="mt-auto">
      <div className="rounded-[10px] border border-[#26364b] bg-[#142237] p-3.5 text-[#8da4c7] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:bg-[#f9fafb] group-data-[theme=light]:text-[#64748b]">
        <ShieldCheck size={19} />
        <strong className="mt-2 mb-1 block text-[13px] text-[#dce7fa] group-data-[theme=light]:text-[#1f2937]">Your data stays here</strong>
        <p className="m-0 text-xs leading-[1.55] text-[#8c9db6] group-data-[theme=light]:text-[#6b7280]">Activity records are stored locally in this browser.</p>
      </div>
      <div className="px-2 pt-4.25 text-xs text-[#60718b] group-data-[theme=light]:text-[#6b7280]">BrowseLedger v0.1.0</div>
    </div>
  </aside>;
}
