/**
 * The test suite of the package — real local filesystems in a temporary folder, real images, no mock.
 *
 * The TypeScript is compiled to CommonJS for Jest (`tsconfig.spec.json`), the package itself by Rollup
 * (`tsconfig.json`). One spec file per Cest of the PHP package, in `tests/`.
 */
export default {
    moduleFileExtensions: ['js', 'json', 'ts'],
    rootDir: '.',
    roots: ['<rootDir>/tests'],
    testRegex: '.*\\.spec\\.ts$',
    transform: {
        '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.spec.json' }],
    },
    testEnvironment: 'node',
};
