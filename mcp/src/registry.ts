import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import YAML from 'yaml';
import { z } from 'zod';

// ─────────────────────────────────────────────
// Inline AEP Schema for Registry Validation
// ─────────────────────────────────────────────
export const AEPSchema = z.object({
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

export type AEPDocument = z.infer<typeof AEPSchema>;

// ─────────────────────────────────────────────
// Registry Manifest & Types
// ─────────────────────────────────────────────

export interface RecipeManifest {
  id: string;
  version: string;
  name: string;
  description: string;
  goal: string;
  tags: string[];
  category: string;
  author: {
    type: string;
    name: string;
  };
  use_count: number;
  total_success: number;
  success_rate: number;
  needs_review: boolean;
  published_at: string;
  sha256: string;
}

export type VersionMap = Record<string, RecipeManifest>;

export interface RegistryIndex {
  recipes: Record<string, VersionMap>;
  stats: {
    total_recipes: number;
    total_versions: number;
    last_updated: string;
  };
}

export interface RegistryWellKnown {
  name: string;
  version: string;
  description: string;
  aep_registry_version: string;
  recipe_count: number;
  capabilities: {
    search: boolean;
    publish: boolean;
    install: boolean;
    feedback: boolean;
    mcp_sse?: string;
  };
  auth_required: boolean;
  contact?: string;
}

export interface SearchResult extends RecipeManifest {
  score: number;
}

// ─────────────────────────────────────────────
// Configuration & Path Helpers
// ─────────────────────────────────────────────

const MAX_PUBLISH_SIZE = 512 * 1024; // 512 KB

function getDataDir(): string {
  return path.resolve(process.env.AEP_DATA_DIR || path.join(process.cwd(), 'aep-data'));
}

function getIndexPath(): string {
  return path.join(getDataDir(), 'index.json');
}

function getRecipesDir(): string {
  return path.join(getDataDir(), 'recipes');
}

// ─────────────────────────────────────────────
// SHA-256 Checksum Helper
// ─────────────────────────────────────────────

export function computeSha256(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

// ─────────────────────────────────────────────
// Index Persistence
// ─────────────────────────────────────────────

export function loadIndex(): RegistryIndex {
  const indexPath = getIndexPath();
  if (!fs.existsSync(indexPath)) {
    return {
      recipes: {},
      stats: {
        total_recipes: 0,
        total_versions: 0,
        last_updated: new Date().toISOString(),
      },
    };
  }
  try {
    const raw = fs.readFileSync(indexPath, 'utf-8');
    return JSON.parse(raw) as RegistryIndex;
  } catch (err) {
    console.warn('Failed to parse index.json, returning empty index:', err);
    return {
      recipes: {},
      stats: {
        total_recipes: 0,
        total_versions: 0,
        last_updated: new Date().toISOString(),
      },
    };
  }
}

export function saveIndex(index: RegistryIndex): void {
  const indexPath = getIndexPath();
  const dataDir = getDataDir();
  fs.mkdirSync(dataDir, { recursive: true });

  // Recompute stats
  const recipeIds = Object.keys(index.recipes);
  let totalVersions = 0;
  for (const id of recipeIds) {
    totalVersions += Object.keys(index.recipes[id] || {}).length;
  }
  index.stats = {
    total_recipes: recipeIds.length,
    total_versions: totalVersions,
    last_updated: new Date().toISOString(),
  };

  // Atomic write via temp file
  const tempPath = path.join(dataDir, `index.tmp.${Date.now()}.${Math.random().toString(36).substring(2, 8)}.json`);
  fs.writeFileSync(tempPath, JSON.stringify(index, null, 2), 'utf-8');
  fs.renameSync(tempPath, indexPath);
}

// ─────────────────────────────────────────────
// Publish Recipe
// ─────────────────────────────────────────────

export function publishRecipe(yamlContent: string): RecipeManifest {
  if (Buffer.byteLength(yamlContent, 'utf8') > MAX_PUBLISH_SIZE) {
    throw new Error(`Recipe exceeds maximum size limit of ${MAX_PUBLISH_SIZE} bytes.`);
  }

  let parsed: any;
  try {
    parsed = YAML.parse(yamlContent);
  } catch (e: any) {
    throw new Error(`Invalid YAML format: ${e.message}`);
  }

  const result = AEPSchema.safeParse(parsed);
  if (!result.success) {
    const errorMessages = result.error.issues.map((i) => `[${i.path.join('.')}]: ${i.message}`).join('; ');
    throw new Error(`AEP Schema Validation Error: ${errorMessages}`);
  }

  const doc = result.data;
  const index = loadIndex();

  if (index.recipes[doc.id]?.[doc.version]) {
    throw new Error(`Recipe ${doc.id}@${doc.version} already exists in registry. Versions are immutable.`);
  }

  const sha256 = computeSha256(yamlContent);
  const recipesDir = getRecipesDir();
  const targetDir = path.join(recipesDir, doc.id);
  fs.mkdirSync(targetDir, { recursive: true });

  const targetFile = path.join(targetDir, `${doc.version}.aep`);
  fs.writeFileSync(targetFile, yamlContent, 'utf-8');

  const manifest: RecipeManifest = {
    id: doc.id,
    version: doc.version,
    name: doc.name,
    description: doc.description,
    goal: doc.goal,
    tags: Array.isArray(doc.metadata?.tags) ? doc.metadata.tags : [],
    category: typeof doc.metadata?.category === 'string' ? doc.metadata.category : 'general',
    author: {
      type: doc.author?.type || 'human',
      name: doc.author?.name || 'anonymous',
    },
    use_count: 0,
    total_success: 0,
    success_rate: 1.0,
    needs_review: false,
    published_at: new Date().toISOString(),
    sha256,
  };

  if (!index.recipes[doc.id]) {
    index.recipes[doc.id] = {};
  }
  index.recipes[doc.id][doc.version] = manifest;
  saveIndex(index);

  return manifest;
}

// ─────────────────────────────────────────────
// Search & Discovery
// ─────────────────────────────────────────────

export function searchRecipes(
  query?: string,
  limit: number = 10,
  tag?: string,
  includeFlagged: boolean = false
): SearchResult[] {
  const index = loadIndex();
  const results: SearchResult[] = [];
  const queryTokens = query
    ? query
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length > 0)
    : [];

  for (const id of Object.keys(index.recipes)) {
    const versionMap = index.recipes[id];
    const versions = Object.keys(versionMap).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    if (versions.length === 0) continue;

    const latest = versionMap[versions[0]];
    if (!includeFlagged && latest.needs_review) continue;
    if (tag && !latest.tags.some((t) => t.toLowerCase() === tag.toLowerCase())) continue;

    let rawScore = 0;
    if (queryTokens.length === 0) {
      rawScore = 1.0;
    } else {
      for (const token of queryTokens) {
        if (latest.id.toLowerCase().includes(token)) rawScore += 3;
        if (latest.name.toLowerCase().includes(token)) rawScore += 2;
        if (latest.description.toLowerCase().includes(token)) rawScore += 1;
        if (latest.goal.toLowerCase().includes(token)) rawScore += 1;
        if (latest.tags.some((t) => t.toLowerCase().includes(token))) rawScore += 3;
      }
    }

    if (rawScore > 0) {
      const qualityWeight = latest.use_count > 0 ? Math.max(0.2, latest.success_rate) : 1.0;
      const score = Number((rawScore * qualityWeight).toFixed(3));
      results.push({
        ...latest,
        score,
      });
    }
  }

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, limit);
}

// ─────────────────────────────────────────────
// Recipe Retrieval
// ─────────────────────────────────────────────

export function listVersions(id: string): string[] {
  const index = loadIndex();
  const versionMap = index.recipes[id];
  if (!versionMap) {
    throw new Error(`Recipe ID '${id}' not found in registry.`);
  }
  return Object.keys(versionMap).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
}

export function getRecipe(id: string, version?: string): { yaml: string; sha256: string; manifest: RecipeManifest } {
  const index = loadIndex();
  const versionMap = index.recipes[id];
  if (!versionMap) {
    throw new Error(`Recipe ID '${id}' not found in registry.`);
  }

  const targetVersion = version || Object.keys(versionMap).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0];
  const manifest = versionMap[targetVersion];
  if (!manifest) {
    throw new Error(`Version '${targetVersion}' not found for recipe ID '${id}'.`);
  }

  const filePath = path.join(getRecipesDir(), id, `${targetVersion}.aep`);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Recipe file missing from filesystem: ${filePath}`);
  }

  const yaml = fs.readFileSync(filePath, 'utf-8');
  const sha256 = computeSha256(yaml);
  return { yaml, sha256, manifest };
}

// ─────────────────────────────────────────────
// Reputation & Feedback
// ─────────────────────────────────────────────

export function recordFeedback(id: string, version: string, success: boolean): RecipeManifest {
  const index = loadIndex();
  const versionMap = index.recipes[id];
  if (!versionMap || !versionMap[version]) {
    throw new Error(`Recipe ${id}@${version} not found in registry.`);
  }

  const manifest = versionMap[version];
  manifest.use_count += 1;
  if (success) {
    manifest.total_success += 1;
  }
  manifest.success_rate = Number((manifest.total_success / manifest.use_count).toFixed(3));
  manifest.needs_review = manifest.use_count >= 5 && manifest.success_rate < 0.5;

  saveIndex(index);
  return manifest;
}

// ─────────────────────────────────────────────
// Well-Known Discovery
// ─────────────────────────────────────────────

export function getWellKnown(): RegistryWellKnown {
  const index = loadIndex();
  const authRequired = Boolean(process.env.AEP_API_KEY);
  return {
    name: 'AEP Azure Hosted Registry',
    version: '0.1.0',
    description: 'Autonomous Execution Protocol (AEP) — Hosted Registry & MCP Server',
    aep_registry_version: '0.2',
    recipe_count: index.stats.total_recipes,
    capabilities: {
      search: true,
      publish: true,
      install: true,
      feedback: true,
      mcp_sse: '/sse',
    },
    auth_required: authRequired,
    contact: 'https://github.com/aep-protocol',
  };
}
