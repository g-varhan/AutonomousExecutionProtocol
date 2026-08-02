import crypto from 'crypto';

export class RegistryError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = 'RegistryError';
  }
}

export interface RecipeManifest {
  id: string;
  version: string;
  name: string;
  description: string;
  goal: string;
  tags: string[];
  category?: string;
  author: string;
  use_count: number;
  total_success: number;
  success_rate: number;
  needs_review: boolean;
  published_at: string;
  sha256: string;
}

export interface RecipeSearchResult {
  id: string;
  version: string;
  name: string;
  description: string;
  tags: string[];
  score: number;
  success_rate: number;
  needs_review: boolean;
}

export interface RegistryWellKnown {
  aep_registry_version: string;
  name: string;
  description: string;
  capabilities: {
    search: boolean;
    publish: boolean;
    install: boolean;
    feedback: boolean;
    mcp_sse?: string;
  };
}

function computeSha256(content: string): string {
  return crypto.createHash('sha256').update(content).digest('hex');
}

export async function getWellKnown(baseUrl: string): Promise<RegistryWellKnown> {
  const url = `${baseUrl.replace(/\/$/, '')}/.well-known/aep-registry.json`;
  try {
    const res = await fetch(url);
    if (!res.ok) {
      throw new RegistryError(`Failed to fetch registry discovery manifest (${res.status}): ${await res.text()}`, res.status);
    }
    return await res.json() as RegistryWellKnown;
  } catch (err: any) {
    if (err instanceof RegistryError) throw err;
    throw new RegistryError(`Network error connecting to registry ${url}: ${err.message}`);
  }
}

export async function searchRegistry(
  baseUrl: string,
  query?: string,
  opts?: { limit?: number; tag?: string; includeFlagged?: boolean }
): Promise<RecipeSearchResult[]> {
  const base = baseUrl.replace(/\/$/, '');
  const params = new URLSearchParams();
  if (query) params.set('q', query);
  if (opts?.limit) params.set('limit', String(opts.limit));
  if (opts?.tag) params.set('tag', opts.tag);
  if (opts?.includeFlagged) params.set('includeFlagged', 'true');

  const url = `${base}/api/aep/search?${params.toString()}`;
  try {
    const res = await fetch(url);
    if (!res.ok) {
      throw new RegistryError(`Registry search failed (${res.status}): ${await res.text()}`, res.status);
    }
    return await res.json() as RecipeSearchResult[];
  } catch (err: any) {
    if (err instanceof RegistryError) throw err;
    throw new RegistryError(`Network error during registry search: ${err.message}`);
  }
}

export async function publishToRegistry(
  baseUrl: string,
  yamlContent: string,
  token?: string
): Promise<RecipeManifest> {
  const url = `${baseUrl.replace(/\/$/, '')}/api/aep/publish`;
  const headers: Record<string, string> = {
    'Content-Type': 'text/yaml',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  } else if (process.env.AEP_API_KEY) {
    headers['Authorization'] = `Bearer ${process.env.AEP_API_KEY}`;
  }

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: yamlContent,
    });
    if (!res.ok) {
      const msg = await res.text();
      throw new RegistryError(`Failed to publish recipe (${res.status}): ${msg}`, res.status);
    }
    return await res.json() as RecipeManifest;
  } catch (err: any) {
    if (err instanceof RegistryError) throw err;
    throw new RegistryError(`Network error during recipe publish: ${err.message}`);
  }
}

export async function fetchFromRegistry(
  baseUrl: string,
  id: string,
  version?: string
): Promise<{ yaml: string; sha256: string; id: string; version: string }> {
  const base = baseUrl.replace(/\/$/, '');
  const url = `${base}/api/aep/${encodeURIComponent(id)}${version ? '/' + encodeURIComponent(version) : ''}`;
  try {
    const res = await fetch(url);
    if (!res.ok) {
      const msg = await res.text();
      throw new RegistryError(`Failed to fetch recipe '${id}' (${res.status}): ${msg}`, res.status);
    }

    const shaHeader = res.headers.get('X-AEP-Checksum');
    const yaml = await res.text();
    const actualSha = computeSha256(yaml);

    if (shaHeader && shaHeader.startsWith('sha256:')) {
      const expectedSha = shaHeader.replace('sha256:', '');
      if (expectedSha !== actualSha) {
        throw new RegistryError(
          `SHA-256 Checksum Mismatch! Registry expected '${expectedSha}', but received '${actualSha}'. Potential tamper or corrupted download.`
        );
      }
    }

    // Try to get resolved id and version from headers or parse YAML if not present
    return { yaml, sha256: actualSha, id, version: version || 'latest' };
  } catch (err: any) {
    if (err instanceof RegistryError) throw err;
    throw new RegistryError(`Network error fetching recipe '${id}': ${err.message}`);
  }
}

export async function reportFeedbackToRegistry(
  baseUrl: string,
  id: string,
  version: string,
  success: boolean,
  agentName?: string
): Promise<RecipeManifest> {
  const url = `${baseUrl.replace(/\/$/, '')}/api/aep/feedback`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, version, success, agent_name: agentName }),
    });
    if (!res.ok) {
      const msg = await res.text();
      throw new RegistryError(`Failed to report feedback (${res.status}): ${msg}`, res.status);
    }
    return await res.json() as RecipeManifest;
  } catch (err: any) {
    if (err instanceof RegistryError) throw err;
    throw new RegistryError(`Network error reporting feedback: ${err.message}`);
  }
}
