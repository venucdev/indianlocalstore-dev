export interface Subcategory {
  id: string;
  name: string;
  slug: string;
  icon: string;
}

export interface Category extends Subcategory {
  children: Subcategory[];
}
