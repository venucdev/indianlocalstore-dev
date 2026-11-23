/** Material Symbol names a category may use. Add here before using one in the admin. */
export const CATEGORY_ICONS = [
  "local_grocery_store",
  "nutrition",
  "bakery_dining",
  "local_pharmacy",
  "devices",
  "hardware",
  "edit_note",
  "kitchen",
  "spa",
  "pets",
  "egg_alt",
  "set_meal",
  "icecream",
  "cleaning_services",
  "child_care",
  "category",
] as const;

export type CategoryIcon = (typeof CATEGORY_ICONS)[number];
