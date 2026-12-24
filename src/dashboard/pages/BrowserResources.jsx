import React from "react";
import { Cpu } from "lucide-react";

export default function BrowserResources({ loading }) {
  return <section className="mb-[15px] rounded-[10px] border border-[#243249] bg-[#121e30] px-[17px] pt-[17px] pb-[14px] group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:bg-white">
    <div className="flex items-start justify-between gap-[10px]"><div><h2 className="m-0 text-base font-bold">Browser resources</h2><p className="mt-[5px] mb-0 text-[13px] text-[#7f90a9] group-data-[theme=light]:text-[#6b7280]">Measurement scope and availability</p></div><span className="flex items-center gap-[6px] whitespace-nowrap rounded-[5px] bg-[#1a2a41] px-2 py-[6px] text-[11px] text-[#9eb0cb] group-data-[theme=light]:bg-[#f3f4f6] group-data-[theme=light]:text-[#596579]"><Cpu size={14}/> Not available</span></div>
    <div className="mt-[18px] grid grid-cols-3 gap-3 max-[760px]:grid-cols-2">
      <div className="rounded-[7px] bg-[#17263b] p-3 group-data-[theme=light]:bg-[#f3f5f8]"><span className="mb-[7px] block text-xs text-[#8192aa] group-data-[theme=light]:text-[#6b7280]">Browser memory</span><strong className="text-base">Not available</strong></div>
      <div className="rounded-[7px] bg-[#17263b] p-3 group-data-[theme=light]:bg-[#f3f5f8]"><span className="mb-[7px] block text-xs text-[#8192aa] group-data-[theme=light]:text-[#6b7280]">Process memory</span><strong className="text-base">Not available</strong></div>
      <div className="rounded-[7px] bg-[#17263b] p-3 group-data-[theme=light]:bg-[#f3f5f8]"><span className="mb-[7px] block text-xs text-[#8192aa] group-data-[theme=light]:text-[#6b7280]">Tab count</span><strong className="text-base">{loading ? "…" : "Not available"}</strong></div>
    </div>
    <p className="mt-3 mb-0 text-xs leading-[1.5] text-[#71829b] group-data-[theme=light]:text-[#6b7280]">Standard Chrome extension APIs do not provide reliable per-site memory data. This page does not invent website-specific resource usage.</p>
  </section>;
}
