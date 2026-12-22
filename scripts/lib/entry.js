// The check of an entry's data: its `url`, and each URL its Bundles list, downloaded and checked
// against the schemas for authors, as the extension would read them.
import { BUNDLE_SCHEMA, CUSTOM_DATASET_SCHEMA, DATASET_SHAPE } from './sources.js';

/** How many places that do not fit its schema the check names for a file. */
const SHOWN_SCHEMA_ERRORS = 10;

/**
 * The Custom datasets that an entry's `url` holds, read through its Bundles, and what is wrong
 * with them: none wrong when the entry passes.
 * `fetchJson(url)` gives the JSON at a URL, or throws why it cannot.
 * `schemas` is what `loadAuthorSchemas` gives.
 * It gives `{ files: [{ url, datasets }], errors: string[] }`.
 */
export async function checkEntryData(url, { fetchJson, schemas }) {
    const files = [];
    const errors = [];

    async function visit(at, stack, { bundle = false } = {}) {
        if (stack.includes(at)) {
            errors.push(`${[...stack, at].join(' -> ')}: a Bundle that lists itself`);
            return;
        }
        let json;
        try {
            json = await fetchJson(at);
        } catch (error) {
            errors.push(`${at}: ${error.message}`);
            return;
        }
        if (Array.isArray(json)) {
            await visitBundle(at, json, [...stack, at]);
        } else if (bundle) {
            errors.push(`${at}: its Bundle names it a Bundle, but it is not a list`);
        } else if (isObject(json) && !('shape' in json)) {
            errors.push(
                'version' in json
                    ? `${at}: a file of the old format (version ${json.version}), which the catalog refuses: write it in the Dataset shape`
                    : `${at}: neither a Bundle (a list) nor a Custom dataset (an object with a shape)`
            );
        } else if (isObject(json) && json.shape !== DATASET_SHAPE) {
            errors.push(
                `${at}: its shape is ${JSON.stringify(json.shape)}, which the catalog refuses: write it in the Dataset shape ${DATASET_SHAPE}`
            );
        } else {
            const schemaErrors = schemas.customDatasetErrors(json);
            if (schemaErrors.length > 0) {
                errors.push(notFitting(at, CUSTOM_DATASET_SCHEMA, schemaErrors));
            } else {
                files.push({ url: at, datasets: json.datasets });
            }
        }
    }

    async function visitBundle(at, items, stack) {
        const schemaErrors = schemas.bundleErrors(items);
        if (schemaErrors.length > 0) {
            errors.push(notFitting(at, BUNDLE_SCHEMA, schemaErrors));
            return;
        }
        for (const { pathOrUrl, source, elementType } of items) {
            if (elementType !== undefined && elementType !== 'Bundle') {
                errors.push(
                    `${at}: it lists ${pathOrUrl} with the elementType ${elementType}, a file of the old format, which the catalog refuses: write it in the Dataset shape`
                );
                continue;
            }
            // As the extension: a path that starts with `.` is relative to the Bundle, and takes its source.
            const relative = pathOrUrl.startsWith('.');
            if (!relative && source === 'File') {
                errors.push(
                    `${at}: it lists ${pathOrUrl}, a file on its publisher's machine: a Bundle in the catalog lists URLs, or paths relative to itself`
                );
                continue;
            }
            const target = relative ? new URL(pathOrUrl, at).href : pathOrUrl;
            if (!target.startsWith('https://')) {
                errors.push(`${at}: it lists ${pathOrUrl}, which is not an https URL`);
                continue;
            }
            await visit(target, stack, { bundle: elementType === 'Bundle' });
        }
    }

    await visit(url, []);
    return { files, errors };
}

function isObject(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function notFitting(at, schema, schemaErrors) {
    const more = schemaErrors.length - SHOWN_SCHEMA_ERRORS;
    return [
        `${at}: it does not fit ${schema}:`,
        ...schemaErrors.slice(0, SHOWN_SCHEMA_ERRORS).map((error) => `  ${error}`),
        ...(more > 0 ? [`  and ${more} more`] : []),
    ].join('\n');
}
