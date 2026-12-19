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
 * The port of `tests/Integration/MethodsCest.php`: one case per method of the Cest, same name. The cases that touch
 * the S3 storage need the `FILESYSTEM_S3_*` variables and are skipped without them.
 */
describe('MethodsCest', () => {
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

    it('testReadStreamLocal', async () => {
        const content = 'Test readStream local content';
        await localFs.write('readstream.txt', content);

        const stream = await localFs.readStream('readstream.txt');

        expect((await contentsOf(stream)).toString()).toBe(content);
    });

    s3It('testReadStreamS3', async () => {
        const content = 'Test readStream S3 content';
        await s3Fs.write('readstream.txt', content);

        const stream = await s3Fs.readStream('readstream.txt');

        expect((await contentsOf(stream)).toString()).toBe(content);
    });

    it('testWriteStreamLocal', async () => {
        const content = 'Test writeStream local content';

        await localFs.writeStream('writestream.txt', streamOf(content));

        expect(await localFs.fileExists('writestream.txt')).toBe(true);
        expect((await localFs.read('writestream.txt')).toString()).toBe(content);
    });

    s3It('testWriteStreamS3', async () => {
        const content = 'Test writeStream S3 content';

        await s3Fs.writeStream('writestream.txt', streamOf(content));

        expect(await s3Fs.fileExists('writestream.txt')).toBe(true);
        expect((await s3Fs.read('writestream.txt')).toString()).toBe(content);
    });

    it('testHasFileLocal', async () => {
        expect(await localFs.has('hastest.txt')).toBe(false);

        await localFs.write('hastest.txt', 'content');
        expect(await localFs.has('hastest.txt')).toBe(true);

        await localFs.delete('hastest.txt');
        expect(await localFs.has('hastest.txt')).toBe(false);
    });

    s3It('testHasFileS3', async () => {
        expect(await s3Fs.has('hastest.txt')).toBe(false);

        await s3Fs.write('hastest.txt', 'content');
        expect(await s3Fs.has('hastest.txt')).toBe(true);

        await s3Fs.delete('hastest.txt');
        expect(await s3Fs.has('hastest.txt')).toBe(false);
    });

    it('testHasDirectoryLocal', async () => {
        await localFs.write('subdir/file.txt', 'content');

        expect(await localFs.has('subdir')).toBe(true);
        expect(await localFs.has('subdir/file.txt')).toBe(true);
    });

    s3It('testHasDirectoryS3', async () => {
        await s3Fs.write('subdir/file.txt', 'content');

        expect(await s3Fs.has('subdir')).toBe(true);
        expect(await s3Fs.has('subdir/file.txt')).toBe(true);
    });

    it('testCreateDirectoryLocal', async () => {
        await localFs.createDirectory('newdir');
        expect(await localFs.directoryExists('newdir')).toBe(true);

        await localFs.write('newdir/file.txt', 'content');
        expect(await localFs.fileExists('newdir/file.txt')).toBe(true);
    });

    s3It('testCreateDirectoryS3', async () => {
        await s3Fs.createDirectory('newdir');
        await s3Fs.write('newdir/file.txt', 'content');

        expect(await s3Fs.fileExists('newdir/file.txt')).toBe(true);
        expect(await s3Fs.directoryExists('newdir')).toBe(true);
    });

    it('testCreateNestedDirectoryLocal', async () => {
        await localFs.createDirectory('level1/level2/level3');
        expect(await localFs.directoryExists('level1/level2/level3')).toBe(true);

        await localFs.write('level1/level2/level3/deep.txt', 'deep content');
        expect(await localFs.fileExists('level1/level2/level3/deep.txt')).toBe(true);
    });

    s3It('testCreateNestedDirectoryS3', async () => {
        await s3Fs.write('level1/level2/level3/deep.txt', 'deep content');

        expect(await s3Fs.fileExists('level1/level2/level3/deep.txt')).toBe(true);
        expect(await s3Fs.directoryExists('level1')).toBe(true);
        expect(await s3Fs.directoryExists('level1/level2')).toBe(true);
        expect(await s3Fs.directoryExists('level1/level2/level3')).toBe(true);
    });

    it('testCopyLocal', async () => {
        const content = 'Original content for copy';
        await localFs.write('original.txt', content);

        await localFs.copy('original.txt', 'copied.txt');

        expect(await localFs.fileExists('original.txt')).toBe(true);
        expect(await localFs.fileExists('copied.txt')).toBe(true);
        expect((await localFs.read('copied.txt')).toString()).toBe(content);
    });

    s3It('testCopyS3', async () => {
        const content = 'Original content for copy on S3';
        await s3Fs.write('original.txt', content);

        await s3Fs.copy('original.txt', 'copied.txt');

        expect(await s3Fs.fileExists('original.txt')).toBe(true);
        expect(await s3Fs.fileExists('copied.txt')).toBe(true);
        expect((await s3Fs.read('copied.txt')).toString()).toBe(content);
    });

    it('testCopyToSubdirectoryLocal', async () => {
        const content = 'Copy to subdir';
        await localFs.write('source.txt', content);
        await localFs.createDirectory('target');

        await localFs.copy('source.txt', 'target/destination.txt');

        expect(await localFs.fileExists('target/destination.txt')).toBe(true);
        expect((await localFs.read('target/destination.txt')).toString()).toBe(content);
    });

    s3It('testCopyToSubdirectoryS3', async () => {
        const content = 'Copy to subdir on S3';
        await s3Fs.write('source.txt', content);

        await s3Fs.copy('source.txt', 'target/destination.txt');

        expect(await s3Fs.fileExists('target/destination.txt')).toBe(true);
        expect((await s3Fs.read('target/destination.txt')).toString()).toBe(content);
    });

    s3It('testCopyPreservesContent', async () => {
        const content = randomBytes(512);
        const originalSha = sha256(content);

        await localFs.write('binary.bin', content);
        await localFs.copy('binary.bin', 'binary-copy.bin');

        expect(sha256(await localFs.read('binary-copy.bin'))).toBe(originalSha);

        await s3Fs.write('binary.bin', content);
        await s3Fs.copy('binary.bin', 'binary-copy.bin');

        expect(sha256(await s3Fs.read('binary-copy.bin'))).toBe(originalSha);
    });

    it('testVisibilityLocal', async () => {
        await localFs.write('visible.txt', 'content');

        expect(await localFs.visibility('visible.txt')).not.toBe('');

        await localFs.setVisibility('visible.txt', 'private');
        expect(await localFs.visibility('visible.txt')).toBe('private');

        await localFs.setVisibility('visible.txt', 'public');
        expect(await localFs.visibility('visible.txt')).toBe('public');
    });

    s3It('testVisibilityS3', async () => {
        await s3Fs.write('visible.txt', 'content');

        expect(await s3Fs.visibility('visible.txt')).not.toBe('');
    });

    s3It('testStreamCrossFilesystem', async () => {
        const content = `Cross filesystem stream test ${randomBytes(16).toString('hex')}`;
        const originalSha = sha256(content);

        await localFs.write('source.txt', content);

        const localStream = await localFs.readStream('source.txt');
        await s3Fs.writeStream('from-local.txt', localStream);

        expect(sha256(await s3Fs.read('from-local.txt'))).toBe(originalSha);

        const s3Stream = await s3Fs.readStream('from-local.txt');
        await localFs.writeStream('from-s3.txt', s3Stream);

        expect(sha256(await localFs.read('from-s3.txt'))).toBe(originalSha);
    });
});
