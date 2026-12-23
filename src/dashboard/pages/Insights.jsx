import React from "react";
import { Lightbulb } from "lucide-react";
import { buildInsights } from "../dashboardUtils.js";

export default function Insights({ domains, filteredActivity, totalSeconds }) {
  return <section className="insights-grid">
    {buildInsights(domains, filteredActivity, totalSeconds).map((insight, index) =>
      <div className="insight-card" key={index}><Lightbulb size={18}/><div><strong>{insight.title}</strong><p>{insight.text}</p></div></div>
    )}
  </section>;
}
