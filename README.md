# Weather MCP Server

An MCP stdio server that fetches weather data from WeatherAPI.com and exposes a `get_weather` tool.

## Setup

1) Install Node.js 18+.
2) Install dependencies.
3) Set your WeatherAPI key.

### Quick start

```powershell
# From the repo root
npm install
Copy-Item .env.example .env
# Edit .env to set your key
notepad .env
npm start
```

The server runs over stdio for MCP clients (it does not open an HTTP port).

## Environment

- `WEATHERAPI_KEY`: Your API key from https://www.weatherapi.com/

Where to set the key:
- In an `.env` file at the project root (loaded via dotenv):

```
WEATHERAPI_KEY=your_api_key_here
```

- Or in your MCP client's server configuration (environment block). See example below.

## Tool: get_weather

Inputs:
- `city` (string, required) — City name only (no coordinates or postal codes).

Output:
- Raw WeatherAPI JSON (returned as a text string, unformatted).

Add this to your Claude Desktop `claude_desktop_config.json` under `mcpServers`:

```json
{
  "weather": {
    "command": "node",
    "args": ["d:/_Code/weather-mcp-server/dist/index.js"]
  }
}
```

On macOS/Linux, adjust the path separators accordingly. You can also point `command` to an `npm` script if preferred.

## Notes
- Requires Node 18+.
- This server communicates only via stdio as per MCP.
## License
MIT