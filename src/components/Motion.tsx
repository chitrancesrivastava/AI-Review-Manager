import React, { useEffect, useRef, useState } from 'react';

export function useInViewOnce<T extends HTMLElement>(threshold = 0.12) {
  const ref = useRef<T | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold]);

  return { ref, visible };
}

export function ScrollProgressBar() {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)) : 0;
      setProgress(pct);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <div className="fixed top-0 left-0 right-0 z-50 h-[3px] bg-transparent pointer-events-none">
      <div
        className="h-full bg-gradient-to-r from-[#0D9488] via-[#2DD4BF] to-[#10B981] transition-[width] duration-150 ease-out shadow-[0_0_10px_rgba(45,212,191,0.7)]"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}

export function Reveal({
  children,
  className = '',
  delayMs = 0,
  direction = 'up',
}: {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
  direction?: 'up' | 'left' | 'right' | 'scale';
}) {
  const { ref, visible } = useInViewOnce<HTMLDivElement>(0.12);

  const hiddenTransform =
    direction === 'left'
      ? 'opacity-0 -translate-x-8'
      : direction === 'right'
        ? 'opacity-0 translate-x-8'
        : direction === 'scale'
          ? 'opacity-0 scale-95 translate-y-4'
          : 'opacity-0 translate-y-7';

  return (
    <div
      ref={ref}
      style={{
        transitionDelay: `${delayMs}ms`,
        transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
      }}
      className={`transition-all duration-700 ${
        visible ? 'opacity-100 translate-x-0 translate-y-0 scale-100' : hiddenTransform
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function AnimatedNumber({
  target,
  decimals = 0,
  suffix = '',
  prefix = '',
  durationMs = 1100,
}: {
  target: number;
  decimals?: number;
  suffix?: string;
  prefix?: string;
  durationMs?: number;
}) {
  const { ref, visible } = useInViewOnce<HTMLSpanElement>(0.2);
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!visible) return;
    let frameId = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(target * eased);
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        setValue(target);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [visible, target, durationMs]);

  return (
    <span ref={ref} className="tabular-nums">
      {prefix}
      {value.toFixed(decimals)}
      {suffix}
    </span>
  );
}

export function AnimatedProgressBar({
  percent,
  barClass = 'bg-gradient-to-r from-[#F59E0B] to-[#FBBF24]',
}: {
  percent: number;
  barClass?: string;
}) {
  const { ref, visible } = useInViewOnce<HTMLDivElement>(0.2);

  return (
    <div ref={ref} className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#E6F2EF]">
      <div
        className={`h-full rounded-full transition-all duration-1000 ease-out ${barClass}`}
        style={{ width: visible ? `${percent}%` : '0%' }}
      />
    </div>
  );
}
