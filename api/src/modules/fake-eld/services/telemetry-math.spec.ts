import { haversineMiles, interpolateLatLng } from "./telemetry-math";

describe("telemetry-math", () => {
  it("haversineMiles is ~0 for identical points", () => {
    expect(haversineMiles(35.1495, -90.049, 35.1495, -90.049)).toBeLessThan(
      0.001,
    );
  });

  it("interpolateLatLng moves toward target without overshoot", () => {
    const a = interpolateLatLng(0, 0, 10, 10, 0.5);
    expect(a.lat).toBeCloseTo(5, 5);
    expect(a.lng).toBeCloseTo(5, 5);
    const b = interpolateLatLng(0, 0, 10, 10, 2);
    expect(b.lat).toBe(10);
    expect(b.lng).toBe(10);
  });
});
