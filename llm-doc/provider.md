# fileprovider — `FileProvider`

File: `src/file-provider.ts`. Every value below marked "measured" was read on the build on 2026-12-09, on two local filesystems.

## Options (`IFileProviderOptions`, `src/file-provider.interfaces.ts:38-48`)

```typescript
const provider = new FileProvider({
    filesystems: {
        '@blfs': { type: FilesystemType.LOCAL, path: '/srv/app/uploads' },
        '@bltmp': { type: FilesystemType.LOCAL, path: '/srv/app/tmp' },
    },
});
```

| Option | Default |
|---|---|
| `filesystems: Record<alias, IFilesystemConfig>` | required |
| `defaultAlias` | `@blfs` |
| `tempAlias` | `@bltmp` |
| `imageDriver` | absent: `sharp` when installed, no processing otherwise; `'sharp'`: required; anything else → `ImageProcessorError: Unknown driver: gd` |

| Filesystem | Keys |
|---|---|
| `FilesystemType.LOCAL` | `path` — absolute: a relative path would depend on the working directory |
| `FilesystemType.S3` | `bucket` (mandatory), `key`, `secret`, `region`, `endpoint` (absent: AWS), `prefix` (`''`), `pathStyleEndpoint` (`false`; the compatible services need `true`) |
| any other `type` | `FileProviderError: Unknown filesystem type: ftp` at construction |

Local files are written `0644` (public) or `0600` (private), directories `0755` / `0700`; a file is public and a directory private by default (`:647-670`; measured: a written file is `public`, its directory `private`).

## Registry

| Method | Behaviour |
|---|---|
| `addFilesystem(alias, filesystem: FileStorage): this` | registers a filesystem built elsewhere (`@flystorage/file-storage`) |
| `getFilesystem(alias): FileStorage` | `FileProviderError: Unknown filesystem alias: @zz` |
| `hasFilesystem(alias)` | |
| `getAliases(withTmp = true)` | in order of registration: `['@blfs', '@bltmp']`; `false` leaves out the temporary alias |
| `getDefaultAlias()`, `getTempAlias()` | |

## Routing

| Call (measured) | Result |
|---|---|
| `extractPaths('@blfs/a/b.jpg')` | `['@blfs', 'a/b.jpg']` |
| `extractPaths('a/b.jpg')` | `['@blfs', 'a/b.jpg']` — no alias: the default one |
| `extractPaths('@other/a.jpg')` | `['@blfs', '@other/a.jpg']` — an unknown alias is a folder name on the default filesystem |
| `extractPaths('@blfs')` | `['@blfs', '']` |
| `canHandle('@blfs/a')`, `canHandle('a/b')`, `canHandle('@other/a')` | `true`, `false`, `false` |
| `isTempPath('@bltmp/x')` | `true` |

- An operation on a path whose alias — or the default alias — has no filesystem → `FileProviderError: Unknown filesystem alias: @blfs`.
- A provider without any filesystem → `FileProviderError: No filesystems configured.` (`:634-637`).
- A path that leaves the root of its filesystem (`@bltmp/../x`, `@bltmp/sub/../../x`) → the `FlystorageError` of the operation, its `cause` a `PathTraversalDetected` — the class of `@flystorage/file-storage`, re-exported by the package for `error.cause instanceof PathTraversalDetected` (measured on `fileExists`, `write`, `delete`). `@blfs/a/../y.txt` stays inside: written as `y.txt`.

## Operations

| Method | Returns / does |
|---|---|
| `fileExists(path)`, `directoryExists(path)` | `boolean` |
| `has(path)` | a file or a directory |
| `read(path)` | `Buffer`; a missing file → the error of the storage (`UnableToReadFile`, a `FlystorageError`); a directory reads as an empty content, as in PHP (`:275-298`) |
| `readStream(path)` | `Readable`; the caller closes it |
| `write(path, contents: string \| Uint8Array, config = {})` | parent directories created, an existing file replaced |
| `writeStream(path, stream: Readable, config = {})` | |
| `delete(path)` | a missing file is not an error |
| `deleteDirectory(path)` | the directory and everything in it |
| `createDirectory(path, config = {})` | |
| `move(source, destination, config = {})`, `copy(…)` | same filesystem: the storage does it; two filesystems: by stream, with the MIME type read at the source; a missing source → `FileProviderError: Unable to read file from location: <path>.` before anything is written (`:487-512`) |
| `mimeType(path)` | told by the first bytes of the file, by the extension when they tell nothing (`:405-417`) |
| `fileSize(path)` | bytes |
| `lastModified(path)` | whole seconds |
| `visibility(path)`, `setVisibility(path, visibility)` | `'public'` / `'private'` |
| `listContents(path, recursive = false)` | `IListEntry[]`: `{ type: 'file' \| 'directory', path, size?, lastModified?, visibility? }`, `path` relative to the root of the filesystem; a missing directory or a file lists nothing |

Measured listing of `@blfs/contents` (recursive): `{ type: 'directory', path: 'contents/12', lastModified, visibility: 'private' }`, `{ type: 'file', path: 'contents/12/photo.jpg', size: 981, lastModified, visibility: 'public' }`.

`config` is passed to the storage as it is (`WriteOptions`, `MoveFileOptions`, `CopyFileOptions`, `CreateDirectoryOptions` of `@flystorage/file-storage`): `{ visibility: Visibility.PRIVATE }`, `{ mimeType }`…

## Upload flow

An upload lands on the temporary alias, then is moved where it stays:

```typescript
await provider.move('@bltmp/upload.jpg', '@blfs/contents/12/photo.jpg');
```
