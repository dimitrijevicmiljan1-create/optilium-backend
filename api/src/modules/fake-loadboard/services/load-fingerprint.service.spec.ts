import {
  LoadFingerprintService,
  type FingerprintInput,
} from "./load-fingerprint.service";

describe("LoadFingerprintService", () => {
  let svc: LoadFingerprintService;

  beforeEach(() => {
    svc = new LoadFingerprintService();
  });

  const base: FingerprintInput = {
    origin: "Memphis, TN",
    destination: "Nashville, TN",
    pickupWindowStart: new Date("2026-04-01T16:30:00Z"),
    equipmentType: "Dry Van",
    weightLb: 42000,
    brokerKey: "broker_tql",
  };

  it("produces same fingerprint for identical input", () => {
    expect(svc.compute(base)).toBe(svc.compute({ ...base }));
  });

  it("hour bucket rounds down — different minute same hour same fingerprint", () => {
    const a = svc.compute({
      ...base,
      pickupWindowStart: new Date("2026-04-01T16:05:00Z"),
    });
    const b = svc.compute({
      ...base,
      pickupWindowStart: new Date("2026-04-01T16:55:00Z"),
    });
    expect(a).toBe(b);
  });

  it("different hour → different fingerprint", () => {
    const a = svc.compute({
      ...base,
      pickupWindowStart: new Date("2026-04-01T16:00:00Z"),
    });
    const b = svc.compute({
      ...base,
      pickupWindowStart: new Date("2026-04-01T17:00:00Z"),
    });
    expect(a).not.toBe(b);
  });

  it("different broker → different fingerprint", () => {
    const a = svc.compute({ ...base, brokerKey: "broker_tql" });
    const b = svc.compute({ ...base, brokerKey: "broker_echo" });
    expect(a).not.toBe(b);
  });

  it("different origin → different fingerprint", () => {
    const a = svc.compute({ ...base, origin: "Memphis, TN" });
    const b = svc.compute({ ...base, origin: "Dallas, TX" });
    expect(a).not.toBe(b);
  });

  it("weight in same 10k band → same fingerprint", () => {
    const a = svc.compute({ ...base, weightLb: 40001 });
    const b = svc.compute({ ...base, weightLb: 49999 });
    expect(a).toBe(b);
  });

  it("weight crossing 10k band boundary → different fingerprint", () => {
    const a = svc.compute({ ...base, weightLb: 39999 });
    const b = svc.compute({ ...base, weightLb: 40001 });
    expect(a).not.toBe(b);
  });

  it("normalizes whitespace and casing in origin", () => {
    const a = svc.compute({ ...base, origin: "Memphis, TN" });
    const b = svc.compute({ ...base, origin: "  memphis,  tn  " });
    expect(a).toBe(b);
  });
});
