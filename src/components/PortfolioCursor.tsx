"use client";

import { useEffect, useRef } from "react";

export default function PortfolioCursor() {
  const cursor = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = cursor.current;
    if (!element) return;
    const desktop = matchMedia("(hover: hover) and (pointer: fine)");
    let frame = 0;
    let x = 0;
    let y = 0;
    let lastBlock: Element | null = null;
    const hide = (immediate = false) => {
      cancelAnimationFrame(frame);
      frame = 0;
      document.body.removeAttribute("data-custom-cursor");
      element.removeAttribute("data-visible");
      element.toggleAttribute("data-native", immediate);
      if (immediate) lastBlock = null;
    };
    const update = () => {
      frame = 0;
      const target = document.elementFromPoint(x, y);
      if (!desktop.matches || !target || target.closest('a, button, summary, [role="button"], [role="link"], .portfolio-project-card, input, textarea, select, [contenteditable]:not([contenteditable="false"]), iframe, dialog, .portfolio-route-loading')) {
        hide(true);
        return;
      }
      element.style.setProperty("--cursor-x", `${x}px`);
      element.style.setProperty("--cursor-y", `${y}px`);
      const block = target.closest('.hero-copy, .portfolio-narrative section, h1, h2, h3, h4, h5, h6, p, blockquote, li, dt, dd, figcaption')
        ?? (lastBlock?.isConnected ? lastBlock : null);
      const rect = block?.getBoundingClientRect();
      if (!rect || !block?.textContent?.trim() || x < rect.left - 14 || x > rect.right + 14 || y < rect.top - 14 || y > rect.bottom + 14) {
        hide();
        return;
      }
      lastBlock = block;
      element.removeAttribute("data-native");
      document.body.setAttribute("data-custom-cursor", "");
      element.setAttribute("data-visible", "");
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") { hide(true); return; }
      x = event.clientX;
      y = event.clientY;
      if (!frame) frame = requestAnimationFrame(update);
    };
    const reset = () => hide(true);
    const leave = (event: PointerEvent) => { if (!event.relatedTarget) reset(); };
    const key = (event: KeyboardEvent) => { if (event.key === "Tab") reset(); };
    const scroll = () => { if (element.hasAttribute("data-visible") && !frame) frame = requestAnimationFrame(update); };
    document.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerout", leave);
    document.addEventListener("keydown", key);
    document.addEventListener("scroll", scroll, { passive: true, capture: true });
    window.addEventListener("blur", reset);
    desktop.addEventListener("change", reset);
    return () => {
      reset();
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerout", leave);
      document.removeEventListener("keydown", key);
      document.removeEventListener("scroll", scroll, true);
      window.removeEventListener("blur", reset);
      desktop.removeEventListener("change", reset);
    };
  }, []);

  return <div ref={cursor} className="portfolio-cursor" aria-hidden="true">
    <span className="portfolio-cursor-ring" />
  </div>;
}
