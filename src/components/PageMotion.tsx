"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";

const TARGETS = "h1, h2, p, article, .portfolio-card, .card-light, .portfolio-info, .portfolio-gallery, .portfolio-certificate-preview, dl, form, [data-entrance]";

export default function PageMotion({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const root = useRef<HTMLDivElement>(null);
  const enabled = pathname !== "/";

  useLayoutEffect(() => {
    const container = root.current;
    if (!container || !enabled) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const seen = new WeakSet<Element>();
    const pending = new Map<HTMLElement, Animation>();
    const animations = new Set<Animation>();
    const reveal = (target: HTMLElement, delay = 0) => {
      const hold = pending.get(target);
      if (!hold) return;
      pending.delete(target);
      if (!reduced.matches) {
        const heading = target.matches("h1, h2");
        const animation = target.animate([
          { opacity: 0, translate: `0 ${heading ? 24 : 32}px` },
          { opacity: 1, translate: "0 0" },
        ], { duration: heading ? 1000 : 850, delay, easing: "cubic-bezier(.16,1,.3,1)", fill: "backwards" });
        animations.add(animation);
        animation.onfinish = () => animations.delete(animation);
      }
      hold.cancel();
      observer.unobserve(target);
    };
    const observer = new IntersectionObserver(entries => {
      entries.filter(entry => entry.isIntersecting).forEach((entry, index) => reveal(entry.target as HTMLElement, Math.min(index * 75, 225)));
    }, { rootMargin: "0px 0px -24px 0px", threshold: 0 });
    const prepare = () => {
      container.querySelectorAll<HTMLElement>(TARGETS).forEach(target => {
        // Animate cards as one piece, without stacking motion on their text.
        if (seen.has(target) || target.parentElement?.closest(TARGETS)) return;
        seen.add(target);
        if (reduced.matches) return;
        const hold = target.animate([{ opacity: 0 }, { opacity: 0 }], {
          duration: 1, fill: "both", id: "entrance-pending",
        });
        hold.pause();
        pending.set(target, hold);
        observer.observe(target);
      });
    };
    prepare();
    container.removeAttribute("data-page-enter");
    const mutations = new MutationObserver(prepare);
    mutations.observe(container, { childList: true, subtree: true });
    const focus = (event: FocusEvent) => {
      if (!(event.target instanceof Element)) return;
      const focused = event.target;
      const target = Array.from(pending.keys()).find(candidate => candidate.contains(focused));
      if (target) reveal(target);
    };
    const cancel = () => {
      if (!reduced.matches) return;
      pending.forEach(hold => hold.cancel());
      pending.clear();
      observer.disconnect();
      animations.forEach(animation => animation.cancel());
    };
    container.addEventListener("focusin", focus);
    reduced.addEventListener("change", cancel);
    return () => {
      mutations.disconnect();
      observer.disconnect();
      pending.forEach(hold => hold.cancel());
      animations.forEach(animation => animation.cancel());
      container.removeEventListener("focusin", focus);
      reduced.removeEventListener("change", cancel);
    };
  }, [pathname, enabled]);

  return <div key={pathname} ref={root} className="page-motion" data-page-enter={enabled ? "" : undefined}>{children}</div>;
}
