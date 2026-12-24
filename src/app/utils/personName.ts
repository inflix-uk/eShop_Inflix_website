/**
 * Letters from any alphabet, plus the punctuation real names and towns use:
 * "José", "O'Brien", "Smith-Jones", "Mary Jane St. Clair", "King's Lynn".
 * Digits and symbols such as "<" or "@" are refused.
 */
const NAME_PATTERN = /^['’]?\p{L}[\p{L}\p{M}'’.\- ]*$/u;

export function isValidName(value: string | null | undefined): boolean {
  return NAME_PATTERN.test((value ?? "").trim());
}
