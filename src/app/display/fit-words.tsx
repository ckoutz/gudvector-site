"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

// Smallest the words may get (of their usual size) before a word too long for
// even that is let break.
const SMALLEST = 0.65;
const PORTRAIT = "(orientation: portrait)";

type Fit = { zoom: number; whole: boolean };

let ruler: CanvasRenderingContext2D | null = null;

// The widest word in `box`, padding of its own element included.
function widest(box: HTMLElement): number {
  ruler ??= document.createElement("canvas").getContext("2d");
  if (!ruler) return 0;
  let most = 0;
  const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    const el = node.parentElement;
    const words = node.textContent?.split(/[ \t\n\r\f]+/).filter(Boolean) ?? [];
    if (!el || !words.length) continue;
    const css = getComputedStyle(el);
    ruler.font = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    const pad = parseFloat(css.paddingLeft) + parseFloat(css.paddingRight) + parseFloat(css.borderLeftWidth) + parseFloat(css.borderRightWidth);
    for (const word of words) most = Math.max(most, ruler.measureText(word).width + pad);
  }
  return most;
}

// Words in a narrow portrait column: they break only at spaces, and the text
// gets smaller only when a word wouldn't fit whole. Landscape is left as is.
export function FitWords({ className, children }: { className?: string; children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<Fit | null>(null);
  useLayoutEffect(() => {
    const box = outer.current;
    const words = inner.current;
    if (!box || !words) return;
    const portrait = window.matchMedia(PORTRAIT);
    const show = (next: Fit | null) =>
      setFit((was) => (was?.zoom === next?.zoom && was?.whole === next?.whole ? was : next));
    const measure = () => {
      if (!portrait.matches) return show(null);
      const room = box.clientWidth;
      const need = widest(words) + 1;
      if (!room || need <= room) return show({ zoom: 1, whole: true });
      const zoom = Math.floor((room / need) * 100) / 100;
      show(zoom >= SMALLEST ? { zoom, whole: true } : { zoom: SMALLEST, whole: false });
    };
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(box);
    portrait.addEventListener("change", measure);
    document.fonts?.ready.then(measure);
    return () => {
      seen.disconnect();
      portrait.removeEventListener("change", measure);
    };
  }, [children]);
  return (
    <div ref={outer} className={className}>
      <div ref={inner} style={fit ? { zoom: fit.zoom === 1 ? undefined : fit.zoom, overflowWrap: fit.whole ? "normal" : undefined } : undefined}>
        {children}
      </div>
    </div>
  );
}
