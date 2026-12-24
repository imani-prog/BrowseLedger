import React from "react";
import { Download } from "lucide-react";

export default function Reports({ exportCsv, exportJson, filteredActivity, filteredRequests, period }) {
  return <section className="mb-[15px] rounded-[10px] border border-slate-700 bg-slate-900 px-[17px] pt-[17px] pb-6 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
    <div className="flex items-start justify-between gap-[10px]"><div><h2 className="m-0 text-base font-bold">Reports and exports</h2><p className="mt-[5px] mb-0 text-[13px] text-slate-500 group-data-[theme=light]:text-gray-500">Generated locally from the selected date range</p></div></div>
    <div className="mt-5 mb-[10px] flex gap-[10px] max-[760px]:flex-col">
      <button className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-slate-700 bg-slate-800 px-3 py-[9px] text-[13px] font-[650] text-slate-300 hover:bg-slate-700 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100" onClick={exportCsv}><Download size={15}/> Export website CSV</button>
      <button className="inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[7px] border border-transparent bg-indigo-500 px-3 py-[9px] text-[13px] font-[650] text-white shadow-md shadow-indigo-500/20 hover:bg-indigo-400" onClick={() => exportJson(filteredActivity, filteredRequests, period)}>Export JSON report</button>
    </div>
    <p className="mt-3 mb-0 text-xs leading-[1.5] text-slate-500 group-data-[theme=light]:text-gray-500">Exports can include page titles and URLs. Review them before sharing.</p>
  </section>;
}
