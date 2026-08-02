import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import http from 'http';
import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { installCommand } from '../src/commands/install.ts';

function sha256(str: string) {
  return crypto.createHash('sha256').update(str).digest('hex');
}

const VALID_AEP_YAML = `
aep_version: "0.2"
id: "test-recipe"
version: "1.0.0"
name: "Test Recipe"
description: "A valid recipe for testing install verification."
author:
  type: "human"
  name: "Test Engineer"
goal: "Verify download and SHA-256 integrity checks."
principles:
  - "Always check hashes"
phases:
  - id: "p1"
    description: "Install"
    required: true
    outputs: []
`;

describe('AEP CLI Install Command Integrity Check', () => {
  let server: http.Server;
  let baseUrl: string;
  let tmpDir: string;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      const url = new URL(req.url || '', `http://${req.headers.host}`);

      if (req.method === 'GET' && url.pathname === '/api/aep/test-recipe/1.0.0') {
        const hash = sha256(VALID_AEP_YAML);
        res.writeHead(200, {
          'Content-Type': 'text/yaml',
          'X-AEP-Checksum': `sha256:${hash}`,
        });
        res.end(VALID_AEP_YAML);
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/aep/bad-checksum/1.0.0') {
        res.writeHead(200, {
          'Content-Type': 'text/yaml',
          'X-AEP-Checksum': 'sha256:0000000000000000000000000000000000000000000000000000000000000000',
        });
        res.end(VALID_AEP_YAML);
        return;
      }

      res.writeHead(404);
      res.end('Not found');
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

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aep-install-test-'));
  });

  afterEach(() => {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  });

  it('valid checksum allows recipe file to be written to output path', async () => {
    await installCommand('test-recipe@1.0.0', {
      registry: baseUrl,
      out: tmpDir,
      throwOnError: true,
    });

    const expectedFile = path.join(tmpDir, 'test-recipe@1.0.0.aep');
    expect(fs.existsSync(expectedFile)).toBe(true);
    const content = fs.readFileSync(expectedFile, 'utf-8');
    expect(content).toBe(VALID_AEP_YAML);
  });

  it('SHA-256 mismatch causes rejection and aborts installation', async () => {
    await expect(
      installCommand('bad-checksum@1.0.0', {
        registry: baseUrl,
        out: tmpDir,
        throwOnError: true,
      })
    ).rejects.toThrowError(/SHA-256 Checksum Mismatch/i);

    const expectedFile = path.join(tmpDir, 'bad-checksum@1.0.0.aep');
    expect(fs.existsSync(expectedFile)).toBe(false);
  });
});
