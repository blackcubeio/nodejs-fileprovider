/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { ImageDriver, MediaType } from '../src/file-provider.enums';
import { ImageProcessor } from '../src/image-processor';
import { ImageProcessorError } from '../src/image-processor.errors';
import { plainPng, sizeOf } from './support/image-helper';

/**
 * The port of `tests/Provider/ImageManagerFactoryCest.php`, same names. The Cest chooses a PHP driver (`gd`,
 * `imagick`, `vips`); here the only driver is `sharp`, present or not.
 */
describe('ImageManagerFactoryCest', () => {
    it('testCreateWithAutoDetection', async () => {
        const processor = new ImageProcessor();

        expect(await processor.isAvailable()).toBe(true);
    });

    it('testCreateWithSharpDriver', async () => {
        const processor = new ImageProcessor(ImageDriver.SHARP);

        expect(await processor.isAvailable()).toBe(true);
    });

    it('testCreateWithUnknownDriverThrowsException', () => {
        expect(() => new ImageProcessor('unknown')).toThrow(ImageProcessorError);
    });

    it('testManagerCanReadImage', async () => {
        const processor = new ImageProcessor(ImageDriver.SHARP);
        const contents = await plainPng(100, 100, '#000000');

        const processed = await processor.process(contents, MediaType.PNG, [], 90, 'jpg');
        const size = await sizeOf(processed);

        expect(size.width).toBe(100);
        expect(size.height).toBe(100);
    });
});
