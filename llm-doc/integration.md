# fileprovider — Integration

## Split

- Package: `FileProvider`, `CacheFile`, `ImageProcessor`. No configuration file, no container, no global state.
- Caller: builds one `FileProvider` and one `CacheFile` from its own configuration and keeps them (a provider under NestJS, a module-level instance elsewhere); serves `cachePath` under `cacheUrl` with its web server; installs `sharp` when images are to be processed.

## Installation

```bash
npm install @blackcube/nodejs-fileprovider
npm install sharp          # optional: image processing
```

- `sharp` is an optional peer dependency (`package.json:53-60`). Without it the file operations work and an image is served as it is stored.
- The S3 client, the local adapter, `file-type` and the XML parser come with the package.

## What the application provides

```typescript
const provider = new FileProvider({
    filesystems: {
        '@blfs': { type: FilesystemType.S3, bucket: 'site', key, secret, region: 'eu-west-3', endpoint, pathStyleEndpoint: true },
        '@bltmp': { type: FilesystemType.LOCAL, path: '/srv/app/tmp' },
    },
});
const cacheFile = new CacheFile({ fileProvider: provider, cachePath: '/srv/app/public/cache', cacheUrl: '/cache' });
```

| Element | Note |
|---|---|
| the default alias `@blfs` | must be registered, or named by `defaultAlias`: every path without a known alias goes to it |
| the temporary alias `@bltmp` | where uploads land; named by `tempAlias` otherwise |
| `cachePath` | a local folder the process can write and the web server serves; created on demand, mode `0775` |
| `cacheUrl` | the URL prefix of that folder; a trailing `/` is dropped |
| credentials | read by the application from its environment and passed in the options; the package reads no environment variable |

The values stored in a Blackcube database are `@blfs/…` paths: give them to `cacheFile.from()` as they are.

## Build

| Script (`package.json:61-68`) | Does |
|---|---|
| `npm run build` | `rimraf ./dist`, `tsc --emitDeclarationOnly`, `rollup -c`: `dist/index.cjs`, `dist/index.es.js`, `dist/types/`, `dist/resources/filetypes/` |
| `npm test` | Jest in ES-module mode |
| `npm publish` | `prepublishOnly`: `npm run build` first, so the published `dist/` is built from the published `src/` |

## Tests

- Real local filesystems in a temporary folder, real images, no mock. 10 spec files, one per Cest of the PHP package, same case names; on 2026-12-19: 215 tests passed, 16 skipped.
- The cases that process an image are skipped without `sharp` (`tests/support/image-helper.ts:32`).
- The S3 cases need a storage described by `FILESYSTEM_S3_BUCKET`, `FILESYSTEM_S3_KEY`, `FILESYSTEM_S3_SECRET`, `FILESYSTEM_S3_REGION`, `FILESYSTEM_S3_ENDPOINT`, `FILESYSTEM_S3_PATH_STYLE`; they are skipped without `FILESYSTEM_S3_BUCKET` (`tests/support/filesystem-helper.ts:76-78`).
- `tests/support/fixtures/`: `test-image.jpg`, `watermark.png`, two SVG files, `php-svg.json` (what PHP returned for the SVG cases).

## Differences of form with the PHP package

| PHP | Here |
|---|---|
| synchronous; `(string) $cacheFile` | promises; `await cacheFile.getUrl()` |
| `CacheFile::from()` static, instance found through `Injector` | `cacheFile.from()` on the instance the application built |
| filesystems declared in the `params` of the config-plugin | the `filesystems` option of the constructor |
| local, S3, FTP, SFTP | local, S3 |
| `gd`, `imagick`, `vips` through intervention/image | `sharp` |
| `UnknownFilesystemException`, `InvalidConfigurationException` | `FileProviderError` |
| `RuntimeException` when the cache is not configured | `FileProviderError` |
| BMP and TIFF processed | a BMP or TIFF source is returned untouched; `format('bmp' \| 'tiff' \| 'tif')` throws |
