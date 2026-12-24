# @blackcube/fileprovider

Node port of fileprovider (`blackcube/fileprovider`, PHP): several filesystems under aliases, image processing on
the fly and cached derived files. No framework.

You write `@blfs/image.jpg`, the `FileProvider` routes to the filesystem that serves `@blfs`. You chain
`.cover(300, 200).read()`, it processes on the fly. A `CacheFile` gives the URL of a derived file, under the same name
as the PHP gives for the same calls.

Documentation: [docs/](docs/index.md) for developers, [llm-doc/](llm-doc/index.md) for LLMs — both shipped in the
package.

## Installation

```bash
npm install @blackcube/fileprovider
npm install sharp          # optional: image processing
```

## Usage

```typescript
import { CacheFile, FileProvider, FilesystemType } from '@blackcube/fileprovider';

const provider = new FileProvider({
    filesystems: {
        '@blfs': { type: FilesystemType.LOCAL, path: '/srv/app/uploads' },
        '@bltmp': { type: FilesystemType.LOCAL, path: '/srv/app/tmp' },
    },
});

// Move, read, process
await provider.move('@bltmp/upload.jpg', '@blfs/images/photo.jpg');
const thumbnail = await provider.cover(200, 200).read('@blfs/images/photo.jpg');

// Cached derived files
const cacheFile = new CacheFile({ fileProvider: provider, cachePath: '/srv/app/public/cache', cacheUrl: '/cache' });
const url = await cacheFile.from('@blfs/images/photo.jpg').scale(1600).getUrl();   // '/cache/images/photo-8f75f0.jpg'
```

| | |
|---|---|
| [docs/installation-standalone.md](docs/installation-standalone.md), [docs/installation-nestjs.md](docs/installation-nestjs.md) | the configuration, alone or under NestJS |
| [docs/api-fileprovider.md](docs/api-fileprovider.md) | the file operations, the image processing, the filesystems |
| [docs/api-cachefile.md](docs/api-cachefile.md) | the derived files, the thumbnails, the SVG inlined |

The errors: `FileProviderError` (extends `FlystorageError`), `ImageProcessorError`; `PathTraversalDetected` of
`@flystorage/file-storage` is re-exported — the `cause` of the error raised for a path that leaves its filesystem.

## Related packages

| Package | |
|---|---|
| [`blackcube/fileprovider`](https://packagist.org/packages/blackcube/fileprovider) ([GitHub](https://github.com/blackcubeio/fileprovider)) | the PHP original |

## Tests

`npm test`: real local filesystems in a temporary folder, real images, no mock; one spec file per Cest of the PHP
package. The cases that process an image are skipped without `sharp`. The S3 cases need a storage described by
`FILESYSTEM_S3_BUCKET`, `FILESYSTEM_S3_KEY`, `FILESYSTEM_S3_SECRET`, `FILESYSTEM_S3_REGION`, `FILESYSTEM_S3_ENDPOINT`
and `FILESYSTEM_S3_PATH_STYLE`, and are skipped without `FILESYSTEM_S3_BUCKET`.

## License

BSD-3-Clause, see [LICENSE.md](LICENSE.md).
