/* Scroll plumbing for the home-page stage.
   - useStageMode(): true on wide screens without a reduced-motion preference.
     It gates the pinned, scroll-stepped sections; below it every section is a
     normal, fully usable block (tabs and buttons work as before).
   - usePinnedSteps(): maps scroll through a tall section to a step index.
   - <SceneStage>: lazy-loads the WebGL scene and feeds it the active state
     from [data-stage] / [data-stage-steps] sections. If WebGL or the module
     is unavailable nothing breaks: the dark bands keep their CSS background. */
import { useEffect, useRef, useState } from 'react';

const STAGE_QUERY = '(min-width: 900px) and (prefers-reduced-motion: no-preference)';

export function useStageMode() {
  const [on, setOn] = useState(() => typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia(STAGE_QUERY).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia(STAGE_QUERY);
    const update = () => setOn(mq.matches);
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);
  return on;
}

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

  const goTo = (step) => {
    const element = ref.current;
    if (!element) return;
    const top = element.getBoundingClientRect().top + window.scrollY;
    const span = element.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + span * ((step + 0.5) / count), behavior: 'smooth' });
  };
  return [index, goTo];
}

export function SceneStage({ enabled, onReady }) {
  const canvasRef = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!enabled) return undefined;
    let scene = null;
    let disposed = false;
    let raf = 0;

    const probe = () => {
      raf = 0;
      if (!scene) return;
      const vh = window.innerHeight;
      const line = vh * 0.6;
      let active = false;
      let chosen = null;
      document.querySelectorAll('[data-stage], [data-stage-steps]').forEach((element) => {
        const rect = element.getBoundingClientRect();
        if (rect.bottom > 0 && rect.top < vh) active = true;
        if (!chosen && rect.top <= line && rect.bottom > line) chosen = element;
      });
      if (chosen) {
        const steps = chosen.dataset.stageSteps?.split(',');
        if (steps && steps.length > 1) {
          const f = clamp(pinnedProgress(chosen) * steps.length - 0.5, 0, steps.length - 1);
          const i = Math.floor(f);
          scene.setTarget(steps[i], steps[Math.min(i + 1, steps.length - 1)], (f - i - 0.3) / 0.4);
        } else {
          const key = chosen.dataset.stage || chosen.dataset.stageSteps;
          scene.setTarget(key, key, 0);
        }
      }
      const on = active && !document.hidden;
      scene.setActive(on);
      setVisible(on);
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(probe); };

    import('./TreeScene.js')
      .then(({ createTreeScene }) => {
        if (disposed || !canvasRef.current) return;
        const cores = navigator.hardwareConcurrency || 4;
        scene = createTreeScene(canvasRef.current, { count: cores <= 4 ? 600 : 900 });
        onReady?.(true);
        probe();
      })
      .catch(() => onReady?.(false));

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    document.addEventListener('visibilitychange', schedule);
    return () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      document.removeEventListener('visibilitychange', schedule);
      scene?.dispose();
      onReady?.(false);
    };
  }, [enabled, onReady]);

  if (!enabled) return null;
  return <canvas ref={canvasRef} className={`tt-stage${visible ? ' is-visible' : ''}`} aria-hidden="true" />;
}
