export type ItemStatus = "owned" | "pickup" | "shipping" | "cart" | "wishlist";

export type ComponentCategory =
  | "resistor"
  | "mlcc"
  | "electrolytic"
  | "diode"
  | "tvs"
  | "fuse"
  | "led"
  | "connector"
  | "inductor"
  | "ic"
  | "other";

export type GearCategory = "station" | "consumable" | "handtool" | "accessory";

export type GearModelType =
  | "hotplate"
  | "iron"
  | "paste"
  | "flux"
  | "solder"
  | "tweezers"
  | "multimeter"
  | "hotair"
  | "logic"
  | "brasswool"
  | "wick"
  | "mat";

export type SafetyLevel = "safe" | "caution" | "danger";

export interface ComponentItem {
  id: string;
  name: string;
  category: ComponentCategory;
  value: string;
  package: string;
  voltageRating?: string;
  currentRating?: string;
  dielectricOrSpec?: string;
  quantity: number;
  unit: string;
  binLocation?: string;
  status: ItemStatus;
  priceTotal: number;
  shop?: string;
  orderId?: string;
  purchaseDate?: string;
  safetyLevel?: SafetyLevel;
  safetyNote?: string;
  notes?: string;
}

export interface GearSpec {
  label: string;
  value: string;
}

export interface GearItem {
  id: string;
  name: string;
  category: GearCategory;
  model: string;
  model3d: GearModelType;
  keySpecs: GearSpec[];
  status: ItemStatus;
  priceTotal: number;
  shop?: string;
  remainingPct?: number;
  note?: string;
}

export type ThemeMode = "auto" | "dark" | "light";

export interface SolderBoxStore {
  version: number;
  updatedAt: string;
  theme: ThemeMode;
  components: ComponentItem[];
  gear: GearItem[];
}
