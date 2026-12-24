import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Clock3, Globe2, ExternalLink, Moon, Pause, Play, Sun } from "lucide-react";
import { getAllRecords, getSettings, saveSettings } from "../lib/db.js";
import brandLogo from "../Assets/browseledger-logo.png";
import "../styles.css";

function Popup() {
  const [records, setRecords] = useState([]);
  const [settings, setSettings] = useState({ trackingEnabled: true, theme: "light" });
  useEffect(() => {
    Promise.all([getAllRecords("activity"), getSettings()]).then(([items, prefs]) => {
      setRecords(items);
      setSettings(prefs);
    });
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme === "dark" ? "dark" : "light";
  }, [settings.theme]);
  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome.storage?.onChanged) return undefined;
    const syncSettings = (changes, areaName) => {
      if (areaName !== "local" || !changes.browseledgerSettings?.newValue) return;
      setSettings((current) => ({ ...current, ...changes.browseledgerSettings.newValue }));
    };
    chrome.storage.onChanged.addListener(syncSettings);
    return () => chrome.storage.onChanged.removeListener(syncSettings);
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
  async function toggleTheme() {
    const next = { ...settings, theme: settings.theme === "dark" ? "light" : "dark" };
    await saveSettings(next);
    setSettings(next);
  }
  function openDashboard() {
    chrome.tabs.create({ url: chrome.runtime.getURL("index.html") });
    window.close();
  }
  return <div className="popup-shell">
    <div className="popup-brand"><div className="brand-mark"><img className="brand-logo" src={brandLogo} alt="" /></div><div><strong>BrowseLedger</strong><small>Your browsing at a glance</small></div></div>
    <div className="popup-status"><span className={`status-dot ${settings.trackingEnabled ? "" : "paused"}`} />{settings.trackingEnabled ? "Tracking is on" : "Tracking is paused"}</div>
    <div className="popup-stats">
      <div><Clock3 size={17} /><strong>{Math.floor(seconds / 3600)}h {Math.floor((seconds % 3600) / 60)}m</strong><span>Today tracked</span></div>
      <div><Globe2 size={17} /><strong>{sites}</strong><span>Websites today</span></div>
    </div>
    <button className="button button-primary popup-action" onClick={openDashboard}>Open full dashboard <ExternalLink size={15} /></button>
    <button className="button button-muted popup-action" onClick={toggle}>{settings.trackingEnabled ? <Pause size={15} /> : <Play size={15} />}{settings.trackingEnabled ? "Pause tracking" : "Resume tracking"}</button>
    <button className="button button-muted popup-action theme-toggle" onClick={toggleTheme} aria-label={`Switch to ${settings.theme === "dark" ? "light" : "dark"} mode`}>
      {settings.theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
      {settings.theme === "dark" ? "Light mode" : "Dark mode"}
    </button>
    <p className="popup-footnote">Your data is stored locally in this browser.</p>
  </div>;
}
createRoot(document.getElementById("root")).render(<Popup />);
