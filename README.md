# @blackcube/nodejs-fileprovider

Node port of fileprovider (`blackcube/fileprovider`, PHP): several filesystems under aliases, image processing on
the fly and cached derived files. No framework.

You write `@blfs/image.jpg`, the `FileProvider` routes to the filesystem that serves `@blfs`. You chain
`.cover(300, 200).read()`, it processes on the fly. A `CacheFile` gives the URL of a derived file, under the same name
as the PHP gives for the same calls.

## Installation

```bash
npm install @blackcube/nodejs-fileprovider
```

Image processing runs on `sharp`, an optional peer dependency (`^0.35.5`):

```bash
npm install sharp
```

Without `sharp` the file operations work and an image is served as it is stored, untouched.

## Quickstart

```typescript
import { CacheFile, FileProvider, FilesystemType } from '@blackcube/nodejs-fileprovider';

const provider = new FileProvider({
    filesystems: {
        '@blfs': { type: FilesystemType.LOCAL, path: '/srv/app/uploads' },
        '@bltmp': { type: FilesystemType.LOCAL, path: '/srv/app/tmp' },
    },
});
await provider.move('@bltmp/upload.jpg', '@blfs/contents/12/photo.jpg');

const cacheFile = new CacheFile({
    fileProvider: provider,
    cachePath: '/srv/app/public/cache',
    cacheUrl: '/cache',
});
const url = await cacheFile.from('@blfs/contents/12/photo.jpg').scale(1600).getUrl();
const icon = await cacheFile.from('@blfs/icons/arrow.svg').svg({ class: 'h-6 w-6' });
```

## Configuration

| Option | |
|---|---|
| `filesystems` | the filesystems by alias |
| `defaultAlias` | the filesystem of a path without a known alias — `@blfs` when absent |
| `tempAlias` | the temporary filesystem, where an upload lands — `@bltmp` when absent |
| `imageDriver` | `sharp`, or absent: `sharp` when it is installed, no image processing otherwise |

| Filesystem | |
|---|---|
| `{ type: FilesystemType.LOCAL, path }` | a folder: an absolute path |
| `{ type: FilesystemType.S3, bucket, key, secret, region, endpoint, prefix, pathStyleEndpoint }` | S3 or compatible: without `endpoint` the storage is AWS, `pathStyleEndpoint` is required by the compatible services; only `bucket` is mandatory |

A filesystem built elsewhere is registered with `addFilesystem(alias, filesystem)`: any `FileStorage` of
`@flystorage/file-storage`.

## FileProvider

A path carries its alias as a prefix and goes to the filesystem that serves it; a path without a known alias goes to
the default filesystem.

| Method | |
|---|---|
| `fileExists(path)`, `directoryExists(path)`, `has(path)` | `has`: a file or a directory |
| `read(path)` | the whole content, a `Buffer` |
| `readStream(path)` | the content as a stream (`Readable`) |
| `write(path, contents)` | a string or bytes; the parent directories are created, an existing file is replaced |
| `writeStream(path, stream)` | from a stream |
| `delete(path)`, `deleteDirectory(path)` | a file; a directory and everything in it |
| `createDirectory(path)` | |
| `copy(source, destination)`, `move(source, destination)` | from one filesystem to another included: by stream, the MIME type read at the source — not atomic |
| `mimeType(path)` | told by the content first, by the extension otherwise |
| `fileSize(path)`, `lastModified(path)` | bytes; whole seconds |
| `visibility(path)`, `setVisibility(path, visibility)` | `public` or `private` |
| `listContents(path, recursive)` | the entries of a directory: type, path, size, date, visibility |
| `extractPaths(path)` | `[alias, relative path]` |
| `canHandle(path)` | the path carries a registered alias |
| `isTempPath(path)`, `getTempAlias()`, `getDefaultAlias()`, `getAliases()` | |
| `addFilesystem(alias, filesystem)`, `getFilesystem(alias)`, `hasFilesystem(alias)` | |

### Image processing

Every image method returns a clone that carries one more operation; the stack is applied by `read`, `readStream`,
`write` and `writeStream` when the file is a JPEG, PNG, GIF, WebP or AVIF image. Anything else passes through
untouched.

```typescript
const thumbnail = await provider.cover(200, 200).read('@blfs/images/photo.jpg');

await provider
    .scale(1600)
    .quality(85)
    .format('webp')
    .write('@blfs/images/photo.webp', upload);
```

| Method | |
|---|---|
| `scale(width, height)` | fit in the box, proportions kept; one side alone is enough |
| `cover(width, height)` | fill the box, the overflow cut around the centre |
| `pad(width, height, background)` | fit in the box and fill the rest — `#000000` when absent |
| `crop(width, height, x, y)` | without `x`, a cover; with `x`, the zone at `(x, y)` |
| `rotate(angle)` | counter-clockwise, in degrees |
| `flip(direction)` | `horizontal` mirrors left and right; any other value mirrors top and bottom |
| `grayscale()` | |
| `blur(amount)` | `5` when absent |
| `watermark(image, position, padding)` | a local path or a content; `top-left`, `top`, `top-right`, `left`, `center`, `right`, `bottom-left`, `bottom`, `bottom-right` — `bottom-right` and `10` when absent |
| `quality(quality)` | `90` when absent; ignored by PNG and GIF; the first call wins |
| `format(format)` | `jpg`, `png`, `gif`, `webp`, `avif`; the format of the source when absent; the first call wins |

An animated GIF keeps every frame when the output is a GIF, its first frame otherwise.

## CacheFile

A `CacheFile` is configured once and kept by the application; `from(path)` and every image method return a clone.

```typescript
const cacheFile = new CacheFile({ fileProvider: provider, cachePath: '/srv/app/public/cache', cacheUrl: '/cache' });

const url = await cacheFile.from('@blfs/images/photo.jpg').cover(100, 75).grayscale().webp().getUrl();
const preview = await cacheFile.from('@blfs/docs/report.pdf').thumbnail(200, 200).getUrl();
const svg = await cacheFile.from('@blfs/icons/check.svg').svg({ class: 'w-5 h-5', 'aria-hidden': 'true' });
```

| Method | |
|---|---|
| `from(path)` | a clone for a stored file |
| the image methods of `FileProvider` | stacked the same way |
| `webp()`, `png()`, `jpg()` | shortcuts of `format()` |
| `thumbnail(width, height)` | image: covered, a single dimension makes it square; SVG: as it is; anything else: the icon of its extension |
| `getUrl()` | the URL of the derived file, written in the cache folder when it is not there yet |
| `svg(options, inline)` | the content of an SVG, the options set as attributes of its root; `inline: false` for the URL of the cached file |
| `svgFile()` | the URL of the cached SVG |

The derived file is named `<folder>/<name>-<hash>.<extension>`, the hash being the first six characters of the SHA-1 of
the relative path followed by the calls. `@blfs/images/photo.jpg` with `scale(1600)` is
`/cache/images/photo-8f75f0.jpg`, in PHP and here: the URL of an image stays the same from one to the other.

Without a path, with an empty path or for a missing file, `getUrl()` and `svg()` return an empty string. Without
`cachePath` or `cacheUrl` they raise.

## Errors

| Error | |
|---|---|
| `FileProviderError` | what the package raises itself: no filesystem, unknown alias, unknown type, missing source between two filesystems, cache not configured. It extends `FlystorageError`: an `instanceof FlystorageError` catches every file error |
| `ImageProcessorError` | an image that cannot be processed; the error of `sharp` is its `cause` |

## Differences with the PHP package

The PHP package is the reference. What differs:

| | PHP | Here |
|---|---|---|
| Calls | synchronous, `(string) $cacheFile` | asynchronous, `await cacheFile.getUrl()` |
| Filesystems | local, S3, FTP, SFTP | local, S3 |
| Image drivers | `gd`, `imagick`, `vips` | `sharp`; the rendering aimed at is the one of `gd` |
| `blur(n)` | | the same up to `10`, within 3 levels per channel; softer beyond, about 40 levels at `100` |
| BMP and TIFF | processed | a BMP or TIFF source is returned untouched; `format('bmp')`, `format('tiff')` and `format('tif')` raise an `ImageProcessorError` |
| `rotate` on an animated GIF | rotated | raises an `ImageProcessorError` |
| `rotate` by a free angle | | the size can differ by one pixel |
| Out of bounds (`quality(150)`, `scale(0)`, `cover(0, 50)`…) | the message of the PHP driver | the error of `sharp`, in an `ImageProcessorError` |
| Malformed SVG in `svg(options)` | returned untouched | returned untouched too, except two forms the XML parser repairs without a word: a space inside `/>` and a bare `&` |

## Scripts

```bash
npm run build   # dist/: CommonJS, ES module, declarations, the file type icons
npm test        # real local filesystems in a temporary folder, real images, no mock
```

One spec file per Cest of the PHP package, same case names. The cases that process an image are skipped without
`sharp`. The S3 cases need a storage described by `FILESYSTEM_S3_BUCKET`, `FILESYSTEM_S3_KEY`, `FILESYSTEM_S3_SECRET`,
`FILESYSTEM_S3_REGION`, `FILESYSTEM_S3_ENDPOINT` and `FILESYSTEM_S3_PATH_STYLE`, and are skipped without
`FILESYSTEM_S3_BUCKET`.

## License

BSD-3-Clause. See [LICENSE.md](LICENSE.md).

## Author

Philippe Gaultier <philippe@blackcube.io>
