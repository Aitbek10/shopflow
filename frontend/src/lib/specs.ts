/**
 * Specification names that look the same are the same: case, runs of spaces and the Unicode form
 * ("é" as one character or as a letter with a combining accent) do not matter. The backend applies
 * the same rule to the uniqueness of names within a product.
 */
export function specNameKey(name: string): string {
  return name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru');
}
