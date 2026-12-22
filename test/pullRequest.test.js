import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { formatCatalog } from '../scripts/lib/catalog.js';
import { checkPullRequest } from '../scripts/lib/pullRequest.js';
import { badDataset, entry, fetchFrom, goodDataset, oldFormat, schemas } from './fixtures/data.js';

const published = {
    shape: 4,
    build: 7,
    datasets: {
        objectTypes: { mechanic: { title: 'mechanic' } },
        objects: { mechanic: { MythicMobs: [{ name: ['damage'] }] } },
        enums: { mymode: { values: { FIRST: {} } } },
    },
};

const url = 'https://example.com/mypack/data.mythicdatasets.json';

/** Checks a pull request whose catalog.json holds `entries`, on a base with `base` (null: none). */
async function check(entries, { base = [], files = { [url]: goodDataset }, logins = ['someone'] } = {}) {
    let downloads = 0;
    const result = await checkPullRequest({
        baseText: base === null ? undefined : formatCatalog(base),
        headText: formatCatalog(entries),
        schemas,
        fetchJson: fetchFrom(files),
        github: { loginExists: async (login) => logins.includes(login) },
        loadPublished: async () => {
            downloads++;
            return published;
        },
    });
    return { ...result, downloads };
}

describe('checkPullRequest', () => {
    it('passes a valid entry and lists the built-in names it replaces', async () => {
        const { ok, summary } = await check([entry()]);
        assert.equal(ok, true, summary);
        assert.match(summary, /Built-in names it replaces, and what it adds to the Object types \(Published datasets build 7\)/);
        assert.match(summary, /\| `objects\.mechanic\.MyPlugin` \| `Damage` \|/);
        assert.match(summary, /\| `enums\.mymode` \| `FIRST` \|/);
    });

    it('passes a valid entry when the base has no catalog.json yet', async () => {
        assert.equal((await check([entry()], { base: null })).ok, true);
    });

    it('says when an entry replaces no built-in names', async () => {
        const files = { [url]: { shape: 4, datasets: { enums: { mine: { values: { A: {} } } } } } };
        const { ok, summary } = await check([entry()], { files });
        assert.equal(ok, true, summary);
        assert.match(summary, /It replaces no built-in names, and adds nothing to the Object types/);
    });

    it('lists an Object type that an entry adds', async () => {
        const objectTypes = { reward: { title: 'reward', signs: { $: 'Given at the end' } } };
        const files = { [url]: { shape: 4, datasets: { objectTypes } } };
        const { ok, summary } = await check([entry()], { files });
        assert.equal(ok, true, summary);
        assert.match(summary, /\| `objectTypes` \| `reward` \|/);
    });

    it('checks only the new and changed entries, and downloads the Published datasets only for them', async () => {
        const kept = entry({ id: 'a/kept', url: 'https://example.com/gone.json' });
        const { ok, summary, downloads } = await check([kept], { base: [kept] });
        assert.equal(ok, true, summary);
        assert.match(summary, /No entry is new or changed/);
        assert.equal(downloads, 0);
    });

    it('fails a bad file', async () => {
        const { ok, summary } = await check([entry()], { files: { [url]: badDataset } });
        assert.equal(ok, false);
        assert.match(summary, /does not fit custom-datasets-v4\.schema\.json/);
    });

    it('fails an old-format file', async () => {
        const { ok, summary } = await check([entry()], { files: { [url]: oldFormat } });
        assert.equal(ok, false);
        assert.match(summary, /old format/);
    });

    it('fails a duplicate id', async () => {
        const { ok, summary } = await check([entry(), entry({ name: 'Again' })]);
        assert.equal(ok, false);
        assert.match(summary, /has the id someone\/mypack more than once/);
    });

    for (const field of ['license', 'maintainers']) {
        it(`fails an entry without ${field}, and checks no data`, async () => {
            const { [field]: left, ...without } = entry();
            const { ok, summary, downloads } = await check([without]);
            assert.equal(ok, false);
            assert.match(summary, new RegExp(`must have required property '${field}'`));
            assert.equal(downloads, 0);
        });
    }

    it('fails a login that does not exist', async () => {
        const { ok, summary } = await check([entry({ maintainers: ['someone', 'nobody-here'] })]);
        assert.equal(ok, false);
        assert.match(summary, /No GitHub account has the login `nobody-here`/);
    });
});
