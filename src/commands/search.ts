import chalk from 'chalk';
import { searchRegistry } from '../client/registry-client.js';

export interface SearchCommandOptions {
  registry?: string;
  tag?: string;
  limit?: string;
  includeFlagged?: boolean;
}

export async function searchCommand(query?: string, options: SearchCommandOptions = {}) {
  const registryUrl = options.registry || process.env.AEP_REGISTRY_URL || 'http://localhost:3000';
  const limit = options.limit ? parseInt(options.limit, 10) : 10;

  console.log(chalk.bold.blue(`\n🔍 Searching AEP/TAP Registry at: ${registryUrl}\n`));
  if (query) console.log(chalk.gray(`  Query: "${query}"`));
  if (options.tag) console.log(chalk.gray(`  Tag filter: #${options.tag}`));

  try {
    const results = await searchRegistry(registryUrl, query, {
      limit,
      tag: options.tag,
      includeFlagged: options.includeFlagged,
    });

    if (results.length === 0) {
      console.log(chalk.yellow('  No matching recipes found.\n'));
      return;
    }

    console.log(chalk.bold(`  Found ${results.length} recipe(s):\n`));

    for (const item of results) {
      const flagged = item.needs_review ? chalk.red.bold(' [FLAGGED: NEEDS REVIEW]') : '';
      const successPct = Math.round(item.success_rate * 100);
      const scoreStr = chalk.cyan(`(score: ${item.score.toFixed(1)}, success: ${successPct}%)`);

      console.log(`  • ${chalk.green.bold(`${item.id}@${item.version}`)} ${scoreStr}${flagged}`);
      console.log(`    ${item.name} — ${item.description}`);
      if (item.tags && item.tags.length > 0) {
        console.log(`    Tags: ${chalk.gray(item.tags.map(t => `#${t}`).join(' '))}`);
      }
      console.log();
    }
  } catch (err: any) {
    console.error(chalk.red(`\n❌ Search failed: ${err.message}\n`));
    process.exit(1);
  }
}
