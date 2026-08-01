import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { initCommand } from '../src/commands/init.js';
import { newCommand } from '../src/commands/new.js';
import { promoteCommand } from '../src/commands/promote.js';

describe('AEP CLI End-to-End Integration', () => {
  let tmpDir: string;
  let originalCwd: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aep-cli-test-'));
    originalCwd = process.cwd();
    process.chdir(tmpDir);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('executes aep init cleanly', async () => {
    await initCommand(tmpDir);
    expect(fs.existsSync(path.join(tmpDir, '.aep/library'))).toBe(true);
    expect(fs.existsSync(path.join(tmpDir, '.aep/mine'))).toBe(true);
    expect(fs.existsSync(path.join(tmpDir, '.aep/runs'))).toBe(true);
    expect(fs.existsSync(path.join(tmpDir, '.aep/registry.json'))).toBe(true);
  });

  it('scaffolds a new recipe with aep new and promotes it with aep promote', async () => {
    await initCommand(tmpDir);
    await newCommand('test-task', { name: 'Test Task' });

    const mineFile = path.join(tmpDir, '.aep/mine/test-task@1.0.0.aep');
    expect(fs.existsSync(mineFile)).toBe(true);

    await promoteCommand(mineFile);

    const libraryFile = path.join(tmpDir, '.aep/library/test-task/test-task@1.0.0.aep');
    expect(fs.existsSync(libraryFile)).toBe(true);

    const registryContent = JSON.parse(fs.readFileSync(path.join(tmpDir, '.aep/registry.json'), 'utf-8'));
    expect(registryContent.recipes.some((r: any) => r.id === 'test-task')).toBe(true);
  });
});
