import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { checkEntryData } from '../scripts/lib/entry.js';
import { badDataset, fetchFrom, goodDataset, oldFormat, schemas } from './fixtures/data.js';

const at = 'https://example.com/pack/';

async function check(url, files) {
    return checkEntryData(url, { fetchJson: fetchFrom(files), schemas });
}

describe('checkEntryData', () => {
    it('passes a Custom dataset that fits its schema, and gives its Datasets', async () => {
        const { files, errors } = await check(`${at}data.json`, { [`${at}data.json`]: goodDataset });
        assert.deepEqual(errors, []);
        assert.deepEqual(files, [{ url: `${at}data.json`, datasets: goodDataset.datasets }]);
    });

    it('follows a Bundle: a relative path from its URL, a link as it is, and a Bundle in it', async () => {
        const { files, errors } = await check(`${at}bundle.json`, {
            [`${at}bundle.json`]: [
                { pathOrUrl: './data.json' },
                { pathOrUrl: './more/', source: 'File' },
                { pathOrUrl: 'https://elsewhere.example/inner.json', source: 'Link', elementType: 'Bundle' },
            ],
            [`${at}data.json`]: goodDataset,
            [`${at}more/`]: goodDataset,
            'https://elsewhere.example/inner.json': [{ pathOrUrl: '../other.json' }],
            'https://elsewhere.example/other.json': goodDataset,
        });
        assert.deepEqual(errors, []);
        assert.deepEqual(
            files.map(({ url }) => url),
            [`${at}data.json`, `${at}more/`, 'https://elsewhere.example/other.json']
        );
    });

    it('fails a Custom dataset that does not fit its schema, and says where', async () => {
        const { files, errors } = await check(`${at}data.json`, { [`${at}data.json`]: badDataset });
        assert.deepEqual(files, []);
        assert.equal(errors.length, 1);
        assert.match(errors[0], /does not fit custom-datasets-v4\.schema\.json/);
        assert.match(errors[0], /link/);
    });

    for (const [why, file] of [
        ['a build', { ...goodDataset, build: 1 }],
        ['a list of plugins', { shape: 4, datasets: { plugins: ['MyPlugin'] } }],
    ]) {
        it(`fails a Custom dataset with ${why}`, async () => {
            const { errors } = await check(`${at}data.json`, { [`${at}data.json`]: file });
            assert.match(errors.join('\n'), /does not fit custom-datasets-v4\.schema\.json/);
        });
    }

    it('refuses a Custom dataset of shape 3, and names the shape to write', async () => {
        const file = { shape: 3, datasets: { 'mythic/mymode.json': { FIRST: {} } } };
        const { files, errors } = await check(`${at}data.json`, { [`${at}data.json`]: file });
        assert.deepEqual(files, []);
        assert.deepEqual(errors, [
            `${at}data.json: its shape is 3, which the catalog refuses: write it in the Dataset shape 4`,
        ]);
    });

    it('fails a bad file in a Bundle, and passes the good ones', async () => {
        const { files, errors } = await check(`${at}bundle.json`, {
            [`${at}bundle.json`]: [{ pathOrUrl: './good.json' }, { pathOrUrl: './bad.json' }],
            [`${at}good.json`]: goodDataset,
            [`${at}bad.json`]: badDataset,
        });
        assert.equal(files.length, 1);
        assert.match(errors.join('\n'), /bad\.json: it does not fit/);
    });

    it('refuses a file of the old version: 2 format', async () => {
        const { errors } = await check(`${at}data.json`, { [`${at}data.json`]: oldFormat });
        assert.match(errors.join('\n'), /old format \(version 2\), which the catalog refuses/);
    });

    it('refuses a Bundle that lists a file of the old format by its elementType', async () => {
        const { errors } = await check(`${at}bundle.json`, {
            [`${at}bundle.json`]: [{ pathOrUrl: './old.json', elementType: 'Mechanic' }],
        });
        assert.match(errors.join('\n'), /elementType Mechanic, a file of the old format/);
    });

    it('fails a Bundle that does not fit its schema', async () => {
        const { errors } = await check(`${at}bundle.json`, {
            [`${at}bundle.json`]: [{ path: './data.json' }],
        });
        assert.match(errors.join('\n'), /does not fit custom-datasets-bundle\.schema\.json/);
    });

    it("fails a Bundle that lists a file on its publisher's machine", async () => {
        const { errors } = await check(`${at}bundle.json`, {
            [`${at}bundle.json`]: [{ pathOrUrl: 'C:/packs/data.json', source: 'File' }],
        });
        assert.match(errors.join('\n'), /a file on its publisher's machine/);
    });

    it('fails a Bundle that lists itself, without looping', async () => {
        const { errors } = await check(`${at}bundle.json`, {
            [`${at}bundle.json`]: [{ pathOrUrl: './bundle.json' }],
        });
        assert.match(errors.join('\n'), /a Bundle that lists itself/);
    });

    it('fails a URL that cannot be downloaded', async () => {
        const { errors } = await check(`${at}gone.json`, {});
        assert.deepEqual(errors, [`${at}gone.json: the download answered HTTP 404`]);
    });

    it('fails what is neither a Bundle nor a Custom dataset', async () => {
        const { errors } = await check(`${at}data.json`, { [`${at}data.json`]: { datasets: {} } });
        assert.match(errors.join('\n'), /neither a Bundle/);
    });
});
