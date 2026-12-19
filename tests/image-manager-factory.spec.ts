/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { ImageDriver, MediaType } from '../src/file-provider.enums';
import { ImageProcessor } from '../src/image-processor';
import { ImageProcessorError } from '../src/image-processor.errors';
import { hasSharp, plainPng, sizeOf } from './support/image-helper';

const sharpIt = (await hasSharp()) === true ? it : it.skip;

const withoutSharpIt = (await hasSharp()) === false ? it : it.skip;

/**
 * The port of `tests/Provider/ImageManagerFactoryCest.php`, same names. The Cest chooses a PHP driver (`gd`,
 * `imagick`, `vips`); here the only driver is `sharp`, present or not. The cases that ask for `sharp` are skipped
 * without it; the case of the driver that is not installed runs only without it, as the Cest skips its own when
 * `vips` is there.
 */
describe('ImageManagerFactoryCest', () => {
    sharpIt('testCreateWithAutoDetection', async () => {
        const processor = new ImageProcessor();

        expect(await processor.isAvailable()).toBe(true);
    });

    sharpIt('testCreateWithSharpDriver', async () => {
        const processor = new ImageProcessor(ImageDriver.SHARP);

        expect(await processor.isAvailable()).toBe(true);
    });

    withoutSharpIt('testCreateWithUnavailableDriverThrowsException', async () => {
        const processor = new ImageProcessor(ImageDriver.SHARP);

        await expect(processor.isAvailable()).rejects.toBeInstanceOf(ImageProcessorError);
        await expect(processor.isAvailable()).rejects.toThrow('Driver "sharp" is not available');
    });

    it('testCreateWithUnknownDriverThrowsException', () => {
        expect(() => new ImageProcessor('unknown')).toThrow(ImageProcessorError);
    });

    sharpIt('testManagerCanReadImage', async () => {
        const processor = new ImageProcessor(ImageDriver.SHARP);
        const contents = await plainPng(100, 100, '#000000');

        const processed = await processor.process(contents, MediaType.PNG, [], 90, 'jpg');
        const size = await sizeOf(processed);

        expect(size.width).toBe(100);
        expect(size.height).toBe(100);
    });
});
