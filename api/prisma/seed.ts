import {
  PrismaClient,
  UserRole,
  UserStatus,
  CompanyStatus,
} from "@prisma/client";
import * as bcrypt from "bcrypt";

function parseCityState(label: string): { city: string | null; stateCode: string | null } {
  const parts = label.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return { city: null, stateCode: null };
  const city = parts[0] ?? null;
  const stateCode = parts[1]?.slice(0, 2).toUpperCase() ?? null;
  return { city, stateCode };
}

function listingIdFor(i: number): string {
  // Human-friendly listing id shown in Command Center and Action Priority Board.
  return `LD-2026-${String(100_000 + i).slice(-6)}`;
}

type BrokerRow = {
  name: string;
  mcNumber?: string;
  email: string;
  phone: string;
  rating: number;
  avgResponseMinutes: number;
};

const DEMO_BROKERS: BrokerRow[] = [
  { name: "TQL Logistics", mcNumber: "MC-123456", email: "dispatch@tql.demo", phone: "+1-513-555-2600", rating: 4.7, avgResponseMinutes: 3 },
  { name: "Echo Global Logistics", mcNumber: "MC-234567", email: "ops@echo.demo", phone: "+1-312-555-0120", rating: 4.5, avgResponseMinutes: 4 },
  { name: "Coyote Logistics", mcNumber: "MC-345678", email: "loads@coyote.demo", phone: "+1-888-555-0131", rating: 4.6, avgResponseMinutes: 5 },
  { name: "XPO Brokerage", mcNumber: "MC-456789", email: "freight@xpo.demo", phone: "+1-800-555-0145", rating: 4.3, avgResponseMinutes: 8 },
  { name: "Convoy Inc", mcNumber: "MC-567890", email: "support@convoy.demo", phone: "+1-206-555-0170", rating: 4.4, avgResponseMinutes: 6 },
  { name: "Uber Freight", mcNumber: "MC-678901", email: "carriers@uberfreight.demo", phone: "+1-415-555-0182", rating: 4.2, avgResponseMinutes: 10 },
  { name: "Arrive Logistics", mcNumber: "MC-789012", email: "dispatch@arrive.demo", phone: "+1-512-555-0195", rating: 4.5, avgResponseMinutes: 7 },
  { name: "GlobalTranz", mcNumber: "MC-890123", email: "ops@globaltranz.demo", phone: "+1-866-555-0209", rating: 4.0, avgResponseMinutes: 18 },
  { name: "Transplace", mcNumber: "MC-901234", email: "freight@transplace.demo", phone: "+1-817-555-0223", rating: 3.9, avgResponseMinutes: 22 },
  { name: "CH Robinson", mcNumber: "MC-012345", email: "loads@chrw.demo", phone: "+1-952-555-0240", rating: 4.8, avgResponseMinutes: 2 },
  { name: "Landstar System", mcNumber: "MC-112233", email: "agents@landstar.demo", phone: "+1-904-555-0258", rating: 4.1, avgResponseMinutes: 25 },
  { name: "Freight Quote", mcNumber: "MC-223344", email: "quotes@freightquote.demo", phone: "+1-800-555-0271", rating: 3.8, avgResponseMinutes: 35 },
];

const prisma = new PrismaClient();

type FleetRow = {
  i: number;
  email: string;
  externalRef: string;
  tripRef: string;
  loadRef: string;
  origin: string;
  destination: string;
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
};

const DEMO_DRIVER_NAMES: string[] = [
  "James Rodriguez",
  "Michael Thompson",
  "Daniel Carter",
  "Anthony Williams",
  "Christopher Nguyen",
  "Robert Martinez",
  "David Johnson",
  "Brian O'Connor",
];

const DEMO_FLEET: FleetRow[] = [
  {
    i: 1,
    email: "driver001@demo.local",
    externalRef: "driver_001",
    tripRef: "trip_demo_001",
    loadRef: "load_demo_001",
    origin: "Memphis, TN",
    destination: "Nashville, TN",
    originLat: 35.1495,
    originLng: -90.049,
    destLat: 36.1627,
    destLng: -86.7816,
  },
  {
    i: 2,
    email: "driver002@demo.local",
    externalRef: "driver_002",
    tripRef: "trip_demo_002",
    loadRef: "load_demo_002",
    origin: "Little Rock, AR",
    destination: "Memphis, TN",
    originLat: 34.7465,
    originLng: -92.2896,
    destLat: 35.1495,
    destLng: -90.049,
  },
  {
    i: 3,
    email: "driver003@demo.local",
    externalRef: "driver_003",
    tripRef: "trip_demo_003",
    loadRef: "load_demo_003",
    origin: "Louisville, KY",
    destination: "Indianapolis, IN",
    originLat: 38.2527,
    originLng: -85.7585,
    destLat: 39.7684,
    destLng: -86.1581,
  },
  {
    i: 4,
    email: "driver004@demo.local",
    externalRef: "driver_004",
    tripRef: "trip_demo_004",
    loadRef: "load_demo_004",
    origin: "St. Louis, MO",
    destination: "St. Louis, MO",
    originLat: 38.627,
    originLng: -90.1994,
    destLat: 38.627,
    destLng: -90.1994,
  },
  {
    i: 5,
    email: "driver005@demo.local",
    externalRef: "driver_005",
    tripRef: "trip_demo_005",
    loadRef: "load_demo_005",
    origin: "Atlanta, GA",
    destination: "Atlanta, GA",
    originLat: 33.749,
    originLng: -84.388,
    destLat: 33.749,
    destLng: -84.388,
  },
  {
    i: 6,
    email: "driver006@demo.local",
    externalRef: "driver_006",
    tripRef: "trip_demo_006",
    loadRef: "load_demo_006",
    origin: "Baltimore, MD",
    destination: "Baltimore, MD",
    originLat: 39.2904,
    originLng: -76.6122,
    destLat: 39.2904,
    destLng: -76.6122,
  },
  {
    i: 7,
    email: "driver007@demo.local",
    externalRef: "driver_007",
    tripRef: "trip_demo_007",
    loadRef: "load_demo_007",
    origin: "Dallas, TX",
    destination: "Knoxville, TN",
    originLat: 32.7767,
    originLng: -96.797,
    destLat: 35.9606,
    destLng: -83.9207,
  },
  {
    i: 8,
    email: "driver008@demo.local",
    externalRef: "driver_008",
    tripRef: "trip_demo_008",
    loadRef: "load_demo_008",
    origin: "Columbus, OH",
    destination: "Indianapolis, IN",
    originLat: 39.9612,
    originLng: -82.9988,
    destLat: 39.7684,
    destLng: -86.1581,
  },
];

async function main() {
  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "admin@demo.local";
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe123!";
  const d1Email =
    process.env.SEED_DISPATCHER_1_EMAIL ?? "dispatcher1@demo.local";
  const d1Password =
    process.env.SEED_DISPATCHER_1_PASSWORD ?? "ChangeMe123!";

  const hash = (p: string) => bcrypt.hash(p, 12);

  // Company
  const company = await prisma.company.upsert({
    where: { slug: "demo" },
    update: {},
    create: {
      name: "Demo Company",
      slug: "demo",
      status: CompanyStatus.ACTIVE,
    },
  });

  // Users
  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      fullName: "Demo Admin",
      passwordHash: await hash(adminPassword),
      role: UserRole.COMPANY_ADMIN,
      status: UserStatus.ACTIVE,
      companyId: company.id,
    },
  });

  await prisma.user.upsert({
    where: { email: d1Email },
    update: {},
    create: {
      email: d1Email,
      fullName: "Dispatcher One",
      passwordHash: await hash(d1Password),
      role: UserRole.DISPATCHER,
      status: UserStatus.ACTIVE,
      companyId: company.id,
    },
  });

  // Fleet: 8 drivers + trucks + loads + trips
  for (const row of DEMO_FLEET) {
    const name =
      DEMO_DRIVER_NAMES[row.i - 1] ??
      `Demo Driver ${String(row.i).padStart(3, "0")}`;

    // Driver
    const driver = await prisma.driver.upsert({
      where: { email: row.email },
      update: { externalRef: row.externalRef, fullName: name },
      create: {
        companyId: company.id,
        fullName: name,
        email: row.email,
        externalRef: row.externalRef,
        phone: `+1000000${String(row.i).padStart(3, "0")}`,
        status: "ACTIVE",
      },
    });

    // Truck
    const truck = await prisma.truck.upsert({
      where: {
        id: (
          await prisma.truck.findFirst({
            where: { companyId: company.id, unitNumber: `UNIT-${String(row.i).padStart(3, "0")}` },
          })
        )?.id ?? "00000000-0000-0000-0000-000000000000",
      },
      update: {},
      create: {
        companyId: company.id,
        unitNumber: `UNIT-${String(row.i).padStart(3, "0")}`,
        equipmentType: "Dry Van",
        status: "ACTIVE",
      },
    });

    // Load
    const existingLoad = await prisma.load.findFirst({
      where: { companyId: company.id, externalRef: row.loadRef },
    });
    const load = existingLoad
      ? await prisma.load.update({
          where: { id: existingLoad.id },
          data: {
            originLat: row.originLat,
            originLng: row.originLng,
            destinationLat: row.destLat,
            destinationLng: row.destLng,
            sourceListingId: existingLoad.sourceListingId ?? listingIdFor(row.i),
            sourceSystem: existingLoad.sourceSystem ?? "seed",
          },
        })
      : await prisma.load.create({
          data: {
            companyId: company.id,
            externalRef: row.loadRef,
            dedupKey: `demo|${row.loadRef}`,
            status: "IN_TRANSIT",
            origin: row.origin,
            destination: row.destination,
            originLat: row.originLat,
            originLng: row.originLng,
            destinationLat: row.destLat,
            destinationLng: row.destLng,
            sourceListingId: listingIdFor(row.i),
            sourceSystem: "seed",
          },
        });

    // Trip
    const existingTrip = await prisma.trip.findFirst({
      where: { companyId: company.id, externalRef: row.tripRef },
    });
    const trip =
      existingTrip ??
      (await prisma.trip.create({
        data: {
          companyId: company.id,
          externalRef: row.tripRef,
          driverId: driver.id,
          truckId: truck.id,
          loadId: load.id,
          status: "ACTIVE",
        },
      }));

    // Seed a current driver location so Command Center shows location + ETA immediately.
    const { city, stateCode } = parseCityState(row.origin);
    const occurredAt = new Date();

    await prisma.driverLocation.deleteMany({
      where: { companyId: company.id, driverId: driver.id, sourceSystem: "seed" },
    });
    await prisma.driverLocation.updateMany({
      where: { companyId: company.id, driverId: driver.id, isCurrent: true },
      data: { isCurrent: false },
    });
    await prisma.driverLocation.create({
      data: {
        companyId: company.id,
        driverId: driver.id,
        tripId: trip.id,
        sourceSystem: "seed",
        sourceEventId: `seed_loc_${row.externalRef}`,
        lat: row.originLat,
        lng: row.originLng,
        city,
        stateCode,
        speedMph: 0,
        headingDeg: null,
        remainingMiles: null,
        etaMinutes: 45 + row.i * 12,
        isCurrent: true,
        occurredAt,
      },
    });
  }

  // Brokers (global demo; companyId null)
  for (const b of DEMO_BROKERS) {
    await prisma.broker.upsert({
      where: { id: (await prisma.broker.findFirst({ where: { email: b.email } }))?.id ?? "00000000-0000-0000-0000-000000000000" },
      update: { name: b.name, rating: b.rating, avgResponseMinutes: b.avgResponseMinutes },
      create: {
        name: b.name,
        mcNumber: b.mcNumber ?? null,
        email: b.email,
        phone: b.phone,
        rating: b.rating,
        avgResponseMinutes: b.avgResponseMinutes,
        companyId: null,
      },
    });
  }

  console.log("Seed complete — demo company with 8 drivers, trucks, loads, trips, and 12 brokers.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
