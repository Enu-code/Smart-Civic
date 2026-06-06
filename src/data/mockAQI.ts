export interface AQIZone {
  id: string;
  name: string;
  lat: number;
  lng: number;
  currentAQI: number;
  category: AQICategory;
  pollutants: Pollutants;
  hourlyTrend: number[];
  weeklyForecast: number[];
  healthAdvice: string;
  dominantPollutant: string;
}

export interface Pollutants {
  pm25: number;
  pm10: number;
  o3: number;
  no2: number;
  so2: number;
  co: number;
}

export type AQICategory = 'Good' | 'Satisfactory' | 'Moderate' | 'Poor' | 'Very Poor' | 'Severe';

export const aqiColors: Record<AQICategory, string> = {
  'Good': '#00e5a0',
  'Satisfactory': '#84cc16',
  'Moderate': '#f5a623',
  'Poor': '#f97316',
  'Very Poor': '#ff4757',
  'Severe': '#9333ea',
};

export const aqiRanges: { category: AQICategory; min: number; max: number; description: string }[] = [
  { category: 'Good', min: 0, max: 50, description: 'Air quality is satisfactory. Minimal health risk.' },
  { category: 'Satisfactory', min: 51, max: 100, description: 'Acceptable quality. May affect sensitive individuals.' },
  { category: 'Moderate', min: 101, max: 200, description: 'May cause breathing discomfort to sensitive people.' },
  { category: 'Poor', min: 201, max: 300, description: 'Breathing discomfort likely. Avoid prolonged outdoor activity.' },
  { category: 'Very Poor', min: 301, max: 400, description: 'Respiratory illness with prolonged exposure. Limit outdoor activity.' },
  { category: 'Severe', min: 401, max: 500, description: 'Health emergency. Stay indoors, use air purifiers.' },
];

export function getAQICategory(aqi: number): AQICategory {
  if (aqi <= 50) return 'Good';
  if (aqi <= 100) return 'Satisfactory';
  if (aqi <= 200) return 'Moderate';
  if (aqi <= 300) return 'Poor';
  if (aqi <= 400) return 'Very Poor';
  return 'Severe';
}

function generateHourlyTrend(baseAQI: number): number[] {
  const trend: number[] = [];
  for (let i = 0; i < 24; i++) {
    const variation = Math.sin(i / 24 * Math.PI * 2) * 30 + (Math.random() - 0.5) * 20;
    trend.push(Math.max(10, Math.round(baseAQI + variation)));
  }
  return trend;
}

function generateWeeklyForecast(baseAQI: number): number[] {
  const forecast: number[] = [];
  for (let i = 0; i < 7; i++) {
    const variation = (Math.random() - 0.5) * 60;
    forecast.push(Math.max(15, Math.round(baseAQI + variation)));
  }
  return forecast;
}

export const mockAQIZones: AQIZone[] = [
  {
    id: 'zone-01',
    name: 'Connaught Place',
    lat: 28.6315,
    lng: 77.2167,
    currentAQI: 142,
    category: 'Moderate',
    pollutants: { pm25: 68, pm10: 112, o3: 42, no2: 58, so2: 12, co: 1.2 },
    hourlyTrend: generateHourlyTrend(142),
    weeklyForecast: generateWeeklyForecast(142),
    healthAdvice: 'Sensitive individuals should reduce prolonged outdoor exertion. Consider wearing N95 masks during peak traffic hours.',
    dominantPollutant: 'PM2.5',
  },
  {
    id: 'zone-02',
    name: 'Anand Vihar',
    lat: 28.6469,
    lng: 77.3164,
    currentAQI: 287,
    category: 'Poor',
    pollutants: { pm25: 156, pm10: 245, o3: 38, no2: 82, so2: 24, co: 2.8 },
    hourlyTrend: generateHourlyTrend(287),
    weeklyForecast: generateWeeklyForecast(287),
    healthAdvice: 'Avoid outdoor exercise. Use air purifiers indoors. Keep windows closed. Wear N95 masks if going outside.',
    dominantPollutant: 'PM10',
  },
  {
    id: 'zone-03',
    name: 'ITO Junction',
    lat: 28.6289,
    lng: 77.2405,
    currentAQI: 198,
    category: 'Moderate',
    pollutants: { pm25: 98, pm10: 165, o3: 55, no2: 75, so2: 18, co: 2.1 },
    hourlyTrend: generateHourlyTrend(198),
    weeklyForecast: generateWeeklyForecast(198),
    healthAdvice: 'Reduce prolonged outdoor activity. Heart and lung patients should stay indoors.',
    dominantPollutant: 'PM10',
  },
  {
    id: 'zone-04',
    name: 'Dwarka Sector 8',
    lat: 28.5759,
    lng: 77.0686,
    currentAQI: 89,
    category: 'Satisfactory',
    pollutants: { pm25: 38, pm10: 72, o3: 35, no2: 32, so2: 8, co: 0.8 },
    hourlyTrend: generateHourlyTrend(89),
    weeklyForecast: generateWeeklyForecast(89),
    healthAdvice: 'Air quality is acceptable. Sensitive individuals may want to limit prolonged outdoor exertion.',
    dominantPollutant: 'PM10',
  },
  {
    id: 'zone-05',
    name: 'Lodhi Road',
    lat: 28.5918,
    lng: 77.2273,
    currentAQI: 62,
    category: 'Satisfactory',
    pollutants: { pm25: 28, pm10: 52, o3: 30, no2: 25, so2: 6, co: 0.5 },
    hourlyTrend: generateHourlyTrend(62),
    weeklyForecast: generateWeeklyForecast(62),
    healthAdvice: 'Good conditions for outdoor activities. Green zone benefits from Lodhi Garden tree cover.',
    dominantPollutant: 'PM10',
  },
  {
    id: 'zone-06',
    name: 'Rohini Sector 16',
    lat: 28.7336,
    lng: 77.1145,
    currentAQI: 210,
    category: 'Poor',
    pollutants: { pm25: 108, pm10: 178, o3: 45, no2: 65, so2: 22, co: 2.4 },
    hourlyTrend: generateHourlyTrend(210),
    weeklyForecast: generateWeeklyForecast(210),
    healthAdvice: 'Prolonged outdoor exposure may cause breathing discomfort. Use masks when outside.',
    dominantPollutant: 'PM2.5',
  },
  {
    id: 'zone-07',
    name: 'Okhla Industrial',
    lat: 28.5308,
    lng: 77.2714,
    currentAQI: 342,
    category: 'Very Poor',
    pollutants: { pm25: 198, pm10: 312, o3: 32, no2: 95, so2: 38, co: 3.5 },
    hourlyTrend: generateHourlyTrend(342),
    weeklyForecast: generateWeeklyForecast(342),
    healthAdvice: 'HEALTH WARNING: Avoid all outdoor activity. Industrial emissions at dangerous levels. Report to authorities.',
    dominantPollutant: 'PM10',
  },
  {
    id: 'zone-08',
    name: 'Vasant Kunj',
    lat: 28.5206,
    lng: 77.1589,
    currentAQI: 45,
    category: 'Good',
    pollutants: { pm25: 18, pm10: 38, o3: 22, no2: 18, so2: 4, co: 0.3 },
    hourlyTrend: generateHourlyTrend(45),
    weeklyForecast: generateWeeklyForecast(45),
    healthAdvice: 'Excellent air quality. Perfect conditions for outdoor activities and exercise.',
    dominantPollutant: 'PM10',
  },
  {
    id: 'zone-09',
    name: 'Mundka Industrial',
    lat: 28.6832,
    lng: 77.0319,
    currentAQI: 378,
    category: 'Very Poor',
    pollutants: { pm25: 215, pm10: 335, o3: 28, no2: 102, so2: 45, co: 4.1 },
    hourlyTrend: generateHourlyTrend(378),
    weeklyForecast: generateWeeklyForecast(378),
    healthAdvice: 'SEVERE: Health emergency conditions. Mandatory indoor stay. Run air purifiers continuously.',
    dominantPollutant: 'PM2.5',
  },
  {
    id: 'zone-10',
    name: 'India Gate',
    lat: 28.6129,
    lng: 77.2295,
    currentAQI: 78,
    category: 'Satisfactory',
    pollutants: { pm25: 32, pm10: 62, o3: 28, no2: 28, so2: 7, co: 0.6 },
    hourlyTrend: generateHourlyTrend(78),
    weeklyForecast: generateWeeklyForecast(78),
    healthAdvice: 'Moderate conditions. Tourist area suitable for visits. Sensitive groups should monitor closely.',
    dominantPollutant: 'PM10',
  },
];

export const cityAverageAQI = Math.round(
  mockAQIZones.reduce((sum, z) => sum + z.currentAQI, 0) / mockAQIZones.length
);
