import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { replacedNames } from '../scripts/lib/replacedNames.js';

const published = {
    shape: 4,
    build: 5,
    datasets: {
        objectTypes: {
            mechanic: { title: 'mechanic', followedBy: ['targeter'] },
            targeter: { title: 'targeter', signs: { '@': '' } },
        },
        objects: {
            mechanic: {
                MythicMobs: [{ name: ['damage', 'd'] }, { name: ['heal'] }],
                MythicCrucible: [{ name: ['blockmask'] }],
            },
            condition: { MythicMobs: [{ name: ['burning'] }] },
        },
        enums: {
            barcolor: { values: { RED: {}, BLUE: {} } },
            material: {
                values: {
                    DIRT: {},
                    COPPER_BULB: { versions: ['26.4', '26.3'] },
                    ACACIA_BUTTON: [{ versions: ['26.4'] }, { versions: ['1.21.4'] }],
                },
            },
            item: { parts: [{ source: 'enum', enum: 'material' }] },
            audience: { values: { caster: { name: ['self'] }, world: {} } },
        },
        schemas: { mob: { Display: { aliases: ['DisplayName'] }, Health: {} } },
        fileTypes: { mob: {} },
        placeholders: { MythicMobs: { 'caster.hp': { aliases: ['caster.health'] } } },
        metaKeywords: [{ keyword: 'cache' }],
        wikiSources: [{ name: 'Stellius', wikis: { MythicMobs: [], ModelEngine: [] } }],
        externalTools: [{ name: 'AuraFX' }],
        specialCharacters: { '<&co>': ':' },
    },
};

describe('replacedNames', () => {
    it('lists the names that a built-in object of the same Object type has, of any Plugin and in any case', () => {
        const datasets = {
            objects: {
                mechanic: { MyPlugin: [{ name: ['Damage', 'mine'] }, { name: ['blockmask', 'burning'] }] },
                condition: { MythicMobs: [{ name: ['burning'] }] },
            },
        };
        assert.deepEqual(replacedNames(datasets, published), [
            { place: 'objects.mechanic.MyPlugin', names: ['Damage', 'blockmask'] },
            { place: 'objects.condition.MythicMobs', names: ['burning'] },
        ]);
    });

    it('lists the values that the built-in Enum of the same name has', () => {
        const datasets = { enums: { barcolor: { values: { RED: {}, PINK: {} } } } };
        assert.deepEqual(replacedNames(datasets, published), [
            { place: 'enums.barcolor', names: ['RED'] },
        ]);
    });

    it('lists a value of an Enum only when a Minecraft version has both', () => {
        const datasets = {
            enums: {
                material: {
                    values: {
                        DIRT: { versions: ['1.21.4'] },
                        COPPER_BULB: { versions: ['1.21.4'] },
                        ACACIA_BUTTON: [{ versions: ['1.20.1'] }, { versions: ['1.21.4'] }],
                    },
                },
            },
        };
        assert.deepEqual(replacedNames(datasets, published), [
            { place: 'enums.material', names: ['DIRT', 'ACACIA_BUTTON'] },
        ]);
    });

    it('lists a value of an Enum by any of its names, and one that a part lists', () => {
        const datasets = {
            enums: {
                audience: { values: { self: {}, mine: { name: ['world', 'ours'] } } },
                barcolor: {
                    parts: [
                        { source: 'values', values: ['RED', { min: 1, max: 3 }] },
                        { source: 'values', prefix: 'MY_', values: ['BLUE'] },
                    ],
                },
            },
        };
        assert.deepEqual(replacedNames(datasets, published), [
            { place: 'enums.audience', names: ['self', 'world'] },
            { place: 'enums.barcolor', names: ['RED'] },
        ]);
    });

    it('lists the options of a Schema, and the File types, by key', () => {
        const datasets = {
            schemas: { mob: { Health: {}, DisplayName: {}, Mine: {} } },
            fileTypes: { mob: {}, mine: {} },
        };
        assert.deepEqual(replacedNames(datasets, published), [
            { place: 'schemas.mob', names: ['Health', 'DisplayName'] },
            { place: 'fileTypes', names: ['mob'] },
        ]);
    });

    it('lists the Placeholders, of any Plugin and by their aliases too, and the Meta keywords, in any case', () => {
        const datasets = {
            placeholders: { MyPlugin: { 'Caster.hp': {}, 'caster.health': {}, 'caster.mine': {} } },
            metaKeywords: [{ keyword: 'Cache' }, { keyword: 'mine' }],
        };
        assert.deepEqual(replacedNames(datasets, published), [
            { place: 'placeholders.MyPlugin', names: ['Caster.hp', 'caster.health'] },
            { place: 'metaKeywords', names: ['Cache'] },
        ]);
    });

    it("lists the Plugins of a built-in Wiki source, the External tools and the Special characters' tags", () => {
        const datasets = {
            wikiSources: [
                { name: 'Stellius', wikis: { MythicMobs: [], MyPlugin: [] } },
                { name: 'Mine', wikis: { MythicMobs: [] } },
            ],
            externalTools: [{ name: 'AuraFX' }, { name: 'Mine' }],
            specialCharacters: { '<&co>': ';', '<&zz>': 'z' },
        };
        assert.deepEqual(replacedNames(datasets, published), [
            { place: 'wikiSources.Stellius', names: ['MythicMobs'] },
            { place: 'externalTools', names: ['AuraFX'] },
            { place: 'specialCharacters', names: ['<&co>'] },
        ]);
    });

    it('lists what it adds to the Object types: a type, and the signs and the followers of a built-in one', () => {
        const datasets = {
            objectTypes: {
                reward: { title: 'reward', signs: { $: 'Given at the end' }, followedBy: ['targeter'] },
                mechanic: { signs: { '+': '' }, followedBy: ['targeter', 'reward'] },
            },
        };
        assert.deepEqual(replacedNames(datasets, published), [
            { place: 'objectTypes', names: ['reward'] },
            { place: 'objectTypes.mechanic.signs', names: ['+'] },
            { place: 'objectTypes.mechanic.followedBy', names: ['reward'] },
        ]);
    });

    it('lists no sign that a built-in Object type has already, as the extension leaves it out', () => {
        const datasets = {
            objectTypes: { mechanic: { signs: { '@': '' } }, targeter: { signs: { '@': 'Who' } } },
        };
        assert.deepEqual(replacedNames(datasets, published), []);
    });

    it('lists nothing for a name the Published datasets do not have, nor for what a part of an Enum takes from elsewhere', () => {
        const datasets = {
            objects: { reward: { MyPlugin: [{ name: ['damage'] }] } },
            enums: { mine: { values: { RED: {} } }, item: { parts: [{ source: 'enum', enum: 'mine' }] } },
            schemas: { mine: { Health: {} } },
        };
        assert.deepEqual(replacedNames(datasets, published), []);
    });
});
