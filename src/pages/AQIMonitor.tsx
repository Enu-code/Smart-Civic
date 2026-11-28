import { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer
} from 'recharts';
import { Wind, AlertTriangle, Heart, ThermometerSun, Droplets, TrendingUp, ChevronLeft, ChevronRight } from 'lucide-react';
import { mockAQIZones, aqiColors, getAQICategory } from '../data/mockAQI';
import type { AQIZone } from '../data/mockAQI';
import { useRealAQI } from '../hooks/useRealAQI';
import AnimatedCounter from '../components/ui/AnimatedCounter';
import '../styles/AQIMonitor.css';

const chartTooltipStyle = {
  backgroundColor: '#161b22',
  border: '1px solid #30363d',
  borderRadius: '6px',
  color: '#e6edf3',
  fontSize: '10px',
  padding: '8px',
};

const daysOfWeek = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const hours = Array.from({ length: 24 }, (_, i) => `${i}:00`);

export default function AQIMonitor() {
  const { loading, error, userZone, weather } = useRealAQI();
  const activeZones = userZone ? [userZone, ...mockAQIZones] : mockAQIZones;
  const [selectedZone, setSelectedZone] = useState<AQIZone>(activeZones[0]);
  const scrollerRef = useRef<HTMLDivElement>(null);

  // Update selected zone when user location is fetched
  useEffect(() => {
    if (userZone) {
      setSelectedZone(userZone);
    }
  }, [userZone]);

  if (loading) {
    return (
      <div className="aqi-container" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', color: 'var(--color-text)' }}>
        <p>Loading real-time air quality data for your location...</p>
      </div>
    );
  }

  const currentCityZone = userZone || mockAQIZones[0];
  const cityCategory = currentCityZone.category;
  const cityColor = aqiColors[cityCategory];
  const currentCityAQI = currentCityZone.currentAQI;
  const cityName = currentCityZone.name;

  const scroll = (direction: 'left' | 'right') => {
    if (scrollerRef.current) {
      const scrollAmount = direction === 'left' ? -162 : 162;
      scrollerRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const hourlyData = selectedZone.hourlyTrend.map((val, i) => ({
    time: hours[i],
    aqi: val,
  }));

  const forecastData = selectedZone.weeklyForecast.slice(0, 5).map((val, i) => ({
    day: daysOfWeek[i],
    aqi: val,
    category: getAQICategory(val),
  }));

  const pollutantData = [
    { name: 'PM2.5', value: selectedZone.pollutants.pm25, unit: 'µg/m³', safe: 60, color: '#ff4757' },
    { name: 'PM10', value: selectedZone.pollutants.pm10, unit: 'µg/m³', safe: 100, color: '#f97316' },
    { name: 'O₃', value: selectedZone.pollutants.o3, unit: 'ppb', safe: 50, color: '#3b82f6' },
    { name: 'NO₂', value: selectedZone.pollutants.no2, unit: 'ppb', safe: 40, color: '#a78bfa' },
    { name: 'SO₂', value: selectedZone.pollutants.so2, unit: 'ppb', safe: 20, color: '#f5a623' },
    { name: 'CO', value: selectedZone.pollutants.co, unit: 'mg/m³', safe: 2, color: '#06b6d4' },
  ];

  return (
    <div className="aqi-container">
      {/* Header */}
      <div className="aqi-header">
        <motion.h1
          className="aqi-title"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          Air Quality Monitor
        </motion.h1>
        <p className="aqi-subtitle">Real-time AQI tracking across city zones</p>
      </div>

      {/* City Overview */}
      <motion.div
        className="aqi-card"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div className="aqi-overview-layout">
          {/* AQI Gauge */}
          <div className="aqi-dial-container">
            <div
              className="aqi-dial"
              style={{
                background: `conic-gradient(${cityColor} ${currentCityAQI / 5}deg, #1c2333 0deg)`,
              }}
            >
              <div className="aqi-dial-inner">
                <span className="aqi-dial-value" style={{ color: cityColor }}>
                  <AnimatedCounter end={currentCityAQI} />
                </span>
                <span className="aqi-dial-label">AQI</span>
              </div>
            </div>
            <p className="aqi-dial-category" style={{ color: cityColor }}>
              {cityCategory}
            </p>
            <p className="weather-label">City Average</p>
          </div>

          {/* Info */}
          <div>
            <p className="aqi-overview-text">
              {cityName} is currently experiencing {cityCategory.toLowerCase()} air quality conditions.
              {currentCityAQI > 150
                ? ' Sensitive groups should limit outdoor activities. Elevated pollution levels detected.'
                : ' General outdoor activities are safe for most individuals.'}
            </p>
            
            <div className="aqi-weather-grid">
              <div className="weather-item">
                <ThermometerSun size={16} color="#f5a623" />
                <p className="weather-val">{weather?.temperature ?? 38}°C</p>
                <p className="weather-label">Temp</p>
              </div>
              <div className="weather-item">
                <Droplets size={16} color="#3b82f6" />
                <p className="weather-val">{weather?.humidity ?? 62}%</p>
                <p className="weather-label">Humidity</p>
              </div>
              <div className="weather-item">
                <Wind size={16} color="#00e5a0" />
                <p className="weather-val">{weather?.windSpeed ?? 12} <span style={{ fontSize: '10px' }}>km/h</span></p>
                <p className="weather-label">Wind</p>
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Zone Scroller */}
      <div className="zone-section">
        <div className="zone-header">
          <h3 className="section-title" style={{ marginBottom: 0 }}>
            <Wind size={16} color="#00e5a0" />
            Zone-wise AQI
          </h3>
          <div className="scroller-arrows">
            <button
              onClick={() => scroll('left')}
              className="arrow-btn"
              aria-label="Scroll Left"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              onClick={() => scroll('right')}
              className="arrow-btn"
              aria-label="Scroll Right"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
        <div className="zone-scroller" ref={scrollerRef}>
          {activeZones.map((zone) => {
            const color = aqiColors[zone.category];
            const isSelected = zone.id === selectedZone.id;
            return (
              <motion.button
                key={zone.id}
                onClick={() => setSelectedZone(zone)}
                className={`zone-card ${isSelected ? 'selected' : ''}`}
                style={{
                  background: isSelected ? `${color}15` : 'var(--color-surface)',
                  borderColor: isSelected ? color : 'var(--color-border)',
                }}
                whileTap={{ scale: 0.95 }}
              >
                <div className="zone-aqi-header">
                  <span className="zone-aqi-val" style={{ color }}>{zone.currentAQI}</span>
                  <div className="zone-pulse" style={{ background: color }} />
                </div>
                <p className="zone-name">{zone.name}</p>
                <p className="zone-cat" style={{ color }}>{zone.category}</p>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* 24-Hour Trend */}
      <motion.div
        className="aqi-card"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        key={selectedZone.id + '-trend'}
      >
        <h3 className="section-title">
          24-Hour Trend — {selectedZone.name}
        </h3>
        <div style={{ width: '100%', height: '180px', marginLeft: '-15px' }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={hourlyData}>
              <defs>
                <linearGradient id="aqiGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={aqiColors[selectedZone.category]} stopOpacity={0.4} />
                  <stop offset="100%" stopColor={aqiColors[selectedZone.category]} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#30363d" vertical={false} />
              <XAxis dataKey="time" tick={{ fill: '#8b949e', fontSize: 10 }} interval="preserveStartEnd" axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#8b949e', fontSize: 10 }} axisLine={false} tickLine={false} domain={['dataMin - 10', 'dataMax + 10']} />
              <Tooltip contentStyle={chartTooltipStyle} />
              <Area type="monotone" dataKey="aqi" stroke={aqiColors[selectedZone.category]} fill="url(#aqiGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </motion.div>

      {/* Pollutant Breakdown */}
      <motion.div
        className="aqi-card"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        key={selectedZone.id + '-pollutants'}
      >
        <h3 className="section-title">
          Pollutant Levels — {selectedZone.name}
        </h3>
        <div className="pollutant-list">
          {pollutantData.map((p) => {
            const pct = Math.min((p.value / (p.safe * 3)) * 100, 100);
            const overLimit = p.value > p.safe;
            return (
              <div key={p.name}>
                <div className="pollutant-header">
                  <span className="pollutant-name">{p.name}</span>
                  <span className="pollutant-val">
                    <span style={{ color: overLimit ? 'var(--color-danger)' : 'var(--color-teal)' }}>{p.value}</span>
                    <span style={{ color: 'var(--color-text-dim)' }}> / {p.safe} {p.unit}</span>
                  </span>
                </div>
                <div className="pollutant-track">
                  <motion.div
                    className="pollutant-fill"
                    style={{ background: overLimit ? 'var(--color-danger)' : p.color }}
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.8, delay: 0.2 }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </motion.div>

      {/* 5-Day Forecast */}
      <motion.div
        className="aqi-card"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h3 className="section-title">
          <TrendingUp size={16} color="#00e5a0" />
          5-Day Forecast
        </h3>
        <div className="forecast-scroller">
          {forecastData.map((d) => {
            const color = aqiColors[d.category];
            return (
              <div key={d.day} className="forecast-card">
                <p className="forecast-day">{d.day}</p>
                <div
                  className="forecast-box"
                  style={{ background: `${color}15` }}
                >
                  <span className="forecast-val" style={{ color }}>{d.aqi}</span>
                </div>
                <p className="forecast-cat" style={{ color }}>{d.category.slice(0, 3)}</p>
              </div>
            );
          })}
        </div>
      </motion.div>

      {/* Health Recommendations */}
      <motion.div
        className="aqi-card"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h3 className="section-title">
          <Heart size={16} color="#ff4757" />
          Health Recommendations
        </h3>
        
        <div className="health-advice">
          <AlertTriangle size={20} color="#f5a623" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div className="health-text">
            <strong>{selectedZone.name}</strong>
            {selectedZone.healthAdvice}
          </div>
        </div>

        <div className="guidelines-box">
          <p className="guidelines-title">General Guidelines</p>
          <div className="guideline-item">
            <div className="guideline-dot" /> 
            <span>Wear N95 masks in poor AQI zones</span>
          </div>
          <div className="guideline-item">
            <div className="guideline-dot" /> 
            <span>Use air purifiers in indoor spaces</span>
          </div>
          <div className="guideline-item">
            <div className="guideline-dot" /> 
            <span>Avoid outdoor exercise during peak hours</span>
          </div>
          <div className="guideline-item">
            <div className="guideline-dot" /> 
            <span>Keep windows closed in high-pollution areas</span>
          </div>
        </div>

        <p className="dominant-pollutant">
          Dominant Pollutant: <span style={{ color: 'var(--color-amber)' }}>{selectedZone.dominantPollutant}</span>
        </p>
      </motion.div>
    </div>
  );
}
