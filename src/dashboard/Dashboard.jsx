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
  return <div className="app-shell">
    <Sidebar activePage={activePage} onPageChange={onPageChange} />
    <main className="main-content">
      <header className="topbar">
        <div><h1>{pageTitle(activePage)}</h1></div>
        <div className="top-actions">
          <button className={`button ${settings.trackingEnabled ? "button-muted" : "button-primary"}`} onClick={toggleTracking}>
            {settings.trackingEnabled ? <Pause size={16} /> : <Play size={16} />}
            {settings.trackingEnabled ? "Pause tracking" : "Resume tracking"}
          </button>
          <button className="button button-muted theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${settings.theme === "dark" ? "light" : "dark"} mode`}>
            {settings.theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            {settings.theme === "dark" ? "Light mode" : "Dark mode"}
          </button>
          <button className="button button-muted" onClick={refresh}><RefreshCw size={16} /> Refresh</button>
        </div>
      </header>

      {message && <div className="notice" role="status">{message}<button onClick={() => setMessage("")}>×</button></div>}

      <section className="filter-bar">
        <div className="period-tabs">
          {["today", "yesterday", "7d", "14d", "30d", "90d", "this-week", "last-week", "this-month", "last-month", "custom"].map((item) =>
            <button key={item} className={period === item ? "period active-period" : "period"} onClick={() => setPeriod(item)}>
              {rangeLabel(item)}
            </button>
          )}
        </div>
        {period === "custom" && <div className="custom-dates">
          <label>From <input type="date" value={customStart} max={customEnd} onChange={(event) => setCustomStart(event.target.value)} /></label>
          <label>To <input type="date" value={customEnd} min={customStart} max={today} onChange={(event) => setCustomEnd(event.target.value)} /></label>
        </div>}
        <div className="range-caption"><CalendarDays size={15} /> {new Date(range.start).toLocaleDateString()} – {new Date(range.end - 1).toLocaleDateString()}</div>
      </section>

      {pageContent}

      <section className="limitations">
        <ShieldCheck size={18} /><div><strong>Privacy and measurement notes</strong><p>BrowseLedger stores data on this device. Time is estimated from the active tab while the browser window is focused; it cannot know whether you are looking at the page. Historical browser history can provide visit timestamps, but cannot reconstruct past time spent. Per-site memory and confirmed ad impressions are not available through standard Chrome extension APIs.</p></div>
        <button className="button danger-button" onClick={clearData}><Trash2 size={15} /> Clear local data</button>
      </section>
      <footer>BrowseLedger · Local-first browser analytics · <a href="https://developer.chrome.com/docs/extensions/" target="_blank" rel="noreferrer">Chrome extension APIs <ExternalLink size={11} /></a></footer>
    </main>
  </div>;
}
