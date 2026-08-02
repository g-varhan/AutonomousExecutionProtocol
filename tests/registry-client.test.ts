import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'http';
import crypto from 'crypto';
import {
  getWellKnown,
  searchRegistry,
  publishToRegistry,
  fetchFromRegistry,
  reportFeedbackToRegistry,
  RegistryError,
} from '../src/client/registry-client.ts';

function sha256(str: string) {
  return crypto.createHash('sha256').update(str).digest('hex');
}

const GOOD_YAML = `
aep_version: "0.2"
id: "test-recipe"
version: "1.0.0"
name: "Test Recipe"
goal: "Test download"
principles: ["Test"]
phases: []
`;

describe('TAP Registry Client Wire Protocol', () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      const url = new URL(req.url || '', `http://${req.headers.host}`);

      if (req.method === 'GET' && url.pathname === '/.well-known/aep-registry.json') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          aep_registry_version: '0.2',
          name: 'Test Registry',
          description: 'Mock Registry',
          capabilities: { search: true, publish: true, install: true, feedback: true },
        }));
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/aep/search') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify([
          { id: 'test-1', version: '1.0.0', name: 'Test 1', score: 10, success_rate: 0.9, needs_review: false }
        ]));
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/aep/publish') {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', () => {
          res.writeHead(201, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            id: 'published-1',
            version: '1.0.0',
            name: 'Published 1',
            sha256: sha256(body),
          }));
        });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/aep/test-recipe/1.0.0') {
        const hash = sha256(GOOD_YAML);
        res.writeHead(200, {
          'Content-Type': 'text/yaml',
          'X-AEP-Checksum': `sha256:${hash}`,
        });
        res.end(GOOD_YAML);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/aep/bad-checksum/1.0.0') {
        res.writeHead(200, {
          'Content-Type': 'text/yaml',
          'X-AEP-Checksum': 'sha256:0000000000000000000000000000000000000000000000000000000000000000',
        });
        res.end(GOOD_YAML);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/aep/feedback') {
        let body = '';
        req.on('data', chunk => { body += chunk; });
        req.on('end', () => {
          const parsed = JSON.parse(body);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            id: parsed.id,
            version: parsed.version,
            use_count: 1,
            success_rate: parsed.success ? 1.0 : 0.0,
            needs_review: false,
          }));
        });
        return;
      }

      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not found' }));
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address() as http.AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(() => {
    server.close();
  });

  it('fetches well-known discovery manifest', async () => {
    const wellKnown = await getWellKnown(baseUrl);
    expect(wellKnown.aep_registry_version).toBe('0.2');
    expect(wellKnown.capabilities.search).toBe(true);
  });

  it('searches remote registry', async () => {
    const results = await searchRegistry(baseUrl, 'test');
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe('test-1');
  });

  it('publishes recipe to remote registry', async () => {
    const manifest = await publishToRegistry(baseUrl, GOOD_YAML);
    expect(manifest.id).toBe('published-1');
    expect(manifest.sha256).toHaveLength(64);
  });

  it('fetches recipe and verifies matching SHA-256 header', async () => {
    const res = await fetchFromRegistry(baseUrl, 'test-recipe', '1.0.0');
    expect(res.id).toBe('test-recipe');
    expect(res.sha256).toBe(sha256(GOOD_YAML));
  });

  it('rejects download when SHA-256 header does not match content', async () => {
    await expect(fetchFromRegistry(baseUrl, 'bad-checksum', '1.0.0'))
      .rejects.toThrowError(/SHA-256 Checksum Mismatch/i);
  });

  it('reports execution feedback to registry', async () => {
    const manifest = await reportFeedbackToRegistry(baseUrl, 'test-recipe', '1.0.0', true, 'test-agent');
    expect(manifest.id).toBe('test-recipe');
    expect(manifest.success_rate).toBe(1.0);
  });
});
