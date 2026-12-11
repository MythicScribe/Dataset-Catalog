// The daily check of every entry of catalog.json, which opens and closes issues and removal pull
// requests: only on GitHub, in daily.yml. DAYS: the days an entry may fail after its issue before
// its removal pull request, 14 by default. SCHEMAS: as for checkPullRequest.js. GITHUB_TOKEN and
// GITHUB_REPOSITORY: those of the workflow run.
import * as fs from 'node:fs';

import { readCatalog } from './lib/catalog.js';
import { DAYS_BEFORE_REMOVAL, dailyCheck } from './lib/daily.js';
import { checkEntryData } from './lib/entry.js';
import { createGitHub } from './lib/github.js';
import { DEFAULT_SCHEMAS_REF, fetchJson, loadAuthorSchemas } from './lib/sources.js';

const days = Number(process.env.DAYS || DAYS_BEFORE_REMOVAL);
if (!Number.isInteger(days) || days < 0) {
    throw new Error(`DAYS is ${process.env.DAYS}: a whole number of days, 0 or more`);
}
const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repository } = process.env;
if (!token || !repository) {
    throw new Error('The daily check runs on GitHub: it needs GITHUB_TOKEN and GITHUB_REPOSITORY');
}

const catalog = readCatalog(fs.readFileSync('catalog.json', 'utf8'));
if (catalog.errors.length > 0) {
    throw new Error(`catalog.json fails its own check:\n${catalog.errors.join('\n')}`);
}
const schemas = await loadAuthorSchemas(process.env.SCHEMAS || DEFAULT_SCHEMAS_REF);

const { done, failed } = await dailyCheck({
    entries: catalog.entries,
    checkEntry: (entry) => checkEntryData(entry.url, { fetchJson, schemas }),
    github: createGitHub({ token, repository }),
    days,
});
const count = catalog.entries.length;
const summary = [
    `# Daily check of ${count} ${count === 1 ? 'entry' : 'entries'}`,
    '',
    `Schemas for authors of MythicScribe at \`${schemas.from}\`; removal after ${days} days.`,
    '',
    ...(done.length > 0 ? done.map((line) => `- ${line}`) : ['Nothing to open or close.']),
    ...(failed.length > 0
        ? ['', 'Left for the next run, after an error:', '', ...failed.map((line) => `- ${line}`)]
        : []),
].join('\n');
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
}
process.exitCode = failed.length > 0 ? 1 : 0;
