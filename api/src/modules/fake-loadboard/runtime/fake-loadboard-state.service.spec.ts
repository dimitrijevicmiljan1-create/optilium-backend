import { FakeLoadboardStateService } from "./fake-loadboard-state.service";

const mockPrisma = {
  fakeLoadboardRuntimeState: {
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    deleteMany: jest.fn(),
  },
  company: {
    findUnique: jest.fn(),
  },
};

describe("FakeLoadboardStateService", () => {
  let svc: FakeLoadboardStateService;

  beforeEach(() => {
    jest.clearAllMocks();
    svc = new FakeLoadboardStateService(mockPrisma as never);
  });

  describe("getOrCreate", () => {
    it("returns existing state if present", async () => {
      const existing = {
        id: "abc",
        runtimeKey: "fake-loadboard:demo",
        isPaused: false,
      };
      mockPrisma.fakeLoadboardRuntimeState.findUnique.mockResolvedValue(
        existing,
      );

      const result = await svc.getOrCreate("demo");
      expect(result).toBe(existing);
      expect(
        mockPrisma.fakeLoadboardRuntimeState.create,
      ).not.toHaveBeenCalled();
    });

    it("creates new state when not found", async () => {
      mockPrisma.fakeLoadboardRuntimeState.findUnique.mockResolvedValue(null);
      mockPrisma.company.findUnique.mockResolvedValue({ id: "company-uuid" });
      const created = {
        id: "new",
        runtimeKey: "fake-loadboard:demo",
        isPaused: false,
      };
      mockPrisma.fakeLoadboardRuntimeState.create.mockResolvedValue(created);

      const result = await svc.getOrCreate("demo");
      expect(result).toBe(created);
      expect(mockPrisma.fakeLoadboardRuntimeState.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          runtimeKey: "fake-loadboard:demo",
          isPaused: false,
        }),
      });
    });
  });

  describe("setPaused", () => {
    it("calls update with isPaused=true", async () => {
      const updated = { id: "abc", isPaused: true };
      mockPrisma.fakeLoadboardRuntimeState.update.mockResolvedValue(updated);

      const result = await svc.setPaused("demo", true);
      expect(result).toBe(updated);
      expect(mockPrisma.fakeLoadboardRuntimeState.update).toHaveBeenCalledWith({
        where: { runtimeKey: "fake-loadboard:demo" },
        data: { isPaused: true },
      });
    });

    it("calls update with isPaused=false", async () => {
      mockPrisma.fakeLoadboardRuntimeState.update.mockResolvedValue({
        isPaused: false,
      });
      await svc.setPaused("demo", false);
      expect(mockPrisma.fakeLoadboardRuntimeState.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { isPaused: false } }),
      );
    });
  });

  describe("recordCycleResult", () => {
    it("writes all stats fields", async () => {
      mockPrisma.fakeLoadboardRuntimeState.update.mockResolvedValue({});
      await svc.recordCycleResult("demo", {
        generated: 25,
        inserted: 20,
        updated: 3,
        dedup: 2,
      });
      expect(mockPrisma.fakeLoadboardRuntimeState.update).toHaveBeenCalledWith({
        where: { runtimeKey: "fake-loadboard:demo" },
        data: expect.objectContaining({
          lastCycleGeneratedCount: 25,
          lastCycleInsertedCount: 20,
          lastCycleUpdatedCount: 3,
          lastCycleDedupCount: 2,
          lastError: null,
        }),
      });
    });
  });
});
