import { describe, it, expect } from 'vitest';
import { createForkData } from '../src/commands/fork.js';
import { AEPDocument } from '../src/schema/aep.js';

describe('AEP Fork Logic', () => {
  const baseDoc: AEPDocument = {
    aep_version: '0.2',
    id: 'base-research',
    version: '2.5.0',
    name: 'Base Research Recipe',
    description: 'A base research recipe',
    goal: 'Research a topic thoroughly',
    principles: ['Cite primary sources'],
    inputs: [],
    phases: [
      { id: 'search', description: 'Search for sources', required: true, skills: [], outputs: [], customizations_allowed: false }
    ],
    embedded_skills: [],
    agent_autonomy: {
      can_skip_phase: false,
      can_add_phase: true,
      can_modify_step: true,
      can_rewrite_principle: false,
      must_return_diff: true
    }
  };

  it('correctly sets lineage fields when forking', () => {
    const forked = createForkData(baseDoc, {
      newId: 'medical-research',
      newName: 'Medical Research Variant',
      reason: 'Specialized for PubMed and clinical trials'
    });

    expect(forked.id).toBe('medical-research');
    expect(forked.version).toBe('1.0.0');
    expect(forked.name).toBe('Medical Research Variant');
    expect(forked.lineage?.parent).toBe('base-research@2.5.0');
    expect(forked.lineage?.forked_from).toBe('base-research@2.5.0');
    expect(forked.lineage?.root).toBe('base-research@2.5.0');
    expect(forked.lineage?.branch_reason).toBe('Specialized for PubMed and clinical trials');
  });
});
