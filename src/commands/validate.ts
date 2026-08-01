import fs from 'fs';
import path from 'path';
import YAML from 'yaml';
import chalk from 'chalk';
import { AEPSchema, AEPDocument } from '../schema/aep.js';

export function validateAEPContent(content: string): { valid: boolean; data?: AEPDocument; errors?: string[] } {
  try {
    const parsed = YAML.parse(content);
    if (!parsed || typeof parsed !== 'object') {
      return { valid: false, errors: ['File content is not a valid YAML object'] };
    }
    const result = AEPSchema.safeParse(parsed);
    if (result.success) {
      return { valid: true, data: result.data };
    } else {
      const errors = result.error.issues.map(
        issue => `[${issue.path.join('.') || 'root'}]: ${issue.message}`
      );
      return { valid: false, errors };
    }
  } catch (err: any) {
    return { valid: false, errors: [`YAML Parse Error: ${err.message}`] };
  }
}

export async function validateCommand(filePath: string) {
  const absolutePath = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(absolutePath)) {
    console.error(chalk.red(`Error: File not found at ${filePath}`));
    process.exit(1);
  }

  const content = fs.readFileSync(absolutePath, 'utf-8');
  const result = validateAEPContent(content);

  if (result.valid && result.data) {
    console.log(chalk.bold.green(`✓ Valid AEP File: ${filePath}`));
    console.log(chalk.gray(`  • ID: ${result.data.id}`));
    console.log(chalk.gray(`  • Version: ${result.data.version}`));
    console.log(chalk.gray(`  • Name: ${result.data.name}`));
    console.log(chalk.gray(`  • Goal: ${result.data.goal.trim()}`));
    console.log(chalk.gray(`  • Phases: ${result.data.phases.length}`));
    console.log(chalk.gray(`  • Principles: ${result.data.principles.length}`));
    return result.data;
  } else {
    console.error(chalk.bold.red(`❌ Invalid AEP File: ${filePath}`));
    result.errors?.forEach(err => console.error(chalk.red(`  - ${err}`)));
    process.exit(1);
  }
}
