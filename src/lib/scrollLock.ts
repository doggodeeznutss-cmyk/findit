import { useEffect } from 'react';

let locks = 0;
let saved: { scrollY: number; overflow: string; position: string; top: string; width: string; paddingRight: string } | null = null;

/** Keep the page behind an overlay still while it is open. Returns a release function. */
export function lockPageScroll(scrollY = window.scrollY): () => void {
  if (typeof document === 'undefined') return () => {};
  if (locks === 0) {
    const body = document.body;
    // Keep the layout width steady when the page scrollbar disappears.
    const scrollbarWidth = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
    saved = {
      scrollY,
      overflow: body.style.overflow,
      position: body.style.position,
      top: body.style.top,
      width: body.style.width,
      paddingRight: body.style.paddingRight,
    };
    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${saved.scrollY}px`;
    body.style.width = '100%';
    if (scrollbarWidth > 0) {
      const current = parseFloat(window.getComputedStyle(body).paddingRight) || 0;
      body.style.paddingRight = `${current + scrollbarWidth}px`;
    }
  }
  locks += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    locks = Math.max(0, locks - 1);
    if (locks === 0 && saved) {
      const body = document.body;
      const restore = saved;
      saved = null;
      body.style.overflow = restore.overflow;
      body.style.position = restore.position;
      body.style.top = restore.top;
      body.style.width = restore.width;
      body.style.paddingRight = restore.paddingRight;
      // Jump straight back to the old spot. Never animate this restore.
      window.scrollTo({ top: restore.scrollY, left: 0, behavior: 'instant' as ScrollBehavior });
    }
  };
}

/** Lock page scroll while active. Safe to nest with other overlays. */
export function usePageScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    return lockPageScroll();
  }, [active]);
}