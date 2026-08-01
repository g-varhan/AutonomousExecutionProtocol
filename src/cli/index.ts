import { Command } from 'commander';
import { initCommand } from '../commands/init.js';
import { validateCommand } from '../commands/validate.js';
import { forkCommand } from '../commands/fork.js';
import { promoteCommand } from '../commands/promote.js';
import { listCommand } from '../commands/list.js';
import { newCommand } from '../commands/new.js';

const program = new Command();

program
  .name('aep')
  .description('Autonomous Execution Protocol (AEP) CLI - Standard for AI agent task recipes')
  .version('0.1.0');

program
  .command('init')
  .description('Initialize an .aep workspace structure in the current project')
  .action(async () => {
    await initCommand();
  });

program
  .command('validate')
  .description('Validate an .aep file against the canonical AEP schema')
  .argument('<file>', 'Path to the .aep YAML document')
  .action(async (file: string) => {
    await validateCommand(file);
  });

program
  .command('fork')
  .description('Fork an existing AEP recipe with lineage tracking')
  .argument('<file>', 'Path to the parent .aep file')
  .option('-i, --id <id>', 'New recipe ID slug')
  .option('-n, --name <name>', 'New recipe human-readable name')
  .option('-r, --reason <reason>', 'Reason for forking')
  .option('-o, --out <path>', 'Custom output path')
  .action(async (file: string, options) => {
    await forkCommand(file, options);
  });

program
  .command('promote')
  .description('Promote a personal or auto-minted recipe from mine/ to shared library/')
  .argument('<file>', 'Path to the recipe file in mine/')
  .action(async (file: string) => {
    await promoteCommand(file);
  });

program
  .command('list')
  .alias('ls')
  .description('List all available local AEP recipes in library/ and mine/')
  .action(async () => {
    await listCommand();
  });

program
  .command('new')
  .description('Scaffold a new blank .aep recipe document')
  .argument('[id]', 'Recipe ID slug', 'my-task')
  .option('-n, --name <name>', 'Human readable recipe name')
  .option('-o, --out <path>', 'Custom output path')
  .action(async (id: string, options) => {
    await newCommand(id, options);
  });

program.parse(process.argv);
