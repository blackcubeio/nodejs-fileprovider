# @blackcube/fileprovider — LLM index

**Role:** one entry point for several filesystems keyed by alias prefixes (`@blfs/…`, `@bltmp/…`): every operation is routed to the filesystem the prefix names; moves and copies work across filesystems; a fluent, immutable image-processing chain runs inside `read()` / `write()`; `CacheFile` writes a processed file (or reads an SVG to inline) in a web-served cache folder, under the name PHP gives for the same calls. No framework.

## Package card

| | |
|---|---|
| Package | `@blackcube/fileprovider` |
| Entry | the package root only; ES module and CommonJS; 13 runtime exports (`src/index.ts`) |
| Provider | `FileProvider` |
| Cache | `CacheFile` |
| Images | `ImageProcessor` |
| Enums | `FileProviderAlias` (`FS = '@blfs'`, `TMP = '@bltmp'`), `FilesystemType` (`LOCAL = 'local'`, `S3 = 's3'`), `ImageDriver` (`SHARP`), `ImageFormat`, `ImageOperation`, `MediaType`, `Visibility` (`PUBLIC`, `PRIVATE`) |
| Types | `IFileProviderOptions`, `IFilesystemConfig`, `ILocalFilesystemConfig`, `IS3FilesystemConfig`, `ICacheFileOptions`, `IImageOperation`, `IListEntry` |
| Errors | `FileProviderError` (extends `FlystorageError`), `ImageProcessorError` (extends `Error`); re-exported from `@flystorage/file-storage`: `PathTraversalDetected` (extends `Error`) |
| Requires | `@flystorage/file-storage` ^1.2.2, `@flystorage/local-fs` ^1.2.0, `@flystorage/aws-s3` ^1.2.0, `@aws-sdk/client-s3`, `file-type` ^21.0.0, `@xmldom/xmldom` ^0.9.12, `@blackcube/php-compat` (`package.json:32-40`); optional peer `sharp` ^0.35.5 for image processing |
| PHP counterpart | `blackcube/fileprovider` |
| License | BSD-3-Clause |

## Rules

- A path is `<alias>/<relative>`. An unknown prefix is not an error: the whole string becomes a relative path on the default alias (`extractPaths()`, `src/file-provider.ts:133-149`). `canHandle()` is the only way to test a prefix.
- Every operation is a promise.
- Processing is never in place: each image method returns a clone, the chain runs only inside `read()`, `readStream()`, `write()`, `writeStream()` of that clone, and only on JPEG, PNG, GIF, WebP and AVIF contents. Anything else passes through untouched; without `sharp` nothing is processed, without a word.
- `quality()` and `format()` keep the first value set (`??=`, `src/file-provider.ts:224-239`); the operations stack in call order.
- `move()` / `copy()` between two filesystems are a read stream and a write (plus a delete of the source for a move): not atomic (`:375-403`).
- `CacheFile` is built once by the application with its `FileProvider`, `cachePath` and `cacheUrl`; without the last two `getUrl()` / `svg()` throw `FileProviderError`. A missing source file gives `''`, never an error.
- The cache is never invalidated by the package: a cached name depends on the relative path and on the calls, not on the content of the file.

## Parts

| File | Content | Read when |
|---|---|---|
| `provider.md` | Options and filesystems, registry, routing and its errors, the file operations and what each one adds. | before reading or writing a file |
| `image.md` | The image methods, when the chain applies, MIME detection per entry point, output format and quality, errors. | before processing an image |
| `cachefile.md` | `from()`, tokens and cached name, `getUrl()` outcomes, `thumbnail()` and the file type icons, `svg()` / `svgFile()`, cache lifetime. | before writing a template |
| `integration.md` | Installation, `sharp`, what the application provides, build, tests, differences with the PHP package. | before plugging the package in |
| `extension.md` | Another backend, protected hooks, what does not extend. | before extending |
