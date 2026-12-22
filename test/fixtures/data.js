// What the tests download instead of the web: Custom datasets, Bundles and entries, by URL.
import { DEFAULT_SCHEMAS_REF, loadAuthorSchemas } from '../../scripts/lib/sources.js';

/**
 * The schemas for authors of MythicScribe that the tests check with: SCHEMAS, a branch of
 * MythicScribe or a local checkout of it, as for the checks; the checks' own default without it.
 */
export const schemas = await loadAuthorSchemas(process.env.SCHEMAS || DEFAULT_SCHEMAS_REF);

export const mechanic = {
    class: 'MyMechanic',
    name: ['mymechanic', 'Damage'],
    description: 'What it does',
    link: 'https://example.com',
    attributes: [],
};

/** A Custom dataset that fits its schema. */
export const goodDataset = {
    shape: 4,
    datasets: {
        objects: { mechanic: { MyPlugin: [mechanic] } },
        enums: { mymode: { values: { FIRST: { description: 'The first mode' } } } },
    },
};

const { link, ...withoutLink } = mechanic;

/** A Custom dataset whose Mechanic has no `link`. */
export const badDataset = {
    shape: 4,
    datasets: { objects: { mechanic: { MyPlugin: [withoutLink] } } },
};

/** A file of the old format. */
export const oldFormat = { version: 2, data: [mechanic] };

/** A `fetchJson` that answers from `files`, by URL, and fails for any other URL. */
export function fetchFrom(files) {
    return async (url) => {
        if (!(url in files)) {
            throw new Error('the download answered HTTP 404');
        }
        return structuredClone(files[url]);
    };
}

/** An entry of catalog.json that fits catalog.schema.json. */
export function entry(fields = {}) {
    return {
        id: 'someone/mypack',
        name: 'My pack',
        description: 'Mechanics of MyPlugin',
        plugins: ['MyPlugin'],
        license: 'MIT',
        homepage: 'https://example.com/mypack',
        maintainers: ['someone'],
        url: 'https://example.com/mypack/data.mythicdatasets.json',
        ...fields,
    };
}
