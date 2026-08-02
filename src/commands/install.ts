import fs from 'fs';
import path from 'path';
import chalk from 'chalk';
import YAML from 'yaml';
import { AEPSchema } from '../schema/aep.js';
import { fetchFromRegistry } from '../client/registry-client.js';

export interface InstallCommandOptions {
  registry?: string;
  out?: string;
  throwOnError?: boolean;
}

export async function installCommand(recipeSpec: string, options: InstallCommandOptions = {}) {
  const registryUrl = options.registry || process.env.AEP_REGISTRY_URL || 'http://localhost:3000';

  let id = recipeSpec;
  let version: string | undefined = undefined;
  if (recipeSpec.includes('@') && !recipeSpec.startsWith('@')) {
    const parts = recipeSpec.split('@');
    id = parts[0];
    version = parts[1];
  }

  console.log(chalk.bold.blue(`\n📦 Installing recipe '${chalk.green(recipeSpec)}' from registry: ${registryUrl}\n`));

  try {
    const { yaml, sha256 } = await fetchFromRegistry(registryUrl, id, version);

    // Validate schema
    const parsed = YAML.parse(yaml);
    const validation = AEPSchema.safeParse(parsed);
    if (!validation.success) {
      const issues = validation.error.issues.map(i => `[${i.path.join('.')}]: ${i.message}`).join(', ');
      throw new Error(`Downloaded recipe failed AEP schema validation: ${issues}`);
    }

    const doc = validation.data;
    const finalVersion = doc.version;
    const cwd = process.cwd();
    const destDir = options.out ? path.resolve(cwd, options.out) : path.join(cwd, '.aep/library');
    fs.mkdirSync(destDir, { recursive: true });

    const outPath = path.join(destDir, `${doc.id}@${finalVersion}.aep`);
    fs.writeFileSync(outPath, yaml, 'utf-8');

    console.log(chalk.green.bold(`✅ Successfully installed recipe:\n`));
    console.log(`  • Recipe:      ${chalk.green(`${doc.id}@${finalVersion}`)}`);
    console.log(`  • SHA-256:     ${chalk.gray(sha256)}`);
    console.log(`  • Saved to:    ${outPath}\n`);
  } catch (err: any) {
    if (options.throwOnError) {
      throw err;
    }
    console.error(chalk.red(`\n❌ Install failed: ${err.message}\n`));
    process.exit(1);
  }
}
