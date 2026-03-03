# MCP Filesystem Server

A production-ready Model Context Protocol (MCP) server that provides secure file system operations to AI agents like Claude.

[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue.svg)](https://www.typescriptlang.org/)
[![MCP](https://img.shields.io/badge/MCP-1.0-green.svg)](https://modelcontextprotocol.io/)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

## Features

- 🔒 **Secure by default** - Path validation prevents directory traversal attacks
- 📁 **File operations** - Read, write, list, and search files
- 🚀 **Production ready** - Error handling, logging, and graceful shutdown
- 🐳 **Docker support** - Easy deployment with included Dockerfile
- 🧪 **Fully tested** - Comprehensive test suite with Vitest
- 📊 **Type safe** - Built with TypeScript and Zod schemas

## Quick Start

```bash
# Clone the repository
git clone https://github.com/realmpastai-web/mcp-filesystem-server.git
cd mcp-filesystem-server

# Install dependencies
npm install

# Build the project
npm run build

# Run the server
npm start
```

## Configuration

Set environment variables to configure the server:

```bash
# Allowed directories (comma-separated)
export ALLOWED_DIRS="/home/user/projects,/tmp"

# Maximum file size in bytes (default: 10MB)
export MAX_FILE_SIZE=10485760

# Log level: debug, info, warn, error
export LOG_LEVEL=info
```

## Available Tools

| Tool | Description |
|------|-------------|
| `read_file` | Read the contents of a file |
| `write_file` | Write content to a file (creates directories if needed) |
| `list_directory` | List all files and directories |
| `search_files` | Search for files matching a pattern |

## Usage with Claude Desktop

Add to your Claude Desktop configuration:

### macOS
```json
// ~/Library/Application Support/Claude/claude_desktop_config.json
{
  "mcpServers": {
    "filesystem": {
      "command": "node",
      "args": ["/path/to/mcp-filesystem-server/dist/index.js"],
      "env": {
        "ALLOWED_DIRS": "/Users/yourname/Documents",
        "MAX_FILE_SIZE": "10485760"
      }
    }
  }
}
```

### Windows
```json
// %APPDATA%\Claude\claude_desktop_config.json
{
  "mcpServers": {
    "filesystem": {
      "command": "node",
      "args": ["C:\\path\\to\\mcp-filesystem-server\\dist\\index.js"],
      "env": {
        "ALLOWED_DIRS": "C:\\Users\\YourName\\Documents",
        "MAX_FILE_SIZE": "10485760"
      }
    }
  }
}
```

Restart Claude Desktop after updating the configuration.

## Docker Deployment

```bash
# Build the image
docker build -t mcp-filesystem-server .

# Run the container
docker run -e ALLOWED_DIRS=/data -v $(pwd)/data:/data mcp-filesystem-server
```

Or use Docker Compose:

```bash
docker-compose up -d
```

## Development

```bash
# Run in development mode with hot reload
npm run dev

# Type check without emitting
npm run typecheck

# Run tests
npm test
```

## Testing with MCP Inspector

```bash
# Install the inspector
npm install -g @anthropics/mcp-inspector

# Test your server
mcp-inspector node dist/index.js
```

## Security Considerations

- **Path validation**: All paths are validated against `ALLOWED_DIRS`
- **Size limits**: Prevents DoS attacks with configurable file size limits
- **No shell execution**: File operations use Node.js fs API only
- **Read-only mode**: Set `ALLOWED_DIRS` to read-only mounts for extra safety

## Architecture

```
┌─────────────┐     JSON-RPC      ┌─────────────────┐
│  MCP Client │  ←────────────→   │  MCP Server     │
│  (Claude)   │   stdio/SSE       │  (This Project) │
└─────────────┘                   └────────┬────────┘
                                          │
                                    ┌─────┴─────┐
                                    │  File     │
                                    │  System   │
                                    └───────────┘
```

## Learn More

- [Model Context Protocol Documentation](https://modelcontextprotocol.io/)
- [MCP Specification](https://modelcontextprotocol.io/specification)
- [Building MCP Servers Tutorial](https://dev.to/quantbitrealm/building-production-ready-mcp-servers-with-typescript)

## Contributing

Contributions are welcome! Please read our [Contributing Guide](CONTRIBUTING.md) for details.

## License

MIT License - see [LICENSE](LICENSE) file for details.

---

Built with ❤️ by [QuantBitRealm](https://github.com/realmpastai-web)

Need custom AI development? [Contact us](mailto:realmpastai@gmail.com)