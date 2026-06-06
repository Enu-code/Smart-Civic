import { motion } from 'framer-motion';
import { Link, useNavigate, Navigate } from 'react-router-dom';
import {
  FileWarning, BarChart3, Wind, Trophy, MapPin,
  ArrowRight, Zap, Brain, ShieldCheck, TrendingUp,
  Trash2, Construction, Droplets, Lightbulb, ChevronRight
} from 'lucide-react';
import AnimatedCounter from '../components/ui/AnimatedCounter';
import { useApp } from '../context/AppContext';

const features = [
  {
    icon: FileWarning,
    title: 'Smart Complaint System',
    description: 'AI-powered auto-categorization, severity prediction, and intelligent department routing.',
    color: '#00e5a0',
    link: '/report',
  },
  {
    icon: BarChart3,
    title: 'Admin Intelligence',
    description: 'Real-time dashboards with heatmaps, predictive analytics, and performance tracking.',
    color: '#3b82f6',
    link: '/admin',
  },
  {
    icon: Wind,
    title: 'AQI Monitoring',
    description: 'Live air quality tracking, pollutant breakdowns, health advisories, and 7-day forecasts.',
    color: '#f5a623',
    link: '/aqi',
  },
  {
    icon: Trophy,
    title: 'Gamification',
    description: 'Reward points, badges, leaderboards, and Green Citizen awards to drive engagement.',
    color: '#a78bfa',
    link: '/leaderboard',
  },
];

const stats = [
  { label: 'Complaints Resolved', value: 15420, suffix: '+' },
  { label: 'Active Citizens', value: 48200, suffix: '+' },
  { label: 'City Zones Monitored', value: 124, suffix: '' },
  { label: 'Avg. Resolution Time', value: 48, suffix: 'h' },
];

const steps = [
  { icon: MapPin, title: 'Report', description: 'Snap a photo, tag location, describe the issue.' },
  { icon: Brain, title: 'AI Analyzes', description: 'Auto-categorize, detect duplicates, set priority.' },
  { icon: Zap, title: 'Resolved', description: 'Routed to the right department, tracked to resolution.' },
];

const categories = [
  { icon: Trash2, name: 'Garbage', count: 4250, color: '#84cc16' },
  { icon: Construction, name: 'Potholes', count: 3180, color: '#f97316' },
  { icon: Droplets, name: 'Water Issues', count: 2940, color: '#3b82f6' },
  { icon: Lightbulb, name: 'Streetlights', count: 1820, color: '#f5a623' },
];

const containerVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.1 } },
};

const itemVariants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: 'easeOut' as const } },
};

export default function Landing() {
  const { state } = useApp();
  const navigate = useNavigate();

  // Mobile App Bypass: Citizens go straight to dashboard
  if (state.role === 'citizen') {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="-m-6">
      {/* ═══ HERO ═══ */}
      <section className="relative min-h-[85vh] flex items-center justify-center overflow-hidden">
        {/* Grid background */}
        <div className="absolute inset-0 bg-grid animate-grid-scroll opacity-40" />
        {/* Radial gradient */}
        <div className="absolute inset-0 bg-radial-teal" />
        <div className="absolute inset-0 bg-radial-void" />

        {/* Floating complaint cards */}
        <motion.div
          className="absolute top-[15%] left-[8%] glass rounded-lg p-3 max-w-[200px] animate-float hidden lg:block"
          initial={{ opacity: 0, x: -40 }}
          animate={{ opacity: 0.6, x: 0 }}
          transition={{ delay: 1.2, duration: 1 }}
        >
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-danger animate-pulse" />
            <span className="text-[10px] font-mono text-danger">CRITICAL</span>
          </div>
          <p className="text-xs text-text-muted">Pothole on MG Road causing accidents</p>
        </motion.div>

        <motion.div
          className="absolute top-[25%] right-[6%] glass rounded-lg p-3 max-w-[200px] hidden lg:block"
          style={{ animationDelay: '2s' }}
          initial={{ opacity: 0, x: 40 }}
          animate={{ opacity: 0.6, x: 0 }}
          transition={{ delay: 1.5, duration: 1 }}
        >
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-teal" />
            <span className="text-[10px] font-mono text-teal">RESOLVED</span>
          </div>
          <p className="text-xs text-text-muted">Sewage overflow in Munirka fixed ✓</p>
        </motion.div>

        <motion.div
          className="absolute bottom-[20%] left-[12%] glass rounded-lg p-3 max-w-[200px] hidden lg:block"
          style={{ animationDelay: '4s' }}
          initial={{ opacity: 0, x: -40 }}
          animate={{ opacity: 0.5, x: 0 }}
          transition={{ delay: 1.8, duration: 1 }}
        >
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-amber" />
            <span className="text-[10px] font-mono text-amber">AQI 287</span>
          </div>
          <p className="text-xs text-text-muted">Anand Vihar — Poor air quality alert</p>
        </motion.div>

        {/* Hero content */}
        <motion.div
          className="relative z-10 text-center px-6 max-w-4xl"
          variants={containerVariants}
          initial="hidden"
          animate="visible"
        >
          <motion.div variants={itemVariants} className="mb-6">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full glass-teal text-xs font-mono text-teal tracking-wider uppercase">
              <ShieldCheck size={14} />
              AI-Powered Urban Governance
            </span>
          </motion.div>

          <motion.h1
            variants={itemVariants}
            className="text-5xl md:text-7xl font-display font-extrabold leading-[1.1] mb-6"
          >
            <span className="text-text">Transforming Civic</span>
            <br />
            <span className="text-text">Complaints into </span>
            <span className="text-gradient-teal">Smart City</span>
            <br />
            <span className="text-gradient-teal">Solutions</span>
          </motion.h1>

          <motion.p
            variants={itemVariants}
            className="text-lg md:text-xl text-text-muted max-w-2xl mx-auto mb-10 leading-relaxed"
          >
            Report issues instantly. Let AI prioritize and route them.
            Track resolution in real-time. Build a cleaner, safer city together.
          </motion.p>

          <motion.div variants={itemVariants} className="flex flex-wrap items-center justify-center gap-4">
            <Link
              to="/report"
              className="group inline-flex items-center gap-2 px-8 py-3.5 bg-teal text-void font-display font-bold text-sm rounded-md glow-teal-strong hover:brightness-110 transition-all duration-300"
            >
              Report an Issue
              <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
            </Link>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 px-8 py-3.5 glass text-text font-display font-semibold text-sm rounded-md hover:bg-surface/80 transition-all duration-300"
            >
              View Dashboard
            </Link>
          </motion.div>
        </motion.div>

        {/* Scan line effect */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div
            className="absolute left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-teal/20 to-transparent"
            style={{ animation: 'scan-line 8s linear infinite' }}
          />
        </div>
      </section>

      {/* ═══ STATS ═══ */}
      <section className="relative py-16 border-y border-border bg-deep">
        <div className="max-w-6xl mx-auto px-6">
          <motion.div
            className="grid grid-cols-2 md:grid-cols-4 gap-8"
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
          >
            {stats.map((stat, i) => (
              <motion.div key={stat.label} variants={itemVariants} className="text-center">
                <div className="text-3xl md:text-4xl font-display font-extrabold text-teal mb-1">
                  <AnimatedCounter end={stat.value} suffix={stat.suffix} />
                </div>
                <p className="text-sm text-text-muted">{stat.label}</p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ═══ FEATURES ═══ */}
      <section className="relative py-24 bg-void">
        <div className="absolute inset-0 bg-dots opacity-30" />
        <div className="relative max-w-6xl mx-auto px-6">
          <motion.div
            className="text-center mb-16"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <span className="text-xs font-mono text-teal uppercase tracking-widest mb-3 block">Platform Modules</span>
            <h2 className="text-3xl md:text-4xl font-display font-bold text-text mb-4">
              Everything You Need for
              <span className="text-gradient-teal"> Smart Governance</span>
            </h2>
            <p className="text-text-muted max-w-xl mx-auto">
              Four integrated modules working together to transform how cities manage urban challenges.
            </p>
          </motion.div>

          <motion.div
            className="grid md:grid-cols-2 gap-6"
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
          >
            {features.map((feat) => (
              <motion.div key={feat.title} variants={itemVariants}>
                <Link
                  to={feat.link}
                  className="group block bg-surface border border-border rounded-lg p-6 hover-lift transition-all duration-300 relative overflow-hidden"
                >
                  {/* Accent top line */}
                  <div
                    className="absolute top-0 left-0 right-0 h-[2px] opacity-40 group-hover:opacity-100 transition-opacity"
                    style={{ background: `linear-gradient(90deg, ${feat.color}, transparent)` }}
                  />

                  <div className="flex items-start gap-4">
                    <div
                      className="w-12 h-12 rounded-lg flex items-center justify-center flex-shrink-0 transition-transform group-hover:scale-110"
                      style={{ background: `${feat.color}15`, color: feat.color }}
                    >
                      <feat.icon size={24} />
                    </div>
                    <div className="flex-1">
                      <h3 className="text-lg font-display font-semibold text-text mb-2 group-hover:text-teal transition-colors flex items-center gap-2">
                        {feat.title}
                        <ChevronRight size={16} className="opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
                      </h3>
                      <p className="text-sm text-text-muted leading-relaxed">{feat.description}</p>
                    </div>
                  </div>
                </Link>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ═══ HOW IT WORKS ═══ */}
      <section className="relative py-24 bg-deep border-y border-border">
        <div className="max-w-4xl mx-auto px-6">
          <motion.div
            className="text-center mb-16"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <span className="text-xs font-mono text-teal uppercase tracking-widest mb-3 block">How It Works</span>
            <h2 className="text-3xl md:text-4xl font-display font-bold text-text">
              Three Steps to a
              <span className="text-gradient-teal"> Smarter City</span>
            </h2>
          </motion.div>

          <motion.div
            className="grid md:grid-cols-3 gap-8 relative"
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
          >
            {/* Connecting line */}
            <div className="absolute top-12 left-[20%] right-[20%] h-[1px] bg-gradient-to-r from-teal/40 via-teal/20 to-teal/40 hidden md:block" />

            {steps.map((step, i) => (
              <motion.div key={step.title} variants={itemVariants} className="text-center relative">
                <div className="w-24 h-24 mx-auto mb-6 rounded-xl bg-surface border border-border flex items-center justify-center relative glow-teal">
                  <step.icon size={32} className="text-teal" />
                  <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-teal text-void text-xs font-bold flex items-center justify-center font-mono">
                    {i + 1}
                  </span>
                </div>
                <h3 className="text-lg font-display font-semibold text-text mb-2">{step.title}</h3>
                <p className="text-sm text-text-muted">{step.description}</p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ═══ CATEGORIES ═══ */}
      <section className="relative py-24 bg-void">
        <div className="max-w-6xl mx-auto px-6">
          <motion.div
            className="text-center mb-16"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <span className="text-xs font-mono text-teal uppercase tracking-widest mb-3 block">Issue Categories</span>
            <h2 className="text-3xl md:text-4xl font-display font-bold text-text mb-4">
              Report <span className="text-gradient-teal">Any Urban Issue</span>
            </h2>
          </motion.div>

          <motion.div
            className="grid grid-cols-2 md:grid-cols-4 gap-4"
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
          >
            {categories.map((cat) => (
              <motion.div
                key={cat.name}
                variants={itemVariants}
                className="bg-surface border border-border rounded-lg p-5 text-center hover-lift hover-glow transition-all duration-300 group cursor-pointer"
              >
                <div
                  className="w-14 h-14 mx-auto mb-4 rounded-lg flex items-center justify-center transition-transform group-hover:scale-110"
                  style={{ background: `${cat.color}15`, color: cat.color }}
                >
                  <cat.icon size={26} />
                </div>
                <h4 className="text-sm font-display font-semibold text-text mb-1">{cat.name}</h4>
                <p className="text-xs text-text-dim font-mono">
                  <AnimatedCounter end={cat.count} suffix=" reports" />
                </p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ═══ CTA ═══ */}
      <section className="relative py-24 bg-deep border-t border-border">
        <div className="absolute inset-0 bg-radial-teal opacity-50" />
        <motion.div
          className="relative max-w-2xl mx-auto text-center px-6"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8 }}
        >
          <h2 className="text-3xl md:text-4xl font-display font-bold text-text mb-4">
            Ready to Make Your City <span className="text-gradient-teal">Smarter</span>?
          </h2>
          <p className="text-text-muted mb-8">
            Join thousands of citizens using CivicSense AI to build better urban spaces.
          </p>
          <Link
            to="/report"
            className="group inline-flex items-center gap-2 px-10 py-4 bg-teal text-void font-display font-bold text-base rounded-md glow-teal-strong hover:brightness-110 transition-all duration-300"
          >
            Start Reporting
            <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
          </Link>
        </motion.div>
      </section>

      {/* ═══ FOOTER ═══ */}
      <footer className="bg-void border-t border-border py-8 px-6">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className="text-teal" />
            <span className="text-sm font-display font-semibold text-text">CivicSense AI</span>
            <span className="text-xs text-text-dim">© 2026</span>
          </div>
          <div className="flex items-center gap-6 text-xs text-text-muted">
            <span className="hover:text-teal cursor-pointer transition-colors">Privacy Policy</span>
            <span className="hover:text-teal cursor-pointer transition-colors">Terms of Service</span>
            <span className="hover:text-teal cursor-pointer transition-colors">Contact</span>
            <span className="hover:text-teal cursor-pointer transition-colors">API Docs</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
