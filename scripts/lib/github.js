// The seam to GitHub: every call to its REST API is here, so that the tests stub this one object.
// What it does can only be tried on GitHub, with the token of a workflow run (README.md, "Trying
// the workflows").

const API = 'https://api.github.com';

/** Who opens the issues of the daily check: a workflow, with its GITHUB_TOKEN. */
const WORKFLOW_LOGIN = 'github-actions[bot]';

/**
 * The calls to GitHub's REST API that the checks make, with `token` (a workflow's GITHUB_TOKEN;
 * without one, only `loginExists` works, at 60 calls an hour) in `repository` (`owner/name`, a
 * workflow's GITHUB_REPOSITORY).
 */
export function createGitHub({ token, repository }) {
    async function call(method, route, body) {
        const response = await fetch(`${API}${route}`, {
            method,
            headers: {
                Accept: 'application/vnd.github+json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                'X-GitHub-Api-Version': '2022-11-28',
                ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
            },
            body: body === undefined ? undefined : JSON.stringify(body),
        });
        if (!response.ok) {
            const error = new Error(
                `GitHub answered ${method} ${route} with HTTP ${response.status}: ${await response.text()}`
            );
            error.status = response.status;
            throw error;
        }
        return response.status === 204 ? undefined : response.json();
    }

    /** Each element of every page of a list. */
    async function all(route) {
        const items = [];
        for (let page = 1; ; page++) {
            const separator = route.includes('?') ? '&' : '?';
            const batch = await call('GET', `${route}${separator}per_page=100&page=${page}`);
            items.push(...batch);
            if (batch.length < 100) {
                return items;
            }
        }
    }

    const repo = `/repos/${repository}`;
    const owner = repository?.split('/')[0];

    return {
        /** Whether a GitHub account of this login exists. */
        async loginExists(login) {
            try {
                await call('GET', `/users/${encodeURIComponent(login)}`);
                return true;
            } catch (error) {
                if (error.status === 404) {
                    return false;
                }
                throw error;
            }
        },

        /** The open issues that a workflow opened: `[{ number, body, createdAt }]`. */
        async openIssues() {
            const issues = await all(
                `${repo}/issues?state=open&creator=${encodeURIComponent(WORKFLOW_LOGIN)}`
            );
            return issues
                .filter((issue) => issue.pull_request === undefined)
                .map(({ number, body, created_at }) => ({ number, body, createdAt: created_at }));
        },

        async openIssue({ title, body }) {
            const { number } = await call('POST', `${repo}/issues`, { title, body });
            return { number };
        },

        async comment(number, body) {
            await call('POST', `${repo}/issues/${number}/comments`, { body });
        },

        async closeIssue(number, why) {
            await call('POST', `${repo}/issues/${number}/comments`, { body: why });
            await call('PATCH', `${repo}/issues/${number}`, {
                state: 'closed',
                state_reason: 'completed',
            });
        },

        /** The pull requests, open or closed, from this branch of the repo: `[{ number, state }]`. */
        async pullRequestsFrom(branch) {
            const pulls = await all(
                `${repo}/pulls?state=all&head=${encodeURIComponent(`${owner}:${branch}`)}`
            );
            return pulls.map(({ number, state }) => ({ number, state }));
        },

        async closePullRequest(number) {
            await call('PATCH', `${repo}/pulls/${number}`, { state: 'closed' });
        },

        /** Deletes a branch of the repo; one that is already gone is no error. */
        async deleteBranch(branch) {
            try {
                await call('DELETE', `${repo}/git/refs/heads/${branch}`);
            } catch (error) {
                // GitHub answers 422 "Reference does not exist".
                if (error.status !== 422) {
                    throw error;
                }
            }
        },

        /**
         * Opens a pull request to the default branch from a new `branch`, whose one commit writes
         * `content` to the file at `path`.
         */
        async openPullRequest({ branch, path, content, message, title, body }) {
            const { default_branch: base } = await call('GET', repo);
            const head = await call('GET', `${repo}/git/ref/heads/${base}`);
            try {
                await call('POST', `${repo}/git/refs`, {
                    ref: `refs/heads/${branch}`,
                    sha: head.object.sha,
                });
            } catch (error) {
                // The branch is left from a run that failed before its pull request: start it again.
                if (error.status !== 422) {
                    throw error;
                }
                await call('PATCH', `${repo}/git/refs/heads/${branch}`, {
                    sha: head.object.sha,
                    force: true,
                });
            }
            const file = await call('GET', `${repo}/contents/${path}?ref=${encodeURIComponent(branch)}`);
            await call('PUT', `${repo}/contents/${path}`, {
                message,
                content: Buffer.from(content).toString('base64'),
                sha: file.sha,
                branch,
            });
            const { number } = await call('POST', `${repo}/pulls`, { title, head: branch, base, body });
            return { number };
        },
    };
}
