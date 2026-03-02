import type { ObjectValues } from "#types/type-helpers";

export const DexAttr = Object.freeze({
  NON_SHINY: 1n,
  SHINY: 2n,
  MALE: 4n,
  FEMALE: 8n,
  DEFAULT_VARIANT: 16n,
  VARIANT_2: 32n,
  VARIANT_3: 64n,
  VARIANT_4: 128n,
  VARIANT_5: 256n,
  VARIANT_6: 512n,
  VARIANT_7: 1024n,
  VARIANT_8: 2048n,
  DEFAULT_FORM: 4096n,
});
export type DexAttr = ObjectValues<typeof DexAttr>;
