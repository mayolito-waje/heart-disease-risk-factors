import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { RiskBand } from "../types";

const COLORS: Record<string, string> = {
  low: "#1F8A70",
  moderate: "#D99A2B",
  high: "#E4572E",
};

function useAnimatedNumber(target: number, duration = 850) {
  const [display, setDisplay] = useState(target);
  const fromRef = useRef(target);

  useEffect(() => {
    const from = fromRef.current;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (target - from) * eased);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        fromRef.current = target;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  return display;
}

interface Props {
  probability: number;
  band: RiskBand;
  size?: number;
}

export function RiskGauge({ probability, band, size = 236 }: Props) {
  const stroke = 14;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const color = COLORS[band.key] ?? COLORS.moderate;
  const animated = useAnimatedNumber(probability * 100);
  const offset = circumference * (1 - Math.min(Math.max(probability, 0), 1));

  return (
    <div
      className="gauge"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Estimated likelihood ${(probability * 100).toFixed(1)} percent, ${band.label}`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <defs>
          <linearGradient id="gauge-fill" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={color} stopOpacity="0.55" />
            <stop offset="100%" stopColor={color} />
          </linearGradient>
          <filter id="gauge-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(23, 34, 59, 0.08)"
          strokeWidth={stroke}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="url(#gauge-fill)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 1.15, ease: [0.22, 1, 0.36, 1] }}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          filter="url(#gauge-glow)"
        />
      </svg>
      <div className="gauge-center">
        <div className="gauge-number" style={{ color }}>
          {animated.toFixed(1)}
          <span>%</span>
        </div>
        <div className="gauge-caption">estimated likelihood</div>
        <div className={`band-pill band-${band.key}`}>{band.label}</div>
      </div>
    </div>
  );
}
