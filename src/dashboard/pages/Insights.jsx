import React from "react";
import { Lightbulb } from "lucide-react";
import { buildInsights } from "../dashboardUtils.js";

export default function Insights({ domains, filteredActivity, totalSeconds }) {
  return <section className="mb-[15px] grid grid-cols-3 gap-3 max-[760px]:grid-cols-1">
    {buildInsights(domains, filteredActivity, totalSeconds).map((insight, index) =>
      <div className="flex gap-[10px] rounded-[10px] border border-slate-700 bg-slate-900 p-4 text-indigo-300 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white group-data-[theme=light]:text-blue-700" key={index}><Lightbulb size={18}/><div className="min-w-0"><strong className="mb-[6px] block text-sm text-slate-200 group-data-[theme=light]:text-gray-800">{insight.title}</strong><p className="m-0 text-[13px] leading-[1.6] text-slate-400 group-data-[theme=light]:text-gray-500">{insight.text}</p></div></div>
    )}
  </section>;
}
