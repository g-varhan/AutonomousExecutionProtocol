import fs from 'fs';
import path from 'path';
import chalk from 'chalk';
import { spawn } from 'child_process';

export interface ServerCommandOptions {
  http?: boolean;
  port?: string;
  host?: string;
}

export async function serverCommand(options: ServerCommandOptions = {}) {
  // Resolve path to mcp/dist/server.js
  const cliDir = path.dirname(fs.realpathSync(process.argv[1] || ''));
  const candidatePaths = [
    path.resolve(cliDir, '../mcp/dist/server.js'),
    path.resolve(cliDir, '../../mcp/dist/server.js'),
    path.resolve(process.cwd(), 'mcp/dist/server.js'),
    path.resolve(process.cwd(), '../mcp/dist/server.js'),
    path.resolve(process.cwd(), 'node_modules/aep/mcp/dist/server.js'),
  ];

  let serverPath: string | null = null;
  for (const p of candidatePaths) {
    if (fs.existsSync(p)) {
      serverPath = p;
      break;
    }
  }

  if (!serverPath) {
    console.error(chalk.red('\n❌ Could not find compiled MCP server (mcp/dist/server.js).'));
    console.error(chalk.yellow('  Please build the MCP package first: `cd mcp && npm run build`\n'));
    process.exit(1);
  }

  const args: string[] = [];
  if (options.http) {
    args.push('--http');
  }

  const env = { ...process.env };
  if (options.port) env.PORT = options.port;
  if (options.host) env.HOST = options.host;
  if (options.http && !env.PORT) env.PORT = '3000';

  console.log(chalk.bold.blue(`\n🚀 Launching AEP MCP & TAP Registry Server...`));
  console.log(chalk.gray(`  Server script: ${serverPath}`));
  if (options.http || env.PORT) {
    console.log(chalk.gray(`  Mode:          HTTP / SSE + REST API (Port: ${env.PORT || '3000'})\n`));
  } else {
    console.log(chalk.gray(`  Mode:          Stdio (MCP default)\n`));
  }

  const child = spawn('node', [serverPath, ...args], {
    stdio: 'inherit',
    env,
  });

  child.on('error', (err) => {
    console.error(chalk.red(`Server spawn error: ${err.message}`));
    process.exit(1);
  });

  child.on('exit', (code) => {
    process.exit(code || 0);
  });
}
