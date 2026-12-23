import React, { useEffect, useState } from 'react';

interface TactileIconProps {
  active: boolean;
  triggerCount: number;
  accentColor?: string;
  className?: string;
}

/**
 * 1. Timer Dial Icon:
 * Sweeps the outer radial progress arc and swings the inner pointer hand
 * with post-tap continuation.
 */
export function TactileTimerIcon({
  active,
  triggerCount,
  accentColor = '#EA580C',
  className = 'h-5 w-5',
}: TactileIconProps) {
  const [pulse, setPulse] = useState(false);

  useEffect(() => {
    if (triggerCount === 0) return;
    setPulse(true);
    const id = setTimeout(() => setPulse(false), 760);
    return () => clearTimeout(id);
  }, [triggerCount]);

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Subtle outer dial track */}
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeOpacity="0.24"
      />
      {/* Sweeping active arc */}
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke={active ? 'currentColor' : 'currentColor'}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeDasharray="56.55"
        strokeDashoffset={pulse ? 12 : active ? 22 : 34}
        className="origin-center transition-all duration-700 ease-[cubic-bezier(0.22,1.28,0.36,1)] motion-safe-spring"
        style={{
          transform: pulse ? 'rotate(135deg)' : 'rotate(-90deg)',
        }}
      />
      {/* Center pivot dot */}
      <circle cx="12" cy="12" r="3.1" fill="currentColor" />
      {/* Radial sweeping hand */}
      <line
        x1="12"
        y1="12"
        x2="17.2"
        y2="16.2"
        stroke={active ? accentColor : 'currentColor'}
        strokeWidth="2"
        strokeLinecap="round"
        className="origin-[12px_12px] transition-transform duration-700 ease-[cubic-bezier(0.22,1.28,0.36,1)] motion-safe-spring"
        style={{
          transform: pulse
            ? 'rotate(360deg)'
            : active
              ? 'rotate(0deg)'
              : 'rotate(-28deg)',
        }}
      />
    </svg>
  );
}

/**
 * 2. Routines 2x2 Grid Icon:
 * Staggered domino pop across 4 rounded tiles with highlighted active accent tile.
 */
export function TactileRoutinesIcon({
  active,
  triggerCount,
  accentColor = '#EA580C',
  className = 'h-5 w-5',
}: TactileIconProps) {
  const [animating, setAnimating] = useState(false);

  useEffect(() => {
    if (triggerCount === 0) return;
    setAnimating(true);
    const id = setTimeout(() => setAnimating(false), 720);
    return () => clearTimeout(id);
  }, [triggerCount]);

  const tiles = [
    { x: 3.5, y: 3.5, delay: '0ms', isAccent: true },
    { x: 13, y: 3.5, delay: '65ms', isAccent: false },
    { x: 3.5, y: 13, delay: '120ms', isAccent: false },
    { x: 13, y: 13, delay: '180ms', isAccent: false },
  ];

  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      {tiles.map((tile, i) => (
        <rect
          key={i}
          x={tile.x}
          y={tile.y}
          width="7.5"
          height="7.5"
          rx="2"
          fill={tile.isAccent && active ? accentColor : 'currentColor'}
          className="transition-transform duration-500 ease-[cubic-bezier(0.22,1.35,0.36,1)] motion-safe-spring"
          style={{
            transformOrigin: `${tile.x + 3.75}px ${tile.y + 3.75}px`,
            transitionDelay: animating ? tile.delay : '0ms',
            transform: animating ? 'scale(1.18) rotate(8deg)' : 'scale(1) rotate(0deg)',
          }}
        />
      ))}
    </svg>
  );
}

/**
 * 3. Clock Instrument Icon:
 * Solid circular dial face with sweeping accent second-hand that continues ticking
 * smoothly after finger lift.
 */
export function TactileClockIcon({
  active,
  triggerCount,
  accentColor = '#EA580C',
  className = 'h-5 w-5',
}: TactileIconProps) {
  const [sweepDeg, setSweepDeg] = useState(0);

  useEffect(() => {
    if (triggerCount === 0) return;
    setSweepDeg((prev) => prev + 150);
  }, [triggerCount]);

  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <circle cx="12" cy="12" r="9.5" fill="currentColor" />
      {/* Hour & minute hands */}
      <path
        d="M12 12L9.2 9.4"
        stroke="rgba(15,23,42,0.85)"
        strokeWidth="1.9"
        strokeLinecap="round"
        className="dark:stroke-slate-950 stroke-white"
        style={{ stroke: 'var(--clock-hand-color, #ffffff)' }}
      />
      <path
        d="M12 12L12 7"
        strokeWidth="1.9"
        strokeLinecap="round"
        className="origin-[12px_12px] transition-transform duration-700 ease-[cubic-bezier(0.22,1.2,0.36,1)] motion-safe-spring"
        style={{
          stroke: 'var(--clock-hand-color, #ffffff)',
          transform: `rotate(${Math.round(sweepDeg * 0.15)}deg)`,
        }}
      />
      {/* Vivid sweeping second hand */}
      <line
        x1="12"
        y1="12"
        x2="16.8"
        y2="8.2"
        stroke={active ? accentColor : '#FB923C'}
        strokeWidth="1.8"
        strokeLinecap="round"
        className="origin-[12px_12px] transition-transform duration-700 ease-[cubic-bezier(0.22,1.28,0.36,1)] motion-safe-spring"
        style={{
          transform: `rotate(${sweepDeg}deg)`,
        }}
      />
      <circle cx="12" cy="12" r="1.4" fill={active ? accentColor : '#FB923C'} />
    </svg>
  );
}

/**
 * 4. Serrated Rotary Settings Dial Icon:
 * Scalloped mechanical knob with an accent indicator pill that rotates with
 * tactile spring overshoot on every tap.
 */
export function TactileSettingsIcon({
  active,
  triggerCount,
  accentColor = '#EA580C',
  className = 'h-5 w-5',
}: TactileIconProps) {
  const [angle, setAngle] = useState(28);

  useEffect(() => {
    if (triggerCount === 0) return;
    setAngle((prev) => prev + 68);
  }, [triggerCount]);

  // 16-tooth knurled dial path centered at (12, 12)
  const teeth = 16;
  const points: string[] = [];
  for (let i = 0; i < teeth * 2; i++) {
    const r = i % 2 === 0 ? 10 : 8.7;
    const theta = (i * Math.PI) / teeth;
    const x = (12 + r * Math.cos(theta)).toFixed(2);
    const y = (12 + r * Math.sin(theta)).toFixed(2);
    points.push(`${i === 0 ? 'M' : 'L'}${x} ${y}`);
  }
  const dialPath = `${points.join(' ')} Z`;

  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <g
        className="origin-[12px_12px] transition-transform duration-700 ease-[cubic-bezier(0.22,1.3,0.36,1)] motion-safe-spring"
        style={{ transform: `rotate(${angle}deg)` }}
      >
        <path d={dialPath} fill="currentColor" />
        {/* Indicator notch near top edge */}
        <rect
          x="11"
          y="4.3"
          width="2"
          height="4.4"
          rx="1"
          fill={active ? accentColor : '#FB923C'}
        />
      </g>
    </svg>
  );
}

/* ============================================================================
 * Modern Rounded Geometric Finance Navbar Icons (Dual-Tone + Active Spring)
 * Designed for crisp 22px legibility in both Light & Dark Liquid Glass docks.
 * ============================================================================ */

export function NavHomeIcon({
  active,
  triggerCount,
  accentColor = '#0ea5e9',
  className = 'h-[22px] w-[22px]',
}: TactileIconProps) {
  const [pop, setPop] = useState(false);

  useEffect(() => {
    if (triggerCount === 0) return;
    setPop(true);
    const id = setTimeout(() => setPop(false), 380);
    return () => clearTimeout(id);
  }, [triggerCount]);

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`${className} transition-transform duration-300 ease-[cubic-bezier(0.22,1.45,0.36,1)] motion-safe-spring`}
      style={{ transform: pop ? 'scale(1.16) translateY(-1px)' : 'scale(1)' }}
    >
      <path
        d="M4.2 10.6 10.75 4.8a1.9 1.9 0 0 1 2.5 0l6.55 5.8c.44.39.7.95.7 1.54V18a3 3 0 0 1-3 3H6.5a3 3 0 0 1-3-3v-5.86c0-.59.26-1.15.7-1.54Z"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.16 : 0}
        stroke="currentColor"
        strokeWidth={active ? 2.1 : 1.75}
        strokeLinejoin="round"
      />
      <rect
        x="9.5"
        y="13.5"
        width="5"
        height="7"
        rx="2.2"
        fill={active ? accentColor : 'none'}
        stroke={active ? accentColor : 'currentColor'}
        strokeWidth={active ? 1.2 : 1.65}
      />
    </svg>
  );
}

export function NavActivityIcon({
  active,
  triggerCount,
  accentColor = '#0ea5e9',
  className = 'h-[22px] w-[22px]',
}: TactileIconProps) {
  const [pop, setPop] = useState(false);

  useEffect(() => {
    if (triggerCount === 0) return;
    setPop(true);
    const id = setTimeout(() => setPop(false), 380);
    return () => clearTimeout(id);
  }, [triggerCount]);

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`${className} transition-transform duration-300 ease-[cubic-bezier(0.22,1.45,0.36,1)] motion-safe-spring`}
      style={{ transform: pop ? 'scale(1.16) rotate(-4deg)' : 'scale(1)' }}
    >
      <rect
        x="4"
        y="4"
        width="16"
        height="16"
        rx="5"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.14 : 0}
        stroke="currentColor"
        strokeWidth={active ? 2.1 : 1.75}
      />
      <path
        d="M8.5 9.5h7"
        stroke={active ? accentColor : 'currentColor'}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M8.5 14.5h4.2"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <circle cx="15.8" cy="14.5" r="1.4" fill={active ? accentColor : 'currentColor'} />
    </svg>
  );
}

export function NavStatsIcon({
  active,
  triggerCount,
  accentColor = '#0ea5e9',
  className = 'h-[22px] w-[22px]',
}: TactileIconProps) {
  const [pop, setPop] = useState(false);

  useEffect(() => {
    if (triggerCount === 0) return;
    setPop(true);
    const id = setTimeout(() => setPop(false), 420);
    return () => clearTimeout(id);
  }, [triggerCount]);

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="4"
        y="12.5"
        width="4"
        height="7.5"
        rx="2"
        fill="currentColor"
        fillOpacity={active ? 0.35 : 0.2}
        stroke="currentColor"
        strokeWidth={active ? 1.6 : 1.5}
        className="origin-bottom transition-transform duration-300 ease-[cubic-bezier(0.22,1.4,0.36,1)] motion-safe-spring"
        style={{ transform: pop ? 'scaleY(1.22)' : 'scaleY(1)' }}
      />
      <rect
        x="10"
        y="8.5"
        width="4"
        height="11.5"
        rx="2"
        fill={active ? accentColor : 'currentColor'}
        fillOpacity={active ? 0.95 : 0.2}
        stroke={active ? accentColor : 'currentColor'}
        strokeWidth={active ? 1.4 : 1.5}
        className="origin-bottom transition-transform duration-300 delay-75 ease-[cubic-bezier(0.22,1.4,0.36,1)] motion-safe-spring"
        style={{ transform: pop ? 'scaleY(1.18)' : 'scaleY(1)' }}
      />
      <rect
        x="16"
        y="5"
        width="4"
        height="15"
        rx="2"
        fill="currentColor"
        fillOpacity={active ? 0.9 : 0.2}
        stroke="currentColor"
        strokeWidth={active ? 1.6 : 1.5}
        className="origin-bottom transition-transform duration-300 delay-100 ease-[cubic-bezier(0.22,1.4,0.36,1)] motion-safe-spring"
        style={{ transform: pop ? 'scaleY(1.1)' : 'scaleY(1)' }}
      />
    </svg>
  );
}

export function NavAccountIcon({
  active,
  triggerCount,
  accentColor = '#0ea5e9',
  className = 'h-[22px] w-[22px]',
}: TactileIconProps) {
  const [pop, setPop] = useState(false);

  useEffect(() => {
    if (triggerCount === 0) return;
    setPop(true);
    const id = setTimeout(() => setPop(false), 380);
    return () => clearTimeout(id);
  }, [triggerCount]);

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`${className} transition-transform duration-300 ease-[cubic-bezier(0.22,1.45,0.36,1)] motion-safe-spring`}
      style={{ transform: pop ? 'scale(1.15)' : 'scale(1)' }}
    >
      <circle
        cx="12"
        cy="8.3"
        r="3.8"
        fill={active ? accentColor : 'none'}
        stroke={active ? accentColor : 'currentColor'}
        strokeWidth={active ? 1.6 : 1.75}
      />
      <path
        d="M5 19.2c.8-3.3 3.6-5.2 7-5.2s6.2 1.9 7 5.2"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.14 : 0}
        stroke="currentColor"
        strokeWidth={active ? 2.1 : 1.75}
        strokeLinecap="round"
      />
    </svg>
  );
}

