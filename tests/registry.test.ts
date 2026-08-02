import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import {
  computeSha256,
  publishRecipe,
  searchRecipes,
  getRecipe,
  listVersions,
  recordFeedback,
  getWellKnown,
} from '../mcp/src/registry.ts';

const SAMPLE_YAML = `
aep_version: "0.2"
id: "unit-test-recipe"
version: "1.0.0"
name: "Unit Test Recipe"
description: "An automated test recipe for verifying TAP search and registry features."
author:
  type: "human"
  name: "Test Runner"
goal: "Ensure that publishing and searching work reliably."
principles:
  - "Must be reproducible"
phases:
  - id: "setup"
    description: "Initialize test environment"
    required: true
    outputs: []
metadata:
  tags:
    - "testing"
    - "automation"
    - "vitest"
`;

describe('AEP TAP Registry Engine', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aep-registry-test-'));
    process.env.AEP_DATA_DIR = tmpDir;
  });

  afterEach(() => {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup error
    }
  });

  it('computes consistent SHA-256 hashes', () => {
    const hash1 = computeSha256('hello world');
    const hash2 = computeSha256('hello world');
    expect(hash1).toBe(hash2);
    expect(hash1).toHaveLength(64);
  });

  it('publishes a recipe, updates index, and retrieves it', () => {
    const manifest = publishRecipe(SAMPLE_YAML);
    expect(manifest.id).toBe('unit-test-recipe');
    expect(manifest.version).toBe('1.0.0');
    expect(manifest.tags).toContain('testing');

    // Retrieve via getRecipe
    const retrieved = getRecipe('unit-test-recipe', '1.0.0');
    expect(retrieved.manifest.id).toBe('unit-test-recipe');
    expect(retrieved.sha256).toBe(manifest.sha256);

    // List versions
    const versions = listVersions('unit-test-recipe');
    expect(versions).toContain('1.0.0');
  });

  it('rejects publishing duplicate id@version', () => {
    publishRecipe(SAMPLE_YAML);
    expect(() => publishRecipe(SAMPLE_YAML)).toThrowError(/already exists/i);
  });

  it('searches recipes and applies scoring matches correctly', () => {
    publishRecipe(SAMPLE_YAML);

    const results = searchRecipes('automation', 10);
    expect(results.length).toBe(1);
    expect(results[0].id).toBe('unit-test-recipe');
    expect(results[0].score).toBeGreaterThan(0);

    // Filter by tag
    const tagResults = searchRecipes(undefined, 10, 'testing');
    expect(tagResults.length).toBe(1);
  });

  it('records feedback, updates success rate, and sets needs_review flag below 0.5 after >=5 uses', () => {
    publishRecipe(SAMPLE_YAML);

    // 1st feedback: success
    let updated = recordFeedback('unit-test-recipe', '1.0.0', true);
    expect(updated.use_count).toBe(1);
    expect(updated.success_rate).toBe(1.0);
    expect(updated.needs_review).toBe(false);

    // 2nd feedback: failure -> 1/2 = 50% (0.5), count = 2 (no flag yet since < 5)
    updated = recordFeedback('unit-test-recipe', '1.0.0', false);
    expect(updated.use_count).toBe(2);
    expect(updated.success_rate).toBe(0.5);
    expect(updated.needs_review).toBe(false);

    // Add 3 more failures -> 1/5 = 0.2 (20%), count = 5 -> should trigger needs_review!
    recordFeedback('unit-test-recipe', '1.0.0', false);
    recordFeedback('unit-test-recipe', '1.0.0', false);
    updated = recordFeedback('unit-test-recipe', '1.0.0', false);

    expect(updated.use_count).toBe(5);
    expect(updated.success_rate).toBe(0.2);
    expect(updated.needs_review).toBe(true);
  });

  it('returns valid well-known discovery manifest', () => {
    const wellKnown = getWellKnown();
    expect(wellKnown.aep_registry_version).toBeDefined();
    expect(wellKnown.capabilities.search).toBe(true);
  });
});
