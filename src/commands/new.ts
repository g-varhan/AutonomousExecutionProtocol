import fs from 'fs';
import path from 'path';
import YAML from 'yaml';
import chalk from 'chalk';
import { AEPDocument } from '../schema/aep.js';

export async function newCommand(idInput?: string, options: { name?: string; out?: string } = {}) {
  const recipeId = idInput || 'my-new-task';
  const recipeName = options.name || 'My New Task Recipe';

  const template: AEPDocument = {
    aep_version: '0.2',
    id: recipeId,
    version: '1.0.0',
    name: recipeName,
    description: 'A newly scaffolded AEP task behavior recipe.',
    author: {
      type: 'human',
      name: process.env.USER || 'Author'
    },
    goal: 'Define clear, measurable success criteria for this task.',
    principles: [
      'Always verify results before reporting completion',
      'Log any deviations or adjustments clearly'
    ],
    inputs: [
      {
        id: 'target',
        type: 'string',
        required: true,
        description: 'Primary input parameter for the task'
      }
    ],
    context: {
      before: 'Requires basic target parameter.',
      after: 'Produces result.md with the output.'
    },
    hints: {
      context_size: 'small',
      expected_duration: '5–10 minutes',
      tip: 'Stay focused on the target goal and follow phases in order.'
    },
    phases: [
      {
        id: 'gather_context',
        description: 'Gather required background and inputs',
        required: true,
        skills: ['file_read'],
        outputs: ['context.md'],
        customizations_allowed: false
      },
      {
        id: 'execute_task',
        description: 'Perform main task logic',
        required: true,
        skills: [],
        outputs: ['result.md'],
        customizations_allowed: true
      }
    ],
    embedded_skills: [
      {
        id: 'summarize_result',
        description: 'Condenses output into executive summary',
        prompt: 'Summarize the result in 3 concise bullet points: {{result}}'
      }
    ],
    failure_modes: [
      {
        condition: 'Target input is empty or invalid',
        action: 'Stop. Ask the user for a valid target input.'
      }
    ],
    agent_autonomy: {
      can_skip_phase: false,
      can_add_phase: true,
      can_modify_step: true,
      can_rewrite_principle: false,
      must_return_diff: true
    },
    on_complete: {
      mint_recipe: false,
      notify: 'Report execution results and confirm files produced.'
    },
    agent_notes: [
      'Initial scaffolding notes. Keep notes on real-world runs here.'
    ],
    metadata: {
      tags: ['draft'],
      tested_with: [],
      license: 'MIT',
      created_at: new Date().toISOString().split('T')[0]
    }
  };

  const yamlContent = YAML.stringify(template);

  let targetFile = options.out;
  if (!targetFile) {
    const mineDir = path.resolve(process.cwd(), '.aep/mine');
    if (!fs.existsSync(mineDir)) {
      fs.mkdirSync(mineDir, { recursive: true });
    }
    targetFile = path.join(mineDir, `${recipeId}@1.0.0.aep`);
  } else {
    targetFile = path.resolve(process.cwd(), targetFile);
  }

  fs.writeFileSync(targetFile, yamlContent, 'utf-8');
  console.log(chalk.bold.green(`✓ Scaffolded new AEP Recipe!`));
  console.log(chalk.gray(`  • ID: ${recipeId}`));
  console.log(chalk.gray(`  • File: ${path.relative(process.cwd(), targetFile)}`));
  console.log(chalk.gray(`  • Run \`aep validate ${path.relative(process.cwd(), targetFile)}\` to check syntax.`));
}
