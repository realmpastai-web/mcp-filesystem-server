import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
  ErrorCode,
  McpError,
} from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { promises as fs } from 'fs';
import path from 'path';

// Configuration
const CONFIG = {
  allowedDirectories: process.env.ALLOWED_DIRS?.split(',') || [process.cwd()],
  maxFileSize: parseInt(process.env.MAX_FILE_SIZE || '10485760'), // 10MB
  logLevel: process.env.LOG_LEVEL || 'info',
} as const;

// Validation schemas
const ReadFileSchema = z.object({
  path: z.string().describe('Absolute path to the file to read'),
});

const WriteFileSchema = z.object({
  path: z.string().describe('Absolute path to write the file'),
  content: z.string().describe('Content to write'),
});

const ListDirectorySchema = z.object({
  path: z.string().describe('Absolute path to the directory'),
});

const SearchFilesSchema = z.object({
  path: z.string().describe('Directory to search in'),
  pattern: z.string().describe('Search pattern (glob)'),
});

// Type definitions
type ToolName = 'read_file' | 'write_file' | 'list_directory' | 'search_files';

interface ToolDefinition {
  name: ToolName;
  description: string;
  inputSchema: object;
}

// Logger utility
class Logger {
  static info(message: string, meta?: Record<string, unknown>) {
    if (CONFIG.logLevel === 'info' || CONFIG.logLevel === 'debug') {
      console.error(`[INFO] ${message}`, meta ? JSON.stringify(meta) : '');
    }
  }

  static error(message: string, error?: unknown) {
    console.error(`[ERROR] ${message}`, error);
  }

  static debug(message: string, meta?: Record<string, unknown>) {
    if (CONFIG.logLevel === 'debug') {
      console.error(`[DEBUG] ${message}`, meta ? JSON.stringify(meta) : '');
    }
  }
}

// Security: Validate paths are within allowed directories
function validatePath(requestedPath: string): string {
  const resolvedPath = path.resolve(requestedPath);
  const isAllowed = CONFIG.allowedDirectories.some(dir => {
    const resolvedDir = path.resolve(dir);
    return resolvedPath.startsWith(resolvedDir);
  });

  if (!isAllowed) {
    throw new McpError(
      ErrorCode.InvalidRequest,
      `Access denied: Path ${requestedPath} is outside allowed directories`
    );
  }

  return resolvedPath;
}

// File operations with error handling
async function readFile(filePath: string): Promise<string> {
  const validatedPath = validatePath(filePath);
  
  try {
    const stats = await fs.stat(validatedPath);
    
    if (!stats.isFile()) {
      throw new McpError(ErrorCode.InvalidRequest, 'Path is not a file');
    }
    
    if (stats.size > CONFIG.maxFileSize) {
      throw new McpError(
        ErrorCode.InvalidRequest,
        `File size (${stats.size} bytes) exceeds maximum (${CONFIG.maxFileSize} bytes)`
      );
    }

    const content = await fs.readFile(validatedPath, 'utf-8');
    Logger.info('File read successfully', { path: validatedPath, size: stats.size });
    return content;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new McpError(ErrorCode.InvalidRequest, `File not found: ${filePath}`);
    }
    throw error;
  }
}

async function writeFile(filePath: string, content: string): Promise<void> {
  const validatedPath = validatePath(filePath);
  
  try {
    // Ensure parent directory exists
    const parentDir = path.dirname(validatedPath);
    await fs.mkdir(parentDir, { recursive: true });
    
    await fs.writeFile(validatedPath, content, 'utf-8');
    Logger.info('File written successfully', { 
      path: validatedPath, 
      size: Buffer.byteLength(content, 'utf-8') 
    });
  } catch (error) {
    Logger.error('Failed to write file', error);
    throw new McpError(
      ErrorCode.InternalError,
      `Failed to write file: ${(error as Error).message}`
    );
  }
}

async function listDirectory(dirPath: string): Promise<Array<{ name: string; type: 'file' | 'directory' }>> {
  const validatedPath = validatePath(dirPath);
  
  try {
    const entries = await fs.readdir(validatedPath, { withFileTypes: true });
    const result = entries.map(entry => ({
      name: entry.name,
      type: (entry.isDirectory() ? 'directory' : 'file') as 'file' | 'directory',
    }));
    
    Logger.info('Directory listed', { path: validatedPath, count: result.length });
    return result;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new McpError(ErrorCode.InvalidRequest, `Directory not found: ${dirPath}`);
    }
    throw error;
  }
}

async function searchFiles(dirPath: string, pattern: string): Promise<string[]> {
  const validatedPath = validatePath(dirPath);
  
  // Simple glob-like search
  const results: string[] = [];
  
  async function searchRecursive(currentPath: string) {
    const entries = await fs.readdir(currentPath, { withFileTypes: true });
    
    for (const entry of entries) {
      const fullPath = path.join(currentPath, entry.name);
      
      if (entry.name.includes(pattern.replace('*', ''))) {
        results.push(fullPath);
      }
      
      if (entry.isDirectory()) {
        await searchRecursive(fullPath);
      }
    }
  }
  
  await searchRecursive(validatedPath);
  Logger.info('Search completed', { path: validatedPath, pattern, matches: results.length });
  return results;
}

// Tool definitions
const TOOLS: ToolDefinition[] = [
  {
    name: 'read_file',
    description: 'Read the contents of a file. Returns the file content as text.',
    inputSchema: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Absolute path to the file to read',
        },
      },
      required: ['path'],
    },
  },
  {
    name: 'write_file',
    description: 'Write content to a file. Creates parent directories if needed.',
    inputSchema: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Absolute path to write the file',
        },
        content: {
          type: 'string',
          description: 'Content to write to the file',
        },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'list_directory',
    description: 'List all files and directories in a given path.',
    inputSchema: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Absolute path to the directory',
        },
      },
      required: ['path'],
    },
  },
  {
    name: 'search_files',
    description: 'Search for files matching a pattern in a directory.',
    inputSchema: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Directory to search in',
        },
        pattern: {
          type: 'string',
          description: 'Search pattern (matches against filenames)',
        },
      },
      required: ['path', 'pattern'],
    },
  },
];

// Create and configure the server
const server = new Server(
  {
    name: 'filesystem-mcp-server',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
      resources: {},
    },
  }
);

// Handler: List available tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  Logger.debug('Listing tools');
  return { tools: TOOLS };
});

// Handler: Execute a tool
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  
  Logger.info('Tool called', { name, args });

  try {
    switch (name as ToolName) {
      case 'read_file': {
        const { path: filePath } = ReadFileSchema.parse(args);
        const content = await readFile(filePath);
        return {
          content: [
            {
              type: 'text',
              text: content,
            },
          ],
        };
      }

      case 'write_file': {
        const { path: filePath, content } = WriteFileSchema.parse(args);
        await writeFile(filePath, content);
        return {
          content: [
            {
              type: 'text',
              text: `Successfully wrote to ${filePath}`,
            },
          ],
        };
      }

      case 'list_directory': {
        const { path: dirPath } = ListDirectorySchema.parse(args);
        const entries = await listDirectory(dirPath);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(entries, null, 2),
            },
          ],
        };
      }

      case 'search_files': {
        const { path: dirPath, pattern } = SearchFilesSchema.parse(args);
        const matches = await searchFiles(dirPath, pattern);
        return {
          content: [
            {
              type: 'text',
              text: matches.length > 0 
                ? `Found ${matches.length} matches:\n${matches.join('\n')}`
                : 'No matches found',
            },
          ],
        };
      }

      default:
        throw new McpError(
          ErrorCode.MethodNotFound,
          `Unknown tool: ${name}`
        );
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new McpError(
        ErrorCode.InvalidParams,
        `Invalid parameters: ${error.errors.map(e => e.message).join(', ')}`
      );
    }
    throw error;
  }
});

// Handler: List available resources
server.setRequestHandler(ListResourcesRequestSchema, async () => {
  return {
    resources: CONFIG.allowedDirectories.map(dir => ({
      uri: `file://${dir}`,
      mimeType: 'text/plain',
      name: path.basename(dir) || 'root',
    })),
  };
});

// Handler: Read a resource
server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  const uri = request.params.uri;
  
  if (!uri.startsWith('file://')) {
    throw new McpError(ErrorCode.InvalidRequest, 'Invalid URI scheme');
  }
  
  const filePath = uri.slice(7); // Remove 'file://'
  const content = await readFile(filePath);
  
  return {
    contents: [
      {
        uri,
        mimeType: 'text/plain',
        text: content,
      },
    ],
  };
});

// Error handling
server.onerror = (error) => {
  Logger.error('Server error:', error);
};

// Graceful shutdown
process.on('SIGINT', async () => {
  Logger.info('Shutting down server...');
  await server.close();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  Logger.info('Shutting down server...');
  await server.close();
  process.exit(0);
});

// Start the server
async function main() {
  Logger.info('Starting MCP Filesystem Server', {
    allowedDirectories: CONFIG.allowedDirectories,
    maxFileSize: CONFIG.maxFileSize,
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
  
  Logger.info('Server running on stdio');
}

main().catch((error) => {
  Logger.error('Fatal error starting server:', error);
  process.exit(1);
});