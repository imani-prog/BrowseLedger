import React from "react";
import { Download } from "lucide-react";

export default function Reports({ exportCsv, exportJson, filteredActivity, filteredRequests, period }) {
  return <section className="mb-[15px] rounded-[10px] border border-[#243249] bg-[#121e30] px-[17px] pt-[17px] pb-6 group-data-[theme=light]:border-[#e5e7eb] group-data-[theme=light]:bg-white">
    <div className="flex items-start justify-between gap-[10px]"><div><h2 className="m-0 text-base font-bold">Reports and exports</h2><p className="mt-[5px] mb-0 text-[13px] text-[#7f90a9] group-data-[theme=light]:text-[#6b7280]">Generated locally from the selected date range</p></div></div>
    <div className="mt-5 mb-[10px] flex gap-[10px] max-[760px]:flex-col">
      <button className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-[#2a3a51] bg-[#172438] px-3 py-[9px] text-[13px] font-[650] text-[#c4d0e2] hover:bg-[#20314a] group-data-[theme=light]:border-[#d1d5db] group-data-[theme=light]:bg-white group-data-[theme=light]:text-[#374151] group-data-[theme=light]:hover:bg-[#f3f4f6]" onClick={exportCsv}><Download size={15}/> Export website CSV</button>
      <button className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-transparent bg-[#5878ec] px-3 py-[9px] text-[13px] font-[650] text-white shadow-[0_4px_14px_#5878ec30] hover:bg-[#6b88f2]" onClick={() => exportJson(filteredActivity, filteredRequests, period)}>Export JSON report</button>
    </div>
    <p className="mt-3 mb-0 text-xs leading-[1.5] text-[#71829b] group-data-[theme=light]:text-[#6b7280]">Exports can include page titles and URLs. Review them before sharing.</p>
  </section>;
}
