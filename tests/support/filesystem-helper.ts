/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { FileProvider } from '../../src/file-provider';
import { FilesystemType } from '../../src/file-provider.enums';
import type { IFilesystemConfig, IS3FilesystemConfig } from '../../src/file-provider.interfaces';

/**
 * The real filesystems of the tests — the role of `tests/Support/FlysystemHelper.php`. Every test gets its own
 * temporary folder, removed after it. The S3 storage is the one the `FILESYSTEM_S3_*` variables describe; without
 * `FILESYSTEM_S3_BUCKET` the S3 cases are skipped.
 */
export class FilesystemHelper {
    private basePath: string | null = null;

    private testId: string | null = null;

    /**
     * The folder of the current test, created on first use.
     */
    async getBasePath(): Promise<string> {
        if (this.basePath === null) {
            this.basePath = await mkdtemp(join(tmpdir(), 'blackcube-fileprovider-'));
        }

        return this.basePath;
    }

    getTestId(): string {
        if (this.testId === null) {
            this.testId = `test-${Date.now().toString(16)}${Math.floor(Math.random() * 0xfffff).toString(16)}`;
        }

        return this.testId;
    }

    /**
     * The configuration of a local filesystem in a subfolder of the current test.
     */
    async localConfig(subPath: string | null = null): Promise<IFilesystemConfig> {
        const basePath = await this.getBasePath();

        return {
            type: FilesystemType.LOCAL,
            path: subPath === null ? basePath : join(basePath, subPath),
        };
    }

    /**
     * The absolute root of a local filesystem of the current test.
     */
    async localPath(subPath: string | null = null): Promise<string> {
        const basePath = await this.getBasePath();

        return subPath === null ? basePath : join(basePath, subPath);
    }

    /**
     * A provider with one local filesystem, the default one.
     */
    async createLocalProvider(subPath: string | null = null): Promise<FileProvider> {
        return new FileProvider({
            filesystems: {
                '@blfs': await this.localConfig(subPath),
            },
        });
    }

    static hasS3(): boolean {
        return process.env.FILESYSTEM_S3_BUCKET !== undefined && process.env.FILESYSTEM_S3_BUCKET !== '';
    }

    s3Config(subPath: string | null = null): IS3FilesystemConfig {
        const prefix = subPath === null ? this.getTestId() : `${this.getTestId()}/${subPath}`;
        const pathStyle = process.env.FILESYSTEM_S3_PATH_STYLE;

        return {
            type: FilesystemType.S3,
            bucket: process.env.FILESYSTEM_S3_BUCKET ?? 'testing',
            key: process.env.FILESYSTEM_S3_KEY ?? '',
            secret: process.env.FILESYSTEM_S3_SECRET ?? '',
            region: process.env.FILESYSTEM_S3_REGION ?? 'eu-east-1',
            endpoint: process.env.FILESYSTEM_S3_ENDPOINT,
            prefix,
            pathStyleEndpoint: pathStyle !== undefined && pathStyle !== '' && pathStyle !== '0' && pathStyle !== 'false',
        };
    }

    /**
     * A provider with one S3 filesystem, the default one.
     */
    createS3Provider(subPath: string | null = null): FileProvider {
        return new FileProvider({
            filesystems: {
                '@blfs': this.s3Config(subPath),
            },
        });
    }

    /**
     * Remove whatever the current test created on the local disk.
     */
    async cleanupLocal(): Promise<void> {
        if (this.basePath !== null) {
            await rm(this.basePath, { recursive: true, force: true });
            this.basePath = null;
        }
    }

    /**
     * Remove whatever the current test created on the S3 storage.
     */
    async cleanupS3(provider: FileProvider): Promise<void> {
        try {
            const entries = await provider.listContents('', true);
            for (const entry of entries) {
                if (entry.type === 'file') {
                    await provider.delete(entry.path);
                }
            }
            await provider.deleteDirectory('');
        } catch (error: unknown) {
            const message = error instanceof Error ? error.message : String(error);
            process.stderr.write(`S3 cleanup failed: ${message}\n`);
        }
        this.testId = null;
    }
}

/**
 * A readable stream over a content, the `php://temp` of the Cests.
 */
export function streamOf(contents: string | Buffer): Readable {
    return Readable.from([contents]);
}

/**
 * The whole content of a stream.
 */
export async function contentsOf(stream: Readable): Promise<Buffer> {
    const chunks: Buffer[] = [];

    for await (const chunk of stream) {
        chunks.push(Buffer.isBuffer(chunk) === true ? chunk : Buffer.from(chunk));
    }

    return Buffer.concat(chunks);
}
