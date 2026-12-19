import { cpSync } from 'node:fs';
import typescript from '@rollup/plugin-typescript';
import pkg from './package.json' with { type: "json" };

/**
 * The file type icons are read at run time, next to the bundle: `dist/resources/filetypes/*.png`.
 */
const copyResources = () => ({
    name: 'copy-resources',
    writeBundle() {
        cpSync('src/resources', 'dist/resources', { recursive: true });
    },
});

export default {
    plugins: [typescript({}), copyResources()],
    input: 'src/index.ts',
    output: [
        {
            file: pkg.main,
            sourcemap: true,
            format: 'cjs',
            inlineDynamicImports: true
        },
        {
            file: pkg.module,
            sourcemap: true,
            format: 'es',
            inlineDynamicImports: true
        }
    ],
    external: [/^@blackcube\//, /^@flystorage\//, /^@aws-sdk\//, /^@xmldom\//, /^node:/, /^file-type/, 'sharp']
};
