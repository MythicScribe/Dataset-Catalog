// Runs the `workflows` job of pull-request.yml on this machine: actionlint and zizmor, at the
// versions and settings that job gives them, through Docker. Neither tool needs to be installed.
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const workflowsDir = path.join(root, '.github', 'workflows');
const job = fs
    .readFileSync(path.join(workflowsDir, 'pull-request.yml'), 'utf8')
    .split(/^ {2}workflows:$/m)[1];

/** The value of `key:` in the workflows job, the first after `after`. */
function setting(key, after = '') {
    const rest = job?.slice(job.indexOf(after)) ?? '';
    return new RegExp(`^\\s+${key}: (\\S+)$`, 'm').exec(rest)?.[1];
}

const actionlintVersion = setting('VERSION', 'Run actionlint');
const zizmorVersion = setting('version', 'zizmorcore/zizmor-action@');
const minSeverity = setting('min-severity', 'zizmorcore/zizmor-action@');
if (!actionlintVersion || !zizmorVersion || !minSeverity) {
    console.error(
        'pull-request.yml: the workflows job has no actionlint VERSION, or no zizmor version and min-severity.'
    );
    process.exit(1);
}

function dockerRun(image, args) {
    console.log(`--- ${image}`);
    const result = spawnSync(
        'docker',
        ['run', '--rm', '-v', `${root}:/repo`, '-w', '/repo', image, ...args],
        { stdio: 'inherit' }
    );
    return result.status === 0;
}

// Named one by one: actionlint looks for a `.git` folder to find the workflows, and a worktree has a `.git` file.
const workflows = fs
    .readdirSync(workflowsDir)
    .filter((name) => /\.ya?ml$/.test(name))
    .map((name) => `.github/workflows/${name}`);

const results = [
    dockerRun(`rhysd/actionlint:${actionlintVersion}`, ['-color', ...workflows]),
    dockerRun(`ghcr.io/zizmorcore/zizmor:${zizmorVersion}`, [
        '--offline',
        `--min-severity=${minSeverity}`,
        '.github/',
    ]),
];
process.exit(results.every(Boolean) ? 0 : 1);
