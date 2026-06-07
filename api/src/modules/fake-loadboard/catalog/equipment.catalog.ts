export type EquipmentType = "Dry Van" | "Reefer" | "Flatbed" | "Power Only";

export interface EquipmentProfile {
  type: EquipmentType;
  ratePerMileMin: number;
  ratePerMileMax: number;
  weightLbMin: number;
  weightLbMax: number;
}

export const EQUIPMENT_PROFILES: EquipmentProfile[] = [
  {
    type: "Dry Van",
    ratePerMileMin: 2.0,
    ratePerMileMax: 4.2,
    weightLbMin: 15000,
    weightLbMax: 44000,
  },
  {
    type: "Reefer",
    ratePerMileMin: 2.3,
    ratePerMileMax: 4.8,
    weightLbMin: 15000,
    weightLbMax: 43000,
  },
  {
    type: "Flatbed",
    ratePerMileMin: 2.4,
    ratePerMileMax: 5.2,
    weightLbMin: 10000,
    weightLbMax: 48000,
  },
  {
    type: "Power Only",
    ratePerMileMin: 1.8,
    ratePerMileMax: 3.2,
    weightLbMin: 0,
    weightLbMax: 0,
  },
];

export const EQUIPMENT_BY_TYPE: Record<EquipmentType, EquipmentProfile> =
  Object.fromEntries(EQUIPMENT_PROFILES.map((p) => [p.type, p])) as Record<
    EquipmentType,
    EquipmentProfile
  >;
