import { expect } from 'chai';
import { spawn } from 'child_process';
import * as path from 'path';

const repoRoot = path.resolve(__dirname, '../../..');
const evalScript = path.join(repoRoot, 'scripts/training/majiang/selfplay/eval-comprehensive.ts');

function runEval(args: string[]): Promise<{ code: number | null; stdout: string; stderr: string; sawProgressBeforeExit: boolean }> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      ['-r', 'ts-node/register/transpile-only', evalScript, ...args],
      { cwd: repoRoot }
    );
    let stdout = '';
    let stderr = '';
    let exited = false;
    let sawProgressBeforeExit = false;
    child.stdout.on('data', (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on('data', (chunk) => {
      stderr += String(chunk);
      if (!exited && /进度:/.test(stderr)) sawProgressBeforeExit = true;
    });
    child.on('error', reject);
    child.on('close', (code) => {
      exited = true;
      resolve({ code, stdout, stderr, sawProgressBeforeExit });
    });
  });
}

describe('selfplay · 评测逐种子进度', function () {
  this.timeout(180_000);

  it('每打完一个种子就在退出前报进度，且最终表格与判定格式仍在', async () => {
    const result = await runEval(['--from', '1', '--to', '2', '--opponent', 'p1', '--challenger', 'p1', '--workers', '1']);
    expect(result.code, result.stderr).to.equal(0);
    expect(result.sawProgressBeforeExit, '进度应在进程结束前出现').to.equal(true);
    expect(result.stderr).to.match(/进度:.*种子=1/);
    expect(result.stderr).to.match(/进度:.*种子=2/);
    expect(result.stderr).to.match(/已完成=1\/2/);
    expect(result.stderr).to.match(/已完成=2\/2/);
    expect(result.stdout).to.include('| 组别 | 局制 | 样本 |');
    expect(result.stdout).to.include('|---|---|---|');
    expect(result.stdout).to.match(/\| no-ghost \| 无鬼局 \| /);
    expect(result.stdout).to.match(/^判定: netScore=[\w-]+, decidedWinRate=[\w-]+, softFails=\d+$/m);
    expect(result.stdout).to.not.include('进度:');
  });
});
