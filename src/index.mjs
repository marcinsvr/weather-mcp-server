// MCP stdio server that fetches weather from WeatherAPI.com
import 'dotenv/config';
import { ReadableStream } from 'node:stream/web';
import { setTimeout as delay } from 'node:timers/promises';
import process from 'node:process';
import { fetch } from 'undici';
import {
  Server,
  StdioServerTransport,
  Tool,
} from '@modelcontextprotocol/sdk';

const WEATHER_API_BASE = 'https://api.weatherapi.com/v1';

function env(name, fallback = undefined) {
  const v = process.env[name];
  return v?.length ? v : fallback;
}

async function callWeatherApi(path, params) {
  const key = env('WEATHERAPI_KEY');
  if (!key) {
    throw new Error('Missing WEATHERAPI_KEY environment variable');
  }
  const url = new URL(`${WEATHER_API_BASE}/${path}.json`);
  url.searchParams.set('key', key);
  for (const [k, v] of Object.entries(params || {})) {
    if (v === undefined || v === null || v === '') continue;
    url.searchParams.set(k, String(v));
  }
  const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`WeatherAPI ${res.status}: ${text || res.statusText}`);
  }
  return res.json();
}

function formatCurrentWeather(data) {
  const loc = data.location;
  const cur = data.current;
  const lines = [];
  lines.push(`${loc.name}, ${loc.region || loc.country} (${loc.lat.toFixed(2)}, ${loc.lon.toFixed(2)})`);
  lines.push(`Local time: ${loc.localtime}`);
  lines.push(`Condition: ${cur.condition?.text}`);
  lines.push(`Temp: ${cur.temp_c}°C (${cur.temp_f}°F), Feels like: ${cur.feelslike_c}°C`);
  lines.push(`Humidity: ${cur.humidity}%  Wind: ${cur.wind_kph} kph ${cur.wind_dir}  Gust: ${cur.gust_kph} kph`);
  lines.push(`Pressure: ${cur.pressure_mb} mb  Precip: ${cur.precip_mm} mm  Cloud: ${cur.cloud}%`);
  if (cur.air_quality) {
    const aq = cur.air_quality;
    const pm25 = aq.pm2_5?.toFixed?.(1);
    const pm10 = aq.pm10?.toFixed?.(1);
    lines.push(`Air quality: PM2.5 ${pm25}, PM10 ${pm10}`);
  }
  return lines.join('\n');
}

function formatForecast(data, days) {
  const loc = data.location;
  const lines = [];
  lines.push(`${loc.name}, ${loc.region || loc.country}`);
  lines.push(`Forecast for ${days} day(s):`);
  for (const day of data.forecast?.forecastday || []) {
    const d = day.day;
    lines.push(`- ${day.date}: ${d.condition?.text}; min ${d.mintemp_c}°C, max ${d.maxtemp_c}°C; precip ${d.totalprecip_mm} mm; avg humidity ${d.avghumidity}%`);
  }
  if (data.alerts?.alert?.length) {
    lines.push('Alerts:');
    for (const a of data.alerts.alert) {
      lines.push(`• ${a.headline} (${a.effective} → ${a.expires})`);
    }
  }
  return lines.join('\n');
}

const weatherTool = /** @type {Tool} */ ({
  name: 'get_weather',
  description: 'Get current weather or short forecast for a city or location using WeatherAPI.com',
  inputSchema: {
    type: 'object',
    properties: {
      city: { type: 'string', description: 'City or query string (e.g., "Paris" or "48.85,2.35")' },
      days: { type: 'integer', minimum: 1, maximum: 3, description: 'Number of forecast days (1-3). If omitted, returns current conditions.' },
      aqi: { type: 'boolean', description: 'Include air quality data if available (current only)' },
      alerts: { type: 'boolean', description: 'Include weather alerts in forecast' },
      lang: { type: 'string', description: 'Language code for condition text (e.g., en, fr, es)' }
    },
    required: ['city']
  },
  execute: async (args) => {
    const city = String(args.city || '').trim();
    if (!city) {
      return { content: [{ type: 'text', text: 'Error: city is required' }] };
    }
    const days = args.days ? Math.max(1, Math.min(3, Number(args.days))) : undefined;
    const aqi = args.aqi ? 'yes' : 'no';
    const alerts = args.alerts ? 'yes' : 'no';
    const lang = args.lang ? String(args.lang) : undefined;
    try {
      if (days) {
        const data = await callWeatherApi('forecast', { q: city, days, aqi, alerts, lang });
        const text = formatForecast(data, days);
        return { content: [{ type: 'text', text }] };
      } else {
        const data = await callWeatherApi('current', { q: city, aqi, lang });
        const text = formatCurrentWeather(data);
        return { content: [{ type: 'text', text }] };
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { content: [{ type: 'text', text: `Weather lookup failed: ${message}` }] };
    }
  }
});

async function main() {
  const server = new Server({ name: 'weather-mcp-server', version: '0.1.0' });
  server.tool('get_weather', weatherTool);

  // Bind to stdio for MCP
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(async (err) => {
  console.error('Server failed to start:', err);
  // Give the client a moment to read stderr before exit
  await delay(50);
  process.exit(1);
});
