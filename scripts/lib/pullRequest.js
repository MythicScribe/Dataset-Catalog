// The check of a pull request: catalog.json, then each entry it adds or changes, with the built-in
// names that entry replaces and what it adds to the Object types, for the maintainer's review.
import { changedEntries, readCatalog } from './catalog.js';
import { checkEntryData } from './entry.js';
import { replacedNames } from './replacedNames.js';

/** The entries of the base branch's catalog.json: none when it has none, or none that can be read. */
function baseEntries(baseText) {
    if (baseText === undefined) {
        return [];
    }
    try {
        const entries = JSON.parse(baseText);
        return Array.isArray(entries) ? entries : [];
    } catch {
        return [];
    }
}

/** Text in code, which a table cell holds too. */
function code(text) {
    return `\`${String(text).replaceAll('|', '\\|')}\``;
}

function fenced(lines) {
    return ['````', ...lines, '````'];
}

/**
 * Checks catalog.json of a pull request (`headText`) against that of its base (`baseText`, none
 * when the base has no catalog.json). `github.loginExists(login)` says whether a login exists;
 * `fetchJson` and `schemas` are as for `checkEntryData`; `loadPublished()` gives the newest
 * Published datasets, and is called only when an entry's data passes.
 * It gives `{ ok, summary }`: `summary` is Markdown, for the job summary.
 */
export async function checkPullRequest({
    baseText,
    headText,
    schemas,
    fetchJson,
    github,
    loadPublished,
}) {
    const summary = ['# Dataset catalog check', ''];
    const catalog = readCatalog(headText);
    let ok = catalog.errors.length === 0;
    if (ok) {
        summary.push('catalog.json fits catalog.schema.json, and each id is its own.');
    } else {
        summary.push('catalog.json fails:', '', ...fenced(catalog.errors));
    }
    if (!catalog.fits) {
        summary.push('', 'Its entries are checked once catalog.json fits its schema.');
        return { ok, summary: `${summary.join('\n')}\n` };
    }

    const changed = changedEntries(baseEntries(baseText), catalog.entries);
    summary.push(
        '',
        changed.length === 0
            ? 'No entry is new or changed.'
            : `Checked against the schemas for authors of MythicScribe at ${code(schemas.from)}.`
    );
    let published;
    for (const entry of changed) {
        summary.push('', `## ${code(entry.id)}`, '');
        const missing = [];
        for (const login of entry.maintainers) {
            if (!(await github.loginExists(login))) {
                missing.push(login);
            }
        }
        if (missing.length > 0) {
            ok = false;
            summary.push(`No GitHub account has the login ${missing.map(code).join(', ')}.`, '');
        }

        const { files, errors } = await checkEntryData(entry.url, { fetchJson, schemas });
        if (errors.length > 0) {
            ok = false;
            summary.push(`Its data at ${entry.url} fails:`, '', ...fenced(errors), '');
        } else {
            summary.push(`Its data at ${entry.url} passes: ${files.length} Custom dataset(s).`, '');
        }

        published ??= files.length > 0 ? await loadPublished() : undefined;
        const replaced = files.flatMap(({ url, datasets }) =>
            replacedNames(datasets, published).map((names) => ({ url, ...names }))
        );
        if (replaced.length === 0) {
            summary.push(
                files.length > 0
                    ? `It replaces no built-in names, and adds nothing to the Object types (Published datasets build ${published.build}).`
                    : 'No file of it passes, so no built-in names are listed.'
            );
        } else {
            summary.push(
                `### Built-in names it replaces, and what it adds to the Object types (Published datasets build ${published.build})`,
                '',
                '| File | Place | Names |',
                '| --- | --- | --- |',
                ...replaced.map(
                    ({ url, place, names }) =>
                        `| ${url} | ${code(place)} | ${names.map(code).join(', ')} |`
                )
            );
        }
    }
    return { ok, summary: `${summary.join('\n')}\n` };
}
