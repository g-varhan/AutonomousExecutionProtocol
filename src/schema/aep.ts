import { z } from 'zod';

// ─────────────────────────────────────────────
// Sub-schemas
// ─────────────────────────────────────────────

export const AuthorSchema = z.object({
  type: z.enum(['human', 'agent', 'hybrid']).default('human'),
  name: z.string().min(1, 'Author name is required'),
  contact: z.string().optional()
});

export const LineageSchema = z.object({
  parent: z.string().nullable().optional(),
  root: z.string().nullable().optional(),
  forked_from: z.string().nullable().optional(),
  branch_reason: z.string().optional()
});

export const InputSchema = z.object({
  id: z.string().min(1, 'Input ID is required'),
  type: z.enum([
    'string',
    'number',
    'boolean',
    'enum',
    'array',
    'object',
    'path',
    'uri'
  ]).default('string'),
  required: z.boolean().default(false),
  description: z.string().optional(),
  values: z.array(z.string()).optional(),
  default: z.any().optional()
});

export const PhaseSchema = z.object({
  id: z.string().min(1, 'Phase ID is required'),
  description: z.string().min(1, 'Phase description is required — agents read this to understand what to do'),
  required: z.boolean().default(true),
  skills: z.array(z.string()).optional().default([]),
  outputs: z.array(z.string()).optional().default([]),
  customizations_allowed: z.boolean().default(false)
});

export const EmbeddedSkillSchema = z.object({
  id: z.string().min(1, 'Skill ID is required'),
  description: z.string().optional(),
  prompt: z.string().min(1, 'Skill prompt cannot be empty')
});

export const AgentAutonomySchema = z.object({
  can_skip_phase: z.boolean().default(false),
  can_add_phase: z.boolean().default(true),
  can_modify_step: z.boolean().default(true),
  can_rewrite_principle: z.boolean().default(false),
  must_return_diff: z.boolean().default(true)
});

// Replaces world_state — plain English only, agents can genuinely read and act on this
export const ContextSchema = z.object({
  before: z.string().optional(),
  after: z.string().optional()
});

// Advisory hints — not mechanically enforced, agent reads them as context
export const HintsSchema = z.object({
  context_size: z.enum(['small', 'medium', 'large', 'xl']).optional(),
  expected_duration: z.string().optional(),
  tip: z.string().optional()
});

// What agent should do after successful task completion
export const OnCompleteSchema = z.object({
  mint_recipe: z.boolean().default(false),
  notify: z.string().optional(),
  handoff_to: z.string().nullable().optional()
});

// Explicit recovery instructions per failure condition
export const FailureModeSchema = z.object({
  condition: z.string().min(1, 'Failure condition description is required'),
  action: z.string().min(1, 'Recovery action is required')
});

export const MetadataSchema = z.object({
  tags: z.array(z.string()).optional().default([]),
  category: z.string().optional(),
  tested_with: z.array(z.string()).optional().default([]),
  created_at: z.string().optional(),
  license: z.string().optional().default('MIT')
});

// ─────────────────────────────────────────────
// Root AEP Document Schema (v0.2)
// ─────────────────────────────────────────────

export const AEPSchema = z.object({
  aep_version: z.string().default('0.2'),
  id: z.string().regex(/^[a-z0-9-]+$/, 'ID must be kebab-case (lowercase letters, numbers, hyphens)'),
  version: z.string().regex(/^\d+\.\d+\.\d+$/, 'Version must be valid semver (e.g. 1.0.0)'),
  name: z.string().min(1, 'Name is required'),
  description: z.string().min(1, 'Description is required'),

  // Identity & authorship
  author: AuthorSchema.optional(),
  lineage: LineageSchema.optional(),

  // Core content — the heart of every AEP file
  goal: z.string().min(1, 'Goal statement is required — this is what the agent is working toward'),
  principles: z.array(z.string()).min(1, 'At least one principle is required — these are sacred and cannot be overridden'),

  // Inputs the agent needs from the user before starting
  inputs: z.array(InputSchema).optional().default([]),

  // Ordered phases — the structured steps to achieve the goal
  phases: z.array(PhaseSchema).min(1, 'At least one phase is required'),

  // Reusable mini-prompts callable by name during phases
  embedded_skills: z.array(EmbeddedSkillSchema).optional().default([]),

  // How much the agent can deviate from the plan
  agent_autonomy: AgentAutonomySchema.optional().default({}),

  // NEW v0.2 blocks — all plain English, agents can genuinely read and act on these
  context: ContextSchema.optional(),
  hints: HintsSchema.optional(),
  on_complete: OnCompleteSchema.optional(),
  failure_modes: z.array(FailureModeSchema).optional().default([]),
  agent_notes: z.array(z.string()).optional().default([]),

  // Discovery & registry metadata
  metadata: MetadataSchema.optional()
});

// ─────────────────────────────────────────────
// Exported TypeScript types
// ─────────────────────────────────────────────

export type AEPDocument = z.infer<typeof AEPSchema>;
export type AEPPhase = z.infer<typeof PhaseSchema>;
export type AEPInput = z.infer<typeof InputSchema>;
export type AEPEmbeddedSkill = z.infer<typeof EmbeddedSkillSchema>;
export type AEPFailureMode = z.infer<typeof FailureModeSchema>;
export type AEPOnComplete = z.infer<typeof OnCompleteSchema>;
