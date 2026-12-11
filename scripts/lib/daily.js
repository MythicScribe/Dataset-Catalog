// The daily check of every entry: an issue at its first failure, a pull request that removes it
// when it still fails some days after the issue, and the issue closed when it passes again. One
// issue per entry, and one removal pull request per issue: the next day's run finds them.
import { catalogWithout } from './catalog.js';

/** The days that an entry may fail after its issue before a pull request removes it. */
export const DAYS_BEFORE_REMOVAL = 14;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The line in an issue's body that names its entry; hidden on GitHub. */
function marker(id) {
    return `<!-- dataset-catalog-entry: ${id} -->`;
}

/** The `id` of the entry that an issue of the daily check is about: none for another issue. */
export function entryOfIssue({ body }) {
    return /<!-- dataset-catalog-entry: (\S+) -->/.exec(body ?? '')?.[1];
}

/** The branch of the pull request that removes the entry of this issue. */
export function removalBranch(issueNumber) {
    return `remove-entry/issue-${issueNumber}`;
}

/** Whether an issue opened at `openedAt` is at least `days` days old at `now`. */
export function isDue(openedAt, now, days) {
    return now.getTime() - new Date(openedAt).getTime() >= days * DAY_MS;
}

function mentions(entry) {
    return entry.maintainers.map((login) => `@${login}`).join(' ');
}

function fenced(errors) {
    return ['````', ...errors, '````'].join('\n');
}

function issueOf(entry, errors, days) {
    return {
        title: `The entry ${entry.id} fails its daily check`,
        body: [
            marker(entry.id),
            `${mentions(entry)}: the entry \`${entry.id}\` of the Dataset catalog fails its daily check, which downloads ${entry.url} and checks each file against MythicScribe's schemas for authors:`,
            '',
            fenced(errors),
            '',
            `This issue closes by itself on the first day the entry passes again. If it still fails ${days} days after this issue was opened, the daily check opens a pull request that removes it from the catalog, for the maintainer to merge.`,
        ].join('\n'),
    };
}

function removalOf(entry, errors, issueNumber, days) {
    return {
        title: `Remove ${entry.id}: it has failed its daily check for ${days} days`,
        message: `Remove ${entry.id}, which has failed its daily check since #${issueNumber}`,
        body: [
            `Closes #${issueNumber}.`,
            '',
            `${mentions(entry)}: the entry \`${entry.id}\` has failed its daily check for ${days} days. Today it fails with:`,
            '',
            fenced(errors),
            '',
            'Merging this removes the entry from the catalog. Closing it keeps the entry, and the daily check opens no other pull request for this issue.',
            '',
            'This pull request was opened by a workflow, so no workflow runs on it.',
        ].join('\n'),
    };
}

/**
 * Checks each entry, and opens, comments on and closes issues and pull requests through `github`
 * (`createGitHub` of github.js, or a stub). `checkEntry(entry)` gives `{ errors }`, none when it
 * passes. It gives a line for each thing it did, and the entries that it could not handle, with
 * why: those are left for the next run.
 */
export async function dailyCheck({
    entries,
    checkEntry,
    github,
    now = new Date(),
    days = DAYS_BEFORE_REMOVAL,
}) {
    const done = [];
    const failed = [];
    const issues = new Map();
    for (const issue of await github.openIssues()) {
        const id = entryOfIssue(issue);
        if (id !== undefined && !issues.has(id)) {
            issues.set(id, issue);
        }
    }

    async function handle(entry) {
        const { errors } = await checkEntry(entry);
        const issue = issues.get(entry.id);
        if (errors.length === 0) {
            if (issue !== undefined) {
                const branch = removalBranch(issue.number);
                const pulls = await github.pullRequestsFrom(branch);
                for (const pull of pulls) {
                    if (pull.state === 'open') {
                        await github.closePullRequest(pull.number);
                        done.push(`${entry.id}: closed the removal pull request #${pull.number}`);
                    }
                }
                // Also when the maintainer closed it, or a run stopped between the two calls.
                if (pulls.length > 0) {
                    await github.deleteBranch(branch);
                    done.push(`${entry.id}: deleted the branch ${branch}`);
                }
                await github.closeIssue(issue.number, 'The entry passes its daily check again.');
                done.push(`${entry.id}: passes again, closed #${issue.number}`);
            }
            return;
        }
        if (issue === undefined) {
            const opened = await github.openIssue(issueOf(entry, errors, days));
            done.push(`${entry.id}: fails, opened #${opened.number}`);
            return;
        }
        if (!isDue(issue.createdAt, now, days)) {
            return;
        }
        const branch = removalBranch(issue.number);
        if ((await github.pullRequestsFrom(branch)).length > 0) {
            return;
        }
        const pull = await github.openPullRequest({
            branch,
            path: 'catalog.json',
            content: catalogWithout(entries, entry.id),
            ...removalOf(entry, errors, issue.number, days),
        });
        await github.comment(
            issue.number,
            `The entry still fails ${days} days after this issue: #${pull.number} removes it.`
        );
        done.push(`${entry.id}: still fails, opened the removal pull request #${pull.number}`);
    }

    for (const entry of entries) {
        try {
            await handle(entry);
        } catch (error) {
            failed.push(`${entry.id}: ${error.message}`);
        }
    }
    const ids = new Set(entries.map(({ id }) => id));
    for (const [id, issue] of issues) {
        if (!ids.has(id)) {
            try {
                await github.closeIssue(issue.number, 'The entry is no longer in the catalog.');
                done.push(`${id}: no longer in the catalog, closed #${issue.number}`);
            } catch (error) {
                failed.push(`${id}: ${error.message}`);
            }
        }
    }
    return { done, failed };
}
