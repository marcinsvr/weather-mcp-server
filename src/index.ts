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
    const res = await axios.get(url.toString(), { headers: { Accept: 'application/json' } });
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
