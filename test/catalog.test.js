import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { describe, it } from 'node:test';

import { catalogWithout, changedEntries, formatCatalog, readCatalog } from '../scripts/lib/catalog.js';
import { entry } from './fixtures/data.js';

describe('readCatalog', () => {
    it('passes the catalog.json of this repo', () => {
        const { fits, errors } = readCatalog(fs.readFileSync('catalog.json', 'utf8'));
        assert.equal(fits, true);
        assert.deepEqual(errors, []);
    });

    it('passes an entry with every field, and one without homepage', () => {
        const { homepage, ...withoutHomepage } = entry({ id: 'someone/other' });
        const { fits, errors } = readCatalog(formatCatalog([entry(), withoutHomepage]));
        assert.equal(fits, true);
        assert.deepEqual(errors, []);
    });

    for (const field of ['id', 'name', 'description', 'plugins', 'license', 'maintainers', 'url']) {
        it(`fails an entry without ${field}`, () => {
            const { [field]: left, ...without } = entry();
            const { fits, errors } = readCatalog(formatCatalog([without]));
            assert.equal(fits, false);
            assert.match(errors.join('\n'), new RegExp(`must have required property '${field}'`));
        });
    }

    for (const [why, fields] of [
        ['an empty license', { license: '' }],
        ['no maintainers', { maintainers: [] }],
        ['a maintainer with @', { maintainers: ['@someone'] }],
        ['an id without a publisher', { id: 'mypack' }],
        ['a url that is not https', { url: 'http://example.com/data.json' }],
        ['a field the schema does not know', { elementType: 'Mechanic' }],
    ]) {
        it(`fails an entry with ${why}`, () => {
            assert.equal(readCatalog(formatCatalog([entry(fields)])).fits, false);
        });
    }

    it('accepts any license text, with no SPDX check', () => {
        assert.deepEqual(readCatalog(formatCatalog([entry({ license: 'My own terms' })])).errors, []);
    });

    it('fails an id that two entries have', () => {
        const { fits, errors } = readCatalog(formatCatalog([entry(), entry({ name: 'Again' })]));
        assert.equal(fits, true);
        assert.deepEqual(errors, ['catalog.json has the id someone/mypack more than once']);
    });

    it('fails a catalog.json that is not written with 4 spaces', () => {
        const { errors } = readCatalog(`${JSON.stringify([entry()], null, 2)}\n`);
        assert.match(errors.join('\n'), /npm run format/);
    });

    it('fails a catalog.json that is not JSON', () => {
        assert.equal(readCatalog('[{').fits, false);
    });
});

describe('changedEntries', () => {
    it('gives the new and the changed entries, not those as they were', () => {
        const kept = entry({ id: 'a/kept' });
        const before = entry({ id: 'a/changed' });
        const after = entry({ id: 'a/changed', url: 'https://example.com/other.json' });
        const added = entry({ id: 'a/new' });
        assert.deepEqual(changedEntries([kept, before], [kept, after, added]), [after, added]);
    });
});

describe('catalogWithout', () => {
    it('removes the entry of the id, and only the lines of that entry change', () => {
        const entries = [entry({ id: 'a/one' }), entry({ id: 'a/two' }), entry({ id: 'a/three' })];
        const before = formatCatalog(entries).split('\n');
        const after = catalogWithout(entries, 'a/two').split('\n');
        assert.deepEqual(JSON.parse(after.join('\n')).map(({ id }) => id), ['a/one', 'a/three']);
        // One block of lines goes, from the first line that differs: the rest is as it was.
        const first = after.findIndex((line, index) => line !== before[index]);
        const removed = before.length - after.length;
        assert.deepEqual(after.slice(first), before.slice(first + removed));
        assert.deepEqual(before.slice(first, first + removed).join('\n').match(/"id": .*/g), [
            '"id": "a/two",',
        ]);
    });
});
