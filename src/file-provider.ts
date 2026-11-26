/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { S3Client } from '@aws-sdk/client-s3';
import type { S3ClientConfig } from '@aws-sdk/client-s3';
import { AwsS3StorageAdapter } from '@flystorage/aws-s3';
import { FileStorage, Visibility as StorageVisibility } from '@flystorage/file-storage';
import type { StorageAdapter } from '@flystorage/file-storage';
import { LocalStorageAdapter, PortableUnixVisibilityConversion } from '@flystorage/local-fs';
import { FileProviderAlias, FilesystemType } from './file-provider.enums';
import { FileProviderError } from './file-provider.errors';
import type { IFileProviderOptions, IFilesystemConfig, IS3FilesystemConfig } from './file-provider.interfaces';

/**
 * Several filesystems under aliases — the port of `Blackcube\FileProvider\FileProvider`. A path carries its alias as a
 * prefix (`@blfs/contents/12/photo.jpg`, `@bltmp/upload.jpg`) and the operation goes to the filesystem that serves
 * it; a path without a known alias goes to the default filesystem.
 *
 * Where the PHP wraps League Flysystem, this port wraps Flystorage. Two types of filesystem: `local` and `s3`.
 */
export class FileProvider {
    private readonly filesystems = new Map<string, FileStorage>();

    private readonly defaultAlias: string;

    private readonly tempAlias: string;

    constructor(options: IFileProviderOptions) {
        this.defaultAlias = options.defaultAlias ?? FileProviderAlias.FS;
        this.tempAlias = options.tempAlias ?? FileProviderAlias.TMP;

        for (const [alias, config] of Object.entries(options.filesystems)) {
            this.addFilesystem(alias, this.createFilesystem(config));
        }
    }

    /**
     * Register a filesystem under an alias.
     */
    addFilesystem(alias: string, filesystem: FileStorage): this {
        this.filesystems.set(alias, filesystem);

        return this;
    }

    /**
     * The filesystem registered under an alias.
     */
    getFilesystem(alias: string): FileStorage {
        const filesystem = this.filesystems.get(alias);

        if (filesystem === undefined) {
            throw new FileProviderError(`Unknown filesystem alias: ${alias}`);
        }

        return filesystem;
    }

    hasFilesystem(alias: string): boolean {
        return this.filesystems.has(alias);
    }

    /**
     * The alias a file is stored under when its path names none.
     */
    getDefaultAlias(): string {
        return this.defaultAlias;
    }

    /**
     * The alias of the temporary filesystem: where an upload lands.
     */
    getTempAlias(): string {
        return this.tempAlias;
    }

    /**
     * The registered aliases, in their order of registration.
     *
     * @param withTmp include the temporary alias
     */
    getAliases(withTmp = true): string[] {
        return [...this.filesystems.keys()].filter((alias) => withTmp === true || alias !== this.tempAlias);
    }

    /**
     * The path cut in `[alias, relativePath]`: the first registered alias the path belongs to, the default alias and
     * the untouched path when it belongs to none.
     */
    extractPaths(path: string): [string, string] {
        let paths: [string, string] | null = null;

        for (const alias of this.filesystems.keys()) {
            if (paths === null && path.startsWith(`${alias}/`) === true) {
                paths = [alias, path.slice(alias.length + 1)];
            } else if (paths === null && path === alias) {
                paths = [alias, ''];
            }
        }

        if (paths === null) {
            paths = [this.defaultAlias, path];
        }

        return paths;
    }

    /**
     * Whether the path carries a registered alias.
     */
    canHandle(path: string): boolean {
        let canHandle = false;

        for (const alias of this.filesystems.keys()) {
            if (path.startsWith(`${alias}/`) === true || path === alias) {
                canHandle = true;
            }
        }

        return canHandle;
    }

    isTempPath(path: string): boolean {
        return path.startsWith(`${this.tempAlias}/`);
    }

    /**
     * The filesystem that serves a path, and the path relative to its root.
     */
    protected pathFilesystem(path: string): [FileStorage, string] {
        if (this.filesystems.size === 0) {
            throw new FileProviderError('No filesystems configured.');
        }

        const [alias, relativePath] = this.extractPaths(path);

        return [this.getFilesystem(alias), relativePath];
    }

    /**
     * A filesystem from its configuration: a type, an adapter.
     */
    protected createFilesystem(config: IFilesystemConfig): FileStorage {
        let adapter: StorageAdapter;

        if (config.type === FilesystemType.LOCAL) {
            adapter = new LocalStorageAdapter(
                config.path,
                {},
                new PortableUnixVisibilityConversion(0o644, 0o600, 0o755, 0o700, StorageVisibility.PRIVATE),
            );
        } else if (config.type === FilesystemType.S3) {
            adapter = new AwsS3StorageAdapter(this.createS3Client(config), {
                bucket: config.bucket,
                prefix: config.prefix ?? '',
            });
        } else {
            throw new FileProviderError(`Unknown filesystem type: ${String((config as { type: unknown }).type)}`);
        }

        return new FileStorage(adapter);
    }

    protected createS3Client(config: IS3FilesystemConfig): S3Client {
        const clientConfig: S3ClientConfig = {
            forcePathStyle: config.pathStyleEndpoint ?? false,
        };

        if (config.region !== undefined) {
            clientConfig.region = config.region;
        }
        if (config.endpoint !== undefined && config.endpoint !== '') {
            clientConfig.endpoint = config.endpoint;
        }
        if (config.key !== undefined && config.secret !== undefined) {
            clientConfig.credentials = {
                accessKeyId: config.key,
                secretAccessKey: config.secret,
            };
        }

        return new S3Client(clientConfig);
    }
}
