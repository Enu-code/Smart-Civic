import { useState, useEffect } from 'react';
import { getAQICategory } from '../data/mockAQI';
import type { AQIZone, Pollutants } from '../data/mockAQI';

interface WeatherData {
  temperature: number;
  humidity: number;
  windSpeed: number;
}

export function useRealAQI() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userZone, setUserZone] = useState<AQIZone | null>(null);
  const [weather, setWeather] = useState<WeatherData | null>(null);

  useEffect(() => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser');
      setLoading(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const lat = position.coords.latitude;
          const lon = position.coords.longitude;

          // Fetch Data Concurrently to speed up loading
          const pGeo = fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`)
            .then(res => res.json())
            .catch(e => {
              console.warn('Failed to fetch location name', e);
              return null;
            });

          const pWeather = fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m`)
            .then(res => res.json())
            .catch(e => {
              console.warn('Failed to fetch weather', e);
              return null;
            });

          const pAqi = fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone&hourly=us_aqi&timezone=auto`)
            .then(res => res.json());

          const [geoData, weatherData, aqiData] = await Promise.all([pGeo, pWeather, pAqi]);

          let locationName = 'Your Location';
          if (geoData?.address) {
            locationName = geoData.address.city || geoData.address.town || geoData.address.village || geoData.address.suburb || 'Your Location';
          }

          if (weatherData?.current) {
            setWeather({
              temperature: Math.round(weatherData.current.temperature_2m),
              humidity: Math.round(weatherData.current.relative_humidity_2m),
              windSpeed: Math.round(weatherData.current.wind_speed_10m)
            });
          }

          const currentAQI = aqiData.current?.us_aqi || 50;
          const category = getAQICategory(currentAQI);
          
          const pollutants: Pollutants = {
            pm25: aqiData.current?.pm2_5 || 0,
            pm10: aqiData.current?.pm10 || 0,
            o3: aqiData.current?.ozone || 0,
            no2: aqiData.current?.nitrogen_dioxide || 0,
            so2: aqiData.current?.sulphur_dioxide || 0,
            co: aqiData.current?.carbon_monoxide || 0,
          };

          // Figure out dominant pollutant (highest value relative to safe limit)
          const safeLimits = { pm25: 60, pm10: 100, o3: 50, no2: 40, so2: 20, co: 2 };
          let dominant = 'PM2.5';
          let maxRatio = 0;
          Object.entries(pollutants).forEach(([key, val]) => {
            const limit = safeLimits[key as keyof typeof safeLimits];
            if (val / limit > maxRatio) {
              maxRatio = val / limit;
              dominant = key.toUpperCase().replace('25', '2.5');
            }
          });

          // Hourly Trend (next 24 hours from current hour)
          const currentHourIndex = aqiData.hourly.time.findIndex((t: string) => t >= aqiData.current.time);
          const hourlyTrend = aqiData.hourly.us_aqi.slice(currentHourIndex, currentHourIndex + 24).map((v: number) => v || 50);

          // Daily Forecast (roughly averaging every 24 hours)
          const weeklyForecast = [];
          for (let i = 0; i < 5; i++) {
            const dayStartIndex = currentHourIndex + i * 24;
            const dayValues = aqiData.hourly.us_aqi.slice(dayStartIndex, dayStartIndex + 24).filter(Boolean);
            const avg = dayValues.length ? Math.round(dayValues.reduce((a: number, b: number) => a + b, 0) / dayValues.length) : 50;
            weeklyForecast.push(avg);
          }

          let healthAdvice = 'General outdoor activities are safe for most individuals.';
          if (currentAQI > 150) healthAdvice = 'Sensitive groups should limit outdoor activities.';
          if (currentAQI > 200) healthAdvice = 'Avoid outdoor exercise. Use air purifiers indoors.';

          const fetchedZone: AQIZone = {
            id: 'user-loc',
            name: locationName,
            lat,
            lng: lon,
            currentAQI: Math.round(currentAQI),
            category,
            pollutants,
            hourlyTrend,
            weeklyForecast,
            healthAdvice,
            dominantPollutant: dominant
          };

          setUserZone(fetchedZone);
          setLoading(false);

        } catch (err) {
          console.error(err);
          setError('Failed to fetch real-time AQI data');
          setLoading(false);
        }
      },
      (err) => {
        console.error(err);
        setError('Location access denied or timeout');
        setLoading(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  }, []);

  return { loading, error, userZone, weather };
}
