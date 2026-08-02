import { Command } from 'commander';
import { initCommand } from '../commands/init.js';
import { validateCommand } from '../commands/validate.js';
import { forkCommand } from '../commands/fork.js';
import { promoteCommand } from '../commands/promote.js';
import { listCommand } from '../commands/list.js';
import { newCommand } from '../commands/new.js';
import { searchCommand } from '../commands/search.js';
import { publishCommand } from '../commands/publish.js';
import { installCommand } from '../commands/install.js';
import { serverCommand } from '../commands/server.js';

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

program
  .command('search [query]')
  .description('Search remote AEP/TAP registry for recipes')
  .option('-r, --registry <url>', 'Remote registry URL')
  .option('-t, --tag <tag>', 'Filter by tag')
  .option('-l, --limit <limit>', 'Max results to return')
  .option('--include-flagged', 'Include recipes flagged for review')
  .action(async (query: string | undefined, options) => {
    await searchCommand(query, options);
  });

program
  .command('publish <file>')
  .description('Publish a local .aep recipe to remote registry')
  .option('-r, --registry <url>', 'Remote registry URL')
  .option('--token <token>', 'Bearer API token for authentication')
  .action(async (file: string, options) => {
    await publishCommand(file, options);
  });

program
  .command('install <recipe>')
  .description('Download and install a recipe from remote registry into local .aep/library/')
  .option('-r, --registry <url>', 'Remote registry URL')
  .option('-o, --out <path>', 'Custom destination directory')
  .action(async (recipe: string, options) => {
    await installCommand(recipe, options);
  });

program
  .command('server')
  .description('Launch the AEP MCP & TAP Registry server')
  .option('--http', 'Run in HTTP/SSE + REST API mode instead of stdio')
  .option('-p, --port <port>', 'HTTP port (default 3000)')
  .option('--host <host>', 'HTTP bind address (default 0.0.0.0)')
  .action(async (options) => {
    await serverCommand(options);
  });

program.parse(process.argv);
