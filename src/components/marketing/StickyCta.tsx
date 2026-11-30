"use client";
import { useEffect, useState } from "react";
import { ButtonLink } from "@/components/ui/Button";

/** Mobile-only CTA bar that appears once the hero (element #hero) has scrolled away. */
export function StickyCta({ label, note }: { label: string; note: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const hero = document.getElementById("hero");
    const end = document.getElementById("final-cta");
    if (!hero) return;
    let pastHero = false;
    let atEnd = false;
    const update = () => setShow(pastHero && !atEnd);
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.target === hero) pastHero = !e.isIntersecting;
        else atEnd = e.isIntersecting;
      }
      update();
    });
    io.observe(hero);
    if (end) io.observe(end);
    return () => io.disconnect();
  }, []);
  return (
    <div
      className={`fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur transition-transform duration-300 md:hidden ${show ? "translate-y-0" : "translate-y-full"}`}
      aria-hidden={!show}
    >
      <ButtonLink href="/signup" size="lg" className="w-full" tabIndex={show ? 0 : -1}>{label}</ButtonLink>
      <p className="mt-1.5 text-center text-xs text-muted">{note}</p>
    </div>
  );
}
