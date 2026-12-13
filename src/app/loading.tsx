"use client";

import { useState, useSyncExternalStore } from "react";

const subscribe = () => () => {};
const clientSnapshot = () => false;
const serverSnapshot = () => true;

export default function Loading() {
  const initialDocument = useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
  const [fullScreen] = useState(initialDocument);
  if (!fullScreen) return (
    <div role="status" aria-label="Loading page" className="portfolio-route-progress">
      <span className="portfolio-loader-line" aria-hidden="true" />
    </div>
  );
  return (
    <div role="status" className="portfolio-route-loading" aria-label="Loading page">
      <div className="portfolio-loader-content">
        <span className="portfolio-loader-name">Aanjar.</span>
        <span className="portfolio-loader-line" aria-hidden="true" />
        <span className="portfolio-loader-label">Loading page…</span>
      </div>
    </div>
  );
}
