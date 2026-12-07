'use strict';

const fs = require('fs');
const path = require('path');

/**
 * 测试分层单一事实源（文件级）。
 * - 历史集成：显式清单（相对 tests/）；暂保留根目录原位。
 * - 新增集成：放 tests/<game>/integration/**，路径含 /integration/ 即计入集成层。
 * 分类口径见 .cursor/rules-sources/testing-quality.md 与 docs/testing/。
 */
const INTEGRATION_TEST_FILES = [
  'majiang/api-game.test.ts',
  'majiang/cli-train.test.ts',
  'majiang/discard-ranker.test.ts',
  'majiang/dual-acc.test.ts',
  'majiang/dual-acceptance-catalog.test.ts',
  'majiang/game-event-handler.test.ts',
  'majiang/game-session.test.ts',
  'majiang/game.test.ts',
  'majiang/hand-size-turn-guard.test.ts',
  'majiang/meld-fixture.test.ts',
  'majiang/score-settlement.test.ts',
  'majiang/table-snapshot.test.ts',
  'majiang/web-bridge.test.ts',
  'majiang/web-e2e-catalog.test.ts',
  'majiang/web-lobby.test.ts',
  'majiang/web-table-v3.test.ts',
  'othello/edax-integration.test.ts',
];

const TEST_TIERS = ['unit', 'integration', 'all'];

function resolveTier(rawValue) {
  if (rawValue === undefined || rawValue === null) return 'all';
  const tier = String(rawValue).trim().toLowerCase();
  if (!TEST_TIERS.includes(tier)) {
    throw new Error(
      `Invalid MAJIANG_TEST_TIER "${rawValue}": expected one of ${TEST_TIERS.join(', ')}`
    );
  }
  return tier;
}

function toTestsRelative(file, testsRoot) {
  let rel = file;
  if (testsRoot && path.isAbsolute(file)) {
    rel = path.relative(testsRoot, file);
  } else if (!path.isAbsolute(file)) {
    const parts = file.split(/[\\/]/).filter((part) => part && part !== '.');
    const testsIndex = parts.indexOf('tests');
    rel = (testsIndex >= 0 ? parts.slice(testsIndex + 1) : parts).join('/');
    return rel;
  }
  return rel.split(path.sep).join('/');
}

function isIntegrationRel(rel) {
  if (INTEGRATION_TEST_FILES.includes(rel)) return true;
  // 新集成落点：tests/<game>/integration/**
  return /(^|\/)integration\//.test(rel.replace(/\\/g, '/'));
}

function filterFilesByTier(files, tier, testsRoot) {
  const resolved = resolveTier(tier === undefined ? 'all' : tier);
  if (resolved === 'all') return [...files];
  return files.filter((file) => {
    const isIntegration = isIntegrationRel(toTestsRelative(file, testsRoot));
    return resolved === 'integration' ? isIntegration : !isIntegration;
  });
}

function assertIntegrationFilesExist(testsRoot) {
  const missing = INTEGRATION_TEST_FILES.filter(
    (rel) => !fs.existsSync(path.join(testsRoot, rel))
  );
  if (missing.length > 0) {
    throw new Error(
      `Integration test file(s) listed in scripts/test/test-tiers.js not found under tests/: ${missing.join(', ')}`
    );
  }
}

module.exports = {
  INTEGRATION_TEST_FILES,
  TEST_TIERS,
  resolveTier,
  isIntegrationRel,
  filterFilesByTier,
  assertIntegrationFilesExist,
};
