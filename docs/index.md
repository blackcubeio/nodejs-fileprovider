# FileProvider

Multi-filesystem file provider with prefix routing, image processing and cached file helpers — the Node port of
`blackcube/fileprovider` (PHP).

Path prefixes (`@bltmp`, `@blfs`...) route operations to the right filesystem transparently. Cross-filesystem moves,
fluent image processing and SVG inline rendering work out of the box. No framework.

## Why FileProvider?

| Approach | Problem |
|----------|---------|
| Raw Flystorage | One adapter = one filesystem. Need S3 + local? Manage two adapters. |
| Multiple adapters | Which one handles `/tmp/upload.jpg`? Which one handles `/cdn/image.jpg`? |
| Manual routing | `if (path.startsWith('@tmp'))` everywhere |
| Image processing | Read, process, write back. Three operations for one image. |
| **FileProvider** | None of the above |

**You use path prefixes.** `@bltmp/file.jpg` = temporary storage. `@blfs/file.jpg` = permanent storage. FileProvider
routes automatically.

**Cross-filesystem operations are transparent.** `.move('@bltmp/upload.jpg', '@blfs/final.jpg')` — local to S3, S3 to
local, whatever. One method.

**Image processing is fluent.** `.scale(300).grayscale().read('@blfs/image.jpg')`. Chain what you need.

**CacheFile generates cached URLs.** `cacheFile.from('@blfs/photo.jpg').scale(1024).getUrl()` — deterministic
filename, the one the PHP gives for the same calls, on-disk cache.

**Uploads land in the temporary store.** `@blackcube/nodejs-resumablejs` serves Resumable.js chunked uploads and
delete on `@bltmp`.

## Prerequisites

- Node with ES2022
- `@flystorage/file-storage`, `@flystorage/local-fs`, `@flystorage/aws-s3`, `@aws-sdk/client-s3`, `file-type`,
  `@xmldom/xmldom` — installed with the package

### Optional dependencies

```bash
# Image processing (scale, cover, pad, crop, watermark...)
npm install sharp
```

S3 and S3-compatible storages (MinIO...) need nothing more. There is no FTP nor SFTP filesystem.

## Caveats

**Image processing is not free.** Each `.scale()` or `.grayscale()` reads the full image into memory, processes it,
and outputs. For a 20MB photo, that's 20MB+ in memory per request. Thumbnails on upload? Fine. On-the-fly processing
for every request? Use a CDN with edge processing.

**Cross-filesystem moves are not atomic.** `.move('@bltmp/file.jpg', '@blfs/file.jpg')` = read + write + delete. If
write fails, the source remains. If delete fails after write, you have duplicates. For critical data, verify
destination exists before deleting source.

**Without `sharp`, nothing is processed, without a word.** The file operations work and an image is served as it is
stored.

## Differences with the PHP package

The PHP package is the reference. What differs:

| | PHP | Here |
|---|---|---|
| Calls | synchronous, `(string) $cacheFile` | asynchronous, `await cacheFile.getUrl()` |
| `CacheFile::from()` | static, the instance found through the injector | `cacheFile.from()` on the instance the application built |
| Filesystems | local, S3, FTP, SFTP | local, S3 |
| Image drivers | `gd`, `imagick`, `vips` | `sharp`; the rendering aimed at is the one of `gd` |
| `blur(n)` | | the same up to `10`, within 3 levels per channel; softer beyond, about 40 levels at `100` |
| BMP and TIFF | processed | a BMP or TIFF source is returned untouched; `format('bmp')`, `format('tiff')` and `format('tif')` raise an `ImageProcessorError` |
| `rotate` on an animated GIF | rotated | raises an `ImageProcessorError` |
| `rotate` by a free angle | | the size can differ by one pixel |
| Out of bounds (`quality(150)`, `scale(0)`, `cover(0, 50)`…) | the message of the PHP driver | the error of `sharp`, in an `ImageProcessorError` |
| Malformed SVG in `svg(options)` | returned untouched | returned untouched too, except two forms the XML parser repairs without a word: a space inside `/>` and a bare `&` |

## Table of contents

- [Installation (standalone)](installation-standalone.md)
- [Installation (NestJS)](installation-nestjs.md)
- [API — FileProvider](api-fileprovider.md)
- [API — CacheFile](api-cachefile.md)
