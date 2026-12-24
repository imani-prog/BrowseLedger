import React from "react";
import { Trash2 } from "lucide-react";
import { saveSettings } from "../../lib/db.js";

export default function Settings({ settings, setSettings, toggleTracking, clearData }) {
  return <section className="mb-[15px] rounded-[10px] border border-[#243249] bg-[#121e30] px-[17px] pt-[17px] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:bg-white">
    <div className="flex items-start justify-between gap-[10px]"><div><h2 className="m-0 text-base font-bold">Tracking and privacy</h2><p className="mt-[5px] mb-0 text-[13px] text-[#7f90a9] group-data-[theme=light]:text-[#6b7280]">Local-only data controls</p></div></div>
    <div className="mt-[10px]">
      <div className="flex items-center justify-between gap-5 border-b border-[#202d40] py-[15px] group-data-[theme=light]:border-[#e5e7eb] max-[760px]:items-start">
        <span className="flex flex-col gap-[5px]"><strong className="text-[13px] text-[#dce5f2] group-data-[theme=light]:text-[#1f2937]">Tracking</strong><small className="text-xs text-[#8393a9] group-data-[theme=light]:text-[#6b7280]">Record active-tab time and supported network requests</small></span>
        <button className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-[#2a3a51] bg-[#172438] px-3 py-[9px] text-[13px] font-[650] text-[#c4d0e2] hover:bg-[#20314a] group-data-[theme=light]:border-[#d1d5db] group-data-[theme=light]:bg-white group-data-[theme=light]:text-[#374151] group-data-[theme=light]:hover:bg-[#f3f4f6]" onClick={toggleTracking}>{settings.trackingEnabled ? "Pause" : "Resume"}</button>
      </div>
      <label className="flex items-center justify-between gap-5 border-b border-[#202d40] py-[15px] group-data-[theme=light]:border-[#e5e7eb] max-[760px]:items-start">
        <span className="flex flex-col gap-[5px]"><strong className="text-[13px] text-[#dce5f2] group-data-[theme=light]:text-[#1f2937]">Data retention</strong><small className="text-xs text-[#8393a9] group-data-[theme=light]:text-[#6b7280]">New records automatically expire after this period</small></span>
        <select className="rounded-[5px] border border-[#2b3a50] bg-[#172438] px-[9px] py-[7px] text-xs text-[#d2dced] group-data-[theme=light]:border-[#d1d5db] group-data-[theme=light]:bg-white group-data-[theme=light]:text-[#1f2937]" value={settings.retentionDays || 365} onChange={async (event) => { const next = { ...settings, retentionDays: Number(event.target.value) }; await saveSettings(next); setSettings(next); }}><option value={7}>7 days</option><option value={30}>30 days</option><option value={90}>90 days</option><option value={180}>180 days</option><option value={365}>365 days</option><option value={0}>Keep indefinitely</option></select>
      </label>
      <div className="flex items-center justify-between gap-5 border-b border-[#202d40] py-[15px] last:border-b-0 group-data-[theme=light]:border-[#e5e7eb] max-[760px]:items-start">
        <span className="flex flex-col gap-[5px]"><strong className="text-[13px] text-[#dce5f2] group-data-[theme=light]:text-[#1f2937]">Clear local data</strong><small className="text-xs text-[#8393a9] group-data-[theme=light]:text-[#6b7280]">Delete every activity and network record</small></span>
        <button className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-[#573640] bg-[#2a1b29] px-3 py-[9px] text-[13px] font-[650] text-[#ff9b9b] group-data-[theme=light]:border-[#f0c7c3] group-data-[theme=light]:bg-[#fff7f6] group-data-[theme=light]:text-[#b42318]" onClick={clearData}><Trash2 size={15}/> Clear data</button>
      </div>
    </div>
  </section>;
}
