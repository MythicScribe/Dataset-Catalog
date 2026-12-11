// The built-in names that an entry's data replaces: those of the Published datasets at the same
// path and key as its own. It is a listing for the review, not the extension's merge: the extension
// decides what wins, and how.

const MECHANIC_PATH =
    /^(aigoals|aitargets|auracomponents|conditions|consumeeffects|mechanics|targeters|triggers)\//;
const META_KEYWORDS_PATH = 'placeholders/metakeywords.json';

/**
 * The names of a Dataset at this path, each with the form it is compared in: Mechanics by each of
 * their names, in any case, as the extension finds them; Meta keywords by keyword; the Datasets
 * that are objects (Enums, Sounds, Placeholders, File types, Schemas) by key. A Composed Enum adds
 * its parts to the built-in ones and replaces nothing.
 */
function namesOf(path, dataset) {
    if (path.startsWith('composed/')) {
        return [];
    }
    if (MECHANIC_PATH.test(path)) {
        return dataset.flatMap((mechanic) =>
            mechanic.name.map((name) => ({ name, compared: name.toLowerCase() }))
        );
    }
    if (path === META_KEYWORDS_PATH) {
        return dataset.map(({ keyword }) => ({ name: keyword, compared: keyword }));
    }
    if (typeof dataset === 'object' && dataset !== null && !Array.isArray(dataset)) {
        return Object.keys(dataset).map((key) => ({ name: key, compared: key }));
    }
    return [];
}

/**
 * The names of each path of a Custom dataset's `datasets` that the Published datasets also have at
 * that path: `[{ path, names }]`, the paths in the file's order, none without such a name.
 */
export function replacedNames(datasets, published) {
    return Object.entries(datasets).flatMap(([path, dataset]) => {
        const builtIn = published.datasets[path];
        if (builtIn === undefined) {
            return [];
        }
        const builtInNames = new Set(namesOf(path, builtIn).map(({ compared }) => compared));
        const names = [
            ...new Set(
                namesOf(path, dataset)
                    .filter(({ compared }) => builtInNames.has(compared))
                    .map(({ name }) => name)
            ),
        ];
        return names.length > 0 ? [{ path, names }] : [];
    });
}
