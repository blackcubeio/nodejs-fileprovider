/**
 * @copyright 2010-2026 Blackcube - Philippe Gaultier
 * @license https://www.blackcube.io/license
 * @link https://www.blackcube.io
 */

/**
 * The significant digits PHP writes a float with (`precision = 14`).
 */
const PRECISION = 14;

/**
 * A float written as PHP writes it when it casts it to a string: 14 significant digits, trailing zeros dropped,
 * the exponent form outside of `1.0E-4 … 1.0E+14` (`45.5`, `0.33333333333333`, `1.0E+25`).
 *
 * The names of the derived files carry such floats: they are the same in PHP and here only when the float is written
 * the same way. One known gap: a value that lies exactly half way at the 15th digit is rounded to the even digit by
 * PHP, upwards here.
 */
export function phpFloat(value: number): string {
    let written: string;

    if (Number.isNaN(value) === true) {
        written = 'NAN';
    } else if (Number.isFinite(value) === false) {
        written = value > 0 ? 'INF' : '-INF';
    } else if (value === 0) {
        written = Object.is(value, -0) === true ? '-0' : '0';
    } else {
        const [mantissa, exponentPart] = Math.abs(value).toExponential(PRECISION - 1).split('e');
        const digits = mantissa.replace('.', '').replace(/0+$/, '');
        const exponent = Number(exponentPart);
        const pointPosition = exponent + 1;

        if (pointPosition < -3 || pointPosition > PRECISION) {
            const fraction = digits.length > 1 ? digits.slice(1) : '0';
            written = `${digits[0]}.${fraction}E${exponent < 0 ? '-' : '+'}${Math.abs(exponent)}`;
        } else if (pointPosition <= 0) {
            written = `0.${'0'.repeat(-pointPosition)}${digits}`;
        } else if (digits.length <= pointPosition) {
            written = `${digits}${'0'.repeat(pointPosition - digits.length)}`;
        } else {
            written = `${digits.slice(0, pointPosition)}.${digits.slice(pointPosition)}`;
        }

        if (value < 0) {
            written = `-${written}`;
        }
    }

    return written;
}
