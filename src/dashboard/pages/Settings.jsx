import React from "react";
import { Trash2 } from "lucide-react";
import { saveSettings } from "../../lib/db.js";

export default function Settings({ settings, setSettings, toggleTracking, clearData }) {
  return <section className="panel websites-panel">
    <div className="panel-heading"><div><h2>Tracking and privacy</h2><p>Local-only data controls</p></div></div>
    <div className="settings-list">
      <div><span><strong>Tracking</strong><small>Record active-tab time and supported network requests</small></span><button className="button button-muted" onClick={toggleTracking}>{settings.trackingEnabled ? "Pause" : "Resume"}</button></div>
      <label><span><strong>Data retention</strong><small>New records automatically expire after this period</small></span><select value={settings.retentionDays || 365} onChange={async (event) => { const next = { ...settings, retentionDays: Number(event.target.value) }; await saveSettings(next); setSettings(next); }}><option value={7}>7 days</option><option value={30}>30 days</option><option value={90}>90 days</option><option value={180}>180 days</option><option value={365}>365 days</option><option value={0}>Keep indefinitely</option></select></label>
      <div><span><strong>Clear local data</strong><small>Delete every activity and network record</small></span><button className="button danger-button" onClick={clearData}><Trash2 size={15}/> Clear data</button></div>
    </div>
  </section>;
}
