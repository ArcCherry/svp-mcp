# SVP-MCP

Semantic Voxel Protocol - MCP Server

SVP 的 Model Context Protocol 实现，让 AI 编辑器 (Cursor, Claude Code, etc.) 能够与 SVP 集成。

## 功能

- 暴露 SVP 上下文作为 MCP Resources
- 提供编译、查询等 MCP Tools
- 支持 Prompts 模板

## 安装

```bash
npm install -g @semanticvoxelprotocol/mcp-server
```

## 配置

### Cursor

```json
// .cursor/mcp.json
{
  "mcpServers": {
    "svp": {
      "command": "npx",
      "args": ["@semanticvoxelprotocol/mcp-server", "--project", "."]
    }
  }
}
```

### Claude Code

```bash
# Claude Code 会自动发现 MCP servers
npx @semanticvoxelprotocol/mcp-server --project .
```

## 提供的 Resources

- `svp://{project}/context` - 项目上下文快照
- `svp://{project}/ir/{level}` - 指定层级 IR
- `svp://{project}/block/{block_id}` - Block 详情

## 提供的 Tools

- `svp_compile` - 编译指定层级
- `svp_list_blocks` - 列出所有 blocks
- `svp_get_block` - 获取 block 详情
- `svp_trace` - 追溯 block 生成链
