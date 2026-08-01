import fs from 'fs';
import path from 'path';
import chalk from 'chalk';
import { validateAEPContent } from './validate.js';

export async function promoteCommand(filePath: string) {
  const absolutePath = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(absolutePath)) {
    console.error(chalk.red(`Error: File not found at ${filePath}`));
    process.exit(1);
  }

  const content = fs.readFileSync(absolutePath, 'utf-8');
  const validation = validateAEPContent(content);

  if (!validation.valid || !validation.data) {
    console.error(chalk.red(`Cannot promote invalid AEP document:`));
    validation.errors?.forEach(e => console.error(chalk.red(`  - ${e}`)));
    process.exit(1);
  }

  const doc = validation.data;
  const libraryDir = path.resolve(process.cwd(), '.aep/library');
  const recipeTargetDir = path.join(libraryDir, doc.id);
  
  if (!fs.existsSync(recipeTargetDir)) {
    fs.mkdirSync(recipeTargetDir, { recursive: true });
  }

  const targetFileName = `${doc.id}@${doc.version}.aep`;
  const targetFilePath = path.join(recipeTargetDir, targetFileName);

  fs.copyFileSync(absolutePath, targetFilePath);

  // Update registry.json
  const registryPath = path.resolve(process.cwd(), '.aep/registry.json');
  let registry: { recipes: any[] } = { recipes: [] };

  if (fs.existsSync(registryPath)) {
    try {
      registry = JSON.parse(fs.readFileSync(registryPath, 'utf-8'));
    } catch {
      registry = { recipes: [] };
    }
  }

  const existingIndex = registry.recipes.findIndex(
    (r: any) => r.id === doc.id && r.version === doc.version
  );

  const recipeRecord = {
    id: doc.id,
    version: doc.version,
    name: doc.name,
    description: doc.description,
    path: path.relative(process.cwd(), targetFilePath),
    promoted_at: new Date().toISOString(),
    tags: doc.metadata?.tags || []
  };

  if (existingIndex >= 0) {
    registry.recipes[existingIndex] = recipeRecord;
  } else {
    registry.recipes.push(recipeRecord);
  }

  fs.writeFileSync(registryPath, JSON.stringify(registry, null, 2), 'utf-8');

  console.log(chalk.bold.green(`✓ Successfully Promoted AEP Recipe!`));
  console.log(chalk.gray(`  • ID: ${doc.id}`));
  console.log(chalk.gray(`  • Version: ${doc.version}`));
  console.log(chalk.gray(`  • Promoted to: ${path.relative(process.cwd(), targetFilePath)}`));
  console.log(chalk.gray(`  • Registry updated: .aep/registry.json`));
}
