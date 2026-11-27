/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

import { phpFloat } from '../src/php-float';
import { fixture } from './support/image-helper';

/**
 * The floats as PHP writes them. `php-floats.json` holds `[value, (string) (float) value]` pairs measured with
 * PHP 8.5, `precision = 14`.
 */
describe('phpFloat', () => {
    it('writes the floats of the specification', () => {
        expect(phpFloat(45.5)).toBe('45.5');
        expect(phpFloat(1 / 3)).toBe('0.33333333333333');
        expect(phpFloat(1e25)).toBe('1.0E+25');
    });

    it('writes the whole numbers without a fraction', () => {
        expect(phpFloat(90)).toBe('90');
        expect(phpFloat(-90)).toBe('-90');
        expect(phpFloat(0)).toBe('0');
        expect(phpFloat(-0)).toBe('-0');
    });

    it('writes what is not a number as PHP does', () => {
        expect(phpFloat(Number.NaN)).toBe('NAN');
        expect(phpFloat(Number.POSITIVE_INFINITY)).toBe('INF');
        expect(phpFloat(Number.NEGATIVE_INFINITY)).toBe('-INF');
    });

    it('writes every measured float as PHP does, but the value half way at the 15th digit', async () => {
        const pairs = JSON.parse((await fixture('php-floats.json')).toString()) as Array<[number, string]>;
        const gaps = pairs.filter(([value, written]) => phpFloat(value) !== written);

        expect(pairs.length).toBeGreaterThan(4000);
        expect(gaps).toEqual([[123456789012345, '1.2345678901234E+14']]);
        expect(phpFloat(123456789012345)).toBe('1.2345678901235E+14');
    });
});
