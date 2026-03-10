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
import { AICompilerAgent } from '@semanticvoxelprotocol/core';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as YAML from 'yaml';

interface ServerOptions {
  project?: string;
}

const program = new Command();
program
  .option('-p, --project <path>', 'Project path', '.')
  .parse();

const options = program.opts() as ServerOptions;

class SVPMCPServer {
  private server: Server;
  private projectPath: string;
  private compilerAgent: AICompilerAgent | null = null;

  constructor(projectPath: string) {
    this.projectPath = path.resolve(projectPath);
    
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

  private async initCompiler(): Promise<AICompilerAgent> {
    if (!this.compilerAgent) {
      this.compilerAgent = await AICompilerAgent.create(this.projectPath);
    }
    return this.compilerAgent;
  }

  private async getProjectStatus(): Promise<any> {
    const status: any = {
      projectPath: this.projectPath,
      initialized: false,
      levels: {},
    };

    // Check L5
    const l5Path = path.join(this.projectPath, 'blueprint.svp.yaml');
    try {
      await fs.access(l5Path);
      status.levels[5] = { exists: true, path: l5Path };
      status.initialized = true;
    } catch {
      status.levels[5] = { exists: false };
    }

    // Check L4
    const l4Path = path.join(this.projectPath, '.svp', 'l4', 'flows.yaml');
    try {
      await fs.access(l4Path);
      const content = await fs.readFile(l4Path, 'utf-8');
      const l4 = YAML.parse(content);
      status.levels[4] = { 
        exists: true, 
        flows: l4.flows?.length || 0,
      };
    } catch {
      status.levels[4] = { exists: false };
    }

    // Check L3
    const l3Path = path.join(this.projectPath, '.svp', 'l3', 'domain.yaml');
    try {
      await fs.access(l3Path);
      const content = await fs.readFile(l3Path, 'utf-8');
      const l3 = YAML.parse(content);
      status.levels[3] = { 
        exists: true, 
        blocks: l3.blocks?.length || 0,
        types: l3.types?.length || 0,
      };
    } catch {
      status.levels[3] = { exists: false };
    }

    // Check L2
    const l2Dir = path.join(this.projectPath, '.svp', 'gen', 'blocks');
    try {
      const files = await fs.readdir(l2Dir);
      const blockFiles = files.filter(f => f.endsWith('.ts.block'));
      status.levels[2] = { exists: blockFiles.length > 0, files: blockFiles };
    } catch {
      status.levels[2] = { exists: false };
    }

    // Check L1
    const l1Dir = path.join(this.projectPath, 'src', 'blocks');
    try {
      const files = await fs.readdir(l1Dir);
      const tsFiles = files.filter(f => f.endsWith('.ts') && !f.endsWith('.d.ts'));
      status.levels[1] = { exists: tsFiles.length > 0, files: tsFiles };
    } catch {
      status.levels[1] = { exists: false };
    }

    return status;
  }

  private setupHandlers(): void {
    // List Resources
    this.server.setRequestHandler(ListResourcesRequestSchema, async () => {
      const status = await this.getProjectStatus();
      const resources = [];

      if (status.initialized) {
        resources.push({
          uri: `svp://${path.basename(this.projectPath)}/context`,
          name: 'SVP Project Context',
          mimeType: 'application/json',
          description: 'Current project status and compilation levels',
        });

        if (status.levels[5].exists) {
          resources.push({
            uri: `svp://${path.basename(this.projectPath)}/ir/5`,
            name: 'L5 Blueprint (Intent)',
            mimeType: 'application/yaml',
            description: 'High-level business intent and domains',
          });
        }

        if (status.levels[4].exists) {
          resources.push({
            uri: `svp://${path.basename(this.projectPath)}/ir/4`,
            name: 'L4 Architecture (Flows)',
            mimeType: 'application/yaml',
            description: 'Business process flows and chains',
          });
        }

        if (status.levels[3].exists) {
          resources.push({
            uri: `svp://${path.basename(this.projectPath)}/ir/3`,
            name: 'L3 Logic (Domain)',
            mimeType: 'application/yaml',
            description: 'Domain model and logic blocks',
          });
        }

        if (status.levels[1].exists) {
          resources.push({
            uri: `svp://${path.basename(this.projectPath)}/ir/1`,
            name: 'L1 Implementation',
            mimeType: 'text/typescript',
            description: 'Generated TypeScript implementation',
          });
        }
      }

      return { resources };
    });

    // Read Resource
    this.server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
      const uri = request.params.uri;
      const projectName = path.basename(this.projectPath);
      
      try {
        if (uri.includes('/context')) {
          const status = await this.getProjectStatus();
          return {
            contents: [{
              uri,
              mimeType: 'application/json',
              text: JSON.stringify(status, null, 2),
            }],
          };
        }

        if (uri.includes('/ir/5')) {
          const l5Path = path.join(this.projectPath, 'blueprint.svp.yaml');
          const content = await fs.readFile(l5Path, 'utf-8');
          return {
            contents: [{
              uri,
              mimeType: 'application/yaml',
              text: content,
            }],
          };
        }

        if (uri.includes('/ir/4')) {
          const l4Path = path.join(this.projectPath, '.svp', 'l4', 'flows.yaml');
          const content = await fs.readFile(l4Path, 'utf-8');
          return {
            contents: [{
              uri,
              mimeType: 'application/yaml',
              text: content,
            }],
          };
        }

        if (uri.includes('/ir/3')) {
          const l3Path = path.join(this.projectPath, '.svp', 'l3', 'domain.yaml');
          const content = await fs.readFile(l3Path, 'utf-8');
          return {
            contents: [{
              uri,
              mimeType: 'application/yaml',
              text: content,
            }],
          };
        }

        if (uri.includes('/ir/1')) {
          const l1Dir = path.join(this.projectPath, 'src', 'blocks');
          const files = await fs.readdir(l1Dir);
          const tsFiles = files.filter(f => f.endsWith('.ts') && !f.endsWith('.d.ts'));
          
          let combinedContent = '// L1 Implementation Files\n\n';
          for (const file of tsFiles.slice(0, 5)) { // Limit to first 5 files
            const content = await fs.readFile(path.join(l1Dir, file), 'utf-8');
            combinedContent += `// ===== ${file} =====\n${content}\n\n`;
          }
          
          return {
            contents: [{
              uri,
              mimeType: 'text/typescript',
              text: combinedContent,
            }],
          };
        }

        return {
          contents: [{
            uri,
            mimeType: 'text/plain',
            text: 'Resource not found',
          }],
        };
      } catch (error) {
        return {
          contents: [{
            uri,
            mimeType: 'text/plain',
            text: `Error reading resource: ${error instanceof Error ? error.message : String(error)}`,
          }],
          isError: true,
        };
      }
    });

    // List Tools
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          {
            name: 'svp_status',
            description: 'Get current SVP project status and compilation levels',
            inputSchema: {
              type: 'object',
              properties: {},
            },
          },
          {
            name: 'svp_compile',
            description: 'AI compile specified level (L5→L4→L3→L2→L1). Requires AI API key in .env',
            inputSchema: {
              type: 'object',
              properties: {
                level: {
                  type: 'number',
                  enum: [5, 4, 3, 2],
                  description: 'Level to compile from (5=Intent→4, 4→3, 3→2, 2→1)',
                },
              },
              required: ['level'],
            },
          },
          {
            name: 'svp_compile_all',
            description: 'AI compile all levels from L5 to L1. Requires AI API key in .env',
            inputSchema: {
              type: 'object',
              properties: {},
            },
          },
          {
            name: 'svp_list_blocks',
            description: 'List all logic blocks at specified level',
            inputSchema: {
              type: 'object',
              properties: {
                level: {
                  type: 'number',
                  enum: [3, 2, 1],
                  default: 3,
                  description: 'Level to list blocks from',
                },
              },
            },
          },
          {
            name: 'svp_get_block',
            description: 'Get specific block content at specified level',
            inputSchema: {
              type: 'object',
              properties: {
                blockId: {
                  type: 'string',
                  description: 'Block identifier (e.g., validate_order_input)',
                },
                level: {
                  type: 'number',
                  enum: [2, 1],
                  default: 1,
                  description: 'Level to get block from (2=skeleton, 1=implementation)',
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

      try {
        switch (name) {
          case 'svp_status': {
            const status = await this.getProjectStatus();
            const levelSummary = Object.entries(status.levels)
              .map(([level, info]: [string, any]) => {
                const icon = info.exists ? '✅' : '❌';
                const details = info.blocks ? ` (${info.blocks} blocks)` : 
                               info.files ? ` (${info.files.length} files)` : '';
                return `  ${icon} L${level}${details}`;
              })
              .join('\n');
            
            return {
              content: [{
                type: 'text',
                text: `SVP Project: ${path.basename(this.projectPath)}\n\nCompilation Levels:\n${levelSummary}`,
              }],
            };
          }

          case 'svp_compile': {
            const level = (args as any).level;
            
            // Initialize compiler agent
            const compiler = await this.initCompiler();
            
            const result = await compiler.compile({ level: level as 5 | 4 | 3 | 2 });

            if (result.success) {
              return {
                content: [{
                  type: 'text',
                  text: `✅ Successfully compiled L${level} → L${level - 1}\n\nOutput: ${result.outputPath || 'N/A'}`,
                }],
              };
            } else {
              return {
                content: [{
                  type: 'text',
                  text: `❌ Compilation failed:\n${result.error}`,
                }],
                isError: true,
              };
            }
          }

          case 'svp_compile_all': {
            const compiler = await this.initCompiler();
            const results = [];
            
            for (const level of [5, 4, 3, 2] as const) {
              results.push(`Compiling L${level} → L${level - 1}...`);
              const result = await compiler.compile({ level });
              if (result.success) {
                results.push(`  ✅ Success`);
              } else {
                results.push(`  ❌ Failed: ${result.error}`);
                break;
              }
            }
            
            return {
              content: [{
                type: 'text',
                text: `Full Compilation Results:\n\n${results.join('\n')}`,
              }],
            };
          }

          case 'svp_list_blocks': {
            const level = (args as any).level || 3;
            
            if (level === 3) {
              const l3Path = path.join(this.projectPath, '.svp', 'l3', 'domain.yaml');
              try {
                const content = await fs.readFile(l3Path, 'utf-8');
                const l3 = YAML.parse(content);
                const blocks = l3.blocks || [];
                return {
                  content: [{
                    type: 'text',
                    text: `L3 Logic Blocks (${blocks.length}):\n${blocks.map((b: any) => `  - ${b.id}: ${b.name}`).join('\n')}`,
                  }],
                };
              } catch {
                return {
                  content: [{
                    type: 'text',
                    text: `L3 does not exist. Run svp_compile with level=4 first.`,
                  }],
                  isError: true,
                };
              }
            } else if (level === 2) {
              const l2Dir = path.join(this.projectPath, '.svp', 'gen', 'blocks');
              try {
                const files = await fs.readdir(l2Dir);
                const blockFiles = files.filter(f => f.endsWith('.ts.block'));
                return {
                  content: [{
                    type: 'text',
                    text: `L2 Code Skeletons (${blockFiles.length}):\n${blockFiles.map(f => `  - ${f}`).join('\n')}`,
                  }],
                };
              } catch {
                return {
                  content: [{
                    type: 'text',
                    text: `L2 does not exist. Run svp_compile with level=3 first.`,
                  }],
                  isError: true,
                };
              }
            } else {
              const l1Dir = path.join(this.projectPath, 'src', 'blocks');
              try {
                const files = await fs.readdir(l1Dir);
                const tsFiles = files.filter(f => f.endsWith('.ts') && !f.endsWith('.d.ts'));
                return {
                  content: [{
                    type: 'text',
                    text: `L1 Implementation Files (${tsFiles.length}):\n${tsFiles.map(f => `  - ${f}`).join('\n')}`,
                  }],
                };
              } catch {
                return {
                  content: [{
                    type: 'text',
                    text: `L1 does not exist. Run svp_compile with level=2 first.`,
                  }],
                  isError: true,
                };
              }
            }
          }

          case 'svp_get_block': {
            const blockId = (args as any).blockId;
            const level = (args as any).level || 1;
            
            let filePath: string;
            if (level === 2) {
              filePath = path.join(this.projectPath, '.svp', 'gen', 'blocks', `${blockId}.ts.block`);
            } else {
              filePath = path.join(this.projectPath, 'src', 'blocks', `${blockId}.ts`);
            }
            
            try {
              const content = await fs.readFile(filePath, 'utf-8');
              return {
                content: [{
                  type: 'text',
                  text: `// L${level} Block: ${blockId}\n\n${content}`,
                }],
              };
            } catch {
              return {
                content: [{
                  type: 'text',
                  text: `Block "${blockId}" not found at L${level}.`,
                }],
                isError: true,
              };
            }
          }

          default:
            return {
              content: [{
                type: 'text',
                text: `Unknown tool: ${name}`,
              }],
              isError: true,
            };
        }
      } catch (error) {
        return {
          content: [{
            type: 'text',
            text: `Error: ${error instanceof Error ? error.message : String(error)}`,
          }],
          isError: true,
        };
      }
    });
  }

  async run(): Promise<void> {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
    console.error('SVP MCP Server running on stdio');
    console.error(`Project: ${this.projectPath}`);
  }
}

// Start server
const server = new SVPMCPServer(options.project || '.');
server.run().catch(console.error);
