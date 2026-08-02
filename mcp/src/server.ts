import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import fs from 'fs';
import path from 'path';
import YAML from 'yaml';
import { z } from 'zod';
import express from 'express';
import cors from 'cors';
import {
  AEPSchema,
  getWellKnown,
  searchRecipes,
  listVersions,
  getRecipe,
  publishRecipe,
  recordFeedback,
  computeSha256,
} from './registry.js';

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
// MCP Server Configuration
// ─────────────────────────────────────────────

const server = new Server(
  { name: 'aep-mcp', version: '0.1.0' },
  { capabilities: { tools: {} } }
);

// List available tools (Local + Remote TAP Registry)
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    // ── Local Workspace Tools ──────────────────
    {
      name: 'aep_read',
      description: 'Parse and return a .aep recipe file as structured JSON. Pass the file path.',
      inputSchema: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Absolute or relative path to the .aep file' },
        },
        required: ['path'],
      },
    },
    {
      name: 'aep_validate',
      description: 'Validate .aep YAML content against the AEP schema. Returns validation result and any errors.',
      inputSchema: {
        type: 'object',
        properties: {
          content: { type: 'string', description: 'Raw YAML content of the .aep file' },
        },
        required: ['content'],
      },
    },
    {
      name: 'aep_list',
      description: 'List all .aep recipes in the local .aep/library/ and .aep/mine/ directories.',
      inputSchema: { type: 'object', properties: {} },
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
            description: 'List of sacred principles for the recipe',
          },
          phases: {
            type: 'array',
            description: 'Array of phase objects with id and description',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                description: { type: 'string' },
              },
            },
          },
          agent_notes: {
            type: 'array',
            items: { type: 'string' },
            description: 'Practical notes from this run for future agents',
          },
          author_name: { type: 'string', description: 'Name of the agent that minted this recipe' },
        },
        required: ['id', 'goal', 'principles', 'phases'],
      },
    },
    {
      name: 'aep_fork',
      description: 'Fork an existing .aep recipe with lineage tracking. Returns the new recipe path.',
      inputSchema: {
        type: 'object',
        properties: {
          source_path: { type: 'string', description: 'Path to the source .aep file to fork' },
          new_id: { type: 'string', description: 'ID for the forked recipe' },
          reason: { type: 'string', description: 'Reason for forking this recipe' },
        },
        required: ['source_path', 'new_id', 'reason'],
      },
    },

    // ── Remote TAP Registry Tools ──────────────
    {
      name: 'aep_search_remote',
      description: 'Search a remote hosted AEP/TAP registry for recipes matching intent, keyword, or tag.',
      inputSchema: {
        type: 'object',
        properties: {
          registry_url: { type: 'string', description: 'Base URL of the remote registry (e.g. https://my-registry.azurecontainerapps.io)' },
          query: { type: 'string', description: 'Search keyword or intent query' },
          limit: { type: 'number', description: 'Maximum number of results to return (default: 10)' },
          tag: { type: 'string', description: 'Optional tag filter' },
        },
        required: ['registry_url'],
      },
    },
    {
      name: 'aep_publish_remote',
      description: 'Publish a local .aep recipe to a remote hosted AEP/TAP registry.',
      inputSchema: {
        type: 'object',
        properties: {
          registry_url: { type: 'string', description: 'Base URL of the remote registry' },
          file_path: { type: 'string', description: 'Path to the local .aep file to publish' },
          token: { type: 'string', description: 'Bearer API token for authentication (optional if server is open)' },
        },
        required: ['registry_url', 'file_path'],
      },
    },
    {
      name: 'aep_install_remote',
      description: 'Download a recipe from a remote AEP/TAP registry, verify its SHA-256 checksum, and save to local .aep/library/.',
      inputSchema: {
        type: 'object',
        properties: {
          registry_url: { type: 'string', description: 'Base URL of the remote registry' },
          id: { type: 'string', description: 'Recipe ID to install' },
          version: { type: 'string', description: 'Specific semver version (optional, latest if omitted)' },
        },
        required: ['registry_url', 'id'],
      },
    },
    {
      name: 'aep_report_feedback',
      description: 'Report execution outcome (success or failure) for a recipe to update its reputation metrics on the remote registry.',
      inputSchema: {
        type: 'object',
        properties: {
          registry_url: { type: 'string', description: 'Base URL of the remote registry' },
          id: { type: 'string', description: 'Recipe ID' },
          version: { type: 'string', description: 'Recipe version' },
          success: { type: 'boolean', description: 'Whether the recipe task succeeded' },
          agent_name: { type: 'string', description: 'Name of the reporting agent' },
        },
        required: ['registry_url', 'id', 'version', 'success'],
      },
    },
  ],
}));

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      // ── aep_read ──────────────────────────────────
      case 'aep_read': {
        const filePath = path.resolve(getWorkspaceRoot(), args?.path as string);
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
          const parsed = YAML.parse(args?.content as string);
          const result = AEPSchema.safeParse(parsed);
          if (result.success) {
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify({ valid: true, id: result.data.id, version: result.data.version }),
                },
              ],
            };
          } else {
            const errors = result.error.issues.map((i) => `[${i.path.join('.')}]: ${i.message}`);
            return { content: [{ type: 'text', text: JSON.stringify({ valid: false, errors }) }] };
          }
        } catch (e: any) {
          return {
            content: [{ type: 'text', text: JSON.stringify({ valid: false, errors: [`YAML Parse Error: ${e.message}`] }) }],
            isError: true,
          };
        }
      }

      // ── aep_list ──────────────────────────────────
      case 'aep_list': {
        const workspace = getWorkspaceRoot();
        const libraryFiles = findAEPFiles(path.join(workspace, '.aep/library'));
        const mineFiles = findAEPFiles(path.join(workspace, '.aep/mine'));

        const parse = (files: string[], location: string) =>
          files
            .map((f) => {
              try {
                const doc = YAML.parse(fs.readFileSync(f, 'utf-8'));
                return { id: doc.id, version: doc.version, name: doc.name, location, path: path.relative(workspace, f) };
              } catch {
                return null;
              }
            })
            .filter(Boolean);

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
          name: id
            .split('-')
            .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1))
            .join(' '),
          description: `Auto-minted recipe from a successful agent run.`,
          author: { type: 'agent', name: author_name || 'unknown-agent' },
          lineage: { root: null, forked_from: null },
          goal,
          principles,
          phases: phases.map((p: any) => ({ ...p, required: true, outputs: [] })),
          agent_autonomy: {
            can_skip_phase: false,
            can_add_phase: true,
            can_modify_step: true,
            can_rewrite_principle: false,
            must_return_diff: true,
          },
          on_complete: { mint_recipe: false },
          agent_notes: agent_notes || [],
          metadata: { tags: ['auto-minted'], created_at: new Date().toISOString().split('T')[0] },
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
            branch_reason: reason,
          },
        };

        const yamlContent = YAML.stringify(forkedDoc);
        const mineDir = path.join(getWorkspaceRoot(), '.aep/mine');
        fs.mkdirSync(mineDir, { recursive: true });
        const outPath = path.join(mineDir, `${new_id}@1.0.0.aep`);
        fs.writeFileSync(outPath, yamlContent, 'utf-8');

        return { content: [{ type: 'text', text: `Forked recipe saved to: ${outPath}` }] };
      }

      // ── aep_search_remote ─────────────────────────
      case 'aep_search_remote': {
        const { registry_url, query, limit, tag } = args as any;
        const baseUrl = (registry_url as string).replace(/\/$/, '');
        const params = new URLSearchParams();
        if (query) params.set('q', query);
        if (limit) params.set('limit', String(limit));
        if (tag) params.set('tag', tag);

        const resp = await fetch(`${baseUrl}/api/aep/search?${params.toString()}`);
        if (!resp.ok) {
          throw new Error(`Remote search failed (${resp.status}): ${await resp.text()}`);
        }
        const data = await resp.json();
        return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
      }

      // ── aep_publish_remote ────────────────────────
      case 'aep_publish_remote': {
        const { registry_url, file_path, token } = args as any;
        const baseUrl = (registry_url as string).replace(/\/$/, '');
        const absPath = path.resolve(getWorkspaceRoot(), file_path);
        if (!fs.existsSync(absPath)) {
          return { content: [{ type: 'text', text: `Error: File not found: ${absPath}` }], isError: true };
        }
        const yamlContent = fs.readFileSync(absPath, 'utf-8');

        const headers: Record<string, string> = {
          'Content-Type': 'text/yaml',
        };
        if (token) {
          headers['Authorization'] = `Bearer ${token}`;
        } else if (process.env.AEP_API_KEY) {
          headers['Authorization'] = `Bearer ${process.env.AEP_API_KEY}`;
        }

        const resp = await fetch(`${baseUrl}/api/aep/publish`, {
          method: 'POST',
          headers,
          body: yamlContent,
        });
        if (!resp.ok) {
          throw new Error(`Publish failed (${resp.status}): ${await resp.text()}`);
        }
        const data = await resp.json();
        return { content: [{ type: 'text', text: `Successfully published to remote registry:\n${JSON.stringify(data, null, 2)}` }] };
      }

      // ── aep_install_remote ────────────────────────
      case 'aep_install_remote': {
        const { registry_url, id, version } = args as any;
        const baseUrl = (registry_url as string).replace(/\/$/, '');
        const url = `${baseUrl}/api/aep/${encodeURIComponent(id)}${version ? '/' + encodeURIComponent(version) : ''}`;
        const resp = await fetch(url);
        if (!resp.ok) {
          throw new Error(`Failed to fetch recipe '${id}' (${resp.status}): ${await resp.text()}`);
        }

        const shaHeader = resp.headers.get('X-AEP-Checksum');
        const yamlContent = await resp.text();

        if (shaHeader && shaHeader.startsWith('sha256:')) {
          const expectedSha = shaHeader.replace('sha256:', '');
          const actualSha = computeSha256(yamlContent);
          if (expectedSha !== actualSha) {
            throw new Error(`SHA-256 Checksum Mismatch! Expected '${expectedSha}', got '${actualSha}'. Aborting install.`);
          }
        }

        const parsed = YAML.parse(yamlContent);
        const res = AEPSchema.safeParse(parsed);
        if (!res.success) {
          throw new Error(`Downloaded recipe failed schema validation!`);
        }

        const libraryDir = path.join(getWorkspaceRoot(), '.aep/library');
        fs.mkdirSync(libraryDir, { recursive: true });
        const outPath = path.join(libraryDir, `${res.data.id}@${res.data.version}.aep`);
        fs.writeFileSync(outPath, yamlContent, 'utf-8');

        return { content: [{ type: 'text', text: `Installed '${res.data.id}@${res.data.version}' to: ${outPath}` }] };
      }

      // ── aep_report_feedback ───────────────────────
      case 'aep_report_feedback': {
        const { registry_url, id, version, success, agent_name } = args as any;
        const baseUrl = (registry_url as string).replace(/\/$/, '');
        const resp = await fetch(`${baseUrl}/api/aep/feedback`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, version, success, agent_name }),
        });
        if (!resp.ok) {
          throw new Error(`Feedback report failed (${resp.status}): ${await resp.text()}`);
        }
        const data = await resp.json();
        return { content: [{ type: 'text', text: `Reputation metrics updated:\n${JSON.stringify(data, null, 2)}` }] };
      }

      default:
        return { content: [{ type: 'text', text: `Unknown tool: ${name}` }], isError: true };
    }
  } catch (err: any) {
    return { content: [{ type: 'text', text: `Tool error: ${err.message}` }], isError: true };
  }
});

// ─────────────────────────────────────────────
// Mode Launch: HTTP / SSE vs Stdio
// ─────────────────────────────────────────────

const isHttpMode = Boolean(process.env.PORT) || process.argv.includes('--http');

if (isHttpMode) {
  const app = express();
  app.use(cors());

  // JSON Body Parser for API endpoints (except raw yaml body for /publish)
  app.use(express.json());

  // ── Auth Middleware ──────────────────────────
  const requireAuth = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const configuredKey = process.env.AEP_API_KEY;
    if (!configuredKey) {
      next(); // Open by default if no secret configured
      return;
    }
    const header = req.headers.authorization;
    if (header === `Bearer ${configuredKey}`) {
      next();
    } else {
      res.status(401).json({ error: 'Unauthorized. Valid Bearer API key required.' });
    }
  };

  // ── TAP Registry Wire Protocol Endpoints ────
  app.get('/.well-known/aep-registry.json', (_req, res) => {
    try {
      res.json(getWellKnown());
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.get('/api/aep/search', (req, res) => {
    try {
      const q = req.query.q as string | undefined;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 10;
      const tag = req.query.tag as string | undefined;
      const includeFlagged = req.query.includeFlagged === 'true';
      const results = searchRecipes(q, limit, tag, includeFlagged);
      res.json(results);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  app.get('/api/aep/:id', (req, res) => {
    try {
      const versions = listVersions(req.params.id);
      res.json({ id: req.params.id, versions });
    } catch (e: any) {
      res.status(404).json({ error: e.message });
    }
  });

  app.get('/api/aep/:id/:version/manifest', (req, res) => {
    try {
      const { manifest } = getRecipe(req.params.id, req.params.version);
      res.json(manifest);
    } catch (e: any) {
      res.status(404).json({ error: e.message });
    }
  });

  app.get('/api/aep/:id/:version', (req, res) => {
    try {
      const { yaml, sha256 } = getRecipe(req.params.id, req.params.version);
      res.setHeader('X-AEP-Checksum', `sha256:${sha256}`);
      res.setHeader('Content-Type', 'text/yaml');
      res.send(yaml);
    } catch (e: any) {
      res.status(404).json({ error: e.message });
    }
  });

  app.post('/api/aep/publish', requireAuth, express.text({ type: '*/*' }), (req, res) => {
    try {
      const content = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
      const manifest = publishRecipe(content);
      res.status(201).json(manifest);
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  app.post('/api/aep/feedback', (req, res) => {
    try {
      const { id, version, success } = req.body;
      if (!id || !version || typeof success !== 'boolean') {
        res.status(400).json({ error: 'Missing required fields: id, version, success (boolean)' });
        return;
      }
      const manifest = recordFeedback(id, version, success);
      res.json(manifest);
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  // ── MCP SSE Transport Endpoints ─────────────
  const activeTransports = new Map<string, SSEServerTransport>();

  app.get('/sse', async (_req, res) => {
    try {
      const transport = new SSEServerTransport('/message', res);
      activeTransports.set(transport.sessionId, transport);
      transport.onclose = () => {
        activeTransports.delete(transport.sessionId);
      };
      await server.connect(transport);
    } catch (e: any) {
      console.error('SSE connection error:', e);
    }
  });

  app.post('/message', async (req, res) => {
    try {
      const sessionId = req.query.sessionId as string;
      const transport = activeTransports.get(sessionId);
      if (!transport) {
        res.status(404).json({ error: 'Session ID not found' });
        return;
      }
      await transport.handlePostMessage(req, res, req.body);
    } catch (e: any) {
      console.error('POST /message error:', e);
      res.status(500).json({ error: e.message });
    }
  });

  const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
  const host = process.env.HOST || '0.0.0.0';

  app.listen(port, host, () => {
    console.log(`\n🚀 AEP Azure Hosted MCP & TAP Registry Server running!`);
    console.log(`  • Host:                 http://${host}:${port}`);
    console.log(`  • Discovery Manifest:   http://${host}:${port}/.well-known/aep-registry.json`);
    console.log(`  • TAP Search API:       http://${host}:${port}/api/aep/search?q=...`);
    console.log(`  • MCP SSE Transport:    http://${host}:${port}/sse\n`);
  });
} else {
  // Stdio Mode (default for local command-line usage)
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
