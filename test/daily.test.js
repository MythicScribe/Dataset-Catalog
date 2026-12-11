import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { dailyCheck, isDue } from '../scripts/lib/daily.js';
import { entry } from './fixtures/data.js';

/** A GitHub in memory, with the calls of github.js: issues and pull requests, and what changed. */
function fakeGitHub() {
    let next = 1;
    const issues = [];
    const pulls = [];
    const comments = [];
    const branches = new Set();
    return {
        issues,
        pulls,
        comments,
        branches,
        /** An issue that someone other than the workflow opened. */
        addIssueBy(author, body) {
            issues.push({ number: next++, author, body, createdAt: new Date().toISOString(), open: true });
        },
        async openIssues() {
            return issues
                .filter(({ open, author }) => open && author === 'github-actions[bot]')
                .map(({ number, body, createdAt }) => ({ number, body, createdAt }));
        },
        async openIssue({ title, body }) {
            const issue = { number: next++, title, body, createdAt: this.now.toISOString(), open: true, author: 'github-actions[bot]' };
            issues.push(issue);
            return { number: issue.number };
        },
        async comment(number, body) {
            comments.push({ number, body });
        },
        async closeIssue(number, why) {
            comments.push({ number, body: why });
            issues.find((issue) => issue.number === number).open = false;
        },
        async pullRequestsFrom(branch) {
            return pulls.filter((pull) => pull.branch === branch).map(({ number, state }) => ({ number, state }));
        },
        async closePullRequest(number) {
            pulls.find((pull) => pull.number === number).state = 'closed';
        },
        async openPullRequest(pull) {
            const opened = { number: next++, state: 'open', ...pull };
            pulls.push(opened);
            branches.add(pull.branch);
            return { number: opened.number };
        },
        async deleteBranch(branch) {
            branches.delete(branch);
        },
    };
}

const DAY_MS = 24 * 60 * 60 * 1000;
const start = new Date('2026-12-01T05:17:00Z');

/** Runs the daily check on day `day` after `start`, with these entries failing. */
async function runOn(github, day, entries, failing) {
    github.now = new Date(start.getTime() + day * DAY_MS);
    return dailyCheck({
        entries,
        checkEntry: async ({ id }) => ({ errors: failing.has(id) ? [`${id} is broken`] : [] }),
        github,
        now: github.now,
    });
}

const broken = entry({ id: 'a/broken', maintainers: ['alice', 'bob'] });
const fine = entry({ id: 'a/fine' });

describe('dailyCheck', () => {
    it('opens no issue for entries that pass', async () => {
        const github = fakeGitHub();
        await runOn(github, 0, [fine], new Set());
        assert.deepEqual(github.issues, []);
    });

    it('opens one issue at the first failure, which mentions the maintainers, and no other on the next days', async () => {
        const github = fakeGitHub();
        const failing = new Set(['a/broken']);
        for (let day = 0; day < 5; day++) {
            await runOn(github, day, [fine, broken], failing);
        }
        assert.equal(github.issues.length, 1);
        const [issue] = github.issues;
        assert.equal(issue.title, 'The entry a/broken fails its daily check');
        assert.match(issue.body, /@alice @bob/);
        assert.match(issue.body, /a\/broken is broken/);
        assert.deepEqual(github.pulls, []);
    });

    it('opens the removal pull request 14 days after the issue, not before, and only once', async () => {
        const github = fakeGitHub();
        const failing = new Set(['a/broken']);
        const entries = [fine, broken];
        for (let day = 0; day <= 13; day++) {
            await runOn(github, day, entries, failing);
        }
        assert.deepEqual(github.pulls, []);
        for (let day = 14; day <= 20; day++) {
            await runOn(github, day, entries, failing);
        }
        assert.equal(github.pulls.length, 1);
        const [pull] = github.pulls;
        assert.equal(pull.branch, `remove-entry/issue-${github.issues[0].number}`);
        assert.equal(pull.path, 'catalog.json');
        assert.deepEqual(JSON.parse(pull.content), [fine]);
        assert.match(pull.body, new RegExp(`^Closes #${github.issues[0].number}\\.`));
        assert.match(pull.body, /@alice @bob/);
        assert.equal(github.comments.length, 1);
        assert.match(github.comments[0].body, new RegExp(`#${pull.number} removes it`));
    });

    it('opens no other removal pull request when the maintainer closed the first', async () => {
        const github = fakeGitHub();
        const failing = new Set(['a/broken']);
        await runOn(github, 0, [broken], failing);
        await runOn(github, 14, [broken], failing);
        await github.closePullRequest(github.pulls[0].number);
        await runOn(github, 15, [broken], failing);
        assert.equal(github.pulls.length, 1);
    });

    it('closes the issue, and its open removal pull request, and deletes its branch, when the entry passes again', async () => {
        const github = fakeGitHub();
        await runOn(github, 0, [broken], new Set(['a/broken']));
        await runOn(github, 14, [broken], new Set(['a/broken']));
        const { done } = await runOn(github, 15, [broken], new Set());
        assert.equal(github.issues[0].open, false);
        assert.equal(github.pulls[0].state, 'closed');
        assert.deepEqual([...github.branches], []);
        assert.equal(done.length, 3);
        // A new failure later is a new issue.
        await runOn(github, 16, [broken], new Set(['a/broken']));
        assert.deepEqual(github.issues.map(({ open }) => open), [false, true]);
    });

    it('deletes the branch of a removal pull request that the maintainer closed, when the entry passes again', async () => {
        const github = fakeGitHub();
        await runOn(github, 0, [broken], new Set(['a/broken']));
        await runOn(github, 14, [broken], new Set(['a/broken']));
        await github.closePullRequest(github.pulls[0].number);
        await runOn(github, 15, [broken], new Set());
        assert.deepEqual([...github.branches], []);
    });

    it('closes the issue of an entry that is no longer in the catalog', async () => {
        const github = fakeGitHub();
        await runOn(github, 0, [broken], new Set(['a/broken']));
        await runOn(github, 1, [fine], new Set());
        assert.equal(github.issues[0].open, false);
    });

    it('takes no issue but its own for an entry', async () => {
        const github = fakeGitHub();
        github.addIssueBy('someone', '<!-- dataset-catalog-entry: a/broken -->');
        await runOn(github, 0, [broken], new Set(['a/broken']));
        assert.equal(github.issues.filter(({ author }) => author === 'github-actions[bot]').length, 1);
    });

    it('goes on with the other entries when GitHub fails for one, and says which', async () => {
        const github = fakeGitHub();
        const openIssue = github.openIssue.bind(github);
        github.openIssue = async (issue) => {
            if (issue.title.includes('a/broken')) {
                throw new Error('HTTP 502');
            }
            return openIssue(issue);
        };
        const other = entry({ id: 'a/other' });
        const { failed } = await runOn(github, 0, [broken, other], new Set(['a/broken', 'a/other']));
        assert.deepEqual(failed, ['a/broken: HTTP 502']);
        assert.equal(github.issues.length, 1);
    });
});

describe('isDue', () => {
    it('is due 14 days after, to the millisecond', () => {
        const openedAt = '2026-12-01T05:17:00Z';
        assert.equal(isDue(openedAt, new Date('2026-12-15T05:16:59.999Z'), 14), false);
        assert.equal(isDue(openedAt, new Date('2026-12-15T05:17:00Z'), 14), true);
    });

    it('is due at once with 0 days, for a trial run', () => {
        assert.equal(isDue('2026-12-01T05:17:00Z', new Date('2026-12-01T05:17:00Z'), 0), true);
    });
});
