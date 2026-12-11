import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { replacedNames } from '../scripts/lib/replacedNames.js';

const published = {
    shape: 3,
    build: 5,
    datasets: {
        'mechanics/MythicMobs.json': [{ name: ['damage', 'd'] }, { name: ['heal'] }],
        'mechanics/MythicCrucible.json': [{ name: ['blockmask'] }],
        'mythic/barcolor.json': { RED: {}, BLUE: {} },
        'placeholders/metakeywords.json': [{ keyword: 'cache' }],
        'placeholders/MythicMobs.json': { 'caster.hp': {} },
        'meta/filetypes.json': { mob: {} },
        'schemas/mob.json': { Display: {}, Health: {} },
        'composed/mob.json': { parts: [] },
    },
};

describe('replacedNames', () => {
    it('lists the names of a Mechanic that a built-in Mechanic at the same path has, in any case', () => {
        const datasets = {
            'mechanics/MythicMobs.json': [{ name: ['Damage', 'mine'] }, { name: ['blockmask'] }],
        };
        assert.deepEqual(replacedNames(datasets, published), [
            { path: 'mechanics/MythicMobs.json', names: ['Damage'] },
        ]);
    });

    it('lists the keys of an Enum, a Placeholder Dataset, the File types and a Schema at the same path', () => {
        const datasets = {
            'mythic/barcolor.json': { RED: {}, PINK: {} },
            'placeholders/MythicMobs.json': { 'caster.hp': {}, 'caster.mine': {} },
            'meta/filetypes.json': { mob: {}, mine: {} },
            'schemas/mob.json': { Health: {}, Mine: {} },
        };
        assert.deepEqual(replacedNames(datasets, published), [
            { path: 'mythic/barcolor.json', names: ['RED'] },
            { path: 'placeholders/MythicMobs.json', names: ['caster.hp'] },
            { path: 'meta/filetypes.json', names: ['mob'] },
            { path: 'schemas/mob.json', names: ['Health'] },
        ]);
    });

    it('lists the Meta keywords by keyword', () => {
        const datasets = { 'placeholders/metakeywords.json': [{ keyword: 'cache' }, { keyword: 'mine' }] };
        assert.deepEqual(replacedNames(datasets, published), [
            { path: 'placeholders/metakeywords.json', names: ['cache'] },
        ]);
    });

    it('lists nothing for a path the Published datasets do not have, nor for a Composed Enum', () => {
        const datasets = {
            'mechanics/MyPlugin.json': [{ name: ['damage'] }],
            'composed/mob.json': { parts: [{ enum: 'mine' }] },
        };
        assert.deepEqual(replacedNames(datasets, published), []);
    });
});
