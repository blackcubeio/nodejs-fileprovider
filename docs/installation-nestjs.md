# Installation (NestJS)

```bash
npm install @blackcube/nodejs-fileprovider
npm install sharp          # optional: image processing
```

The package has no NestJS module: the application provides the `FileProvider` and the `CacheFile`, built from its
configuration.

## Parameters

```typescript
import { FileProviderAlias, FilesystemType, type IFileProviderOptions } from '@blackcube/nodejs-fileprovider';

export const fileProviderOptions: IFileProviderOptions = {
    filesystems: {
        [FileProviderAlias.FS]: {
            type: FilesystemType.LOCAL,
            path: '/srv/app/uploads',
        },
        [FileProviderAlias.TMP]: {
            type: FilesystemType.LOCAL,
            path: '/srv/app/tmp',
        },
    },
    defaultAlias: FileProviderAlias.FS,
    tempAlias: FileProviderAlias.TMP,
};
```

### Parameter reference

| Key | Type | Default | Description |
|-----|------|---------|-------------|
| `filesystems` | `Record<string, IFilesystemConfig>` | — | Map of alias => filesystem config |
| `filesystems.*.type` | `FilesystemType` | — | `local`, `s3` |
| `filesystems.*.path` | `string` | — | Root path, absolute (local) |
| `filesystems.*.bucket` | `string` | — | Bucket (s3); `key`, `secret`, `region`, `endpoint`, `prefix`, `pathStyleEndpoint` optional |
| `defaultAlias` | `string` | `@blfs` | Default filesystem for non-prefixed paths |
| `imageDriver` | `string` | absent | `sharp`, or absent for auto-detect |
| `tempAlias` | `string` | `@bltmp` | Temporary uploads alias |

`CacheFile` takes `fileProvider`, `cachePath` (the cache folder) and `cacheUrl` (its public URL).

## Providers

```typescript
import { Module } from '@nestjs/common';
import { CacheFile, FileProvider } from '@blackcube/nodejs-fileprovider';

@Module({
    providers: [
        {
            provide: FileProvider,
            useFactory: (): FileProvider => new FileProvider(fileProviderOptions),
        },
        {
            provide: CacheFile,
            useFactory: (fileProvider: FileProvider): CacheFile => new CacheFile({
                fileProvider,
                cachePath: '/srv/app/public/assets',
                cacheUrl: '/assets',
            }),
            inject: [
                FileProvider,
            ],
        },
    ],
    exports: [
        FileProvider,
        CacheFile,
    ],
})
export class FilesModule {}
```

A service then receives them by its constructor: `constructor(private readonly cacheFile: CacheFile) {}`.
