/* Scroll helpers for the home page.
   - useWideScreen(): true from 900px wide (the hero tree and its tiles).
   - useStageMode(): wide AND no reduced-motion preference. Gates the page's one
     pinned moment (the method steps); below it every section is a normal block.
   - usePinnedSteps(): maps scroll through a tall section to a step index. */
import { useEffect, useState } from 'react';

const WIDE_QUERY = '(min-width: 900px)';
const STAGE_QUERY = '(min-width: 900px) and (prefers-reduced-motion: no-preference)';

function useMedia(query) {
  const [on, setOn] = useState(() => typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia(query).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia(query);
    const update = () => setOn(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, [query]);
  return on;
}

export const useWideScreen = () => useMedia(WIDE_QUERY);
export const useStageMode = () => useMedia(STAGE_QUERY);

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function pinnedProgress(element) {
  const rect = element.getBoundingClientRect();
  const span = rect.height - window.innerHeight;
  return span > 0 ? clamp(-rect.top / span, 0, 1) : 0;
}

/** Scroll position inside a pinned section → active step. Returns [index, goTo]. */
export function usePinnedSteps(ref, count, enabled) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    let raf = 0;
    const update = () => {
      raf = 0;
      if (!ref.current) return;
      const next = Math.min(count - 1, Math.floor(pinnedProgress(ref.current) * count));
      setIndex((prev) => (prev === next ? prev : next));
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [ref, count, enabled]);

  const goTo = (step) => scrollToStep(ref.current, step, count);
  return [index, goTo];
}

/** Scroll a pinned section to the middle of one of its steps. */
export function scrollToStep(element, step, count) {
  if (!element) return;
  const top = element.getBoundingClientRect().top + window.scrollY;
  const span = element.offsetHeight - window.innerHeight;
  window.scrollTo({ top: top + span * ((step + 0.5) / count), behavior: 'smooth' });
}
