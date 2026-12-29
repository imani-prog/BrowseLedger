import React, { useEffect, useState } from "react";
import { ExternalLink, ShieldAlert } from "lucide-react";
import { findInstalledBlockers } from "../utils/blockerDetection.js";

const STORE_SEARCH_URL = "https://chromewebstore.google.com/search/ad%20blocker";

export default function AdsTrackers() {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [braveDetected, setBraveDetected] = useState(false);
  const [managementGranted, setManagementGranted] = useState(false);

  useEffect(() => {
    async function detectBrave() {
      if (typeof navigator.brave?.isBrave !== "function") return;
      try {
        setBraveDetected(await navigator.brave.isBrave());
      } catch (detectionError) {
        console.warn("Could not detect Brave:", detectionError);
      }
    }
    detectBrave();
  }, []);
  useEffect(() => {
    if (typeof chrome === "undefined" || !chrome.permissions) return;
    chrome.permissions.contains({ permissions: ["management"] })
      .then(setManagementGranted)
      .catch((permissionError) => console.warn("Could not check blocker-list permission:", permissionError));
  }, []);

  async function checkInstalledBlockers() {
    setChecking(true);
    setError("");
    setResult(null);
    try {
      if (typeof chrome === "undefined" || !chrome.permissions || !chrome.management) {
        throw new Error("Installed-extension detection is only available in the installed Chromium extension.");
      }
      if (!managementGranted) {
        const granted = await chrome.permissions.request({ permissions: ["management"] });
        if (!granted) {
          setResult({ status: "permission-denied", blockers: [] });
          return;
        }
        setManagementGranted(true);
      }
      if (typeof chrome.management.getAll !== "function") {
        setResult({
          status: managementGranted ? "unsupported" : "reload-required",
          blockers: []
        });
        if (managementGranted) {
          await chrome.permissions.remove({ permissions: ["management"] });
          setManagementGranted(false);
        }
        return;
      }

      const extensions = await chrome.management.getAll();
      setResult({ status: "checked", blockers: findInstalledBlockers(extensions) });
    } catch (checkError) {
      console.error("Installed ad-blocker check failed:", checkError);
      setError(`Could not check installed blockers: ${checkError.message}`);
    } finally {
      setChecking(false);
    }
  }

  return <section className="mb-3.75 rounded-[10px] border border-slate-700 bg-slate-900 p-5 group-data-[theme=light]:border-gray-200 group-data-[theme=light]:bg-white">
    <div className="flex items-start gap-3">
      <ShieldAlert className="mt-0.5 shrink-0 text-amber-400 group-data-[theme=light]:text-amber-700" size={22} aria-hidden="true" />
      <div className="min-w-0">
        <h2 className="m-0 text-base font-bold">Check your browser's ad blockers</h2>
        <p className="mt-2 mb-0 text-[13px] leading-relaxed text-slate-400 group-data-[theme=light]:text-gray-600">
          Blockers do not share their private blocked-ad counts through a browser API. BrowseLedger can identify some installed blockers, but cannot read their reports. Use the button to check for common extensions; your browser will ask permission to read the installed list, which is checked locally and not saved or sent.
        </p>
        {braveDetected && <p className="mt-2 mb-0 text-[13px] leading-relaxed text-slate-400 group-data-[theme=light]:text-gray-600">Brave detected: Shields is built in. This does not reveal whether Shields is enabled for a site or how many items it blocked.</p>}
        <button
          className="mt-3 inline-flex cursor-pointer items-center justify-center gap-2 rounded-[7px] border border-slate-700 bg-slate-800 px-3 py-2 text-[13px] font-[650] text-slate-300 hover:bg-slate-700 disabled:cursor-wait disabled:opacity-60 group-data-[theme=light]:border-gray-300 group-data-[theme=light]:bg-white group-data-[theme=light]:text-gray-700 group-data-[theme=light]:hover:bg-gray-100"
          disabled={checking}
          onClick={checkInstalledBlockers}
        >
          {checking ? "Checking…" : "Check installed blockers"}
        </button>
        <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">{checking ? "Checking installed blockers…" : ""}</span>

        {error && <p className="mt-3 mb-0 text-[13px] text-rose-300 group-data-[theme=light]:text-red-700" role="alert" aria-live="assertive" aria-atomic="true">{error}</p>}

        {result?.status === "permission-denied" && <div className="mt-3 rounded-md bg-slate-800 px-3 py-2.5 text-[13px] text-slate-400 group-data-[theme=light]:bg-gray-50 group-data-[theme=light]:text-gray-600" role="status" aria-live="polite" aria-atomic="true">
          Permission was not granted, so BrowseLedger could not check installed extensions. You can still browse blockers in the <a className="text-blue-400 underline group-data-[theme=light]:text-blue-700" href={STORE_SEARCH_URL} target="_blank" rel="noreferrer">Chrome Web Store</a>.
        </div>}

        {result?.status === "reload-required" && <div className="mt-3 rounded-md bg-slate-800 px-3 py-2.5 text-[13px] text-slate-400 group-data-[theme=light]:bg-gray-50 group-data-[theme=light]:text-gray-600" role="status" aria-live="polite" aria-atomic="true">
          Permission granted. Reload this BrowseLedger tab, then click <strong>Check installed blockers</strong> again to activate the installed-extension API.
        </div>}

        {result?.status === "unsupported" && <div className="mt-3 rounded-md bg-slate-800 px-3 py-2.5 text-[13px] text-slate-400 group-data-[theme=light]:bg-gray-50 group-data-[theme=light]:text-gray-600" role="status" aria-live="polite" aria-atomic="true">
          This browser does not expose its installed-extension list to BrowseLedger, so other blockers cannot be checked here. {braveDetected && "Brave Shields is built in, but its blocked-item totals are not available to extensions."} <a className="text-blue-400 underline group-data-[theme=light]:text-blue-700" href={STORE_SEARCH_URL} target="_blank" rel="noreferrer">Browse ad blockers in the Chrome Web Store</a>.
        </div>}

        {result?.status === "checked" && <div className="mt-3 rounded-md bg-slate-800 px-3 py-2.5 text-[13px] leading-relaxed text-slate-400 group-data-[theme=light]:bg-gray-50 group-data-[theme=light]:text-gray-600" role="status" aria-live="polite" aria-atomic="true">
          {result.blockers.length > 0
            ? <>
              <p className="mt-0 mb-1.5">{braveDetected ? "Other " : ""}possible installed blockers:</p>
              <ul className="mt-0 mb-2 pl-5">{result.blockers.map((blocker) =>
                <li key={blocker.id}>{blocker.name} ({blocker.enabled ? "enabled" : "disabled"}{blocker.identifiedBy === "extension name" ? ", identified by name" : ""})</li>
              )}</ul>
            </>
            : !braveDetected && <p className="m-0">No common ad blocker was recognized. Other or renamed blockers may not be detected.</p>}
          <p className="mt-2 mb-0">Browser extensions do not expose their private blocked-ad history to BrowseLedger, so this check cannot show their blocked counts. View reports in the browser or blocker itself.</p>
          {result.blockers.length === 0 && !braveDetected && <p className="mt-2 mb-0"><a className="inline-flex items-center gap-1 text-blue-400 underline group-data-[theme=light]:text-blue-700" href={STORE_SEARCH_URL} target="_blank" rel="noreferrer">Find an ad blocker in the Chrome Web Store <ExternalLink size={13} aria-hidden="true" /></a></p>}
        </div>}
      </div>
    </div>
  </section>
}
