#!/usr/bin/env node

// Test runner that loads Mocha first, then requires the test file
require('ts-node').register({
  transpileOnly: true,
  compilerOptions: {
    module: 'commonjs'
  }
});

const Mocha = require('mocha');
const path = require('path');

const mocha = new Mocha({
  timeout: 30000,
  reporter: 'spec',
});

const testFile = path.join(__dirname, 'tests', 'arweave-layer.test.ts');
mocha.addFile(testFile);

mocha.run((failures) => {
  process.exit(failures ? 1 : 0);
});

