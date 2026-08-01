import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    cli: 'src/cli/index.ts',
    index: 'src/index.ts'
  },
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  banner: ({ format }) => {
    return {
      js: '#!/usr/bin/env node'
    };
  }
});
