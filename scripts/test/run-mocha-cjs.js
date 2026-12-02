const path = require('path');
const glob = require('glob');
const Mocha = require('mocha');
const {
  resolveTier,
  filterFilesByTier,
  assertIntegrationFilesExist,
} = require('./test-tiers');

let tier;
const testsRoot = path.resolve(__dirname, '../../tests');
try {
  tier = resolveTier(process.env.MAJIANG_TEST_TIER);
  assertIntegrationFilesExist(testsRoot);
} catch (err) {
  console.error(err.message);
  process.exit(2);
}

require('ts-node/register');

const originalExit = process.exit.bind(process);
process.exit = ((code = 0) => {
  if (code === 0) {
    throw new Error('process.exit(0) was called during tests');
  }
  originalExit(code);
});

const mocha = new Mocha();
const allFiles = glob.sync('tests/**/*.test.ts', { absolute: true });
for (const file of filterFilesByTier(allFiles, tier, testsRoot)) {
  mocha.addFile(file);
}

mocha.run((failures) => {
  process.exitCode = failures ? 1 : 0;
});
