import React from "react";
import { Trash2 } from "lucide-react";
import { saveSettings } from "../../lib/db.js";

export default function Settings({ settings, setSettings, toggleTracking, toggleAdBlocking, clearData }) {
  return <section className="mb-3.75 rounded-[10px] border border-slate-700 bg-slate-900 px-4.25 pt-4.25 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
    <div className="flex items-start justify-between gap-2.5"><div><h2 className="m-0 text-base font-bold">Tracking and privacy</h2><p className="mt-1.25 mb-0 text-[13px] text-slate-500 group-data-[theme=light]:text-gray-500">Local-only data controls</p></div></div>
    <div className="mt-2.5">
      <div className="flex items-center justify-between gap-5 border-b border-slate-800 py-3.75 group-data-[theme=light]:border-gray-200 max-[760px]:items-start">
        <span className="flex flex-col gap-1.25"><strong className="text-[13px] text-slate-200 group-data-[theme=light]:text-gray-800">Tracking</strong><small className="text-xs text-slate-400 group-data-[theme=light]:text-gray-500">Record active-tab time and supported network requests</small></span>
        <button className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-slate-700 bg-slate-800 px-3 py-2.25 text-[13px] font-[650] text-slate-300 hover:bg-slate-700 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" onClick={toggleTracking}>{settings.trackingEnabled ? "Pause" : "Resume"}</button>
      </div>
      <div className="flex items-center justify-between gap-5 border-b border-slate-800 py-3.75 group-data-[theme=light]:border-gray-200 max-[760px]:items-start">
        <span className="flex flex-col gap-1.25"><strong className="text-[13px] text-slate-200 group-data-[theme=light]:text-gray-800">Ad and tracker blocking</strong><small className="text-xs text-slate-400 group-data-[theme=light]:text-gray-500">Off by default. Enable to apply EasyList and EasyPrivacy rules; requires available browser rule capacity and is separate from browser Shields.</small></span>
        <button className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-slate-700 bg-slate-800 px-3 py-2.25 text-[13px] font-[650] text-slate-300 hover:bg-slate-700 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" onClick={toggleAdBlocking}>{settings.adBlockingEnabled ? "Pause" : "Enable"}</button>
      </div>
      <label className="flex items-center justify-between gap-5 border-b border-slate-800 py-3.75 group-data-[theme=light]:border-gray-200 max-[760px]:items-start">
        <span className="flex flex-col gap-1.25"><strong className="text-[13px] text-slate-200 group-data-[theme=light]:text-gray-800">Data retention</strong><small className="text-xs text-slate-400 group-data-[theme=light]:text-gray-500">New records automatically expire after this period</small></span>
        <select className="rounded-[5px] border border-slate-700 bg-slate-800 px-2.25 py-1.75 text-xs text-slate-300 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-800" value={settings.retentionDays || 365} onChange={async (event) => { const next = { ...settings, retentionDays: Number(event.target.value) }; await saveSettings(next); setSettings(next); }}><option value={7}>7 days</option><option value={30}>30 days</option><option value={90}>90 days</option><option value={180}>180 days</option><option value={365}>365 days</option><option value={0}>Keep indefinitely</option></select>
      </label>
      <div className="flex items-center justify-between gap-5 border-b border-slate-800 py-3.75 last:border-b-0 group-data-[theme=light]:border-gray-200 max-[760px]:items-start">
        <span className="flex flex-col gap-1.25"><strong className="text-[13px] text-slate-200 group-data-[theme=light]:text-gray-800">Clear local data</strong><small className="text-xs text-slate-400 group-data-[theme=light]:text-gray-500">Delete every activity and network record</small></span>
        <button className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-rose-900 bg-rose-950 px-3 py-2.25 text-[13px] font-[650] text-red-300 group-data-[theme=light]:border-red-200 group-data-[theme=light]:bg-red-50 group-data-[theme=light]:text-red-700" onClick={clearData}><Trash2 size={15}/> Clear data</button>
      </div>
    </div>
  </section>;
}
