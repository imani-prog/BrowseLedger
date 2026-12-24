import React from "react";
import { Lightbulb } from "lucide-react";
import { buildInsights } from "../dashboardUtils.js";

export default function Insights({ domains, filteredActivity, totalSeconds }) {
  return <section className="mb-[15px] grid grid-cols-3 gap-3 max-[760px]:grid-cols-1">
    {buildInsights(domains, filteredActivity, totalSeconds).map((insight, index) =>
      <div className="flex gap-[10px] rounded-[10px] border border-[#243249] bg-[#121e30] p-4 text-[#8ba5ff] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:bg-white group-data-[theme=light]:text-[#4667b2]" key={index}><Lightbulb size={18}/><div className="min-w-0"><strong className="mb-[6px] block text-sm text-[#dce5f2] group-data-[theme=light]:text-[#1f2937]">{insight.title}</strong><p className="m-0 text-[13px] leading-[1.6] text-[#8e9db3] group-data-[theme=light]:text-[#6b7280]">{insight.text}</p></div></div>
    )}
  </section>;
}
