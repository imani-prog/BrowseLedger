import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Activity, Clock3, Globe2, ExternalLink, Pause, Play } from "lucide-react";
import { getAllRecords, getSettings, saveSettings } from "../lib/db.js";
import "../styles.css";

function Popup() {
  const [records, setRecords] = useState([]);
  const [settings, setSettings] = useState({ trackingEnabled: true });
  useEffect(() => {
    Promise.all([getAllRecords("activity"), getSettings()]).then(([items, prefs]) => {
      setRecords(items);
      setSettings(prefs);
    });
  }, []);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const todayRecords = records.filter((item) => item.startedAt >= today.getTime());
  const seconds = todayRecords.reduce((sum, item) => sum + (item.durationSeconds || 0), 0);
  const sites = new Set(todayRecords.map((item) => item.domain)).size;
  async function toggle() {
    const next = { ...settings, trackingEnabled: !settings.trackingEnabled };
    await saveSettings(next);
    setSettings(next);
  }
  function openDashboard() {
    chrome.tabs.create({ url: chrome.runtime.getURL("index.html") });
    window.close();
  }
  return <div className="popup-shell">
    <div className="popup-brand"><div className="brand-mark"><Activity size={19} /></div><div><strong>BrowseLedger</strong><small>Your browsing at a glance</small></div></div>
    <div className="popup-status"><span className={`status-dot ${settings.trackingEnabled ? "" : "paused"}`} />{settings.trackingEnabled ? "Tracking is on" : "Tracking is paused"}</div>
    <div className="popup-stats">
      <div><Clock3 size={17} /><strong>{Math.floor(seconds / 3600)}h {Math.floor((seconds % 3600) / 60)}m</strong><span>Today tracked</span></div>
      <div><Globe2 size={17} /><strong>{sites}</strong><span>Websites today</span></div>
    </div>
    <button className="button button-primary popup-action" onClick={openDashboard}>Open full dashboard <ExternalLink size={15} /></button>
    <button className="button button-muted popup-action" onClick={toggle}>{settings.trackingEnabled ? <Pause size={15} /> : <Play size={15} />}{settings.trackingEnabled ? "Pause tracking" : "Resume tracking"}</button>
    <p className="popup-footnote">Your data is stored locally in this browser.</p>
  </div>;
}
createRoot(document.getElementById("root")).render(<Popup />);
