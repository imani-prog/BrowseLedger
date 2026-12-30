import React, { useEffect, useState } from "react";
import {
  CalendarDays, ExternalLink, Menu, Moon, Pause, Play, RefreshCw, Sun,
  ShieldCheck, Trash2
} from "lucide-react";
import Sidebar from "./components/Sidebar.jsx";
import { pageTitle, rangeLabel } from "./dashboardUtils.js";

export default function Dashboard({
  activePage,
  clearData,
  customEnd,
  customStart,
  loading = false,
  message,
  messageType,
  onPageChange,
  pageContent,
  period,
  range,
  refresh,
  setCustomEnd,
  setCustomStart,
  setMessage,
  setPeriod,
  settings,
  today,
  toggleTheme,
  toggleTracking
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);

  useEffect(() => {
    if (!loading) setHasLoadedOnce(true);
  }, [loading]);

  useEffect(() => {
    if (!mobileNavOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setMobileNavOpen(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mobileNavOpen]);

  return <div data-theme={settings.theme} className={`group flex h-screen min-h-0 min-w-[320px] overflow-hidden font-[Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,'Segoe_UI',sans-serif] [font-synthesis:none] [text-rendering:optimizeLegibility] ${settings.theme === "dark" ? "bg-slate-900 text-white" : "bg-gray-50 text-gray-800"}`}>
    <Sidebar activePage={activePage} onPageChange={onPageChange} mobileOpen={mobileNavOpen} onClose={() => setMobileNavOpen(false)} />
    {mobileNavOpen && <button type="button" aria-label="Dismiss navigation" className="fixed inset-0 z-40 hidden cursor-default bg-slate-950/60 max-[760px]:block" onClick={() => setMobileNavOpen(false)} />}
    <main aria-busy={loading} className="ml-60.5 flex h-screen min-h-0 w-[calc(100%-242px)] max-w-[1600px] flex-col overflow-hidden px-10.75 pt-9 max-[1050px]:ml-51.25 max-[1050px]:w-[calc(100%-205px)] max-[1050px]:px-6 max-[1050px]:pt-7 max-[760px]:ml-0 max-[760px]:w-full max-[760px]:px-3.75 max-[760px]:pt-5.75">
      <header className="mb-6.75 flex shrink-0 items-center justify-between gap-3 max-[760px]:flex-col max-[760px]:items-start max-[760px]:gap-3.75">
        <div className="flex items-center gap-2.5">
          <button type="button" className="hidden size-9.5 shrink-0 cursor-pointer items-center justify-center rounded-[7px] border border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 max-[760px]:inline-flex group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation" aria-expanded={mobileNavOpen} aria-controls="primary-navigation"><Menu size={18} /></button>
          <h1 className="m-0 text-[27px] font-[720] tracking-[-1px]">{pageTitle(activePage)}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.25 max-[760px]:w-full">
          <button className={`inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-transparent px-3 py-2.25 text-[13px] font-[650] ${settings.trackingEnabled ? "border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" : "bg-indigo-500 text-white shadow-md shadow-indigo-500/20 hover:bg-indigo-400"}`} onClick={toggleTracking}>
            {settings.trackingEnabled ? <Pause size={16} /> : <Play size={16} />}
            {settings.trackingEnabled ? "Pause tracking" : "Resume tracking"}
          </button>
          <button className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-slate-700 bg-slate-800 px-3 py-2.25 text-[13px] font-[650] text-slate-300 hover:bg-slate-700 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" onClick={toggleTheme} aria-label={`Switch to ${settings.theme === "dark" ? "light" : "dark"} mode`}>
            {settings.theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            {settings.theme === "dark" ? "Light mode" : "Dark mode"}
          </button>
          <button className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-slate-700 bg-slate-800 px-3 py-2.25 text-[13px] font-[650] text-slate-300 hover:bg-slate-700 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" onClick={refresh}><RefreshCw size={16} /> Refresh</button>
        </div>
      </header>

      {message && <div className={`mb-4.5 -mt-2.5 flex shrink-0 items-start justify-between gap-3 rounded-[7px] border px-3.25 py-2.5 text-xs leading-normal ${messageType === "error" ? "border-rose-900 bg-rose-950 text-rose-200 group-data-[theme=light]:border-red-200 group-data-[theme=light]:bg-red-50 group-data-[theme=light]:text-red-800" : "border-teal-800 bg-slate-800 text-emerald-200 group-data-[theme=light]:border-emerald-200 group-data-[theme=light]:bg-emerald-50 group-data-[theme=light]:text-emerald-800"}`} role={messageType === "error" ? "alert" : "status"} aria-live={messageType === "error" ? "assertive" : "polite"} aria-atomic="true"><span>{message}</span><button type="button" className="cursor-pointer border-0 bg-transparent p-0 text-[17px] leading-none text-inherit" onClick={() => setMessage("")} aria-label="Dismiss message">×</button></div>}

      <section className="mb-4.75 flex shrink-0 flex-wrap items-center gap-3.75">
        <div className="flex flex-wrap gap-1">
          {["today", "yesterday", "7d", "14d", "30d", "90d", "this-week", "last-week", "this-month", "last-month", "custom"].map((item) =>
            <button key={item} className={`cursor-pointer rounded-t-sm border-0 bg-transparent px-2.75 py-1.75 text-[13px] ${period === item ? "border-x border-b-2 border-slate-600 border-b-indigo-400 font-bold text-indigo-50 group-data-[theme=light]:border-x-slate-300 group-data-[theme=light]:text-blue-900" : "rounded-[5px] text-slate-400 group-data-[theme=light]:text-gray-600"}`} onClick={() => setPeriod(item)}>
              {rangeLabel(item)}
            </button>
          )}
        </div>
        {period === "custom" && <div className="flex gap-2.25">
          <label className="flex items-center gap-1.25 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">From <input className="rounded-[5px] border border-slate-700 bg-slate-900 p-1.25 text-xs text-slate-200 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-800" type="date" value={customStart} max={customEnd} onChange={(event) => setCustomStart(event.target.value)} /></label>
          <label className="flex items-center gap-1.25 text-xs text-slate-400 group-data-[theme=light]:text-gray-600">To <input className="rounded-[5px] border border-slate-700 bg-slate-900 p-1.25 text-xs text-slate-200 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-800" type="date" value={customEnd} min={customStart} max={today} onChange={(event) => setCustomEnd(event.target.value)} /></label>
        </div>}
        <div className="ml-auto flex items-center gap-1.75 text-xs text-slate-400 group-data-[theme=light]:text-gray-600 max-[760px]:ml-0"><CalendarDays size={15} /> {new Date(range.start).toLocaleDateString()} – {new Date(range.end - 1).toLocaleDateString()}</div>
      </section>

      <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto pb-6">
        {loading && !hasLoadedOnce && <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">Loading dashboard data…</span>}
        {pageContent}

        <section className="flex items-start gap-3 rounded-[9px] border border-slate-700 bg-slate-900 p-3.5 text-slate-400 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-slate-50 group-data-[theme=light]:text-gray-600 max-[760px]:flex-wrap">
          <ShieldCheck size={18} /><div className="flex-1"><strong className="text-[13px] text-slate-200 group-data-[theme=light]:text-gray-800">Privacy and measurement notes</strong><p className="mt-1.25 mb-0 text-[13px] leading-[1.6] text-slate-400 group-data-[theme=light]:text-gray-600">BrowseLedger stores data on this device and never sends it anywhere. It requests site access only so it can read the page URL and response size of each request it counts, and it does not read your browser history — history could supply visit timestamps, but it cannot reconstruct time spent. Time is estimated from the active tab while the browser is focused; tracking pauses after 60 seconds without user input or when the screen is locked. It cannot know whether you are looking at the page. Per-site memory and confirmed ad impressions are not available through standard Chrome extension APIs.</p></div>
          <button className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-rose-900 bg-rose-950 px-3 py-2.25 text-xs font-[650] text-red-300 group-data-[theme=light]:border-red-200 group-data-[theme=light]:bg-red-50 group-data-[theme=light]:text-red-700" onClick={clearData}><Trash2 size={15} /> Clear local data</button>
        </section>
        <footer className="pt-5 text-center text-[11px] text-slate-400 group-data-[theme=light]:text-gray-600">BrowseLedger · Local-first browser analytics · <a className="inline-flex items-center gap-0.75 text-slate-400 no-underline group-data-[theme=light]:text-blue-800" href="https://developer.chrome.com/docs/extensions/" target="_blank" rel="noreferrer">Chrome extension APIs <ExternalLink size={11} /></a></footer>
      </div>
    </main>
  </div>;
}
