import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { AEPSchema } from '../src/schema/aep.js';
import { validateAEPContent } from '../src/commands/validate.js';

const EXAMPLES_DIR = path.resolve(__dirname, '../examples');

// ─────────────────────────────────────────────
// v0.2 Example File Validation
// ─────────────────────────────────────────────

describe('AEP v0.2 Example Files — Valid', () => {
  const v2Files = [
    'deep-research@2.0.0.aep',
    'code-review@2.0.0.aep',
    'summarize-document@2.0.0.aep',
    'auto-minted-pgbug@2.0.0.aep',
  ];

  for (const filename of v2Files) {
    it(`validates ${filename}`, () => {
      const content = fs.readFileSync(path.join(EXAMPLES_DIR, filename), 'utf-8');
      const res = validateAEPContent(content);
      expect(res.valid, `${filename} should be valid — errors: ${res.errors?.join(', ')}`).toBe(true);
    });
  }

  it('deep-research has at least one failure_mode', () => {
    const content = fs.readFileSync(path.join(EXAMPLES_DIR, 'deep-research@2.0.0.aep'), 'utf-8');
    const res = validateAEPContent(content);
    expect(res.data?.failure_modes?.length).toBeGreaterThan(0);
  });

  it('auto-minted-pgbug has author.type = agent', () => {
    const content = fs.readFileSync(path.join(EXAMPLES_DIR, 'auto-minted-pgbug@2.0.0.aep'), 'utf-8');
    const res = validateAEPContent(content);
    expect(res.data?.author?.type).toBe('agent');
  });

  it('auto-minted-pgbug has agent_notes with at least 2 entries', () => {
    const content = fs.readFileSync(path.join(EXAMPLES_DIR, 'auto-minted-pgbug@2.0.0.aep'), 'utf-8');
    const res = validateAEPContent(content);
    expect(res.data?.agent_notes?.length).toBeGreaterThanOrEqual(2);
  });

  it('deep-research has on_complete.mint_recipe = true', () => {
    const content = fs.readFileSync(path.join(EXAMPLES_DIR, 'deep-research@2.0.0.aep'), 'utf-8');
    const res = validateAEPContent(content);
    expect(res.data?.on_complete?.mint_recipe).toBe(true);
  });
});

// ─────────────────────────────────────────────
// v0.2 Schema — Invalid Documents
// ─────────────────────────────────────────────

describe('AEP v0.2 Schema — Rejects Invalid Documents', () => {
  it('rejects document missing required goal field', () => {
    const doc = {
      aep_version: '0.2',
      id: 'test-recipe',
      version: '1.0.0',
      name: 'Test Recipe',
      description: 'A test',
      principles: ['Be accurate'],
      phases: [{ id: 'do-it', description: 'Do the thing' }],
      // goal is intentionally missing
    };
    const res = AEPSchema.safeParse(doc);
    expect(res.success).toBe(false);
  });

  it('rejects document with non-kebab-case id', () => {
    const doc = {
      aep_version: '0.2',
      id: 'My Recipe With Spaces',
      version: '1.0.0',
      name: 'Test',
      description: 'A test',
      goal: 'Do something',
      principles: ['Be accurate'],
      phases: [{ id: 'step', description: 'step description' }],
    };
    const res = AEPSchema.safeParse(doc);
    expect(res.success).toBe(false);
  });

  it('rejects document with zero phases', () => {
    const doc = {
      aep_version: '0.2',
      id: 'test-recipe',
      version: '1.0.0',
      name: 'Test Recipe',
      description: 'A test',
      goal: 'Do something',
      principles: ['Be accurate'],
      phases: [],
    };
    const res = AEPSchema.safeParse(doc);
    expect(res.success).toBe(false);
  });

  it('rejects document with zero principles', () => {
    const doc = {
      aep_version: '0.2',
      id: 'test-recipe',
      version: '1.0.0',
      name: 'Test Recipe',
      description: 'A test',
      goal: 'Do something',
      principles: [],
      phases: [{ id: 'step', description: 'step description' }],
    };
    const res = AEPSchema.safeParse(doc);
    expect(res.success).toBe(false);
  });

  it('rejects invalid semver version', () => {
    const doc = {
      aep_version: '0.2',
      id: 'test-recipe',
      version: 'v1.0',
      name: 'Test',
      description: 'A test',
      goal: 'Do something',
      principles: ['Be accurate'],
      phases: [{ id: 'step', description: 'step description' }],
    };
    const res = AEPSchema.safeParse(doc);
    expect(res.success).toBe(false);
  });
});

// ─────────────────────────────────────────────
// v0.2 Schema — New Fields Accepted Correctly
// ─────────────────────────────────────────────

describe('AEP v0.2 New Fields', () => {
  const baseDoc = {
    aep_version: '0.2',
    id: 'new-fields-test',
    version: '1.0.0',
    name: 'New Fields Test',
    description: 'Tests new v0.2 fields',
    goal: 'Test all new fields validate correctly',
    principles: ['Be accurate'],
    phases: [{ id: 'step-one', description: 'Do the first step', required: true }],
  };

  it('accepts context block', () => {
    const res = AEPSchema.safeParse({ ...baseDoc, context: { before: 'Need internet', after: 'Produces report.md' } });
    expect(res.success).toBe(true);
    expect(res.data?.context?.before).toBe('Need internet');
  });

  it('accepts hints block', () => {
    const res = AEPSchema.safeParse({ ...baseDoc, hints: { context_size: 'large', expected_duration: '20 mins' } });
    expect(res.success).toBe(true);
    expect(res.data?.hints?.context_size).toBe('large');
  });

  it('rejects invalid hints.context_size value', () => {
    const res = AEPSchema.safeParse({ ...baseDoc, hints: { context_size: 'gigantic' } });
    expect(res.success).toBe(false);
  });

  it('accepts on_complete block', () => {
    const res = AEPSchema.safeParse({ ...baseDoc, on_complete: { mint_recipe: true, notify: 'Summarize the run' } });
    expect(res.success).toBe(true);
    expect(res.data?.on_complete?.mint_recipe).toBe(true);
  });

  it('accepts failure_modes array', () => {
    const res = AEPSchema.safeParse({
      ...baseDoc,
      failure_modes: [{ condition: 'No sources found', action: 'Stop and ask user' }]
    });
    expect(res.success).toBe(true);
    expect(res.data?.failure_modes?.length).toBe(1);
  });

  it('accepts agent_notes array', () => {
    const res = AEPSchema.safeParse({ ...baseDoc, agent_notes: ['Note one', 'Note two'] });
    expect(res.success).toBe(true);
    expect(res.data?.agent_notes?.length).toBe(2);
  });
});
