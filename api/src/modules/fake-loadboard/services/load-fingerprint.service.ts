import { Injectable } from "@nestjs/common";

export interface FingerprintInput {
  origin: string;
  destination: string;
  pickupWindowStart: Date;
  equipmentType: string;
  weightLb: number;
  brokerKey: string;
}

@Injectable()
export class LoadFingerprintService {
  private normalize(s: string): string {
    return s
      .toLowerCase()
      .trim()
      .replace(/\s+/g, "_")
      .replace(/[^a-z0-9_]/g, "");
  }

  private pickupHourBucket(d: Date): string {
    const iso = d.toISOString();
    return iso.substring(0, 13); // "YYYY-MM-DDTHH"
  }

  private weightBand(lb: number): string {
    if (lb <= 0) return "0";
    const band = Math.floor(lb / 10_000) * 10_000;
    return `${band}-${band + 10_000}`;
  }

  compute(input: FingerprintInput): string {
    return [
      this.normalize(input.origin),
      this.normalize(input.destination),
      this.pickupHourBucket(input.pickupWindowStart),
      this.normalize(input.equipmentType),
      this.weightBand(input.weightLb),
      this.normalize(input.brokerKey),
    ].join("|");
  }
}
