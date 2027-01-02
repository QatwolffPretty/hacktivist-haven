'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

export function UpcomingClassCarousel({ period, children }: { period: string; children: ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ previous: false, next: false });

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const update = () => {
      const previous = el.scrollLeft > 2;
      const next = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
      setEdges(old => old.previous === previous && old.next === next ? old : { previous, next });
    };
    const observer = new ResizeObserver(update);
    observer.observe(el);
    for (const card of Array.from(el.children)) observer.observe(card);
    el.addEventListener('scroll', update, { passive: true });
    update();
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', update);
    };
  }, [children]);

  const move = (direction: number) => {
    const el = track.current;
    if (!el) return;
    const card = el.firstElementChild;
    el.scrollBy({ left: direction * (card ? card.getBoundingClientRect().width + 1 : el.clientWidth) });
  };

  return <>
    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,marginBottom:18}}>
      <div>
        <h3 id="upcoming-class-heading" style={{marginBottom:6}}>Upcoming classes</h3>
        <p className="data-note" style={{margin:0}}>{period}</p>
      </div>
      {(edges.previous || edges.next) && <div className="hh-class-arrows">
        <button type="button" aria-label="Previous classes" aria-controls="upcoming-class-track" disabled={!edges.previous} onClick={() => move(-1)}>←</button>
        <button type="button" aria-label="Next classes" aria-controls="upcoming-class-track" disabled={!edges.next} onClick={() => move(1)}>→</button>
      </div>}
    </div>
    <div id="upcoming-class-track" className="hh-class-track" role="region" aria-labelledby="upcoming-class-heading" tabIndex={0} ref={track}>{children}</div>
    <style>{`
      .hh-class-track {
        display:grid;
        grid-auto-flow:column;
        grid-auto-columns:min(100%, max(280px, calc((100% - 3px) / 4)));
        grid-template-rows:1fr;
        gap:1px;
        background:var(--line);
        border:1px solid var(--line);
        overflow-x:auto;
        overscroll-behavior-x:contain;
        scroll-snap-type:x mandatory;
        scroll-behavior:smooth;
        scrollbar-width:thin;
        scrollbar-color:#773033 #181818;
        max-width:100%;
      }
      .hh-class-track > article { scroll-snap-align:start; }
      .hh-class-track:focus-visible { outline:2px solid var(--red); outline-offset:3px; }
      .hh-class-arrows { display:flex; gap:8px; flex-shrink:0; }
      .hh-class-arrows button {
        width:42px; height:42px; border:1px solid #773033; background:var(--panel);
        color:var(--text); font:20px var(--mono); cursor:pointer;
      }
      .hh-class-arrows button:hover:not(:disabled) { border-color:var(--red); background:#211011; }
      .hh-class-arrows button:disabled { opacity:.35; cursor:default; }
      @media(max-width:600px) {
        .hh-class-track { grid-auto-columns:min(88%, 340px); }
        .hh-class-arrows { gap:5px; }
        .hh-class-arrows button { width:36px; height:36px; }
      }
      @media(prefers-reduced-motion:reduce) { .hh-class-track { scroll-behavior:auto; } }
    `}</style>
  </>;
}

