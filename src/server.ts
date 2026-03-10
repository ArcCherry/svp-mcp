#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { Command } from 'commander';

interface ServerOptions {
  project?: string;
  port?: string;
}

const program = new Command();
program
  .option('-p, --project <path>', 'Project path', '.')
  .option('--port <port>', 'Port (for HTTP mode)')
  .parse();

const options = program.opts() as ServerOptions;

class SVP_MCPServer {
  private server: Server;
  private projectPath: string;

  constructor(projectPath: string) {
    this.projectPath = projectPath;
    
    this.server = new Server(
      {
        name: 'svp-mcp-server',
        version: '0.1.0',
      },
      {
        capabilities: {
          resources: {},
          tools: {},
        },
      }
    );

    this.setupHandlers();
  }

  private setupHandlers(): void {
    // List Resources
    this.server.setRequestHandler(ListResourcesRequestSchema, async () => {
      return {
        resources: [
          {
            uri: `svp://${this.projectPath}/context`,
            name: 'SVP Project Context',
            mimeType: 'application/json',
          },
          {
            uri: `svp://${this.projectPath}/ir/5`,
            name: 'L5 Blueprint',
            mimeType: 'application/yaml',
          },
          {
            uri: `svp://${this.projectPath}/ir/4`,
            name: 'L4 Logic Chain',
            mimeType: 'application/yaml',
          },
          {
            uri: `svp://${this.projectPath}/ir/3`,
            name: 'L3 Logic Blocks',
            mimeType: 'application/yaml',
          },
        ],
      };
    });

    // Read Resource
    this.server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
      const uri = request.params.uri;
      
      // TODO: 实现资源读取
      return {
        contents: [
          {
            uri,
            mimeType: 'application/json',
            text: JSON.stringify({ status: 'not implemented' }),
          },
        ],
      };
    });

    // List Tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          {
            name: 'svp_compile',
            description: 'Compile specified level to next level',
            inputSchema: {
              type: 'object',
              properties: {
                level: {
                  type: 'integer',
                  enum: [5, 4, 3, 2],
                },
                target: {
                  type: 'string',
                },
              },
              required: ['level'],
            },
          },
          {
            name: 'svp_list_blocks',
            description: 'List all logic blocks',
            inputSchema: {
              type: 'object',
              properties: {
                level: {
                  type: 'integer',
                  enum: [3, 2, 1],
                  default: 3,
                },
                domain: {
                  type: 'string',
                },
              },
            },
          },
          {
            name: 'svp_get_block',
            description: 'Get block details',
            inputSchema: {
              type: 'object',
              properties: {
                blockId: {
                  type: 'string',
                },
                level: {
                  type: 'integer',
                  default: 3,
                },
              },
              required: ['blockId'],
            },
          },
          {
            name: 'svp_trace',
            description: 'Trace block generation chain',
            inputSchema: {
              type: 'object',
              properties: {
                blockId: {
                  type: 'string',
                },
              },
              required: ['blockId'],
            },
          },
        ],
      };
    });

    // Call Tool
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      // TODO: 实现工具调用
      return {
        content: [
          {
            type: 'text',
            text: `Tool ${name} called with: ${JSON.stringify(args)}`,
          },
        ],
      };
    });
  }

  async run(): Promise<void> {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error('SVP MCP Server running on stdio');
  }
}

// Start server
const server = new SVP_MCPServer(options.project || '.');
server.run().catch(console.error);
