import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const COMMIT = 'fa381208a351c8293d38ea796aed80374e92b87a';
const run = (cmd, cwd = 'typescript-patched') => execSync(cmd, { cwd, stdio: 'inherit' });
if (!existsSync('typescript-patched')) {
	run('git clone --depth 1 --filter=blob:none --sparse --no-checkout https://github.com/microsoft/TypeScript.git typescript-patched', '.');
	run(`git sparse-checkout set tsc/cmd tsc/internal packages/typescript && git fetch --depth 1 --filter=blob:none origin ${COMMIT}`);
}
run(`git checkout -fB patched ${COMMIT} && git clean -fd && git apply ../typescript-7-completion-detail-fix.patch`);
run('GOWORK=off go build -o ../built/local/tsc ./cmd/tsc', 'typescript-patched/tsc');
