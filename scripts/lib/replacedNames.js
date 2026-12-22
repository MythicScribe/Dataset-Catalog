// The built-in names that an entry's data replaces: those that the Published datasets have in the
// same section, under the same name. It is a listing for the review, not the extension's merge: the
// extension decides what wins, and how. What it adds to the Object types is listed too, as that can
// change how a line is read.

/**
 * The names that are among the built-in ones, once each: `compared` gives the form they are compared
 * in.
 */
function namesAmong(names, builtIn, compared = (name) => name) {
    const builtInNames = new Set(builtIn.map(compared));
    return [...new Set(names.filter((name) => builtInNames.has(compared(name))))];
}

/** The names that are not among the built-in ones, once each. */
function namesNotAmong(names, builtIn) {
    return [...new Set(names)].filter((name) => !builtIn.includes(name));
}

const inAnyCase = (name) => name.toLowerCase();

/** What an object has at a key of its own: an empty object when it has none. */
function at(object, key) {
    return Object.hasOwn(object, key) ? object[key] : {};
}

/** The keys of an object of Schema options or Placeholders, with their aliases. */
function keysAndAliases(named) {
    return Object.entries(named).flatMap(([key, { aliases = [] }]) => [key, ...aliases]);
}

/**
 * The names that an Enum lists, each with the Minecraft versions that have it, if it says them: the
 * key and the other names of each of its values, and the texts of its `values` parts.
 */
function namesOfEnum({ parts = [], values = {} }) {
    const ofParts = parts
        .filter(({ source }) => source === 'values')
        .flatMap(({ prefix = '', values: listed }) =>
            listed
                .filter((value) => typeof value === 'string')
                .map((value) => ({ name: prefix + value }))
        );
    const ofValues = Object.entries(values).flatMap(([key, value]) =>
        [value]
            .flat()
            .flatMap(({ name = [], versions }) =>
                [key, ...name].map((each) => ({ name: each, versions }))
            )
    );
    return [...ofParts, ...ofValues];
}

/** Whether a Minecraft version has both values of an Enum: one with no `versions` is in each. */
function shareAVersion({ versions }, { versions: others }) {
    return !versions || !others || versions.some((version) => others.includes(version));
}

/** The listing of a section of names alone: the keys that both have. */
function keysOfBoth(custom, builtIn) {
    return [{ under: [], names: namesAmong(Object.keys(custom), Object.keys(builtIn)) }];
}

/**
 * For each section of the Datasets, the names to list of a Custom one (`custom`), beside `builtIn`:
 * `[{ under, names }]`, `under` being the names on the way to them in the section. Two names are the
 * same where they are for the extension, in any case or not. Not listed: what the `parts` of an Enum
 * take from elsewhere, the class of an object, which others can extend, and the aliases of a
 * Placeholder of the Custom dataset.
 */
const SECTIONS = {
    // What it adds, as a Custom dataset replaces nothing of a built-in Object type.
    objectTypes: (custom, builtIn) => {
        const builtInSigns = Object.values(builtIn).flatMap(({ signs = {} }) => Object.keys(signs));
        const isBuiltIn = (id) => Object.hasOwn(builtIn, id);
        const added = Object.keys(custom).filter((id) => !isBuiltIn(id));
        const extended = Object.keys(custom).filter(isBuiltIn);
        return [
            { under: [], names: added },
            ...extended.flatMap((id) => {
                const { signs = {}, followedBy = [] } = custom[id];
                const { followedBy: builtInFollowers = [] } = builtIn[id];
                return [
                    { under: [id, 'signs'], names: namesNotAmong(Object.keys(signs), builtInSigns) },
                    { under: [id, 'followedBy'], names: namesNotAmong(followedBy, builtInFollowers) },
                ];
            }),
        ];
    },
    objects: (custom, builtIn) =>
        Object.entries(custom).flatMap(([objectType, plugins]) => {
            const namesOf = (objects) => objects.flatMap(({ name }) => name);
            const builtInNames = Object.values(at(builtIn, objectType)).flatMap(namesOf);
            return Object.entries(plugins).map(([plugin, objects]) => ({
                under: [objectType, plugin],
                names: namesAmong(namesOf(objects), builtInNames, inAnyCase),
            }));
        }),
    schemas: (custom, builtIn) =>
        Object.entries(custom).map(([name, options]) => ({
            under: [name],
            names: namesAmong(Object.keys(options), keysAndAliases(at(builtIn, name))),
        })),
    fileTypes: keysOfBoth,
    enums: (custom, builtIn) =>
        Object.entries(custom).map(([key, data]) => {
            const builtInValues = namesOfEnum(at(builtIn, key));
            const replacing = namesOfEnum(data).filter((value) =>
                builtInValues.some(
                    (other) => other.name === value.name && shareAVersion(value, other)
                )
            );
            return { under: [key], names: [...new Set(replacing.map(({ name }) => name))] };
        }),
    placeholders: (custom, builtIn) => {
        const builtInNames = Object.values(builtIn).flatMap(keysAndAliases);
        return Object.entries(custom).map(([plugin, placeholders]) => ({
            under: [plugin],
            names: namesAmong(Object.keys(placeholders), builtInNames, inAnyCase),
        }));
    },
    metaKeywords: (custom, builtIn) => {
        const namesOf = (metaKeywords) => metaKeywords.map(({ keyword }) => keyword);
        return [{ under: [], names: namesAmong(namesOf(custom), namesOf(builtIn), inAnyCase) }];
    },
    wikiSources: (custom, builtIn) =>
        custom.map(({ name, wikis }) => {
            const source = builtIn.find((other) => other.name === name);
            return {
                under: [name],
                names: namesAmong(Object.keys(wikis), Object.keys(source?.wikis ?? {})),
            };
        }),
    externalTools: (custom, builtIn) => {
        const namesOf = (tools) => tools.map(({ name }) => name);
        return [{ under: [], names: namesAmong(namesOf(custom), namesOf(builtIn)) }];
    },
    specialCharacters: keysOfBoth,
};

/**
 * The names of a Custom dataset's `datasets` that the Published datasets have too, and those that it
 * adds to the Object types: `[{ place, names }]`, the sections in the file's order, none without such
 * a name. `place` is where the names are in the file, such as `objects.mechanic.MyPlugin`, as the
 * extension's log writes it.
 */
export function replacedNames(datasets, published) {
    return Object.entries(datasets).flatMap(([section, custom]) => {
        const builtIn = published.datasets[section];
        if (builtIn === undefined || !Object.hasOwn(SECTIONS, section)) {
            return [];
        }
        return SECTIONS[section](custom, builtIn)
            .filter(({ names }) => names.length > 0)
            .map(({ under, names }) => ({ place: [section, ...under].join('.'), names }));
    });
}
