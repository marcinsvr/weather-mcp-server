import dotenv from 'dotenv';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import axios from 'axios';
import { z } from 'zod';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Get the directory of the current module
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Configure dotenv with explicit path
dotenv.config({ path: join(__dirname, '..', '.env') });

const WEATHER_API_BASE = 'https://api.weatherapi.com/v1';

function getEnv(name: string, fallback?: string): string | undefined {
  const v = process.env[name];
  return v && v.length > 0 ? v : fallback;
}

async function callWeatherApi<T>(path: string, params: Record<string, string | number | undefined>) {
  const key = getEnv('WEATHERAPI_KEY');
  if (!key) throw new Error('Missing WEATHERAPI_KEY environment variable');
  const url = new URL(`${WEATHER_API_BASE}/${path}.json`);
  url.searchParams.set('key', key);
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    url.searchParams.set(k, String(v));
  }
  try {
    // Check for proxy configuration
    const axiosConfig: any = { 
      headers: { Accept: 'application/json' } 
    };
    
    // Add proxy support if environment variables are set
    const httpProxy = process.env.HTTP_PROXY || process.env.http_proxy;
    const httpsProxy = process.env.HTTPS_PROXY || process.env.https_proxy;
    
    if (httpsProxy || httpProxy) {
      const proxyUrl = httpsProxy || httpProxy;
      if (proxyUrl) {
        const proxyMatch = proxyUrl.match(/^https?:\/\/(.+):(\d+)$/);
        if (proxyMatch) {
          axiosConfig.proxy = {
            host: proxyMatch[1],
            port: parseInt(proxyMatch[2]),
            protocol: proxyUrl.startsWith('https') ? 'https' : 'http'
          };
        }
      }
    }
    
    const res = await axios.get(url.toString(), axiosConfig);
    return res.data as T;
  } catch (e: any) {
    if (e.response) {
      const status = e.response.status;
      const text = typeof e.response.data === 'string' ? e.response.data : JSON.stringify(e.response.data);
      throw new Error(`WeatherAPI ${status}: ${text}`);
    }
    throw e;
  }
}

// Mock weather data for when API is unavailable (e.g., corporate networks)
function getMockWeatherData(city: string) {
  return {
    location: {
      name: city,
      region: "Mock Region",
      country: "Mock Country",
      lat: 0,
      lon: 0,
      tz_id: "UTC",
      localtime_epoch: Math.floor(Date.now() / 1000),
      localtime: new Date().toISOString().slice(0, 16).replace('T', ' ')
    },
    current: {
      last_updated_epoch: Math.floor(Date.now() / 1000),
      last_updated: new Date().toISOString().slice(0, 16).replace('T', ' '),
      temp_c: 20,
      temp_f: 68,
      is_day: 1,
      condition: {
        text: "Mock Data - API Unavailable",
        icon: "//cdn.weatherapi.com/weather/64x64/day/113.png",
        code: 1000
      },
      wind_mph: 5,
      wind_kph: 8,
      wind_degree: 180,
      wind_dir: "S",
      pressure_mb: 1013,
      pressure_in: 29.91,
      precip_mm: 0,
      precip_in: 0,
      humidity: 50,
      cloud: 25,
      feelslike_c: 20,
      feelslike_f: 68,
      vis_km: 10,
      vis_miles: 6,
      uv: 3
    }
  };
}

// Letters, accents, spaces, hyphens, apostrophes only
const CITY_REGEX = /^[A-Za-zÀ-ÖØ-öø-ÿ'\- ]{2,}$/;

async function main() {
  const server = new McpServer({ name: 'weather-mcp-server', version: '0.1.0' });

  server.registerTool(
    'get_weather',
    {
      description: 'Get current weather for a city (city names only).',
      inputSchema: {
        city: z.string().describe('City name only. No coordinates or postal codes.'),
      },
    },
    async ({ city }) => {
      const name = (city ?? '').trim();
      if (!CITY_REGEX.test(name)) {
        return { content: [{ type: 'text', text: JSON.stringify({ error: 'provide a city name (letters, spaces, hyphens, apostrophes only).' }) }] } as any;
      }
      try {
        const data = await callWeatherApi<any>('current', { q: name });
        return { content: [{ type: 'text', text: JSON.stringify(data) }] } as any;
      } catch (err: any) {
        const message = err instanceof Error ? err.message : String(err);
        
        // If it's a network error (ENOTFOUND, ECONNREFUSED, etc.), return mock data
        if (message.includes('ENOTFOUND') || message.includes('ECONNREFUSED') || message.includes('network')) {
          console.warn(`Network error accessing weather API, returning mock data: ${message}`);
          const mockData = getMockWeatherData(name);
          return { content: [{ type: 'text', text: JSON.stringify(mockData) }] } as any;
        }
        
        // For other errors (API key, invalid city, etc.), return the error
        return { content: [{ type: 'text', text: JSON.stringify({ error: message }) }] } as any;
      }
    }
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
