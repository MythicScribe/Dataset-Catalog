// The check of a pull request: `npm run check -- --base <the base branch's catalog.json>`.
// Without --base (or with a file that does not exist) every entry counts as new.
// SCHEMAS: the branch, tag or commit of MythicScribe whose schemas for authors it checks with, or
// a local checkout of MythicScribe; master by default. DATASETS: the URL or local file of the
// Published datasets that the replaced names are listed against; the newest by default.
// GITHUB_TOKEN, when set, is sent with the login checks. GITHUB_STEP_SUMMARY, when set (on
// GitHub), gets the summary too.
import * as fs from 'node:fs';
import { parseArgs } from 'node:util';

import { createGitHub } from './lib/github.js';
import { checkPullRequest } from './lib/pullRequest.js';
import {
    DEFAULT_SCHEMAS_REF,
    PUBLISHED_DATASETS_URL,
    fetchJson,
    loadAuthorSchemas,
    loadPublishedDatasets,
} from './lib/sources.js';

const { values } = parseArgs({ options: { base: { type: 'string' } } });
const baseText =
    values.base !== undefined && fs.existsSync(values.base)
        ? fs.readFileSync(values.base, 'utf8')
        : undefined;

const { ok, summary } = await checkPullRequest({
    baseText,
    headText: fs.readFileSync('catalog.json', 'utf8'),
    schemas: await loadAuthorSchemas(process.env.SCHEMAS || DEFAULT_SCHEMAS_REF),
    fetchJson,
    github: createGitHub({ token: process.env.GITHUB_TOKEN }),
    loadPublished: () => loadPublishedDatasets(process.env.DATASETS || PUBLISHED_DATASETS_URL),
});
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
}
process.exitCode = ok ? 0 : 1;
