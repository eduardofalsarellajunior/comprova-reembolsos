"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import styles from "./scrollable-table.module.css";

export default function ScrollableTable({ label, className, stickyColumn = 1, children }: {
  label: string; className?: string; stickyColumn?: 1 | 2; children: ReactNode;
}) {
  const id = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const [extent, setExtent] = useState(0);
  const [position, setPosition] = useState(0);

  useEffect(() => {
    const region = viewport.current;
    if (!region) return;
    const measure = () => {
      setExtent(Math.max(0, region.scrollWidth - region.clientWidth));
      setPosition(Math.round(region.scrollLeft));
    };
    const resize = new ResizeObserver(measure);
    resize.observe(region);
    if (region.firstElementChild) resize.observe(region.firstElementChild);
    measure();
    return () => resize.disconnect();
  }, []);

  return <div className={styles.frame}>
    {extent > 0 && <label className={styles.controls}>
      <span>Rolagem horizontal</span>
      <input type="range" min={0} max={extent} step={1} value={Math.min(position, extent)}
        aria-label={`Rolagem horizontal: ${label}`} aria-controls={id}
        aria-valuetext={`${Math.round(Math.min(position, extent) / extent * 100)}%`}
        onChange={(event) => {
          const value = event.currentTarget.valueAsNumber;
          if (viewport.current) viewport.current.scrollLeft = value;
          setPosition(value);
        }} />
    </label>}
    <div id={id} ref={viewport} className={[styles.viewport, className].filter(Boolean).join(" ")}
      role="region" aria-label={label} tabIndex={extent > 0 ? 0 : undefined}
      data-horizontal-viewport="" data-overflow={extent > 0} data-sticky-col={stickyColumn}
      onScroll={(event) => setPosition(Math.round(event.currentTarget.scrollLeft))}>
      {children}
    </div>
  </div>;
}
