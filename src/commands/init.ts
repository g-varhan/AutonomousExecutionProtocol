import fs from 'fs';
import path from 'path';
import chalk from 'chalk';

export async function initCommand(targetDir: string = process.cwd()) {
  const aepDir = path.join(targetDir, '.aep');
  const dirsToCreate = [
    aepDir,
    path.join(aepDir, 'library'),
    path.join(aepDir, 'mine'),
    path.join(aepDir, 'runs'),
    path.join(aepDir, 'skills')
  ];

  console.log(chalk.blue('Initializing AEP workspace...'));

  for (const dir of dirsToCreate) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
      console.log(chalk.green(`  ✓ Created directory: ${path.relative(targetDir, dir)}/`));
    } else {
      console.log(chalk.gray(`  • Exists: ${path.relative(targetDir, dir)}/`));
    }
  }

  // Create initial registry.json if missing
  const registryFile = path.join(aepDir, 'registry.json');
  if (!fs.existsSync(registryFile)) {
    const registryContent = {
      aep_version: '0.1',
      created_at: new Date().toISOString().split('T')[0],
      recipes: []
    };
    fs.writeFileSync(registryFile, JSON.stringify(registryContent, null, 2), 'utf-8');
    console.log(chalk.green(`  ✓ Created registry index: .aep/registry.json`));
  }

  // Update or create .gitignore
  const gitignoreFile = path.join(targetDir, '.gitignore');
  const ignoreEntries = [
    '# AEP local overrides & runs',
    '.aep/runs/',
    '.aep/mine/',
    '*.aep.local'
  ];

  if (fs.existsSync(gitignoreFile)) {
    const existing = fs.readFileSync(gitignoreFile, 'utf-8');
    const newEntries = ignoreEntries.filter(entry => !existing.includes(entry.replace('# ', '')));
    if (newEntries.length > 0) {
      fs.appendFileSync(gitignoreFile, '\n' + newEntries.join('\n') + '\n');
      console.log(chalk.green(`  ✓ Updated .gitignore with AEP rules`));
    }
  } else {
    fs.writeFileSync(gitignoreFile, ignoreEntries.join('\n') + '\n', 'utf-8');
    console.log(chalk.green(`  ✓ Created .gitignore with AEP rules`));
  }

  console.log(chalk.bold.green('\n✨ AEP workspace initialized successfully!'));
}
