import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { handleGetWeather } from './service.js';

const main = () => {
  const server = new McpServer({ name: 'weather-mcp-server', version: '0.1.0' });

  server.registerTool(
    'get_weather',
    {
      description: 'Get current weather for a city (city names only).',
      inputSchema: {
        city: z.string().describe('City name.'),
      },
    },
    handleGetWeather
  );

  const transport = new StdioServerTransport();
  server.connect(transport);
}

try {
  main();
} catch (err) {
  console.error('Server failed to start:', err);
  process.exit(1);
}
