// Rules for what may import what, around the content folder.
//
// Each content folder's files are split by which part of the game they're for, by their names:
// - *.shared.ts is data that the engine and the clients share (type-checked as part of common-data).
// - *.engine.ts, and *.test.ts, are for the engine (type-checked as part of engine).
// - *.ui.ts(x), and *.test.tsx, are for the clients (type-checked as part of common-ui).
// Each may only import what that part of the game has. On top of that:
// - Content folders reach each other through `content/...`, never `../`, so these rules can see where an import goes.
// - Nothing outside a sector's folder imports from it, and an encounter's folder imports nothing from another one (though it can reach
//   its own subfolders, such as its cards and effects, by its `content/sectors/...` path): something two encounters both need belongs
//   in content/general or content/systems.
//   So the manifests (content/content.*.ts, and the demo's, content/demo.*.ts) are the only way in to a sector, and leaving one out of them leaves it out of the build.
// - What's only for the full game (content/isFullOnly.shared.ts says which files are) is only imported by the full game's manifests, and by itself, so that the demo doesn't have it.
// - The packages only import the content manifests, and only where content is registered (or where common-data puts the shared content together).
//   Anywhere else, content is reached through the registries (`getCardDefinition` and the like). Types can be imported from anywhere.
import fs from 'node:fs';
import tseslint from '@typescript-eslint/eslint-plugin';

const rule = '@typescript-eslint/no-restricted-imports';

const restrictions = {
    sharedSide: [
        { regex: '^(engine|common-ui|game-ui|player-ui)(/|$)', message: 'Shared content is data that the engine and the clients both use, so it can only import common-data.' },
        { regex: '^react(-dom)?(/|$)', message: 'Shared content is data that the engine and the clients both use, so it can only import common-data.' },
        { regex: '\\.(engine|ui)$', message: 'Shared content can only import other shared content.' },
        {
            regex: '^common-data/features/(cards/utils/cardDefinitions|ships/utils/systemEffectDefinitions|space/types/ObjectAppearance)$',
            allowTypeImports: true,
            message: 'These are put together from the shared content, so shared content can only import types from them. Import from the content file that defines the value instead.',
        },
    ],
    engineSide: [
        { regex: '^(common-ui|game-ui|player-ui)(/|$)', message: 'Engine content runs in the engine, which has no UI.' },
        { regex: '^react(-dom)?(/|$)', message: 'Engine content runs in the engine, which has no UI.' },
        { regex: '\\.ui$', message: 'Engine content runs in the engine, which has no UI.' },
    ],
    uiSide: [
        { regex: '^engine(/|$)', allowTypeImports: true, message: 'UI content runs in the clients, which only have the engine\'s types.' },
        { regex: '\\.engine$', allowTypeImports: true, message: 'UI content runs in the clients, which only have engine content\'s types.' },
    ],
    contentFolders: [
        { regex: '^\\.\\./', message: 'Import from another content folder by its `content/...` path, so that what can import what can be checked.' },
    ],
    outsideSectors: [
        { regex: '^content/sectors(/|$)', message: 'Only the content manifests import a sector: what something outside a sector needs belongs in content/general or content/systems.' },
    ],
    // The same files as content/isFullOnly.shared.ts says, as imports, which can be relative to the content folder. Types aren't in the build, so can come from anywhere.
    demo: [
        {
            regex: '^(content|\\.)/((.*/)?full/|sectors/(?!sector1/)|general/appearances/|content\\.(shared|engine|ui)$)',
            allowTypeImports: true,
            message: 'Only the full game has this, so nothing in the demo can import it: only the full game\'s manifests (content/content.*.ts) do.',
        },
    ],
    insideSectors: [
        { regex: '^content/sectors(/|$)', message: 'Content in one encounter (or sector) can\'t import another\'s: move what they both need to content/general or content/systems.' },
    ],
    packages: [
        {
            regex: '^content(/|$)',
            allowTypeImports: true,
            message: 'Reach content through the registries (e.g. `getCardDefinition`), which it is registered with at startup. Only the entry points import the content manifests.',
        },
    ],
    enginePackage: [
        { regex: '^content/(.*\\.ui|content\\.ui)$', message: 'The engine has no UI.' },
    ],
    uiPackages: [
        { regex: '^content/(.*\\.engine|content\\.engine)$', allowTypeImports: true, message: 'The clients only have the engine\'s types.' },
    ],
    commonDataPackage: [
        { regex: '^content/(?!content\\.shared$)', allowTypeImports: true, message: 'common-data only knows about shared content, through the shared content manifest.' },
    ],
};

/** A config that restricts imports in the files that match every one of the given globs. */
function restrict(name, files, ...lists) {
    return {
        name,
        files: [files],
        plugins: { '@typescript-eslint': tseslint },
        rules: { [rule]: ['error', { patterns: lists.flat() }] },
    };
}

const sides = {
    shared: { files: '**/*.shared.ts', restrictions: restrictions.sharedSide },
    engine: { files: '**/*.{engine,test}.ts', restrictions: restrictions.engineSide },
    ui: { files: '**/*.{ui.ts,ui.tsx,test.tsx}', restrictions: restrictions.uiSide },
};

/** Each encounter's folder, as `<sector>/<encounter>`: what's in one may only reach into itself, by its `content/sectors/...` path. */
const encounterFolders = fs.readdirSync(new URL('./content/sectors', import.meta.url), { withFileTypes: true })
    .filter(sector => sector.isDirectory())
    .flatMap(sector => fs.readdirSync(new URL(`./content/sectors/${sector.name}`, import.meta.url), { withFileTypes: true })
        .filter(encounter => encounter.isDirectory())
        .map(encounter => `${sector.name}/${encounter.name}`));

const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const getEncounterRestrictions = folder => [{ ...restrictions.insideSectors[0], regex: `^content/sectors(?!/${escape(folder)}/)(/|$)` }];

/** What can import what's only for the full game, other than whole sectors: what content/isFullOnly.shared.ts says is too, and the tests of the manifests. */
const fullOnlyFiles = ['content/**/full/**/*', 'content/general/appearances/**/*', 'content/content.*.ts', 'content/*.test.{ts,tsx}'];

const places = {
    // Everything but the sectors: the manifests, general and the systems.
    outsideSectors: { files: 'content/**/*', ignores: ['content/sectors/**', ...fullOnlyFiles], restrictions: [...restrictions.outsideSectors, ...restrictions.demo] },
    // Sectors that are only for the full game are among the sectors, below.
    fullOnly: { files: `{${fullOnlyFiles.join(',')}}`, ignores: ['content/sectors/**'], restrictions: restrictions.outsideSectors },
    // A sector's own files, which reach its encounters with relative paths.
    sectors: { files: 'content/sectors/*/*', restrictions: restrictions.insideSectors },
    demoSector: { files: 'content/sectors/sector1/*', restrictions: [...restrictions.insideSectors, ...restrictions.demo] },
    ...Object.fromEntries(encounterFolders.map(folder => [folder, {
        files: `content/sectors/${folder}/**/*`,
        restrictions: getEncounterRestrictions(folder),
    }])),
    // These take the place of the ones above, other than for what's in a `full` folder, which can import itself.
    ...Object.fromEntries(encounterFolders.filter(folder => folder.startsWith('sector1/')).map(folder => [`${folder}/demo`, {
        files: `content/sectors/${folder}/**/*`,
        ignores: ['content/sectors/sector1/**/full/**'],
        restrictions: [...getEncounterRestrictions(folder), ...restrictions.demo],
    }])),
};

const packages = {
    'common-data': restrictions.commonDataPackage,
    'engine': restrictions.enginePackage,
    'common-ui': restrictions.uiPackages,
    'game-ui': restrictions.uiPackages,
    'player-ui': restrictions.uiPackages,
};

/** Where content is registered, or put together: these can import the content manifests. */
const entryPoints = [
    'packages/common-data/src/features/cards/utils/cardDefinitions.ts',
    'packages/common-data/src/features/ships/utils/systemEffectDefinitions.ts',
    'packages/common-data/src/features/space/types/ObjectAppearance.ts',
    'packages/engine/src/crewBots/cli.ts',
    'packages/engine/src/index.ts',
    'packages/game-ui/src/main.tsx',
    'packages/player-ui/src/components/LazyCrewUI.tsx',
];

const testFiles = '**/*.{test,stories}.{ts,tsx}';

export const contentImportRules = [
    ...Object.entries(sides).flatMap(([side, { files, restrictions: sideRestrictions }]) =>
        Object.entries(places).map(([place, { files: placeFiles, ignores, restrictions: placeRestrictions }]) => ({
            ...restrict(`content/${side}/${place}`, [placeFiles, files], sideRestrictions, restrictions.contentFolders, placeRestrictions),
            ...(ignores && { ignores }),
        }))),
    ...Object.entries(packages).flatMap(([pkg, packageRestrictions]) => [
        {
            ...restrict(`packages/${pkg}`, [`packages/${pkg}/src/**/*.{ts,tsx}`], packageRestrictions, restrictions.packages),
            ignores: [testFiles, ...entryPoints],
        },
        restrict(`packages/${pkg}/tests-and-entry-points`, [`packages/${pkg}/src/**/*.{ts,tsx}`, `{${testFiles},${entryPoints.join(',')}}`], packageRestrictions),
    ]),
];
