/**
 * Demo driver scenarios for Phase 2A (PDF §6.2 shape).
 * `avgSpeedMph` on stationary legs is ignored (speed is 0 at runtime).
 */
export interface DemoDriverScenario {
  scenarioKey: string;
  companySlug: string;
  driverSeedEmail: string;
  tripSeedRef: string;
  startDutyStatus: "DRIVING" | "ON_DUTY" | "OFF_DUTY" | "SLEEPER" | "BREAK";
  startDriveMinutesRemaining: number;
  startShiftMinutesRemaining: number;
  startBreakMinutesRemaining: number;
  legs: Array<{
    phase:
      | "TO_PICKUP"
      | "AT_PICKUP"
      | "TO_DELIVERY"
      | "AT_DELIVERY"
      | "BREAK"
      | "OFF_DUTY"
      | "SLEEPER";
    startLabel: string;
    endLabel: string;
    startLat: number;
    startLng: number;
    endLat: number;
    endLng: number;
    plannedMiles: number;
    avgSpeedMph: number;
    fixedDurationMinutes?: number;
  }>;
}

export const DEMO_DRIVER_SCENARIOS: DemoDriverScenario[] = [
  {
    scenarioKey: "demo_drv_break_needed",
    companySlug: "demo",
    driverSeedEmail: "driver001@demo.local",
    tripSeedRef: "trip_demo_001",
    startDutyStatus: "DRIVING",
    startDriveMinutesRemaining: 660,
    startShiftMinutesRemaining: 840,
    startBreakMinutesRemaining: 25,
    legs: [
      {
        phase: "TO_DELIVERY",
        startLabel: "Memphis, TN",
        endLabel: "Nashville, TN",
        startLat: 35.1495,
        startLng: -90.049,
        endLat: 36.1627,
        endLng: -86.7816,
        plannedMiles: 210,
        avgSpeedMph: 58,
      },
    ],
  },
  {
    scenarioKey: "demo_drv_driving_limit",
    companySlug: "demo",
    driverSeedEmail: "driver002@demo.local",
    tripSeedRef: "trip_demo_002",
    startDutyStatus: "DRIVING",
    startDriveMinutesRemaining: 45,
    startShiftMinutesRemaining: 500,
    startBreakMinutesRemaining: 300,
    legs: [
      {
        phase: "TO_PICKUP",
        startLabel: "Little Rock, AR",
        endLabel: "Memphis, TN",
        startLat: 34.7465,
        startLng: -92.2896,
        endLat: 35.1495,
        endLng: -90.049,
        plannedMiles: 135,
        avgSpeedMph: 55,
      },
      {
        phase: "AT_PICKUP",
        startLabel: "Memphis, TN",
        endLabel: "Memphis, TN",
        startLat: 35.1495,
        startLng: -90.049,
        endLat: 35.1495,
        endLng: -90.049,
        plannedMiles: 0,
        avgSpeedMph: 0,
        fixedDurationMinutes: 45,
      },
    ],
  },
  {
    scenarioKey: "demo_drv_on_duty_pickup",
    companySlug: "demo",
    driverSeedEmail: "driver003@demo.local",
    tripSeedRef: "trip_demo_003",
    startDutyStatus: "ON_DUTY",
    startDriveMinutesRemaining: 500,
    startShiftMinutesRemaining: 400,
    startBreakMinutesRemaining: 400,
    legs: [
      {
        phase: "AT_PICKUP",
        startLabel: "Louisville, KY",
        endLabel: "Louisville, KY",
        startLat: 38.2527,
        startLng: -85.7585,
        endLat: 38.2527,
        endLng: -85.7585,
        plannedMiles: 0,
        avgSpeedMph: 0,
        fixedDurationMinutes: 60,
      },
      {
        phase: "TO_DELIVERY",
        startLabel: "Louisville, KY",
        endLabel: "Indianapolis, IN",
        startLat: 38.2527,
        startLng: -85.7585,
        endLat: 39.7684,
        endLng: -86.1581,
        plannedMiles: 115,
        avgSpeedMph: 57,
      },
    ],
  },
  {
    scenarioKey: "demo_drv_off_duty",
    companySlug: "demo",
    driverSeedEmail: "driver004@demo.local",
    tripSeedRef: "trip_demo_004",
    startDutyStatus: "OFF_DUTY",
    startDriveMinutesRemaining: 500,
    startShiftMinutesRemaining: 500,
    startBreakMinutesRemaining: 400,
    legs: [
      {
        phase: "OFF_DUTY",
        startLabel: "St. Louis, MO",
        endLabel: "St. Louis, MO",
        startLat: 38.627,
        startLng: -90.1994,
        endLat: 38.627,
        endLng: -90.1994,
        plannedMiles: 0,
        avgSpeedMph: 0,
        fixedDurationMinutes: 720,
      },
    ],
  },
  {
    scenarioKey: "demo_drv_sleeper",
    companySlug: "demo",
    driverSeedEmail: "driver005@demo.local",
    tripSeedRef: "trip_demo_005",
    startDutyStatus: "SLEEPER",
    startDriveMinutesRemaining: 500,
    startShiftMinutesRemaining: 500,
    startBreakMinutesRemaining: 400,
    legs: [
      {
        phase: "SLEEPER",
        startLabel: "Atlanta, GA",
        endLabel: "Atlanta, GA",
        startLat: 33.749,
        startLng: -84.388,
        endLat: 33.749,
        endLng: -84.388,
        plannedMiles: 0,
        avgSpeedMph: 0,
        fixedDurationMinutes: 480,
      },
    ],
  },
  {
    scenarioKey: "demo_drv_break_phase",
    companySlug: "demo",
    driverSeedEmail: "driver006@demo.local",
    tripSeedRef: "trip_demo_006",
    startDutyStatus: "BREAK",
    startDriveMinutesRemaining: 300,
    startShiftMinutesRemaining: 500,
    startBreakMinutesRemaining: 200,
    legs: [
      {
        phase: "BREAK",
        startLabel: "Baltimore, MD",
        endLabel: "Baltimore, MD",
        startLat: 39.2904,
        startLng: -76.6122,
        endLat: 39.2904,
        endLng: -76.6122,
        plannedMiles: 0,
        avgSpeedMph: 0,
        fixedDurationMinutes: 30,
      },
    ],
  },
  {
    scenarioKey: "demo_drv_shift_limit",
    companySlug: "demo",
    driverSeedEmail: "driver007@demo.local",
    tripSeedRef: "trip_demo_007",
    startDutyStatus: "DRIVING",
    startDriveMinutesRemaining: 300,
    startShiftMinutesRemaining: 50,
    startBreakMinutesRemaining: 350,
    legs: [
      {
        phase: "TO_DELIVERY",
        startLabel: "Dallas, TX",
        endLabel: "Knoxville, TN",
        startLat: 32.7767,
        startLng: -96.797,
        endLat: 35.9606,
        endLng: -83.9207,
        plannedMiles: 900,
        avgSpeedMph: 62,
      },
    ],
  },
  {
    scenarioKey: "demo_drv_second_driving",
    companySlug: "demo",
    driverSeedEmail: "driver008@demo.local",
    tripSeedRef: "trip_demo_008",
    startDutyStatus: "DRIVING",
    startDriveMinutesRemaining: 520,
    startShiftMinutesRemaining: 700,
    startBreakMinutesRemaining: 420,
    legs: [
      {
        phase: "TO_PICKUP",
        startLabel: "Columbus, OH",
        endLabel: "Indianapolis, IN",
        startLat: 39.9612,
        startLng: -82.9988,
        endLat: 39.7684,
        endLng: -86.1581,
        plannedMiles: 175,
        avgSpeedMph: 60,
      },
    ],
  },
];

export const DEMO_SCENARIOS_BY_KEY: Record<string, DemoDriverScenario> =
  DEMO_DRIVER_SCENARIOS.reduce(
    (acc, s) => {
      acc[s.scenarioKey] = s;
      return acc;
    },
    {} as Record<string, DemoDriverScenario>,
  );
