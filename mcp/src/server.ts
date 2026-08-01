import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import fs from 'fs';
import path from 'path';
import YAML from 'yaml';
import { z } from 'zod';

// ─────────────────────────────────────────────
// Inline AEP Schema (mirrored from src/schema/aep.ts)
// ─────────────────────────────────────────────
const AEPSchema = z.object({
  aep_version: z.string().default('0.2'),
  id: z.string().regex(/^[a-z0-9-]+$/),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  name: z.string().min(1),
  description: z.string().min(1),
  goal: z.string().min(1),
  principles: z.array(z.string()),
  inputs: z.array(z.any()).optional().default([]),
  phases: z.array(z.any()),
  embedded_skills: z.array(z.any()).optional().default([]),
  agent_autonomy: z.any().optional(),
  context: z.any().optional(),
  hints: z.any().optional(),
  on_complete: z.any().optional(),
  failure_modes: z.array(z.any()).optional().default([]),
  agent_notes: z.array(z.string()).optional().default([]),
  metadata: z.any().optional(),
  lineage: z.any().optional(),
  author: z.any().optional(),
});

// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────

function findAEPFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...findAEPFiles(full));
    else if (entry.isFile() && entry.name.endsWith('.aep')) results.push(full);
  }
  return results;
}

function getWorkspaceRoot(): string {
  return process.env.AEP_WORKSPACE || process.cwd();
}

// ─────────────────────────────────────────────
// MCP Server
// ─────────────────────────────────────────────

const server = new Server(
  { name: 'aep-mcp', version: '0.1.0' },
  { capabilities: { tools: {} } }
);

// List available tools
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'aep_read',
      description: 'Parse and return a .aep recipe file as structured JSON. Pass the file path.',
      inputSchema: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Absolute or relative path to the .aep file' }
        },
        required: ['path']
      }
    },
    {
      name: 'aep_validate',
      description: 'Validate .aep YAML content against the AEP schema. Returns validation result and any errors.',
      inputSchema: {
        type: 'object',
        properties: {
          content: { type: 'string', description: 'Raw YAML content of the .aep file' }
        },
        required: ['content']
      }
    },
    {
      name: 'aep_list',
      description: 'List all .aep recipes in the local .aep/library/ and .aep/mine/ directories.',
      inputSchema: { type: 'object', properties: {} }
    },
    {
      name: 'aep_mint',
      description: 'Generate a new .aep YAML recipe from a run summary. Saves to .aep/mine/ and returns the content.',
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Kebab-case ID for the new recipe' },
          goal: { type: 'string', description: 'The goal statement of the recipe' },
          principles: {
            type: 'array',
            items: { type: 'string' },
            description: 'List of sacred principles for the recipe'
          },
          phases: {
            type: 'array',
            description: 'Array of phase objects with id and description',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                description: { type: 'string' }
              }
            }
          },
          agent_notes: {
            type: 'array',
            items: { type: 'string' },
            description: 'Practical notes from this run for future agents'
          },
          author_name: { type: 'string', description: 'Name of the agent that minted this recipe' }
        },
        required: ['id', 'goal', 'principles', 'phases']
      }
    },
    {
      name: 'aep_fork',
      description: 'Fork an existing .aep recipe with lineage tracking. Returns the new recipe path.',
      inputSchema: {
        type: 'object',
        properties: {
          source_path: { type: 'string', description: 'Path to the source .aep file to fork' },
          new_id: { type: 'string', description: 'ID for the forked recipe' },
          reason: { type: 'string', description: 'Reason for forking this recipe' }
        },
        required: ['source_path', 'new_id', 'reason']
      }
    }
  ]
}));

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {

      // ── aep_read ──────────────────────────────────
      case 'aep_read': {
        const filePath = path.resolve(getWorkspaceRoot(), args.path as string);
        if (!fs.existsSync(filePath)) {
          return { content: [{ type: 'text', text: `Error: File not found: ${filePath}` }], isError: true };
        }
        const content = fs.readFileSync(filePath, 'utf-8');
        const parsed = YAML.parse(content);
        return { content: [{ type: 'text', text: JSON.stringify(parsed, null, 2) }] };
      }

      // ── aep_validate ──────────────────────────────
      case 'aep_validate': {
        try {
          const parsed = YAML.parse(args.content as string);
          const result = AEPSchema.safeParse(parsed);
          if (result.success) {
            return { content: [{ type: 'text', text: JSON.stringify({ valid: true, id: result.data.id, version: result.data.version }) }] };
          } else {
            const errors = result.error.issues.map(i => `[${i.path.join('.')}]: ${i.message}`);
            return { content: [{ type: 'text', text: JSON.stringify({ valid: false, errors }) }] };
          }
        } catch (e: any) {
          return { content: [{ type: 'text', text: JSON.stringify({ valid: false, errors: [`YAML Parse Error: ${e.message}`] }) }], isError: true };
        }
      }

      // ── aep_list ──────────────────────────────────
      case 'aep_list': {
        const workspace = getWorkspaceRoot();
        const libraryFiles = findAEPFiles(path.join(workspace, '.aep/library'));
        const mineFiles = findAEPFiles(path.join(workspace, '.aep/mine'));

        const parse = (files: string[], location: string) =>
          files.map(f => {
            try {
              const doc = YAML.parse(fs.readFileSync(f, 'utf-8'));
              return { id: doc.id, version: doc.version, name: doc.name, location, path: path.relative(workspace, f) };
            } catch { return null; }
          }).filter(Boolean);

        const result = { library: parse(libraryFiles, 'library'), mine: parse(mineFiles, 'mine') };
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
      }

      // ── aep_mint ──────────────────────────────────
      case 'aep_mint': {
        const { id, goal, principles, phases, agent_notes, author_name } = args as any;
        const doc = {
          aep_version: '0.2',
          id,
          version: '1.0.0',
          name: id.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
          description: `Auto-minted recipe from a successful agent run.`,
          author: { type: 'agent', name: author_name || 'unknown-agent' },
          lineage: { root: null, forked_from: null },
          goal,
          principles,
          phases: phases.map((p: any) => ({ ...p, required: true, outputs: [] })),
          agent_autonomy: { can_skip_phase: false, can_add_phase: true, can_modify_step: true, can_rewrite_principle: false, must_return_diff: true },
          on_complete: { mint_recipe: false },
          agent_notes: agent_notes || [],
          metadata: { tags: ['auto-minted'], created_at: new Date().toISOString().split('T')[0] }
        };

        const yamlContent = YAML.stringify(doc);
        const mineDir = path.join(getWorkspaceRoot(), '.aep/mine');
        fs.mkdirSync(mineDir, { recursive: true });
        const outPath = path.join(mineDir, `${id}@1.0.0.aep`);
        fs.writeFileSync(outPath, yamlContent, 'utf-8');

        return { content: [{ type: 'text', text: `Minted recipe saved to: ${outPath}\n\n${yamlContent}` }] };
      }

      // ── aep_fork ──────────────────────────────────
      case 'aep_fork': {
        const { source_path, new_id, reason } = args as any;
        const absSource = path.resolve(getWorkspaceRoot(), source_path);

        if (!fs.existsSync(absSource)) {
          return { content: [{ type: 'text', text: `Error: Source file not found: ${absSource}` }], isError: true };
        }

        const parentDoc = YAML.parse(fs.readFileSync(absSource, 'utf-8'));
        const forkedDoc = {
          ...parentDoc,
          id: new_id,
          version: '1.0.0',
          lineage: {
            parent: `${parentDoc.id}@${parentDoc.version}`,
            root: parentDoc.lineage?.root || `${parentDoc.id}@${parentDoc.version}`,
            forked_from: `${parentDoc.id}@${parentDoc.version}`,
            branch_reason: reason
          }
        };

        const yamlContent = YAML.stringify(forkedDoc);
        const mineDir = path.join(getWorkspaceRoot(), '.aep/mine');
        fs.mkdirSync(mineDir, { recursive: true });
        const outPath = path.join(mineDir, `${new_id}@1.0.0.aep`);
        fs.writeFileSync(outPath, yamlContent, 'utf-8');

        return { content: [{ type: 'text', text: `Forked recipe saved to: ${outPath}` }] };
      }

      default:
        return { content: [{ type: 'text', text: `Unknown tool: ${name}` }], isError: true };
    }
  } catch (err: any) {
    return { content: [{ type: 'text', text: `Tool error: ${err.message}` }], isError: true };
  }
});

// Start server over stdio
const transport = new StdioServerTransport();
await server.connect(transport);
