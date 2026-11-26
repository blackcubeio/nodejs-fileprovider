/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import type { FilesystemType, Visibility } from './file-provider.enums';

/**
 * A local filesystem: its root folder.
 */
export interface ILocalFilesystemConfig {
    type: FilesystemType.LOCAL;
    /** Absolute: a relative path would depend on the working directory of the process. */
    path: string;
}

/**
 * An S3 or compatible storage: without `endpoint` the storage is AWS, `pathStyleEndpoint` is required by the
 * compatible services. Only `bucket` is mandatory, as in `FileProvider.php`.
 */
export interface IS3FilesystemConfig {
    type: FilesystemType.S3;
    bucket: string;
    key?: string;
    secret?: string;
    region?: string;
    endpoint?: string;
    /** Prefix of every key in the bucket, empty when absent. */
    prefix?: string;
    /** `false` when absent. */
    pathStyleEndpoint?: boolean;
}

export type IFilesystemConfig = ILocalFilesystemConfig | IS3FilesystemConfig;

/**
 * What the application tells the provider: the filesystems by alias, the default alias (`@blfs` when absent), the
 * temporary alias (`@bltmp` when absent).
 */
export interface IFileProviderOptions {
    filesystems: Record<string, IFilesystemConfig>;
    defaultAlias?: string;
    tempAlias?: string;
}

/**
 * Where the derived files are written and the URL they are served from.
 */
export interface ICacheFileOptions {
    /** Absolute folder of the derived files. */
    cachePath?: string;
    /** Public URL of that folder. */
    cacheUrl?: string;
}

/**
 * An entry of a directory listing.
 */
export interface IListEntry {
    type: 'file' | 'directory';
    /** Path relative to the root of the filesystem. */
    path: string;
    /** Size in bytes, absent for a directory. */
    size?: number;
    /** Last modification, in whole seconds. */
    lastModified?: number;
    visibility?: Visibility;
}
