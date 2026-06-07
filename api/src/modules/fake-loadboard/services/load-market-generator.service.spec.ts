import { LoadFingerprintService } from "./load-fingerprint.service";
import { LANE_TEMPLATES } from "../catalog/lane-templates.catalog";
import { BROKER_CATALOG } from "../catalog/brokers.catalog";
import { haversineMiles } from "../../fake-eld/services/telemetry-math";

describe("LoadMarketGeneratorService — unit logic", () => {
  describe("LANE_TEMPLATES catalog", () => {
    it("has at least 30 templates", () => {
      expect(LANE_TEMPLATES.length).toBeGreaterThanOrEqual(30);
    });

    it("has at least 8 short routes (<300 miles)", () => {
      const short = LANE_TEMPLATES.filter((t) => t.typicalMiles < 300);
      expect(short.length).toBeGreaterThanOrEqual(8);
    });

    it("has at least 8 medium routes (300-700 miles)", () => {
      const mid = LANE_TEMPLATES.filter(
        (t) => t.typicalMiles >= 300 && t.typicalMiles <= 700,
      );
      expect(mid.length).toBeGreaterThanOrEqual(8);
    });

    it("has at least 6 long routes (>700 miles)", () => {
      const long = LANE_TEMPLATES.filter((t) => t.typicalMiles > 700);
      expect(long.length).toBeGreaterThanOrEqual(6);
    });

    it("all templates have valid coordinates", () => {
      for (const t of LANE_TEMPLATES) {
        expect(t.originLat).toBeGreaterThan(-90);
        expect(t.originLat).toBeLessThan(90);
        expect(t.originLng).toBeGreaterThan(-180);
        expect(t.originLng).toBeLessThan(180);
      }
    });
  });

  describe("BROKER_CATALOG", () => {
    it("has at least 12 brokers", () => {
      expect(BROKER_CATALOG.length).toBeGreaterThanOrEqual(12);
    });

    it("all brokers have name, email, phone", () => {
      for (const b of BROKER_CATALOG) {
        expect(b.name).toBeTruthy();
        expect(b.email).toBeTruthy();
        expect(b.phone).toBeTruthy();
      }
    });

    it("has varied response times (brzi, srednji, spori)", () => {
      const fast = BROKER_CATALOG.filter((b) => b.avgResponseMinutes < 5);
      const mid = BROKER_CATALOG.filter(
        (b) => b.avgResponseMinutes >= 5 && b.avgResponseMinutes <= 20,
      );
      const slow = BROKER_CATALOG.filter((b) => b.avgResponseMinutes > 20);
      expect(fast.length).toBeGreaterThan(0);
      expect(mid.length).toBeGreaterThan(0);
      expect(slow.length).toBeGreaterThan(0);
    });
  });

  describe("relevance logic", () => {
    it("a meaningful fraction of lanes fall within 150mi of at least one driver zone", () => {
      // Simulate 8 driver zones matching demo fleet cities
      const driverZones = [
        { lat: 35.1495, lng: -90.049 }, // Memphis
        { lat: 34.7465, lng: -92.2896 }, // Little Rock
        { lat: 38.2527, lng: -85.7585 }, // Louisville
        { lat: 38.627, lng: -90.1994 }, // St. Louis
        { lat: 33.749, lng: -84.388 }, // Atlanta
        { lat: 39.2904, lng: -76.6122 }, // Baltimore
        { lat: 32.7767, lng: -96.797 }, // Dallas
        { lat: 39.9612, lng: -82.9988 }, // Columbus
      ];

      const relevantLanes = LANE_TEMPLATES.filter((t) =>
        driverZones.some(
          (z) => haversineMiles(t.originLat, t.originLng, z.lat, z.lng) <= 150,
        ),
      );

      const ratio = relevantLanes.length / LANE_TEMPLATES.length;
      // Keep this test resilient to catalog changes while still enforcing "enough" relevance.
      expect(relevantLanes.length).toBeGreaterThanOrEqual(10);
      expect(ratio).toBeGreaterThanOrEqual(0.3);
    });
  });

  describe("LoadFingerprintService determinism", () => {
    it("same listing → same fingerprint across two instances", () => {
      const svc1 = new LoadFingerprintService();
      const svc2 = new LoadFingerprintService();
      const input = {
        origin: "Memphis, TN",
        destination: "Nashville, TN",
        pickupWindowStart: new Date("2026-04-01T16:00:00Z"),
        equipmentType: "Dry Van",
        weightLb: 42000,
        brokerKey: "broker_tql",
      };
      expect(svc1.compute(input)).toBe(svc2.compute(input));
    });
  });
});
