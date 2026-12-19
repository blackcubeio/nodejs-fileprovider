/**
 * The test suite of the package — real local filesystems in a temporary folder, real images, no mock.
 *
 * The tests run as ES modules (`--experimental-vm-modules` in `npm test`, `useESM` here): the package loads `file-type`,
 * an ES module, by a dynamic import. One spec file per Cest of the PHP package, in `tests/`.
 */
export default {
    moduleFileExtensions: ['js', 'json', 'ts'],
    rootDir: '.',
    roots: ['<rootDir>/tests'],
    testRegex: '.*\\.spec\\.ts$',
    extensionsToTreatAsEsm: ['.ts'],
    transform: {
        '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.spec.json', useESM: true }],
    },
    testEnvironment: 'node',
};
