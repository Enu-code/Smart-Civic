import { type ReactNode } from 'react';
import { motion, useInView } from 'framer-motion';
import { useRef } from 'react';
import { type LucideIcon } from 'lucide-react';
import AnimatedCounter from './AnimatedCounter';

interface StatsCardProps {
  title: string;
  value: number;
  prefix?: string;
  suffix?: string;
  icon: LucideIcon;
  trend?: { value: number; positive: boolean };
  color?: string;
  delay?: number;
  children?: ReactNode;
}

export default function StatsCard({ title, value, prefix, suffix, icon: Icon, trend, color = '#00e5a0', delay = 0 }: StatsCardProps) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true });

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 20 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.5, delay }}
      className="relative group"
    >
      <div
        className="bg-surface border border-border rounded-lg p-5 hover-lift hover-glow transition-all duration-300 overflow-hidden"
        style={{ '--hover-color': color } as React.CSSProperties}
      >
        {/* Accent line */}
        <div
          className="absolute top-0 left-0 right-0 h-[2px] opacity-60 group-hover:opacity-100 transition-opacity"
          style={{ background: `linear-gradient(90deg, ${color}, transparent)` }}
        />

        <div className="flex items-start justify-between mb-3">
          <div
            className="w-10 h-10 rounded-md flex items-center justify-center"
            style={{ background: `${color}15`, color }}
          >
            <Icon size={20} />
          </div>
          {trend && (
            <span
              className="text-xs font-mono px-2 py-1 rounded-md"
              style={{
                color: trend.positive ? '#00e5a0' : '#ff4757',
                background: trend.positive ? '#00e5a015' : '#ff475715',
              }}
            >
              {trend.positive ? '↑' : '↓'} {Math.abs(trend.value)}%
            </span>
          )}
        </div>

        <div className="text-2xl font-display font-bold text-text mb-1">
          <AnimatedCounter end={value} prefix={prefix} suffix={suffix} />
        </div>

        <p className="text-sm text-text-muted">{title}</p>
      </div>
    </motion.div>
  );
}
