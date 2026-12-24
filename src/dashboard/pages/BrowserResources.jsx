import React from "react";
import { Cpu } from "lucide-react";

export default function BrowserResources({ loading }) {
  return <section className="panel websites-panel browser-resources-panel">
    <div className="panel-heading"><div><h2>Browser resources</h2><p>Measurement scope and availability</p></div><span className="panel-chip"><Cpu size={14}/> Not available</span></div>
    <div className="network-summary resource-summary">
      <div><span>Browser memory</span><strong>Not available</strong></div>
      <div><span>Process memory</span><strong>Not available</strong></div>
      <div><span>Tab count</span><strong>{loading ? "…" : "Not available"}</strong></div>
    </div>
    <p className="fine-print">Standard Chrome extension APIs do not provide reliable per-site memory data. This page does not invent website-specific resource usage.</p>
  </section>;
}
