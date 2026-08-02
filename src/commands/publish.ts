import fs from 'fs';
import path from 'path';
import chalk from 'chalk';
import { publishToRegistry } from '../client/registry-client.js';

export interface PublishCommandOptions {
  registry?: string;
  token?: string;
}

export async function publishCommand(filePath: string, options: PublishCommandOptions = {}) {
  const registryUrl = options.registry || process.env.AEP_REGISTRY_URL || 'http://localhost:3000';
  const absPath = path.resolve(process.cwd(), filePath);

  if (!fs.existsSync(absPath)) {
    console.error(chalk.red(`\n❌ File not found: ${absPath}\n`));
    process.exit(1);
  }

  const yamlContent = fs.readFileSync(absPath, 'utf-8');

  console.log(chalk.bold.blue(`\n🚀 Publishing recipe to AEP/TAP Registry: ${registryUrl}`));
  console.log(chalk.gray(`  File: ${filePath}\n`));

  try {
    const manifest = await publishToRegistry(registryUrl, yamlContent, options.token);

    console.log(chalk.green.bold(`✅ Successfully published recipe:\n`));
    console.log(`  • ID:          ${chalk.green(`${manifest.id}@${manifest.version}`)}`);
    console.log(`  • Name:        ${manifest.name}`);
    console.log(`  • SHA-256:     ${chalk.gray(manifest.sha256)}`);
    console.log(`  • Published:   ${manifest.published_at}\n`);
  } catch (err: any) {
    console.error(chalk.red(`\n❌ Publish failed: ${err.message}\n`));
    process.exit(1);
  }
}
