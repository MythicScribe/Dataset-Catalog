// catalog.json itself: its schema, its ids, its format, and which entries a pull request adds or
// changes.
import * as fs from 'node:fs';

import Ajv2020 from 'ajv/dist/2020.js';

import { describeSchemaError } from './sources.js';

const catalogSchema = JSON.parse(
    fs.readFileSync(new URL('../../catalog.schema.json', import.meta.url), 'utf8')
);
const fitsCatalogSchema = new Ajv2020({ allErrors: true }).compile(catalogSchema);

/**
 * catalog.json as it is written: 4 spaces, one newline at the end. The removal pull request
 * writes it so, and a file written so changes by the removed entry's lines only.
 */
export function formatCatalog(entries) {
    return `${JSON.stringify(entries, null, 4)}\n`;
}

/**
 * The entries of catalog.json's text, whether it fits catalog.schema.json, and what is wrong with
 * it: not JSON, not fitting the schema, an `id` taken twice, or not written as `formatCatalog`
 * writes it.
 */
export function readCatalog(text) {
    let entries;
    try {
        entries = JSON.parse(text);
    } catch (error) {
        return { entries: [], fits: false, errors: [`catalog.json is not JSON: ${error.message}`] };
    }
    if (!fitsCatalogSchema(entries)) {
        const errors = (fitsCatalogSchema.errors ?? []).map(
            (error) => `catalog.json${describeSchemaError(error)}`
        );
        return { entries: Array.isArray(entries) ? entries : [], fits: false, errors };
    }
    const errors = duplicateIds(entries).map((id) => `catalog.json has the id ${id} more than once`);
    if (text.replace(/\r\n/g, '\n') !== formatCatalog(entries)) {
        errors.push('catalog.json is not written with 4 spaces and a newline at the end: run `npm run format`');
    }
    return { entries, fits: true, errors };
}

/** Each `id` that more than one entry has. */
export function duplicateIds(entries) {
    const seen = new Set();
    const twice = new Set();
    for (const { id } of entries) {
        (seen.has(id) ? twice : seen).add(id);
    }
    return [...twice];
}

/** The entries of `head` that are not in `base` as they are: new, or changed. */
export function changedEntries(base, head) {
    const before = new Map(base.map((entry) => [entry.id, JSON.stringify(entry)]));
    return head.filter((entry) => before.get(entry.id) !== JSON.stringify(entry));
}

/** The text of catalog.json without the entry of this id. */
export function catalogWithout(entries, id) {
    return formatCatalog(entries.filter((entry) => entry.id !== id));
}
