# API — FileProvider

## Types

The options and the results are typed by the interfaces of the package.

| Type | Description |
|------|-------------|
| `IFileProviderOptions` | `filesystems`, `defaultAlias`, `tempAlias`, `imageDriver` |
| `IFilesystemConfig` | `ILocalFilesystemConfig` (`type`, `path`) or `IS3FilesystemConfig` (`type`, `bucket`, `key`, `secret`, `region`, `endpoint`, `prefix`, `pathStyleEndpoint`) |
| `ICacheFileOptions` | `fileProvider`, `cachePath`, `cacheUrl` |
| `IListEntry` | an entry of `listContents()`: `type`, `path`, `size`, `lastModified`, `visibility` |
| `IImageOperation` | an image operation of the chain |

Every file operation is a promise:

| Method | Description |
|--------|-------------|
| `fileExists(path: string): Promise<boolean>` | Check if file exists |
| `directoryExists(path: string): Promise<boolean>` | Check if directory exists |
| `has(path: string): Promise<boolean>` | Check if file or directory exists |
| `read(path: string): Promise<Buffer>` | Read file contents |
| `readStream(path: string): Promise<Readable>` | Read file as stream |
| `write(path: string, contents: string \| Uint8Array, config = {}): Promise<void>` | Write file contents |
| `writeStream(path: string, stream: Readable, config = {}): Promise<void>` | Write file from stream |
| `delete(path: string): Promise<void>` | Delete a file |
| `deleteDirectory(path: string): Promise<void>` | Delete a directory recursively |
| `createDirectory(path: string, config = {}): Promise<void>` | Create a directory |
| `move(source: string, destination: string, config = {}): Promise<void>` | Move a file |
| `copy(source: string, destination: string, config = {}): Promise<void>` | Copy a file |
| `mimeType(path: string): Promise<string>` | Get MIME type |
| `fileSize(path: string): Promise<number>` | Get file size |
| `lastModified(path: string): Promise<number>` | Get last modified timestamp, in seconds |
| `visibility(path: string): Promise<string>` | Get file visibility |
| `setVisibility(path: string, visibility: string): Promise<void>` | Set file visibility |
| `listContents(path: string, recursive = false): Promise<IListEntry[]>` | List directory contents |

`config` is given to the storage as it is: `{ visibility: Visibility.PRIVATE }`, `{ mimeType }`.

## FileProvider

Multi-filesystem manager. Routes operations based on path prefix aliases.

### Constants

| Constant | Value | Description |
|----------|-------|-------------|
| `FileProviderAlias.TMP` | `@bltmp` | Default temporary storage prefix |
| `FileProviderAlias.FS` | `@blfs` | Default permanent storage prefix |

### Constructor

```typescript
const provider = new FileProvider({
    filesystems: {},          // alias => config
    defaultAlias: '@blfs',    // fallback for paths without prefix
    tempAlias: '@bltmp',      // temporary uploads alias
    imageDriver: undefined,   // absent = auto-detect, 'sharp'
});
```

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `filesystems` | `Record<string, IFilesystemConfig>` | — | Filesystem config (alias => config) |
| `defaultAlias` | `string` | `@blfs` | Default filesystem alias |
| `tempAlias` | `string` | `@bltmp` | Temporary uploads alias |
| `imageDriver` | `string` | absent | `sharp`, or absent for auto-detect |

An unknown `type` throws a `FileProviderError` (`Unknown filesystem type: ftp`).

### Filesystem management

#### addFilesystem

Register a filesystem under an alias prefix: any `FileStorage` of `@flystorage/file-storage`.

```typescript
import { FileStorage } from '@flystorage/file-storage';
import { LocalStorageAdapter } from '@flystorage/local-fs';

provider.addFilesystem('@blcdn', new FileStorage(new LocalStorageAdapter('/var/www/cdn')));
```

#### getFilesystem

Retrieve a registered filesystem. Throws a `FileProviderError` if not found.

```typescript
const filesystem = provider.getFilesystem('@blfs');
```

#### hasFilesystem

Check if a filesystem is registered under an alias.

```typescript
if (provider.hasFilesystem('@blfs') === true) {
    // filesystem is available
}
```

#### getAliases

List all registered filesystem aliases, in the order of registration.

```typescript
const aliases = provider.getAliases();          // ['@blfs', '@bltmp']
const permanent = provider.getAliases(false);   // ['@blfs']
```

### Path resolution

#### extractPaths

Split a prefixed path into alias + relative path.

```typescript
const [alias, relativePath] = provider.extractPaths('@blfs/images/photo.jpg');
// alias = '@blfs'
// relativePath = 'images/photo.jpg'

const [defaultAlias, path] = provider.extractPaths('no-prefix.txt');
// defaultAlias = '@blfs' (default alias)
// path = 'no-prefix.txt'
```

An unknown prefix is not an error: `@other/a.jpg` is a folder name on the default filesystem.

#### canHandle

Check if a path prefix matches a registered filesystem.

```typescript
provider.canHandle('@blfs/file.jpg');      // true
provider.canHandle('@unknown/file.jpg');   // false
```

`isTempPath(path)` tells whether a path is on the temporary alias; `getTempAlias()` and `getDefaultAlias()` give the
two aliases.

### File operations

#### write / read

```typescript
await provider.write('@bltmp/upload.jpg', content);

const content = await provider.read('@blfs/images/photo.jpg');   // a Buffer
```

#### writeStream / readStream

```typescript
import { createReadStream } from 'node:fs';

await provider.writeStream('@blfs/archive.zip', createReadStream('/tmp/large-file.zip'));

const stream = await provider.readStream('@blfs/archive.zip');
```

#### move

Move a file, including across filesystems. Cross-filesystem moves are read + write + delete (not atomic).

```typescript
// Same filesystem
await provider.move('@blfs/old-name.jpg', '@blfs/new-name.jpg');

// Cross-filesystem (e.g. local → S3)
await provider.move('@bltmp/upload.jpg', '@blfs/images/photo.jpg');
```

#### copy

```typescript
await provider.copy('@blfs/original.jpg', '@bltmp/backup.jpg');
```

#### delete / deleteDirectory / createDirectory

```typescript
await provider.delete('@blfs/old-file.jpg');

await provider.deleteDirectory('@bltmp/chunks');

await provider.createDirectory('@blfs/images');
```

#### fileExists / directoryExists / has

```typescript
if (await provider.fileExists('@blfs/image.jpg') === true) {
    // file exists
}

if (await provider.directoryExists('@blfs/images') === true) {
    // directory exists
}

// has() checks both files and directories
if (await provider.has('@blfs/something') === true) {
    // file or directory exists
}
```

#### mimeType / fileSize / lastModified

```typescript
const mime = await provider.mimeType('@blfs/photo.jpg');
// 'image/jpeg'

const size = await provider.fileSize('@blfs/photo.jpg');
// 245760

const timestamp = await provider.lastModified('@blfs/photo.jpg');
// 1709500000
```

The MIME type is told by the first bytes of the file, by its extension when they tell nothing.

#### visibility / setVisibility

```typescript
const visibility = await provider.visibility('@blfs/photo.jpg');
// 'public' or 'private'

await provider.setVisibility('@blfs/photo.jpg', Visibility.PRIVATE);
```

#### listContents

```typescript
const entries = await provider.listContents('@blfs', false);
for (const entry of entries) {
    entry.path;   // relative path
    entry.type;   // 'file' or 'directory'
}
```

### Image processing (fluent)

Requires `sharp`. Chain processors before `read()`, `readStream()`, `write()` or `writeStream()`. Each call returns a
new instance. The chain applies to JPEG, PNG, GIF, WebP and AVIF images; anything else passes through untouched.

#### scale

Scale proportionally. At least one dimension required.

```typescript
const scaled = await provider.scale(300).read('@blfs/image.jpg');

const byHeight = await provider.scale(null, 200).read('@blfs/image.jpg');
```

#### cover

Fill area and crop overflow.

```typescript
const covered = await provider.cover(800, 600).read('@blfs/image.jpg');
```

#### pad

Contain in area with background color — `#000000` when absent.

```typescript
const padded = await provider.pad(1920, 1080, '#ffffff').read('@blfs/image.jpg');
```

#### crop

Crop to dimensions at a specific position. Without a position, the image is scaled to fill the area first, exactly
like `cover()` — it is not a cut out of the original.

```typescript
const centred = await provider.crop(200, 200).read('@blfs/image.jpg');

const cropped = await provider.crop(200, 200, 50, 100).read('@blfs/image.jpg');
```

#### rotate

Rotate counterclockwise by angle in degrees.

```typescript
const rotated = await provider.rotate(90).read('@blfs/image.jpg');
```

#### flip

Mirror horizontally or vertically: `horizontal` mirrors left and right, any other value top and bottom.

```typescript
const mirrored = await provider.flip('horizontal').read('@blfs/image.jpg');

const upsideDown = await provider.flip('vertical').read('@blfs/image.jpg');
```

#### grayscale

Convert to grayscale.

```typescript
const grey = await provider.grayscale().read('@blfs/image.jpg');
```

#### blur

Apply gaussian blur — `5` when absent.

```typescript
const blurred = await provider.blur(10).read('@blfs/image.jpg');
```

#### watermark

Add watermark image — a local path or a content — at a given position with padding: `bottom-right` and `10` when
absent.

```typescript
const watermarked = await provider
    .watermark('/path/to/logo.png', 'bottom-right', 10)
    .read('@blfs/image.jpg');
```

#### quality

Set output quality (0-100) — `90` when it is not called, ignored by PNG and GIF. The first call wins.

```typescript
const compressed = await provider.quality(75).read('@blfs/image.jpg');
```

#### format

Convert format: `jpg`, `png`, `gif`, `webp`, `avif`. The first call wins. The format changes the bytes, not the name
of the file written.

```typescript
const webp = await provider.format('webp').read('@blfs/image.jpg');
```

#### Chaining

Processors are immutable and chainable:

```typescript
const processed = await provider
    .cover(800, 600)
    .grayscale()
    .quality(85)
    .read('@blfs/image.jpg');

// On write
await provider
    .pad(1920, 1080, '#ffffff')
    .watermark('/path/to/logo.png', 'bottom-right', 10)
    .write('@blfs/image.jpg', contents);
```

#### Driver auto-detection

One driver: `sharp`, used when it is installed. Forcing it makes it required:

```typescript
const provider = new FileProvider({
    filesystems,
    imageDriver: ImageDriver.SHARP,
});
```

## Filesystems

A filesystem is declared by its `type` in `filesystems`, or built with `@flystorage` and given to `addFilesystem()`.

| Type | Description | Requires |
|------|-------------|----------|
| `FilesystemType.LOCAL` | Local filesystem | — |
| `FilesystemType.S3` | AWS S3 / MinIO | — |

### Local

```typescript
const filesystems = {
    '@blfs': { type: FilesystemType.LOCAL, path: '/var/www/storage' },
};
```

### S3

```typescript
const filesystems = {
    '@blfs': {
        type: FilesystemType.S3,
        bucket: 'my-bucket',
        key: 'ACCESS_KEY',
        secret: 'SECRET_KEY',
        region: 'eu-west-1',
    },
    // MinIO (S3-compatible)
    '@blcdn': {
        type: FilesystemType.S3,
        bucket: 'my-bucket',
        key: 'minioadmin',
        secret: 'minioadmin',
        region: 'us-east-1',
        endpoint: 'http://localhost:9000',
        pathStyleEndpoint: true,   // Required for MinIO
    },
};
```

## ImageProcessor

The processing of the chain, on `sharp`. The provider builds its own; use it directly to process a content that is
not stored.

```typescript
import { ImageOperation, ImageProcessor } from '@blackcube/fileprovider';

const processor = new ImageProcessor();                 // auto-detect
await processor.isAvailable();                          // false without sharp
const output = await processor.process(contents, 'image/jpeg', [{ operation: ImageOperation.GRAYSCALE }]);
```

A driver other than `sharp` throws an `ImageProcessorError` (`Unknown driver: gd`).

## Errors

| Error | Description |
|-------|-------------|
| `FileProviderError` | Filesystem alias not found, no filesystem, unknown filesystem type, missing source between two filesystems, cache not configured (extends `FlystorageError` of `@flystorage/file-storage`) |
| `ImageProcessorError` | An image that cannot be processed; the error of `sharp` is its `cause` |
| `PathTraversalDetected` | The error of `@flystorage/file-storage` for a path that leaves the root of its filesystem (`@bltmp/../x`), re-exported: the `cause` of the `FlystorageError` the operation raises |

```typescript
import { PathTraversalDetected } from '@blackcube/fileprovider';

try {
    await fileProvider.delete(name);
} catch (error: unknown) {
    if (error instanceof Error && error.cause instanceof PathTraversalDetected) {
        // the name climbs out of its filesystem: nothing was touched, the request is refused
    } else {
        throw error;
    }
}
```
