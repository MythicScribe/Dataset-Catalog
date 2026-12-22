// Where the checks get what they check against: the schemas for authors from MythicScribe, and
// the newest Published datasets from MythicScribe-Data. Each comes from a URL by default, or from
// a local folder or file, so that the tests and a maintainer can run the checks on their own copy.
import * as fs from 'node:fs';
import * as path from 'node:path';

import Ajv2020 from 'ajv/dist/2020.js';

/** The number of the Dataset shape that MythicScribe reads, and that an entry's data is written in. */
export const DATASET_SHAPE = 4;

/** The folder of MythicScribe that holds the three files below. */
const SCHEMAS_FOLDER = 'json-schemas';
export const CUSTOM_DATASET_SCHEMA = `custom-datasets-v${DATASET_SHAPE}.schema.json`;
export const BUNDLE_SCHEMA = 'custom-datasets-bundle.schema.json';
/** The Dataset shape, which the schema of a Custom dataset `$ref`s by this file name. */
const SHAPE = `datasets-v${DATASET_SHAPE}.shape.json`;

/** The branch of MythicScribe that the schemas for authors come from, unless `SCHEMAS` says another. */
export const DEFAULT_SCHEMAS_REF = 'main';

/** The newest Published datasets, as the extension downloads them. */
export const PUBLISHED_DATASETS_URL =
    `https://raw.githubusercontent.com/MythicScribe/MythicScribe-Data/published/datasets-v${DATASET_SHAPE}.json`;

/** How long a download may take before it counts as failed. */
const DOWNLOAD_TIMEOUT_MS = 30_000;

/** The JSON at a URL. It throws when the download fails or the answer is not JSON. */
export async function fetchJson(url) {
    let response;
    try {
        response = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
    } catch (error) {
        throw new Error(`could not download it: ${error.cause?.message ?? error.message}`);
    }
    if (!response.ok) {
        throw new Error(`the download answered HTTP ${response.status}`);
    }
    const text = await response.text();
    try {
        return JSON.parse(text);
    } catch (error) {
        throw new Error(`it is not JSON: ${error.message}`);
    }
}

/** The JSON of a local file, or of a URL. */
async function readJson(fileOrUrl) {
    if (/^https?:\/\//.test(fileOrUrl)) {
        return fetchJson(fileOrUrl);
    }
    return JSON.parse(fs.readFileSync(fileOrUrl, 'utf8'));
}

function isFolder(where) {
    return fs.existsSync(where) && fs.statSync(where).isDirectory();
}

/**
 * The schemas for authors, and the shape they `$ref`, which check the files of an entry. `from` is
 * a branch, tag or commit of MythicScribe, or a local checkout of it.
 */
export async function loadAuthorSchemas(from = DEFAULT_SCHEMAS_REF) {
    const where = isFolder(from)
        ? (file) => path.join(from, SCHEMAS_FOLDER, file)
        : (file) =>
              `https://raw.githubusercontent.com/MythicScribe/MythicScribe/${from}/${SCHEMAS_FOLDER}/${file}`;
    const [shape, customDataset, bundle] = await Promise.all(
        [SHAPE, CUSTOM_DATASET_SCHEMA, BUNDLE_SCHEMA].map(async (file) => {
            try {
                return await readJson(where(file));
            } catch (error) {
                throw new Error(`The schema ${where(file)} could not be read: ${error.message}`);
            }
        })
    );
    // As MythicScribe's scripts/suite/checkJsons.ts: each by its file name, as the $ref names it.
    const ajv = new Ajv2020({ allErrors: true })
        .addSchema(shape, SHAPE)
        .addSchema(customDataset, CUSTOM_DATASET_SCHEMA)
        .addSchema(bundle, BUNDLE_SCHEMA);
    const errorsOf = (fits) => (file) =>
        fits(file) ? [] : (fits.errors ?? []).map(describeSchemaError);
    return {
        from,
        customDatasetErrors: errorsOf(ajv.getSchema(CUSTOM_DATASET_SCHEMA)),
        bundleErrors: errorsOf(ajv.getSchema(BUNDLE_SCHEMA)),
    };
}

/** A place where a file does not fit a schema, and why. */
export function describeSchemaError({ instancePath, message, params }) {
    const field = 'additionalProperty' in params ? `: ${params.additionalProperty}` : '';
    return `${instancePath || '/'} ${message}${field}`;
}

/** The newest Published datasets, `{ shape, build, datasets }`, from a URL or a local file. */
export async function loadPublishedDatasets(from = PUBLISHED_DATASETS_URL) {
    try {
        return await readJson(from);
    } catch (error) {
        throw new Error(`The Published datasets at ${from} could not be read: ${error.message}`);
    }
}
