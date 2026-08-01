import fs from 'fs';
import path from 'path';
import YAML from 'yaml';
import chalk from 'chalk';
import { validateAEPContent } from './validate.js';
import { AEPDocument } from '../schema/aep.js';

export function createForkData(
  parentDoc: AEPDocument,
  options: { newId?: string; newName?: string; reason?: string; authorName?: string }
): AEPDocument {
  const newId = options.newId || `${parentDoc.id}-fork`;
  const parentRef = `${parentDoc.id}@${parentDoc.version}`;
  const rootRef = parentDoc.lineage?.root || parentRef;

  return {
    ...parentDoc,
    id: newId,
    version: '1.0.0',
    name: options.newName || `${parentDoc.name} (Fork)`,
    author: {
      type: 'human',
      name: options.authorName || process.env.USER || 'Author',
    },
    lineage: {
      parent: parentRef,
      root: rootRef,
      forked_from: parentRef,
      branch_reason: options.reason || `Forked from ${parentRef}`
    }
  };
}

export async function forkCommand(
  sourcePath: string,
  options: { id?: string; name?: string; reason?: string; out?: string }
) {
  const absoluteSource = path.resolve(process.cwd(), sourcePath);
  if (!fs.existsSync(absoluteSource)) {
    console.error(chalk.red(`Error: Source AEP file not found at ${sourcePath}`));
    process.exit(1);
  }

  const content = fs.readFileSync(absoluteSource, 'utf-8');
  const validation = validateAEPContent(content);

  if (!validation.valid || !validation.data) {
    console.error(chalk.red(`Cannot fork an invalid AEP file:`));
    validation.errors?.forEach(e => console.error(chalk.red(`  - ${e}`)));
    process.exit(1);
  }

  const parentDoc = validation.data;
  const forkedDoc = createForkData(parentDoc, {
    newId: options.id,
    newName: options.name,
    reason: options.reason
  });

  const yamlContent = YAML.stringify(forkedDoc);

  let targetPath = options.out;
  if (!targetPath) {
    const mineDir = path.resolve(process.cwd(), '.aep/mine');
    if (!fs.existsSync(mineDir)) {
      fs.mkdirSync(mineDir, { recursive: true });
    }
    targetPath = path.join(mineDir, `${forkedDoc.id}@${forkedDoc.version}.aep`);
  } else {
    targetPath = path.resolve(process.cwd(), targetPath);
  }

  fs.writeFileSync(targetPath, yamlContent, 'utf-8');
  console.log(chalk.bold.green(`✓ Created Forked AEP:`));
  console.log(chalk.gray(`  • Original: ${parentDoc.id}@${parentDoc.version}`));
  console.log(chalk.gray(`  • Fork ID: ${forkedDoc.id}`));
  console.log(chalk.gray(`  • Saved to: ${path.relative(process.cwd(), targetPath)}`));
}
