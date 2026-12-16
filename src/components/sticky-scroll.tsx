"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Wide-table container whose horizontal scrollbar is pinned to the bottom of the screen (like the
 * window's vertical scrollbar), so you never have to scroll to the end of a long table to scroll
 * sideways. The bar is always visible while the table is on screen and stays in sync both ways.
 * `bottomOffset` lifts it above another sticky footer (px).
 */
export function StickyScroll({ children, className = "", bottomOffset = 0 }: { children: ReactNode; className?: string; bottomOffset?: number }) {
  const body = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [overflow, setOverflow] = useState(false);
  const syncing = useRef<"body" | "bar" | null>(null);

  useEffect(() => {
    const el = body.current;
    if (!el) return;
    const measure = () => {
      setWidth(el.scrollWidth);
      setOverflow(el.scrollWidth > el.clientWidth + 1);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, []);

  // Mirror scroll positions; only write when they differ so no echo event is left pending.
  const onBody = () => {
    if (syncing.current === "bar") { syncing.current = null; return; }
    if (bar.current && body.current && bar.current.scrollLeft !== body.current.scrollLeft) { syncing.current = "body"; bar.current.scrollLeft = body.current.scrollLeft; }
  };
  const onBar = () => {
    if (syncing.current === "body") { syncing.current = null; return; }
    if (bar.current && body.current && body.current.scrollLeft !== bar.current.scrollLeft) { syncing.current = "bar"; body.current.scrollLeft = bar.current.scrollLeft; }
  };

  return (
    <div className={className}>
      <div ref={body} onScroll={onBody} className="sticky-scroll-body overflow-x-auto">
        {children}
      </div>
      {overflow && (
        <div
          ref={bar}
          onScroll={onBar}
          className="sticky-scroll-bar sticky z-20 overflow-x-scroll border-t border-slate-200 bg-white/95"
          style={{ bottom: bottomOffset }}
          aria-hidden
        >
          <div style={{ width, height: 1 }} />
        </div>
      )}
    </div>
  );
}
