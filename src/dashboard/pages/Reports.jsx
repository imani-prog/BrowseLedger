import React from "react";
import { Download } from "lucide-react";

export default function Reports({ exportCsv, exportJson, filteredActivity, filteredRequests, period }) {
  return <section className="panel websites-panel reports-panel">
    <div className="panel-heading"><div><h2>Reports and exports</h2><p>Generated locally from the selected date range</p></div></div>
    <div className="report-actions">
      <button className="button button-muted" onClick={exportCsv}><Download size={15}/> Export website CSV</button>
      <button className="button button-primary" onClick={() => exportJson(filteredActivity, filteredRequests, period)}>Export JSON report</button>
    </div>
    <p className="fine-print">Exports can include page titles and URLs. Review them before sharing.</p>
  </section>;
}
