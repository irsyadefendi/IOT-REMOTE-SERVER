import { DurableObject } from "cloudflare:workers";

export type RelayMode = "latch" | "pulse";
export type ServerKey = "server1" | "server2";

export interface RelayRecord {
  id: string;
  label: string;
  groupName: string;
  mode: RelayMode;
  gpioPin: number;
  desiredState: number;
  reportedState: number;
  updatedAt: number;
  isDefault: boolean;
}

export interface PendingCommand {
  id: string;
  relayId: string;
  gpioPin: number;
  action: "pulse";
  durationMs: number;
  createdAt: number;
  expiresAt: number;
}

export interface LogEntry {
  id: number;
  ts: number;
  actor: string;
  event: string;
  detail: string;
}

export interface DeviceMeta {
  lastSeenAt: number | null;
  online: boolean;
  rssi: number | null;
  ip: string | null;
  uptimeSec: number | null;
  fwVersion: string | null;
}

export interface GpioPoolEntry {
  pin: number;
  note: string;
  usedBy: string | null;
  usedLabel: string | null;
}

export interface HubStateSnapshot {
  serverTime: number;
  relays: RelayRecord[];
  device: DeviceMeta;
  pendingCommands: PendingCommand[];
  pendingBoots: Record<ServerKey, number | null>;
  gpioPool: GpioPoolEntry[];
  maxElectronics: number;
  electronicsCount: number;
  logs: LogEntry[];
}

export interface DeviceSyncPayload {
  rssi?: number;
  ip?: string;
  uptimeSec?: number;
  fwVersion?: string;
  reported?: Record<string, number>;
}

const DEFAULT_RELAYS: ReadonlyArray<{
  id: string;
  label: string;
  groupName: string;
  mode: RelayMode;
  gpioPin: number;
}> = [
  {
    id: "server1_power",
    label: "Listrik Utama Server 1",
    groupName: "server1",
    mode: "latch",
    gpioPin: 16,
  },
  {
    id: "server1_pwr_btn",
    label: "Tombol Power Server 1",
    groupName: "server1",
    mode: "pulse",
    gpioPin: 17,
  },
  {
    id: "server2_power",
    label: "Listrik Utama Server 2",
    groupName: "server2",
    mode: "latch",
    gpioPin: 18,
  },
  {
    id: "server2_pwr_btn",
    label: "Tombol Power Server 2",
    groupName: "server2",
    mode: "pulse",
    gpioPin: 19,
  },
  {
    id: "device1",
    label: "Perangkat Elektronik 1",
    groupName: "electronic",
    mode: "latch",
    gpioPin: 21,
  },
  {
    id: "device2",
    label: "Perangkat Elektronik 2",
    groupName: "electronic",
    mode: "latch",
    gpioPin: 22,
  },
];

// Semua pin aman pada ESP32 DevKit V1 (30-pin & 38-pin):
// Menghindari strapping pins (0, 2, 5, 12, 15), UART0 (1, 3), flash (6-11),
// input-only (34, 35, 36, 39), dan GPIO 14 (PWM singkat saat boot).
const ELECTRONIC_GPIO_POOL: ReadonlyArray<{ pin: number; note: string }> = [
  { pin: 21, note: "Sangat aman (I2C SDA jika tidak dipakai)" },
  { pin: 22, note: "Sangat aman (I2C SCL jika tidak dipakai)" },
  { pin: 23, note: "Sangat aman (VSPI MOSI)" },
  { pin: 25, note: "Sangat aman (DAC1)" },
  { pin: 26, note: "Sangat aman (DAC2)" },
  { pin: 27, note: "Sangat aman (GPIO umum)" },
  { pin: 32, note: "Sangat aman (GPIO umum)" },
  { pin: 33, note: "Sangat aman (GPIO umum)" },
  { pin: 4, note: "Aman (cek board jika pakai LED/SD)" },
  { pin: 13, note: "Aman (HSPI MOSI jika tidak dipakai)" },
];

const RESERVED_SERVER_PINS = new Set<number>([16, 17, 18, 19]);
const ELECTRONIC_ALLOWED_PINS = new Set<number>(
  ELECTRONIC_GPIO_POOL.map((g) => g.pin),
);
const DEFAULT_IDS = new Set<string>(DEFAULT_RELAYS.map((r) => r.id));

const DEVICE_ONLINE_THRESHOLD_MS = 15_000;
const MAX_LOGS = 80;

interface RelayRow {
  id: string;
  label: string;
  group_name: string;
  mode: RelayMode;
  gpio_pin: number | null;
  desired_state: number;
  reported_state: number;
  updated_at: number;
}

interface CommandRow {
  id: string;
  relay_id: string;
  action: "pulse";
  duration_ms: number;
  created_at: number;
  expires_at: number;
}

interface MetaRow {
  key: string;
  value: string;
}

interface LogRow {
  id: number;
  ts: number;
  actor: string;
  event: string;
  detail: string;
}

export class RelayHub extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS relays (
          id TEXT PRIMARY KEY,
          label TEXT NOT NULL,
          group_name TEXT NOT NULL,
          mode TEXT NOT NULL,
          gpio_pin INTEGER,
          desired_state INTEGER NOT NULL DEFAULT 0,
          reported_state INTEGER NOT NULL DEFAULT 0,
          updated_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS commands (
          id TEXT PRIMARY KEY,
          relay_id TEXT NOT NULL,
          action TEXT NOT NULL,
          duration_ms INTEGER NOT NULL,
          created_at INTEGER NOT NULL,
          expires_at INTEGER NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending',
          acked_at INTEGER
        );

        CREATE TABLE IF NOT EXISTS device_meta (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS event_logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ts INTEGER NOT NULL,
          actor TEXT NOT NULL,
          event TEXT NOT NULL,
          detail TEXT NOT NULL
        );
      `);

      // Migrasi aman untuk tabel lama yang belum punya kolom gpio_pin
      const cols = this.ctx.storage.sql
        .exec<{ name: string }>("PRAGMA table_info(relays)")
        .toArray();
      if (!cols.some((c) => c.name === "gpio_pin")) {
        this.ctx.storage.sql.exec(
          "ALTER TABLE relays ADD COLUMN gpio_pin INTEGER",
        );
      }

      const now = Date.now();
      for (const relay of DEFAULT_RELAYS) {
        this.ctx.storage.sql.exec(
          `INSERT OR IGNORE INTO relays (id, label, group_name, mode, gpio_pin, desired_state, reported_state, updated_at)
           VALUES (?, ?, ?, ?, ?, 0, 0, ?)`,
          relay.id,
          relay.label,
          relay.groupName,
          relay.mode,
          relay.gpioPin,
          now,
        );
        this.ctx.storage.sql.exec(
          "UPDATE relays SET gpio_pin = ? WHERE id = ? AND gpio_pin IS NULL",
          relay.gpioPin,
          relay.id,
        );
      }
    });
  }

  private getNumberVar(value: string | undefined, fallback: number): number {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
  }

  private appendLog(actor: string, event: string, detail: string): void {
    const now = Date.now();
    this.ctx.storage.sql.exec(
      "INSERT INTO event_logs (ts, actor, event, detail) VALUES (?, ?, ?, ?)",
      now,
      actor,
      event,
      detail,
    );
    this.ctx.storage.sql.exec(
      `DELETE FROM event_logs
       WHERE id NOT IN (SELECT id FROM event_logs ORDER BY id DESC LIMIT ?)`,
      MAX_LOGS,
    );
  }

  private getRelayRow(relayId: string): RelayRow | null {
    const rows = this.ctx.storage.sql
      .exec<RelayRow>(
        "SELECT id, label, group_name, mode, gpio_pin, desired_state, reported_state, updated_at FROM relays WHERE id = ?",
        relayId,
      )
      .toArray();
    return rows.length > 0 ? rows[0] : null;
  }

  private getAllRelaysSorted(): RelayRow[] {
    const rows = this.ctx.storage.sql
      .exec<RelayRow>(
        "SELECT id, label, group_name, mode, gpio_pin, desired_state, reported_state, updated_at FROM relays",
      )
      .toArray();
    const order = new Map<string, number>(
      DEFAULT_RELAYS.map((r, i) => [r.id, i]),
    );
    rows.sort((a, b) => {
      const oa = order.get(a.id) ?? 100;
      const ob = order.get(b.id) ?? 100;
      if (oa !== ob) return oa - ob;
      return a.id.localeCompare(b.id, undefined, { numeric: true });
    });
    return rows;
  }

  private expireOldCommands(now: number): void {
    const expired = this.ctx.storage.sql
      .exec<{ id: string; relay_id: string }>(
        "SELECT id, relay_id FROM commands WHERE status = 'pending' AND expires_at <= ?",
        now,
      )
      .toArray();

    if (expired.length > 0) {
      this.ctx.storage.sql.exec(
        "UPDATE commands SET status = 'expired' WHERE status = 'pending' AND expires_at <= ?",
        now,
      );
      for (const row of expired) {
        this.appendLog(
          "system",
          "cmd_expired",
          `Perintah pulse ${row.relay_id} kadaluarsa (ESP32 tidak merespons)`,
        );
      }
    }
  }

  private setMeta(key: string, value: string): void {
    this.ctx.storage.sql.exec(
      `INSERT INTO device_meta (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      key,
      value,
    );
  }

  private deleteMeta(key: string): void {
    this.ctx.storage.sql.exec("DELETE FROM device_meta WHERE key = ?", key);
  }

  private getMetaMap(): Map<string, string> {
    const rows = this.ctx.storage.sql
      .exec<MetaRow>("SELECT key, value FROM device_meta")
      .toArray();
    return new Map(rows.map((r) => [r.key, r.value]));
  }

  private enqueuePulse(
    relayId: string,
    gpioPin: number,
    durationMs: number,
    actor: string,
  ): PendingCommand {
    const now = Date.now();
    const ttlMs = this.getNumberVar(this.env.COMMAND_TTL_MS, 30_000);
    const id = crypto.randomUUID();
    const expiresAt = now + ttlMs;

    this.ctx.storage.sql.exec(
      `INSERT INTO commands (id, relay_id, action, duration_ms, created_at, expires_at, status)
       VALUES (?, ?, 'pulse', ?, ?, ?, 'pending')`,
      id,
      relayId,
      durationMs,
      now,
      expiresAt,
    );
    this.ctx.storage.sql.exec(
      "UPDATE relays SET updated_at = ? WHERE id = ?",
      now,
      relayId,
    );
    this.appendLog(
      actor,
      "relay_pulse",
      `Trigger ${relayId} (GPIO ${gpioPin}) selama ${durationMs}ms`,
    );

    return {
      id,
      relayId,
      gpioPin,
      action: "pulse",
      durationMs,
      createdAt: now,
      expiresAt,
    };
  }

  private async rescheduleBootAlarm(): Promise<void> {
    const meta = this.getMetaMap();
    const candidates: number[] = [];
    for (const key of ["pending_boot_server1", "pending_boot_server2"]) {
      const raw = meta.get(key);
      if (raw) {
        const ts = Number(raw);
        if (Number.isFinite(ts) && ts > 0) {
          candidates.push(ts);
        }
      }
    }
    if (candidates.length === 0) {
      await this.ctx.storage.deleteAlarm();
      return;
    }
    await this.ctx.storage.setAlarm(Math.min(...candidates));
  }

  async alarm(): Promise<void> {
    const now = Date.now();
    const pulseDefaultMs = this.getNumberVar(this.env.PULSE_DEFAULT_MS, 500);
    const meta = this.getMetaMap();

    const mapping: ReadonlyArray<{
      key: string;
      relayId: string;
      gpioPin: number;
      server: ServerKey;
    }> = [
      {
        key: "pending_boot_server1",
        relayId: "server1_pwr_btn",
        gpioPin: 17,
        server: "server1",
      },
      {
        key: "pending_boot_server2",
        relayId: "server2_pwr_btn",
        gpioPin: 19,
        server: "server2",
      },
    ];

    for (const item of mapping) {
      const raw = meta.get(item.key);
      if (!raw) continue;
      const triggerAt = Number(raw);
      if (!Number.isFinite(triggerAt) || triggerAt <= now + 50) {
        this.deleteMeta(item.key);
        this.enqueuePulse(item.relayId, item.gpioPin, pulseDefaultMs, "alarm");
        this.appendLog(
          "alarm",
          "auto_boot_pulse",
          `Auto-boot ${item.server}: menekan tombol power (${pulseDefaultMs}ms)`,
        );
      }
    }

    await this.rescheduleBootAlarm();
  }

  async getState(): Promise<HubStateSnapshot> {
    const now = Date.now();
    this.expireOldCommands(now);

    const relayRows = this.getAllRelaysSorted();
    const pinMap = new Map<string, number>();
    const usedByPin = new Map<number, { id: string; label: string }>();
    let electronicsCount = 0;

    for (const r of relayRows) {
      if (r.gpio_pin !== null) {
        pinMap.set(r.id, r.gpio_pin);
        usedByPin.set(r.gpio_pin, { id: r.id, label: r.label });
      }
      if (r.group_name === "electronic") {
        electronicsCount += 1;
      }
    }

    const cmdRows = this.ctx.storage.sql
      .exec<CommandRow>(
        `SELECT id, relay_id, action, duration_ms, created_at, expires_at
         FROM commands
         WHERE status = 'pending' AND expires_at > ?
         ORDER BY created_at ASC`,
        now,
      )
      .toArray();

    const logRows = this.ctx.storage.sql
      .exec<LogRow>(
        "SELECT id, ts, actor, event, detail FROM event_logs ORDER BY id DESC LIMIT 40",
      )
      .toArray();

    const meta = this.getMetaMap();
    const lastSeenRaw = meta.get("last_seen_at");
    const lastSeenAt = lastSeenRaw ? Number(lastSeenRaw) : null;
    const rssiRaw = meta.get("rssi");
    const uptimeRaw = meta.get("uptime_sec");

    const boot1Raw = meta.get("pending_boot_server1");
    const boot2Raw = meta.get("pending_boot_server2");

    const gpioPool: GpioPoolEntry[] = ELECTRONIC_GPIO_POOL.map((g) => {
      const used = usedByPin.get(g.pin);
      return {
        pin: g.pin,
        note: g.note,
        usedBy: used ? used.id : null,
        usedLabel: used ? used.label : null,
      };
    });

    return {
      serverTime: now,
      relays: relayRows.map((r) => ({
        id: r.id,
        label: r.label,
        groupName: r.group_name,
        mode: r.mode,
        gpioPin: r.gpio_pin ?? 0,
        desiredState: r.desired_state,
        reportedState: r.reported_state,
        updatedAt: r.updated_at,
        isDefault: DEFAULT_IDS.has(r.id),
      })),
      device: {
        lastSeenAt,
        online:
          lastSeenAt !== null && now - lastSeenAt <= DEVICE_ONLINE_THRESHOLD_MS,
        rssi: rssiRaw ? Number(rssiRaw) : null,
        ip: meta.get("ip") ?? null,
        uptimeSec: uptimeRaw ? Number(uptimeRaw) : null,
        fwVersion: meta.get("fw_version") ?? null,
      },
      pendingCommands: cmdRows.map((c) => ({
        id: c.id,
        relayId: c.relay_id,
        gpioPin: pinMap.get(c.relay_id) ?? 0,
        action: c.action,
        durationMs: c.duration_ms,
        createdAt: c.created_at,
        expiresAt: c.expires_at,
      })),
      pendingBoots: {
        server1: boot1Raw ? Number(boot1Raw) : null,
        server2: boot2Raw ? Number(boot2Raw) : null,
      },
      gpioPool,
      maxElectronics: ELECTRONIC_GPIO_POOL.length,
      electronicsCount,
      logs: logRows,
    };
  }

  async addElectronicDevice(
    label: string,
    requestedPin: number | undefined,
    actor = "ui",
  ): Promise<
    { ok: true; device: RelayRecord; state: HubStateSnapshot } | { ok: false; error: string }
  > {
    const clean = label.trim().slice(0, 40);
    if (!clean) {
      return { ok: false, error: "Nama perangkat tidak boleh kosong." };
    }

    const relayRows = this.getAllRelaysSorted();
    const usedPins = new Set<number>(
      relayRows.filter((r) => r.gpio_pin !== null).map((r) => r.gpio_pin as number),
    );
    const existingIds = new Set<string>(relayRows.map((r) => r.id));

    let chosenPin: number | null = null;
    if (requestedPin !== undefined && requestedPin !== null) {
      const pinNum = Number(requestedPin);
      if (!Number.isInteger(pinNum) || RESERVED_SERVER_PINS.has(pinNum) || !ELECTRONIC_ALLOWED_PINS.has(pinNum)) {
        return {
          ok: false,
          error: `GPIO ${requestedPin} tidak tersedia untuk perangkat elektronik.`,
        };
      }
      if (usedPins.has(pinNum)) {
        return { ok: false, error: `GPIO ${pinNum} sudah dipakai perangkat lain.` };
      }
      chosenPin = pinNum;
    } else {
      const free = ELECTRONIC_GPIO_POOL.find((g) => !usedPins.has(g.pin));
      if (!free) {
        return {
          ok: false,
          error: `Semua ${ELECTRONIC_GPIO_POOL.length} pin GPIO aman ESP32 sudah terpakai.`,
        };
      }
      chosenPin = free.pin;
    }

    let nextIdx = 1;
    while (existingIds.has(`device${nextIdx}`)) {
      nextIdx += 1;
    }
    const newId = `device${nextIdx}`;
    const now = Date.now();

    this.ctx.storage.sql.exec(
      `INSERT INTO relays (id, label, group_name, mode, gpio_pin, desired_state, reported_state, updated_at)
       VALUES (?, ?, 'electronic', 'latch', ?, 0, 0, ?)`,
      newId,
      clean,
      chosenPin,
      now,
    );
    this.appendLog(
      actor,
      "device_add",
      `Tambah perangkat "${clean}" (${newId}) di GPIO ${chosenPin}`,
    );

    const state = await this.getState();
    const device = state.relays.find((r) => r.id === newId)!;
    return { ok: true, device, state };
  }

  async deleteElectronicDevice(
    relayId: string,
    actor = "ui",
  ): Promise<{ ok: true; state: HubStateSnapshot } | { ok: false; error: string }> {
    const row = this.getRelayRow(relayId);
    if (!row) {
      return { ok: false, error: "Perangkat tidak ditemukan." };
    }
    if (row.group_name !== "electronic") {
      return { ok: false, error: "Relay server tidak boleh dihapus." };
    }
    this.ctx.storage.sql.exec("DELETE FROM relays WHERE id = ?", relayId);
    this.appendLog(
      actor,
      "device_delete",
      `Hapus perangkat "${row.label}" (${relayId}, GPIO ${row.gpio_pin ?? "-"})`,
    );
    return { ok: true, state: await this.getState() };
  }

  async setLatchRelay(
    relayId: string,
    state: boolean,
    actor = "ui",
  ): Promise<{ ok: true; state: HubStateSnapshot } | { ok: false; error: string }> {
    const row = this.getRelayRow(relayId);
    if (!row || row.mode !== "latch") {
      return { ok: false, error: `Relay '${relayId}' bukan relay latch.` };
    }
    const now = Date.now();
    this.ctx.storage.sql.exec(
      "UPDATE relays SET desired_state = ?, updated_at = ? WHERE id = ?",
      state ? 1 : 0,
      now,
      relayId,
    );

    if (!state && relayId === "server1_power") {
      this.deleteMeta("pending_boot_server1");
      await this.rescheduleBootAlarm();
    } else if (!state && relayId === "server2_power") {
      this.deleteMeta("pending_boot_server2");
      await this.rescheduleBootAlarm();
    }

    this.appendLog(
      actor,
      "relay_set",
      `${row.label} (GPIO ${row.gpio_pin ?? "-"}) -> ${state ? "ON" : "OFF"}`,
    );
    return { ok: true, state: await this.getState() };
  }

  async triggerPulse(
    relayId: string,
    force = false,
    actor = "ui",
  ): Promise<
    { ok: true; command: PendingCommand; state: HubStateSnapshot } | { ok: false; error: string }
  > {
    const row = this.getRelayRow(relayId);
    if (!row || row.mode !== "pulse") {
      return { ok: false, error: `Relay '${relayId}' bukan relay tombol pulse.` };
    }
    const durationMs = force
      ? this.getNumberVar(this.env.PULSE_FORCE_MS, 5000)
      : this.getNumberVar(this.env.PULSE_DEFAULT_MS, 500);

    const command = this.enqueuePulse(relayId, row.gpio_pin ?? 0, durationMs, actor);
    return { ok: true, command, state: await this.getState() };
  }

  async startBootSequence(
    server: string,
    actor = "ui",
  ): Promise<
    { ok: true; triggerAt: number; state: HubStateSnapshot } | { ok: false; error: string }
  > {
    if (server !== "server1" && server !== "server2") {
      return { ok: false, error: "Server tidak valid." };
    }
    const powerRelay = server === "server1" ? "server1_power" : "server2_power";
    const metaKey =
      server === "server1" ? "pending_boot_server1" : "pending_boot_server2";
    const delayMs = this.getNumberVar(this.env.BOOT_DELAY_MS, 5000);
    const now = Date.now();
    const triggerAt = now + delayMs;

    this.ctx.storage.sql.exec(
      "UPDATE relays SET desired_state = 1, updated_at = ? WHERE id = ?",
      now,
      powerRelay,
    );
    this.setMeta(metaKey, String(triggerAt));
    this.appendLog(
      actor,
      "auto_boot_start",
      `Auto-boot ${server}: listrik ON, tombol power dijadwalkan dalam ${delayMs}ms`,
    );
    await this.rescheduleBootAlarm();

    return { ok: true, triggerAt, state: await this.getState() };
  }

  async updateLabel(
    relayId: string,
    label: string,
  ): Promise<{ ok: true; state: HubStateSnapshot } | { ok: false; error: string }> {
    const clean = label.trim().slice(0, 40);
    if (!clean) {
      return { ok: false, error: "Nama perangkat tidak boleh kosong." };
    }
    const row = this.getRelayRow(relayId);
    if (!row) {
      return { ok: false, error: "Relay tidak ditemukan." };
    }
    this.ctx.storage.sql.exec(
      "UPDATE relays SET label = ?, updated_at = ? WHERE id = ?",
      clean,
      Date.now(),
      relayId,
    );
    this.appendLog("ui", "rename", `${relayId} -> "${clean}"`);
    return { ok: true, state: await this.getState() };
  }

  async deviceSync(payload: DeviceSyncPayload): Promise<{
    serverTime: number;
    latches: Record<string, number>;
    latchPins: Array<{ id: string; pin: number; state: number }>;
    commands: PendingCommand[];
  }> {
    const now = Date.now();
    this.expireOldCommands(now);

    this.setMeta("last_seen_at", String(now));
    if (typeof payload.rssi === "number" && Number.isFinite(payload.rssi)) {
      this.setMeta("rssi", String(Math.round(payload.rssi)));
    }
    if (typeof payload.ip === "string" && payload.ip.length <= 45) {
      this.setMeta("ip", payload.ip);
    }
    if (typeof payload.uptimeSec === "number" && Number.isFinite(payload.uptimeSec)) {
      this.setMeta("uptime_sec", String(Math.max(0, Math.floor(payload.uptimeSec))));
    }
    if (typeof payload.fwVersion === "string" && payload.fwVersion.length <= 32) {
      this.setMeta("fw_version", payload.fwVersion);
    }

    const relayRows = this.getAllRelaysSorted();
    const latchIds = new Set<string>(
      relayRows.filter((r) => r.mode === "latch").map((r) => r.id),
    );
    const pinMap = new Map<string, number>();
    for (const r of relayRows) {
      if (r.gpio_pin !== null) pinMap.set(r.id, r.gpio_pin);
    }

    if (payload.reported && typeof payload.reported === "object") {
      for (const [relayId, val] of Object.entries(payload.reported)) {
        if (!latchIds.has(relayId)) continue;
        this.ctx.storage.sql.exec(
          "UPDATE relays SET reported_state = ? WHERE id = ?",
          val ? 1 : 0,
          relayId,
        );
      }
    }

    const latches: Record<string, number> = {};
    const latchPins: Array<{ id: string; pin: number; state: number }> = [];
    for (const r of relayRows) {
      if (r.mode !== "latch" || r.gpio_pin === null) continue;
      latches[r.id] = r.desired_state;
      latchPins.push({ id: r.id, pin: r.gpio_pin, state: r.desired_state });
    }

    const cmdRows = this.ctx.storage.sql
      .exec<CommandRow>(
        `SELECT id, relay_id, action, duration_ms, created_at, expires_at
         FROM commands
         WHERE status = 'pending' AND expires_at > ?
         ORDER BY created_at ASC
         LIMIT 10`,
        now,
      )
      .toArray();

    return {
      serverTime: now,
      latches,
      latchPins,
      commands: cmdRows.map((c) => ({
        id: c.id,
        relayId: c.relay_id,
        gpioPin: pinMap.get(c.relay_id) ?? 0,
        action: c.action,
        durationMs: c.duration_ms,
        createdAt: c.created_at,
        expiresAt: c.expires_at,
      })),
    };
  }

  async deviceAck(ids: string[]): Promise<{ ok: true; acked: number }> {
    const now = Date.now();
    let acked = 0;
    for (const id of ids.slice(0, 20)) {
      if (typeof id !== "string" || id.length > 64) continue;
      const result = this.ctx.storage.sql.exec(
        `UPDATE commands
         SET status = 'acked', acked_at = ?
         WHERE id = ? AND status = 'pending'`,
        now,
        id,
      );
      if (result.rowsWritten > 0) {
        acked += 1;
      }
    }
    return { ok: true, acked };
  }
}
