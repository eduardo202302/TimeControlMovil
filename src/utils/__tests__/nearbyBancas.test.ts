/// <reference types="jest" />
import { getNearbyBancas, haversineMeters, NEARBY_BANCAS_LIMIT } from "../taskerRules";
import type {
  TaskerClientAddress,
  TaskerCompanyConfig,
  TaskerUserClient,
} from "../../../types/typesTasker/TaskerTypes";

function config(over: Partial<TaskerCompanyConfig> = {}): TaskerCompanyConfig {
  return {
    connected: true,
    appliesFault: true,
    failureReportMenuLabel: null,
    failureReportLabel: null,
    clientLabel: null,
    ...over,
  };
}

function address(
  id: number,
  point: { latitude: number | string | null; longitude: number | string | null },
  isDefault = false,
): TaskerClientAddress {
  return {
    id,
    title: `Dirección ${id}`,
    province: "D.N.",
    city: "Santo Domingo",
    sector: "",
    zone: "",
    street: "Calle",
    streetNumber: "1",
    building: "",
    apartmentNumber: "",
    latitude: point.latitude,
    longitude: point.longitude,
    referenceToArrive: "",
    whoReceives: "",
    restrictions: "",
    ...(isDefault ? { isDefault: true } : {}),
  };
}

function client(
  id: number,
  addresses: TaskerClientAddress[],
  code: string | null = null,
): TaskerUserClient {
  return { id, name: `Banca ${id}`, code, defaultAddress: addresses[0] ?? null, addresses };
}

// Puntos reales de Santo Domingo.
const PIANTINI = { latitude: 18.4706, longitude: -69.9389 };
const EL_MILLON = { latitude: 18.4571, longitude: -69.9524 };
const NACO = { latitude: 18.4783, longitude: -69.9302 };
const LOS_MINA = { latitude: 18.5005, longitude: -69.8597 };
/** ~300 m al norte de PIANTINI. */
const A_300_M = { latitude: 18.4733, longitude: -69.9389 };
const NO_COORDS = { latitude: null, longitude: null };

describe("getNearbyBancas", () => {
  it("devuelve como máximo 3 (NEARBY_BANCAS_LIMIT), de la más cercana a la más lejana", () => {
    const clients = [
      client(1, [address(1, LOS_MINA)]),
      client(2, [address(2, EL_MILLON)]),
      client(3, [address(3, PIANTINI)]),
      client(4, [address(4, NACO)]),
    ];
    const result = getNearbyBancas(clients, PIANTINI, config());
    expect(NEARBY_BANCAS_LIMIT).toBe(3);
    expect(result.map((b) => b.clientId)).toEqual([3, 4, 2]);
    expect(result[0].distanceMeters).toBe(0);
    expect(result[0].distanceLabel).toBe("a 0 m");
    for (let i = 1; i < result.length; i++) {
      expect(result[i].distanceMeters).toBeGreaterThanOrEqual(result[i - 1].distanceMeters);
    }
  });

  it("una banca por cliente, con la distancia de su dirección más cercana", () => {
    const clients = [
      client(1, [address(1, LOS_MINA, true), address(2, NACO)]),
      client(2, [address(3, EL_MILLON)]),
    ];
    const result = getNearbyBancas(clients, PIANTINI, config());
    expect(result.map((b) => b.clientId)).toEqual([1, 2]);
    expect(result[0].distanceMeters).toBeCloseTo(haversineMeters(PIANTINI, NACO), 6);
  });

  it("distancia con formatDistanceAway (m bajo 1 km, km con un decimal desde 1 km)", () => {
    const [near] = getNearbyBancas([client(1, [address(1, A_300_M)])], PIANTINI, config());
    expect(near.distanceLabel).toBe("a 300 m");
    const [far] = getNearbyBancas([client(1, [address(1, LOS_MINA)])], PIANTINI, config());
    expect(far.distanceLabel).toMatch(/^a \d+\.\d km$/);
  });

  it("código de banca solo si showClientCode no es false", () => {
    const clients = [client(1, [address(1, PIANTINI)], "B-017")];
    expect(getNearbyBancas(clients, PIANTINI, config())[0].label).toBe("Banca 1 - B-017");
    expect(getNearbyBancas(clients, PIANTINI, config({ showClientCode: true }))[0].label).toBe(
      "Banca 1 - B-017",
    );
    expect(getNearbyBancas(clients, PIANTINI, config({ showClientCode: false }))[0].label).toBe(
      "Banca 1",
    );
    expect(getNearbyBancas([client(2, [address(2, PIANTINI)])], PIANTINI, config())[0].label).toBe(
      "Banca 2",
    );
  });

  it("omite clientes sin direcciones con coordenadas", () => {
    const clients = [
      client(1, [address(1, NO_COORDS)]),
      client(2, []),
      client(3, [address(3, EL_MILLON)]),
    ];
    expect(getNearbyBancas(clients, PIANTINI, config()).map((b) => b.clientId)).toEqual([3]);
  });

  it("empate de distancia entre clientes → orden de la lista", () => {
    const clients = [client(7, [address(1, NACO)]), client(5, [address(2, NACO)])];
    expect(getNearbyBancas(clients, PIANTINI, config()).map((b) => b.clientId)).toEqual([7, 5]);
  });

  describe("lista vacía (la card no se muestra)", () => {
    const clients = [client(1, [address(1, PIANTINI)])];

    it("sin coordenadas del ponche", () => {
      expect(getNearbyBancas(clients, null, config())).toEqual([]);
      expect(getNearbyBancas(clients, undefined, config())).toEqual([]);
    });

    it("Tasker no conectado o sin config", () => {
      expect(getNearbyBancas(clients, PIANTINI, config({ connected: false }))).toEqual([]);
      expect(getNearbyBancas(clients, PIANTINI, null)).toEqual([]);
    });

    it("sin clientes", () => {
      expect(getNearbyBancas([], PIANTINI, config())).toEqual([]);
    });

    it("ningún cliente con coordenadas", () => {
      expect(getNearbyBancas([client(1, [address(1, NO_COORDS)])], PIANTINI, config())).toEqual(
        [],
      );
    });

    it("límite 0", () => {
      expect(getNearbyBancas(clients, PIANTINI, config(), 0)).toEqual([]);
    });
  });
});
