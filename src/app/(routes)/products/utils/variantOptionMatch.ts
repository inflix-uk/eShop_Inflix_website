/**
 * Match variants to selected options by whole option names.
 *
 * Variant names join option values with "-" ("brand-new-32gb-rose-gold"), and option values can
 * contain "-" or spaces themselves ("rose-gold", "jet-black", "space-grey", "brand-new").
 * A plain substring test ("...rose gold".includes("gold")) let "Gold" select a Rose Gold variant;
 * splitting on "-" read "rose-gold" as "rose" + "gold". Here an option matches a variant only when
 * it appears as whole parts of the name AND no longer option of the product that contains it
 * (e.g. "rose-gold" for "gold", "jet-black" for "black") is the one actually there.
 *
 * Same rule as the backend/admin image matching (src/utils/variantImageGroups.js there).
 */

/** "Rose Gold (#b76e79)" / "rose_gold" / "Rose-Gold" → "rose-gold". */
export function optionKey(text: unknown): string {
  if (text == null) return "";
  return String(text)
    .toLowerCase()
    .replace(/\s*\(#[0-9a-f]+\)/gi, "")
    .trim()
    .replace(/^variant\s+/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-+/g, "-");
}

type OptionLike = string | { slug?: string; value?: string; name?: string; option?: string } | null | undefined;
type AttributeLike = { name?: string; options?: OptionLike[] } | null | undefined;

/** Every option of a product (slug and value forms) as keys. */
export function productOptionKeys(variantNames: AttributeLike[] | null | undefined): string[] {
  const keys = new Set<string>();
  for (const attr of variantNames || []) {
    for (const opt of attr?.options || []) {
      const values = typeof opt === "string" ? [opt] : [opt?.slug, opt?.value, opt?.name, opt?.option];
      for (const v of values) {
        const key = optionKey(v);
        if (key) keys.add(key);
      }
    }
  }
  return [...keys];
}

/** Whether `key` appears as whole hyphen-separated parts of `nameKey` (both already keys). */
function hasParts(nameKey: string, key: string): boolean {
  return !!nameKey && !!key && `-${nameKey}-`.includes(`-${key}-`);
}

/**
 * Whether a variant has an option: whole parts only, and not when a longer known option that
 * contains it is what the variant really has ("gold" is not an option of "...-rose-gold").
 */
export function variantHasOption(variantName: unknown, option: unknown, knownKeys: string[] = []): boolean {
  const name = optionKey(variantName);
  const key = optionKey(option);
  if (!hasParts(name, key)) return false;
  return !knownKeys.some((other) => other.length > key.length && hasParts(other, key) && hasParts(name, other));
}

/**
 * First variant that has every selected option. `selected` maps attribute names to option values
 * (any case/format); attributes with no selection fail the match, as before.
 */
export function findVariantBySelection<V extends { name?: string }>(
  variants: V[] | null | undefined,
  variantNames: AttributeLike[] | null | undefined,
  getSelected: (attributeName: string) => string | undefined | null
): V | undefined {
  const known = productOptionKeys(variantNames);
  return (variants || []).find((variant) =>
    (variantNames || []).every((attr) => {
      const selected = getSelected(String(attr?.name || "").trim());
      if (!selected) return false;
      return variantHasOption(variant.name, selected, known);
    })
  );
}

/** Whether a variant has every given option; blank options mean "any" (nothing selected yet). */
export function variantHasAllOptions(variantName: unknown, options: unknown[], knownKeys: string[] = []): boolean {
  return options.every((option) => !optionKey(option) || variantHasOption(variantName, option, knownKeys));
}
