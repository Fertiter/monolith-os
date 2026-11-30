import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export function useFloatingPopover(
  estWidth: number,
  estHeight: number,
  align: 'left' | 'right' = 'left'
) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const updateCoords = useCallback(() => {
    const trig = triggerRef.current;
    if (!trig) return;
    const r = trig.getBoundingClientRect();
    const popEl = popoverRef.current;
    const popW = popEl?.offsetWidth || estWidth;
    const popH = popEl?.offsetHeight || estHeight;
    const gap = 6;
    const pad = 12;

    const spaceBelow = window.innerHeight - r.bottom - pad;
    const spaceAbove = r.top - pad;

    let top = r.bottom + gap;
    if (spaceBelow < popH && spaceAbove > spaceBelow) {
      top = Math.max(pad, r.top - popH - gap);
    }
    if (top + popH > window.innerHeight - pad) {
      top = Math.max(pad, window.innerHeight - pad - popH);
    }

    let left = align === 'right' ? r.right - popW : r.left;
    left = Math.max(pad, Math.min(window.innerWidth - popW - pad, left));
    setCoords({ top: Math.round(top), left: Math.round(left) });
  }, [estWidth, estHeight, align]);

  useLayoutEffect(() => {
    if (!open) return;
    updateCoords();
  }, [open, updateCoords]);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: Event) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onReflow = (e?: Event) => {
      if (e?.target && popoverRef.current?.contains(e.target as Node)) return;
      updateCoords();
    };

    document.addEventListener('pointerdown', onDocDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onReflow);
    window.addEventListener('scroll', onReflow, true);
    return () => {
      document.removeEventListener('pointerdown', onDocDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onReflow);
      window.removeEventListener('scroll', onReflow, true);
    };
  }, [open, updateCoords]);

  return { open, setOpen, triggerRef, popoverRef, coords };
}
