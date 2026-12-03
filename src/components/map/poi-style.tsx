import {
  ArrowUpDown,
  Baby,
  BatteryCharging,
  Coffee,
  DoorOpen,
  Droplets,
  Footprints,
  Gem,
  Info,
  Pill,
  ShoppingBag,
  Sofa,
  Toilet,
  TrainFront,
  Utensils,
  ChevronsUp,
  HandHeart,
  type LucideProps,
} from "lucide-react";
import type { PoiCategory } from "@/lib/types";

export const POI_COLOR: Record<PoiCategory, string> = {
  toilets: "#4f6bd8",
  restaurant: "#e8812a",
  cafe: "#a86d34",
  shop: "#d2558f",
  duty_free: "#9a5bd6",
  pharmacy: "#df4a46",
  information: "#2f7ff0",
  lounge: "#7f6a4e",
  water: "#1e9fc4",
  prayer: "#6f7a86",
  family: "#e06aa0",
  charging: "#2a9d62",
  entrance: "#3a3a3f",
  elevator: "#5f6672",
  escalator: "#5f6672",
  stairs: "#5f6672",
  transport: "#1d6fb8",
};

export const POI_LABEL: Record<PoiCategory, string> = {
  toilets: "Toilets",
  restaurant: "Restaurant",
  cafe: "Café",
  shop: "Shop",
  duty_free: "Duty free",
  pharmacy: "Pharmacy",
  information: "Information",
  lounge: "Lounge",
  water: "Water refill",
  prayer: "Prayer room",
  family: "Family room",
  charging: "Charging",
  entrance: "Entrance",
  elevator: "Elevator",
  escalator: "Escalator",
  stairs: "Stairs",
  transport: "Transport",
};

const ICON: Record<PoiCategory, React.ComponentType<LucideProps>> = {
  toilets: Toilet,
  restaurant: Utensils,
  cafe: Coffee,
  shop: ShoppingBag,
  duty_free: Gem,
  pharmacy: Pill,
  information: Info,
  lounge: Sofa,
  water: Droplets,
  prayer: HandHeart,
  family: Baby,
  charging: BatteryCharging,
  entrance: DoorOpen,
  elevator: ArrowUpDown,
  escalator: ChevronsUp,
  stairs: Footprints,
  transport: TrainFront,
};

export function PoiIcon({ category, size = 14, ...p }: { category: PoiCategory; size?: number } & LucideProps) {
  const I = ICON[category] ?? Info;
  return <I size={size} strokeWidth={2.4} {...p} />;
}
