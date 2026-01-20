/**
 * Module for converting AV and BV code of Bilibili videos.
 * @module abvConvert
 * @author RichadoWonosas
 * @license MIT
 */
"use strict";

export { PARAMS as ABV_CONVERT_PARAMS, PARAMS2 as ABV_PARAMS_CANDIDATE, av2bv, bv2av, adjustParamsValue };

/**
 * @typedef {Object} ABVConvertParams
 * @property {string | string[]} b58Table Encoding table of Base58
 * @property {BigInt} xor XOR value for conversion
 * @property {BigInt} add ADD value for conversion
 * @property {number[]} shift Permutation array for shifting
 * @property {number[]} invShift Permutation array for inverse shifting
 */

/**
 * Parameters for AV to BV conversion.
 * @type {ABVConvertParams}
 */
const PARAMS = {
    b58Table: 'FcwAPNKTMug3GV5Lj7EJnHpWsx4tb8haYeviqBz6rkCy12mUSDQX9RdoZf',
    xor: 0b00101010101001000110101011011000100110011011011n,
    add: 329068784358062080n,
    shift: [0, 7, 5, 3, 4, 2, 6, 1, 8, 9],
    invShift: [0, 7, 5, 3, 4, 2, 6, 1, 8, 9],
};

/**
 * Another possible xor/add parameters. Not provable under current AV encoding scheme until Jul 18 2029 13:49:52 GMT+8.
 * @type {ABVConvertParams}
 */
const PARAMS2 = {
    b58Table: 'FcwAPNKTMug3GV5Lj7EJnHpWsx4tb8haYeviqBz6rkCy12mUSDQX9RdoZf',
    xor: 0b00001010101001000110101011011000100110011011011n,
    add: 329086376544106496n,
    shift: [0, 7, 5, 3, 4, 2, 6, 1, 8, 9],
    invShift: [0, 7, 5, 3, 4, 2, 6, 1, 8, 9],
}

/**
 * Gets the number of binary digits required to represent a BigInt number.
 * @param {BigInt} bigNumber The BigInt number
 * @returns {number} Number of binary digits
 */
function getDigits(bigNumber) {
    return bigNumber.toString(2).length;
}

/**
 * Encodes a BigInt number into a Base58 string using the provided encoding table.
 * @param {BigInt} number Number to be encoded
 * @param {string | string[]} b58Table Encoding table of Base58
 * @returns {string} Base58 encoded string
 */
function encodeBase58(number, b58Table = PARAMS.b58Table) {
    let result = '';
    while (number > 0n) {
        result = b58Table[number % 58n] + result;
        number /= 58n;
    }
    return result;
}

/**
 * Decodes a Base58 string into a BigInt number using the provided encoding table.
 * @param {string} b58String Base58 encoded string
 * @param {string | string[]} b58Table Encoding table of Base58
 * @returns {BigInt} Decoded BigInt number
 */
function decodeBase58(b58String, b58Table = PARAMS.b58Table) {
    let result = 0n;
    for (let c of b58String) {
        result *= 58n;
        result += BigInt(b58Table.indexOf(c));
    }
    return result;
}

/**
 * Shifts the characters of a Base58 string according to the provided shift array.
 * @param {string} b58String Base58 encoded string
 * @param {number[]} shift Permutation array for shifting
 * @returns {string} Shifted Base58 string
 */
function shiftBase58(b58String, shift = PARAMS.shift) {
    let result = '';
    for (let i = 0; i < 10; i++) {
        result += b58String[shift[i]];
    }
    return result;
}

function getInvShift(shift) {
    let invShift = new Array(shift.length);
    for (let i = 0; i < shift.length; i++) {
        invShift[shift[i]] = i;
    }
    return invShift;
}

/**
 * Converts an AV number to a BV string.
 * @param {BigInt} av AV number to be converted
 * @param {BigInt} xor XOR value for conversion
 * @param {BigInt} add ADD value for conversion
 * @param {number[]} shift Permutation array for shifting
 * @param {string | string[]} base58Table Encoding table of Base58
 * @returns {string} Base58 encoded and shifted string
 */
function av2bv(
    av,
    xor = PARAMS.xor,
    add = PARAMS.add,
    shift = PARAMS.shift,
    base58Table = PARAMS.b58Table,
) {
    let temp = (av ^ xor) + add;
    let bv = shiftBase58(encodeBase58(temp, base58Table), shift);
    return bv;
}

/**
 * Converts a BV string to an AV number.
 * @param {string} bv BV string to be converted
 * @param {BigInt} xor XOR value for conversion
 * @param {BigInt} add ADD value for conversion
 * @param {number[]} invShift Permutation array for inverse shifting
 * @param {string | string[]} base58Table Encoding table of Base58
 * @returns {BigInt} AV number
 */
function bv2av(
    bv,
    xor = PARAMS.xor,
    add = PARAMS.add,
    invShift = PARAMS.invShift,
    base58Table = PARAMS.b58Table,
) {
    let temp = decodeBase58(shiftBase58(bv, invShift), base58Table);
    let av = (temp - add) ^ xor;
    return av;
}

/**
 * Gets the number of zero bits in an integer up to 32 bits.
 * @param {number} num Integer up to 32 bits
 * @returns {number} Number of zero bits in a 32-bit integer
 */
function getZeroes32(num) {
    let length = num.toString(2).length;
    if (length >= 32) {
        length = 32;
    }
    num = (num & 0x55555555) + ((num >> 1) & 0x55555555);
    num = (num & 0x33333333) + ((num >> 2) & 0x33333333);
    num = (num & 0x0F0F0F0F) + ((num >> 4) & 0x0F0F0F0F);
    num = (num & 0x00FF00FF) + ((num >> 8) & 0x00FF00FF);
    num = (num & 0x0000FFFF) + ((num >> 16) & 0x0000FFFF);
    return length - num;
}

/**
 * Predicts the maximum number of possible combinations based on the AV list and XOR digit.
 * @param {BigInt[]} avList Known AV numbers for calculation
 * @param {number} xorDigit Digits fixed by existing XOR value
 * @returns {number} Maximum number of possible combinations
 */
function predictMaximumPossibilities(avList, xorDigit) {
    let res = 0n;
    avList.forEach(av => res |= av);
    res >>= BigInt(xorDigit);
    return 1 << getZeroes32(Number(res));
}

/**
 * Adjusts the XOR/ADD value using existing AV/BV pair that is bigger than XOR value.
 * @param {BigInt[]} avList Known AV numbers for calculation
 * @param {string[]} bvList Known BV strings for calculation
 * @param {BigInt} xor Existing XOR value for calculation, assumed to be correct by its digits
 * @param {number[]} shift In case the shfit array using differs from real one
 * @return {{possibilities: number, candidates: {xor: BigInt|null, add: BigInt|null}[]}} Adjusted XOR and ADD values
 */
function adjustParamsValue(avList, bvList, xor = PARAMS.xor, shift = PARAMS.shift) {
    let invShift = getInvShift(shift);
    let anchor = decodeBase58(shiftBase58('1xx411c7mD', invShift));
    let add = anchor - (xor ^ 2n); // calculate add value via anchor BV1xx411c7mD/av2
    let result = [];
    let length = Math.min(avList.length, bvList.length);
    let maxDigit = getDigits(avList[0]);
    let xorDigit = getDigits(xor);

    for (let i = 0; i < length; i++) {
        let currentDigits = getDigits(avList[i]);
        if (currentDigits > maxDigit) {
            maxDigit = currentDigits;
        }
    }
    let digit = maxDigit - xorDigit;
    if (digit <= 0) {
        result.push({ xor: xor, add: add });
        return result;
    }
    if (digit > 32) {
        throw new Error('Too many digits to predict, exceeding 32 bits.');
    }

    let possibilities = predictMaximumPossibilities(avList, xorDigit);
    if (possibilities > 64) {
        console.warn(`Warning: There are up to ${possibilities} possible combinations, the result will not be accurate.`);
    }

    let base = 1n << BigInt(xorDigit);
    for (let i = 0; i < (1 << digit); i++) {
        let flag = true;
        for (let j = 0; j < length; j++) {
            let av = avList[j];
            let bv = bvList[j];
            let newAV = bv2av(bv, xor, add, invShift);
            if (newAV !== av) {
                flag = false;
                break;
            }
        }
        if (flag) {
            result.push({ xor: xor, add: add });
        }
        xor += base;
        add = anchor - (xor ^ 2n); // adjust add value via xor and anchor BV1xx411c7mD/av2
    }

    return {
        possibilities,
        candidates: result,
    };
}

// Test cases (uncomment to run)
// console.log(bv2av('1J9rXBHEnk'));
// console.log(av2bv(114767582793256n));
// console.log(adjustParamsValue([114767582793256n], ['1kB3wzsEFa'], 0b110101011011000100110011011011n)); // XOR value from Mar 25 2020
// console.log(adjustParamsValue([115912258619038n, 114305269762654n], ['1J9rXBHEnk', '1sedbYBE5e'], 0b110101011011000100110011011011n)); // XOR value from Mar 25 2020