/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { createHash, randomBytes } from 'node:crypto';
import type { FileProvider } from '../src/file-provider';
import { contentsOf, FilesystemHelper, streamOf } from './support/filesystem-helper';

const s3It = FilesystemHelper.hasS3() === true ? it : it.skip;

function sha256(contents: string | Buffer): string {
    return createHash('sha256').update(contents).digest('hex');
}

/**
 * The port of `tests/Integration/CrossFilesystemCest.php`: one case per method of the Cest, same name. Every case
 * needs the S3 storage of the `FILESYSTEM_S3_*` variables and is skipped without it.
 */
describe('CrossFilesystemCest', () => {
    let helper: FilesystemHelper;
    let localFs: FileProvider;
    let s3Fs: FileProvider;

    beforeEach(async () => {
        helper = new FilesystemHelper();
        localFs = await helper.createLocalProvider();
        if (FilesystemHelper.hasS3() === true) {
            s3Fs = helper.createS3Provider();
        }
    });

    afterEach(async () => {
        await helper.cleanupLocal();
        if (FilesystemHelper.hasS3() === true) {
            await helper.cleanupS3(s3Fs);
        }
    });

    s3It('testFileIntegrityAcrossFilesystems', async () => {
        const originalContent = 'Hello World!\nThis is an integrity test.\n'
            + 'Special characters: éàü@#$%^&*()\n'
            + randomBytes(32).toString('hex');
        const originalSha256 = sha256(originalContent);

        await s3Fs.write('a.txt', originalContent);
        expect(await s3Fs.fileExists('a.txt')).toBe(true);

        await localFs.write('a.txt', originalContent);
        expect(await localFs.fileExists('a.txt')).toBe(true);

        const localSha256 = sha256(await localFs.read('a.txt'));
        const s3Sha256 = sha256(await s3Fs.read('a.txt'));

        expect(localSha256).toBe(originalSha256);
        expect(s3Sha256).toBe(originalSha256);
        expect(s3Sha256).toBe(localSha256);
    });

    s3It('testBinaryFileIntegrity', async () => {
        const originalContent = randomBytes(1024);
        const originalSha256 = sha256(originalContent);

        await s3Fs.write('binary.bin', originalContent);
        await localFs.write('binary.bin', originalContent);

        expect(await s3Fs.fileExists('binary.bin')).toBe(true);
        expect(await localFs.fileExists('binary.bin')).toBe(true);

        expect(sha256(await localFs.read('binary.bin'))).toBe(originalSha256);
        expect(sha256(await s3Fs.read('binary.bin'))).toBe(originalSha256);
    });

    s3It('testStreamIntegrity', async () => {
        const originalContent = 'Test stream integrity\n'.repeat(100);
        const originalSha256 = sha256(originalContent);

        await s3Fs.writeStream('stream.txt', streamOf(originalContent));
        await localFs.writeStream('stream.txt', streamOf(originalContent));

        const s3Content = await contentsOf(await s3Fs.readStream('stream.txt'));
        const localContent = await contentsOf(await localFs.readStream('stream.txt'));

        expect(sha256(s3Content)).toBe(originalSha256);
        expect(sha256(localContent)).toBe(originalSha256);
    });

    s3It('testCrossFilesystemCopyIntegrity', async () => {
        const originalContent = `Cross-filesystem copy test\n${randomBytes(64).toString('hex')}`;
        const originalSha256 = sha256(originalContent);

        await s3Fs.write('source.txt', originalContent);

        const stream = await s3Fs.readStream('source.txt');
        await localFs.writeStream('copied.txt', stream);

        expect(sha256(await localFs.read('copied.txt'))).toBe(originalSha256);
    });
});
