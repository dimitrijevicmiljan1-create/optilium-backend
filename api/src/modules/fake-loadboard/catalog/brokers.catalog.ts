export interface BrokerCatalogEntry {
  externalId: string;
  name: string;
  mcNumber: string;
  email: string;
  phone: string;
  avgResponseMinutes: number;
}

export const BROKER_CATALOG: BrokerCatalogEntry[] = [
  {
    externalId: "broker_chrw",
    name: "CH Robinson",
    mcNumber: "MC-012345",
    email: "loads@chrw.demo",
    phone: "+1-952-555-0240",
    avgResponseMinutes: 2,
  },
  {
    externalId: "broker_tql",
    name: "TQL Logistics",
    mcNumber: "MC-123456",
    email: "dispatch@tql.demo",
    phone: "+1-513-555-2600",
    avgResponseMinutes: 3,
  },
  {
    externalId: "broker_echo",
    name: "Echo Global",
    mcNumber: "MC-234567",
    email: "ops@echo.demo",
    phone: "+1-312-555-0120",
    avgResponseMinutes: 4,
  },
  {
    externalId: "broker_coyote",
    name: "Coyote Logistics",
    mcNumber: "MC-345678",
    email: "loads@coyote.demo",
    phone: "+1-888-555-0131",
    avgResponseMinutes: 5,
  },
  {
    externalId: "broker_convoy",
    name: "Convoy Inc",
    mcNumber: "MC-567890",
    email: "support@convoy.demo",
    phone: "+1-206-555-0170",
    avgResponseMinutes: 6,
  },
  {
    externalId: "broker_arrive",
    name: "Arrive Logistics",
    mcNumber: "MC-789012",
    email: "dispatch@arrive.demo",
    phone: "+1-512-555-0195",
    avgResponseMinutes: 7,
  },
  {
    externalId: "broker_xpo",
    name: "XPO Brokerage",
    mcNumber: "MC-456789",
    email: "freight@xpo.demo",
    phone: "+1-800-555-0145",
    avgResponseMinutes: 8,
  },
  {
    externalId: "broker_uber",
    name: "Uber Freight",
    mcNumber: "MC-678901",
    email: "carriers@uberfreight.demo",
    phone: "+1-415-555-0182",
    avgResponseMinutes: 10,
  },
  {
    externalId: "broker_globaltranz",
    name: "GlobalTranz",
    mcNumber: "MC-890123",
    email: "ops@globaltranz.demo",
    phone: "+1-866-555-0209",
    avgResponseMinutes: 18,
  },
  {
    externalId: "broker_transplace",
    name: "Transplace",
    mcNumber: "MC-901234",
    email: "freight@transplace.demo",
    phone: "+1-817-555-0223",
    avgResponseMinutes: 22,
  },
  {
    externalId: "broker_landstar",
    name: "Landstar System",
    mcNumber: "MC-112233",
    email: "agents@landstar.demo",
    phone: "+1-904-555-0258",
    avgResponseMinutes: 25,
  },
  {
    externalId: "broker_fq",
    name: "Freight Quote",
    mcNumber: "MC-223344",
    email: "quotes@freightquote.demo",
    phone: "+1-800-555-0271",
    avgResponseMinutes: 35,
  },
];
