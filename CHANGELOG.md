# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

## [1.1.0] - 2026-12-24

A minor version: the package gains a public export, nothing is removed and nothing that 1.0.0 did changes. A package
that reads this export does not load beside 1.0.0 — it requires `@blackcube/fileprovider` in `^1.1`.

- Added: `PathTraversalDetected` of `@flystorage/file-storage` is re-exported — the `cause` of the error an operation
  raises for a path that leaves the root of its filesystem, for an `instanceof` instead of a class name compared as a
  string.
- `@blackcube/php-compat` is required in `^1.0` (it was `^1.0.0`): the same versions are accepted.

## [1.0.0] - 2026-12-19

Initial release.

- The port of `blackcube/fileprovider` (PHP): several filesystems under aliases (`@blfs`, `@bltmp`), local or S3, every
  operation routed by the prefix of the path; `move` and `copy` from one filesystem to another.
- `FileProvider`: `read`, `readStream`, `write`, `writeStream`, `delete`, `deleteDirectory`, `createDirectory`, `copy`,
  `move`, `fileExists`, `directoryExists`, `has`, `mimeType`, `fileSize`, `lastModified`, `visibility`,
  `setVisibility`, `listContents`, `extractPaths`, `canHandle`, `addFilesystem`.
- Image processing on `sharp`, an optional peer dependency: `scale`, `cover`, `pad`, `crop`, `rotate`, `flip`,
  `grayscale`, `blur`, `watermark`, `quality`, `format`, chained and applied by `read` and `write`.
- `CacheFile`: the URL of a derived file under the name the PHP gives for the same calls, `thumbnail` with the icons
  of the file types, `svg` and `svgFile`.
- Errors: `FileProviderError` (extends `FlystorageError`), `ImageProcessorError`.
- Documentation: `docs/` for developers, `llm-doc/` for LLMs, shipped in the package.
- Tested on real filesystems and real images, one spec file per Cest of the PHP package.
