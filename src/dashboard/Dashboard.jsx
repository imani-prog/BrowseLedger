import React from "react";
import {
  CalendarDays, ExternalLink, Moon, Pause, Play, RefreshCw, Sun,
  ShieldCheck, Trash2
} from "lucide-react";
import Sidebar from "./components/Sidebar.jsx";
import { pageTitle, rangeLabel } from "./dashboardUtils.js";

export default function Dashboard({
  activePage,
  clearData,
  customEnd,
  customStart,
  message,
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
  return <div data-theme={settings.theme} className={`group flex min-h-screen min-w-[320px] [font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,'Segoe_UI',sans-serif] [font-synthesis:none] [text-rendering:optimizeLegibility] ${settings.theme === "dark" ? "bg-[#0c1422] text-[#edf2fb]" : "bg-[#f8fafc] text-[#1f2937]"}`}>
    <Sidebar activePage={activePage} onPageChange={onPageChange} />
    <main className="ml-[242px] w-[calc(100%_-_242px)] max-w-[1600px] px-[43px] pt-[36px] pb-6 max-[1050px]:ml-[205px] max-[1050px]:w-[calc(100%_-_205px)] max-[1050px]:px-6 max-[1050px]:pt-7 max-[760px]:ml-0 max-[760px]:w-full max-[760px]:px-[15px] max-[760px]:pt-[23px]">
      <header className="mb-[27px] flex items-center justify-between max-[760px]:flex-col max-[760px]:items-start max-[760px]:gap-[15px]">
        <div><h1 className="m-0 text-[27px] font-[720] tracking-[-1px]">{pageTitle(activePage)}</h1></div>
        <div className="flex gap-[9px]">
          <button className={`inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-transparent px-3 py-[9px] text-[13px] font-[650] ${settings.trackingEnabled ? "border-[#2a3a51] bg-[#172438] text-[#c4d0e2] hover:bg-[#20314a] group-data-[theme=light]:border-[#d1d5db] group-data-[theme=light]:bg-white group-data-[theme=light]:text-[#374151] group-data-[theme=light]:hover:bg-[#f3f4f6]" : "bg-[#5878ec] text-white shadow-[0_4px_14px_#5878ec30] hover:bg-[#6b88f2]"}`} onClick={toggleTracking}>
            {settings.trackingEnabled ? <Pause size={16} /> : <Play size={16} />}
            {settings.trackingEnabled ? "Pause tracking" : "Resume tracking"}
          </button>
          <button className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-[#2a3a51] bg-[#172438] px-3 py-[9px] text-[13px] font-[650] text-[#c4d0e2] hover:bg-[#20314a] group-data-[theme=light]:border-[#d1d5db] group-data-[theme=light]:bg-white group-data-[theme=light]:text-[#374151] group-data-[theme=light]:hover:bg-[#f3f4f6]" onClick={toggleTheme} aria-label={`Switch to ${settings.theme === "dark" ? "light" : "dark"} mode`}>
            {settings.theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            {settings.theme === "dark" ? "Light mode" : "Dark mode"}
          </button>
          <button className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-[#2a3a51] bg-[#172438] px-3 py-[9px] text-[13px] font-[650] text-[#c4d0e2] hover:bg-[#20314a] group-data-[theme=light]:border-[#d1d5db] group-data-[theme=light]:bg-white group-data-[theme=light]:text-[#374151] group-data-[theme=light]:hover:bg-[#f3f4f6]" onClick={refresh}><RefreshCw size={16} /> Refresh</button>
        </div>
      </header>

      {message && <div className="mb-[18px] -mt-[10px] flex justify-between rounded-[7px] border border-[#2b5360] bg-[#182d3a] px-[13px] py-[10px] text-xs text-[#b9e8df] group-data-[theme=light]:border-[#b9e4d4] group-data-[theme=light]:bg-[#effaf6] group-data-[theme=light]:text-[#176b52]" role="status">{message}<button className="cursor-pointer border-0 bg-transparent text-[17px] text-inherit" onClick={() => setMessage("")}>×</button></div>}

      <section className="mb-[19px] flex flex-wrap items-center gap-[15px]">
        <div className="flex flex-wrap gap-1">
          {["today", "yesterday", "7d", "14d", "30d", "90d", "this-week", "last-week", "this-month", "last-month", "custom"].map((item) =>
            <button key={item} className={`cursor-pointer rounded-t-[4px] border-0 bg-transparent px-[11px] py-[7px] text-[13px] ${period === item ? "border-x border-b-2 border-[#46556b] border-b-[#7895ff] font-bold text-[#edf2ff] group-data-[theme=light]:border-x-[#cbd5e1] group-data-[theme=light]:text-[#1e3a70]" : "rounded-[5px] text-[#8292aa] group-data-[theme=light]:text-[#6b7280]"}`} onClick={() => setPeriod(item)}>
              {rangeLabel(item)}
            </button>
          )}
        </div>
        {period === "custom" && <div className="flex gap-[9px]">
          <label className="flex items-center gap-[5px] text-xs text-[#8292aa] group-data-[theme=light]:text-[#6b7280]">From <input className="rounded-[5px] border border-[#2a3a51] bg-[#142136] p-[5px] text-xs text-[#dce6f5] group-data-[theme=light]:border-[#d1d5db] group-data-[theme=light]:bg-white group-data-[theme=light]:text-[#1f2937]" type="date" value={customStart} max={customEnd} onChange={(event) => setCustomStart(event.target.value)} /></label>
          <label className="flex items-center gap-[5px] text-xs text-[#8292aa] group-data-[theme=light]:text-[#6b7280]">To <input className="rounded-[5px] border border-[#2a3a51] bg-[#142136] p-[5px] text-xs text-[#dce6f5] group-data-[theme=light]:border-[#d1d5db] group-data-[theme=light]:bg-white group-data-[theme=light]:text-[#1f2937]" type="date" value={customEnd} min={customStart} max={today} onChange={(event) => setCustomEnd(event.target.value)} /></label>
        </div>}
        <div className="ml-auto flex items-center gap-[7px] text-xs text-[#8292aa] group-data-[theme=light]:text-[#6b7280] max-[760px]:ml-0"><CalendarDays size={15} /> {new Date(range.start).toLocaleDateString()} – {new Date(range.end - 1).toLocaleDateString()}</div>
      </section>

      {pageContent}

      <section className="flex items-start gap-3 rounded-[9px] border border-[#30435b] bg-[#142338] p-[14px] text-[#89a5cb] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:bg-[#f8fafc] group-data-[theme=light]:text-[#52627a] max-[760px]:flex-wrap">
        <ShieldCheck size={18} /><div className="flex-1"><strong className="text-[13px] text-[#d4e1f4] group-data-[theme=light]:text-[#1f2937]">Privacy and measurement notes</strong><p className="mt-[5px] mb-0 text-[13px] leading-[1.6] text-[#8a9bb3] group-data-[theme=light]:text-[#596579]">BrowseLedger stores data on this device. Time is estimated from the active tab while the browser window is focused; it cannot know whether you are looking at the page. Historical browser history can provide visit timestamps, but cannot reconstruct past time spent. Per-site memory and confirmed ad impressions are not available through standard Chrome extension APIs.</p></div>
        <button className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-[#573640] bg-[#2a1b29] px-3 py-[9px] text-xs font-[650] text-[#ff9b9b] group-data-[theme=light]:border-[#f0c7c3] group-data-[theme=light]:bg-[#fff7f6] group-data-[theme=light]:text-[#b42318]" onClick={clearData}><Trash2 size={15} /> Clear local data</button>
      </section>
      <footer className="pt-5 text-center text-[11px] text-[#63748d] group-data-[theme=light]:text-[#6b7280]">BrowseLedger · Local-first browser analytics · <a className="inline-flex items-center gap-[3px] text-[#8199c5] no-underline group-data-[theme=light]:text-[#36558f]" href="https://developer.chrome.com/docs/extensions/" target="_blank" rel="noreferrer">Chrome extension APIs <ExternalLink size={11} /></a></footer>
    </main>
  </div>;
}
