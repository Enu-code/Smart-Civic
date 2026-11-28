import { type ReactNode } from 'react';
import { motion, useInView } from 'framer-motion';
import { useRef } from 'react';
import { type LucideIcon } from 'lucide-react';
import AnimatedCounter from './AnimatedCounter';
import '../../styles/StatsCard.css';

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
      className="stats-card-wrapper"
    >
      <div
        className="stats-card"
        style={{ '--card-color': color } as React.CSSProperties}
      >
        {/* Accent line */}
        <div
          className="stats-card-accent"
          style={{ background: `linear-gradient(90deg, ${color}, transparent)` }}
        />

        <div className="stats-card-header">
          <div
            className="stats-card-icon"
            style={{ background: `${color}15`, color }}
          >
            <Icon size={20} />
          </div>
          {trend && (
            <span
              className={`stats-card-trend ${trend.positive ? 'positive' : 'negative'}`}
            >
              {trend.positive ? '↑' : '↓'} {Math.abs(trend.value)}%
            </span>
          )}
        </div>

        <div className="stats-card-content">
          <div className="stats-card-value">
            <AnimatedCounter end={value} prefix={prefix} suffix={suffix} />
          </div>
          <p className="stats-card-title">{title}</p>
        </div>
      </div>
    </motion.div>
  );
}
