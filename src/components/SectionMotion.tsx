"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

const subscribe = () => () => {};
const clientSnapshot = () => false;
const serverSnapshot = () => true;

const LOADER_NAME = "Aanjar.";

export default function SectionMotion({ children }: { children: ReactNode }) {
  const initialDocument = useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
  const [showIntro] = useState(initialDocument);
  const [typedName, setTypedName] = useState("");
  const main = useRef<HTMLElement>(null);
  const loader = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = loader.current;
    const sections = Array.from(main.current?.children ?? []).filter((section): section is HTMLElement => section instanceof HTMLElement);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const animations = new Set<Animation>();
    // Keep sections out of view until their entrance animation is installed.
    if (!reduced.matches) sections.forEach((section) => { section.style.visibility = "hidden"; });
    const play = (element: Element, frames: Keyframe[], delay = 0) => {
      const animation = element.animate(frames, {
        duration: 1200, delay, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "backwards",
      });
      animations.add(animation);
      animation.onfinish = () => animations.delete(animation);
    };
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting || reduced.matches) continue;
        const hero = entry.target.classList.contains("hero-stage");
        play(entry.target, [
          { opacity: 0, transform: hero ? "translateY(16px)" : "translateY(48px)" },
          { opacity: 1, transform: "translateY(0)" },
        ]);
        const targets = entry.target.querySelectorAll(hero
          ? ".hero-copy > *, .hero-photo-col"
          : "h2, .eyebrow-pill, .card-light, .portfolio-card, .home-credential-slide, .interaction-contact");
        targets.forEach((target, index) => play(target, hero ? [
          { opacity: 0, transform: "translateY(24px)" },
          { opacity: 1, transform: "translateY(0)" },
        ] : [
          { opacity: 0, transform: "translateY(32px)" },
          { opacity: 1, transform: "translateY(0)" },
        ], Math.min(index * 80, 320)));
        (entry.target as HTMLElement).style.removeProperty("visibility");
        observer.unobserve(entry.target);
      }
    }, { threshold: 0, rootMargin: "0px 0px -64px 0px" });

    // Hydration gets the intro; mounts during client navigation skip it.
    dialog?.close();
    dialog?.showModal();
    dialog?.classList.add("is-ready");
    let minimumElapsed = !showIntro;
    let revealing = false;
    let disposed = false;
    let pageReady = !showIntro || document.readyState === "complete";
    const reveal = () => {
      if (!minimumElapsed || !pageReady || revealing) return;
      revealing = true;
      sections.forEach((section) => observer.observe(section));
      main.current?.removeAttribute("data-home-pending");
      const start = () => {
        if (disposed) return;
        dialog?.close();
      };
      if (dialog && !reduced.matches) {
        const exit = dialog.animate([
          { opacity: 1 },
          { opacity: 0 },
        ], { duration: 1000, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" });
        animations.add(exit);
        exit.onfinish = () => { animations.delete(exit); start(); };
        exit.oncancel = start;
      } else start();
    };
    if (!showIntro) reveal();
    let timer: number | undefined;
    let characters = 0;
    const typing = showIntro ? window.setInterval(() => {
      characters = reduced.matches ? LOADER_NAME.length : characters + 1;
      setTypedName(LOADER_NAME.slice(0, characters));
      if (characters === LOADER_NAME.length) {
        window.clearInterval(typing);
        timer = window.setTimeout(() => { minimumElapsed = true; reveal(); }, 700);
      }
    }, reduced.matches ? 0 : 300) : undefined;
    const onLoad = () => { pageReady = true; reveal(); };
    window.addEventListener("load", onLoad, { once: true });
    const cancelMotion = () => {
      if (reduced.matches) {
        sections.forEach((section) => section.style.removeProperty("visibility"));
        animations.forEach((animation) => animation.cancel());
      }
    };
    reduced.addEventListener("change", cancelMotion);
    return () => {
      disposed = true;
      dialog?.classList.remove("is-ready");
      window.clearTimeout(timer);
      window.clearInterval(typing);
      window.removeEventListener("load", onLoad);
      dialog?.close();
      observer.disconnect();
      sections.forEach((section) => section.style.removeProperty("visibility"));
      reduced.removeEventListener("change", cancelMotion);
      animations.forEach((animation) => animation.cancel());
    };
  }, [showIntro]);

  return (
    <>
      <noscript><style>{`.portfolio-loader { display: none !important; } .portfolio-home { opacity: 1 !important; }`}</style></noscript>
      {showIntro && <dialog open ref={loader} className="portfolio-loader" aria-label="Loading portfolio">
        <div role="status" className="portfolio-loader-content">
          {/* <span className="portfolio-loader-kicker">DEVELOPER · CREATOR · TUTOR</span> */}
          <span className="portfolio-loader-name" aria-label="Aanjar.">
            <span aria-hidden="true">{typedName}</span>
          </span>
          <span className="portfolio-loader-line" aria-hidden="true" />
          <span className="portfolio-loader-label">Loading portfolio…</span>
        </div>
      </dialog>}
      <main ref={main} data-home-pending="" className="portfolio-home bg-white">{children}</main>
    </>
  );
}
