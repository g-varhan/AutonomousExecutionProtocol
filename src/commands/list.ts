import fs from 'fs';
import path from 'path';
import chalk from 'chalk';
import YAML from 'yaml';
import { AEPSchema } from '../schema/aep.js';

interface AEPListItem {
  id: string;
  version: string;
  name: string;
  location: 'library' | 'mine' | 'other';
  path: string;
}

function findAEPFiles(dirPath: string): string[] {
  if (!fs.existsSync(dirPath)) return [];
  const results: string[] = [];
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...findAEPFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.aep')) {
      results.push(fullPath);
    }
  }
  return results;
}

export async function listCommand() {
  const cwd = process.cwd();
  const libraryDir = path.join(cwd, '.aep/library');
  const mineDir = path.join(cwd, '.aep/mine');

  const libraryFiles = findAEPFiles(libraryDir);
  const mineFiles = findAEPFiles(mineDir);

  console.log(chalk.bold.blue('\n📚 AEP Local Recipe Library\n'));

  const items: AEPListItem[] = [];

  const processFile = (filePath: string, location: 'library' | 'mine') => {
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const parsed = YAML.parse(content);
      const res = AEPSchema.safeParse(parsed);
      if (res.success) {
        items.push({
          id: res.data.id,
          version: res.data.version,
          name: res.data.name,
          location,
          path: path.relative(cwd, filePath)
        });
      }
    } catch {
      // Ignore unparseable files in listing
    }
  };

  libraryFiles.forEach(f => processFile(f, 'library'));
  mineFiles.forEach(f => processFile(f, 'mine'));

  if (items.length === 0) {
    console.log(chalk.yellow('  No recipes found in .aep/library/ or .aep/mine/'));
    console.log(chalk.gray('  Run `aep new` or `aep init` to get started.'));
    return;
  }

  console.log(chalk.bold('  LIBRARY RECIPES (Shared):'));
  const libItems = items.filter(i => i.location === 'library');
  if (libItems.length === 0) {
    console.log(chalk.gray('    (none)'));
  } else {
    libItems.forEach(item => {
      console.log(`    • ${chalk.green(`${item.id}@${item.version}`)} - ${item.name}`);
      console.log(chalk.gray(`      Path: ${item.path}`));
    });
  }

  console.log(chalk.bold('\n  MINE RECIPES (Personal / Auto-minted):'));
  const mineItems = items.filter(i => i.location === 'mine');
  if (mineItems.length === 0) {
    console.log(chalk.gray('    (none)'));
  } else {
    mineItems.forEach(item => {
      console.log(`    • ${chalk.yellow(`${item.id}@${item.version}`)} - ${item.name}`);
      console.log(chalk.gray(`      Path: ${item.path}`));
    });
  }

  console.log();
}
