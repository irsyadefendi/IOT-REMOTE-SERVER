/*
 * Kontrol Jarak Jauh IoT - ESP32 + Dynamic Relay via Cloudflare Workers (v1.1.0)
 *
 * Fitur v1.1.0:
 * - Mendukung tambah/hapus perangkat elektronik langsung dari popup dashboard web
 *   tanpa perlu re-flash ESP32 (maks 10 perangkat elektronik di pin GPIO aman).
 * - Semua 14 pin GPIO aman diinisialisasi boot-safe (RELAY_OFF sebelum pinMode).
 *
 * Library yang dibutuhkan (Arduino Library Manager):
 * - ArduinoJson (versi 7.x oleh Benoit Blanchon)
 *
 * Bawaan ESP32 Arduino Core:
 * - WiFi.h, WiFiClientSecure.h, HTTPClient.h
 */

#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include "config.h"

#if RELAY_ACTIVE_LOW
  constexpr uint8_t RELAY_ON  = LOW;
  constexpr uint8_t RELAY_OFF = HIGH;
#else
  constexpr uint8_t RELAY_ON  = HIGH;
  constexpr uint8_t RELAY_OFF = LOW;
#endif

// Whitelist pin aman untuk perangkat elektronik (ESP32 DevKit V1 30-pin & 38-pin)
constexpr uint8_t SAFE_ELECTRONIC_PINS[] = { 21, 22, 23, 25, 26, 27, 32, 33, 4, 13 };
constexpr size_t SAFE_ELECTRONIC_COUNT = sizeof(SAFE_ELECTRONIC_PINS) / sizeof(SAFE_ELECTRONIC_PINS[0]);

// ---- Struktur Dinamis Latch Relays (2 server + maks 10 elektronik = 12) ----
constexpr size_t MAX_LATCH_RELAYS = 12;

struct LatchRelay {
  bool inUse;
  char id[28];
  uint8_t pin;
  bool state;
};

LatchRelay latchRelays[MAX_LATCH_RELAYS];

// ---- Struktur Pulse Relays (PWR_SW Motherboard - Dry Contact NO/COM) ----
struct PulseRelay {
  const char* id;
  uint8_t pin;
  bool active;
  unsigned long endAtMs;
};

PulseRelay pulseRelays[] = {
  { "server1_pwr_btn", PIN_SERVER1_PWR_BTN, false, 0 },
  { "server2_pwr_btn", PIN_SERVER2_PWR_BTN, false, 0 },
};
constexpr size_t PULSE_COUNT = sizeof(pulseRelays) / sizeof(pulseRelays[0]);

// Batas aman durasi pulse (ms) agar tidak pernah stuck aktif terlalu lama.
constexpr unsigned long MAX_PULSE_DURATION_MS = 6500;

// Ring buffer UUID perintah yang sudah dieksekusi (mencegah double-trigger jika ack gagal).
constexpr size_t SEEN_CMD_CAP = 16;
String seenCmdIds[SEEN_CMD_CAP];
size_t seenCmdIdx = 0;

unsigned long lastSyncMs = 0;
unsigned long lastWifiAttemptMs = 0;
unsigned long wifiBackoffMs = 2000;

// Buffer ID perintah yang menunggu dikirim balik ke /api/device/ack
String pendingAckIds[10];
size_t pendingAckCount = 0;

bool isSafeLatchPin(uint8_t pin) {
  if (pin == PIN_SERVER1_POWER || pin == PIN_SERVER2_POWER) return true;
  for (size_t i = 0; i < SAFE_ELECTRONIC_COUNT; i++) {
    if (SAFE_ELECTRONIC_PINS[i] == pin) return true;
  }
  return false;
}

bool wasCommandExecuted(const char* id) {
  for (size_t i = 0; i < SEEN_CMD_CAP; i++) {
    if (seenCmdIds[i].length() > 0 && seenCmdIds[i].equals(id)) {
      return true;
    }
  }
  return false;
}

void markCommandExecuted(const char* id) {
  seenCmdIds[seenCmdIdx] = String(id);
  seenCmdIdx = (seenCmdIdx + 1) % SEEN_CMD_CAP;
}

void queueAck(const char* id) {
  for (size_t i = 0; i < pendingAckCount; i++) {
    if (pendingAckIds[i].equals(id)) return;
  }
  if (pendingAckCount < 10) {
    pendingAckIds[pendingAckCount++] = String(id);
  }
}

void setRelayPin(uint8_t pin, bool on) {
  digitalWrite(pin, on ? RELAY_ON : RELAY_OFF);
}

void initSinglePinSafe(uint8_t pin) {
  // Set output register ke RELAY_OFF SEBELUM pinMode(..., OUTPUT)
  // untuk menghindari glitch/cekrek saat ESP32 booting.
  digitalWrite(pin, RELAY_OFF);
  pinMode(pin, OUTPUT);
}

void initRelaysBootSafe() {
  for (size_t i = 0; i < MAX_LATCH_RELAYS; i++) {
    latchRelays[i].inUse = false;
    latchRelays[i].id[0] = '\0';
    latchRelays[i].pin = 0;
    latchRelays[i].state = false;
  }

  // Pin server (tetap)
  initSinglePinSafe(PIN_SERVER1_POWER);
  initSinglePinSafe(PIN_SERVER1_PWR_BTN);
  initSinglePinSafe(PIN_SERVER2_POWER);
  initSinglePinSafe(PIN_SERVER2_PWR_BTN);

  // Pre-inisialisasi semua pin elektronik aman ke OFF agar tidak glitch saat boot
  for (size_t i = 0; i < SAFE_ELECTRONIC_COUNT; i++) {
    initSinglePinSafe(SAFE_ELECTRONIC_PINS[i]);
  }

  // Daftarkan 2 relay server default sejak awal
  latchRelays[0].inUse = true;
  strlcpy(latchRelays[0].id, "server1_power", sizeof(latchRelays[0].id));
  latchRelays[0].pin = PIN_SERVER1_POWER;
  latchRelays[0].state = false;

  latchRelays[1].inUse = true;
  strlcpy(latchRelays[1].id, "server2_power", sizeof(latchRelays[1].id));
  latchRelays[1].pin = PIN_SERVER2_POWER;
  latchRelays[1].state = false;
}

int findLatchIndex(const char* id) {
  for (size_t i = 0; i < MAX_LATCH_RELAYS; i++) {
    if (latchRelays[i].inUse && strcmp(latchRelays[i].id, id) == 0) {
      return (int)i;
    }
  }
  return -1;
}

int allocateLatchSlot() {
  for (size_t i = 0; i < MAX_LATCH_RELAYS; i++) {
    if (!latchRelays[i].inUse) return (int)i;
  }
  return -1;
}

void applyLatchPinState(const char* id, uint8_t pin, bool desired) {
  if (!isSafeLatchPin(pin)) {
    Serial.printf("[RELAY] Pin ditolak (bukan whitelist): %s GPIO %u\n", id, pin);
    return;
  }
  int idx = findLatchIndex(id);
  if (idx == -1) {
    idx = allocateLatchSlot();
    if (idx == -1) {
      Serial.printf("[RELAY] Slot penuh, tidak bisa tambah %s\n", id);
      return;
    }
    latchRelays[idx].inUse = true;
    strlcpy(latchRelays[idx].id, id, sizeof(latchRelays[idx].id));
    latchRelays[idx].pin = pin;
    latchRelays[idx].state = !desired; // paksa apply di bawah
    Serial.printf("[RELAY] Terdaftar dinamis: %s -> GPIO %u\n", id, pin);
  } else if (latchRelays[idx].pin != pin) {
    // Jika pin diubah, matikan pin lama terlebih dahulu
    setRelayPin(latchRelays[idx].pin, false);
    latchRelays[idx].pin = pin;
    latchRelays[idx].state = !desired;
  }

  if (latchRelays[idx].state != desired) {
    latchRelays[idx].state = desired;
    setRelayPin(pin, desired);
    Serial.printf("[RELAY] %s (GPIO %u) -> %s\n", id, pin, desired ? "ON" : "OFF");
  }
}

void startPulse(const char* id, unsigned long durationMs) {
  if (durationMs == 0 || durationMs > MAX_PULSE_DURATION_MS) {
    Serial.printf("[PULSE] Durasi tidak valid untuk %s: %lu ms\n", id, durationMs);
    return;
  }
  for (size_t i = 0; i < PULSE_COUNT; i++) {
    if (strcmp(pulseRelays[i].id, id) == 0) {
      pulseRelays[i].active = true;
      pulseRelays[i].endAtMs = millis() + durationMs;
      setRelayPin(pulseRelays[i].pin, true);
      Serial.printf("[PULSE] %s (GPIO %u) ACTIVE selama %lu ms\n", id, pulseRelays[i].pin, durationMs);
      return;
    }
  }
}

void servicePulses() {
  unsigned long now = millis();
  for (size_t i = 0; i < PULSE_COUNT; i++) {
    if (pulseRelays[i].active && (long)(now - pulseRelays[i].endAtMs) >= 0) {
      setRelayPin(pulseRelays[i].pin, false);
      pulseRelays[i].active = false;
      pulseRelays[i].endAtMs = 0;
      Serial.printf("[PULSE] %s RELEASED (OFF)\n", pulseRelays[i].id);
    }
  }
}

void configureTls(WiFiClientSecure& client) {
#if USE_INSECURE_TLS
  client.setInsecure();
#else
  client.setCACert(ROOT_CA_PEM);
#endif
}

void ensureWifi() {
  if (WiFi.status() == WL_CONNECTED) {
    wifiBackoffMs = 2000;
    return;
  }
  unsigned long now = millis();
  if (now - lastWifiAttemptMs < wifiBackoffMs) {
    return;
  }
  lastWifiAttemptMs = now;
  Serial.printf("[WIFI] Menghubungkan ke %s ...\n", WIFI_SSID);
  WiFi.disconnect();
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  wifiBackoffMs = min(wifiBackoffMs * 2, 30000UL);
}

void sendPendingAcks(WiFiClientSecure& client) {
  if (pendingAckCount == 0) return;

  JsonDocument doc;
  JsonArray ids = doc["ids"].to<JsonArray>();
  for (size_t i = 0; i < pendingAckCount; i++) {
    ids.add(pendingAckIds[i]);
  }
  String body;
  serializeJson(doc, body);

  HTTPClient http;
  String url = String(API_BASE_URL) + "/api/device/ack";
  http.setTimeout(5000);
  if (!http.begin(client, url)) return;
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);

  int code = http.POST(body);
  http.end();

  if (code == 200) {
    Serial.printf("[ACK] Terkirim %u perintah\n", (unsigned)pendingAckCount);
    pendingAckCount = 0;
  } else {
    Serial.printf("[ACK] Gagal HTTP %d (akan dicoba ulang)\n", code);
  }
}

void syncWithServer() {
  if (WiFi.status() != WL_CONNECTED) return;

  WiFiClientSecure client;
  configureTls(client);

  if (pendingAckCount > 0) {
    sendPendingAcks(client);
  }

  JsonDocument reqDoc;
  reqDoc["rssi"] = WiFi.RSSI();
  reqDoc["ip"] = WiFi.localIP().toString();
  reqDoc["uptimeSec"] = millis() / 1000UL;
  reqDoc["fwVersion"] = FW_VERSION;

  JsonObject reported = reqDoc["reported"].to<JsonObject>();
  for (size_t i = 0; i < MAX_LATCH_RELAYS; i++) {
    if (latchRelays[i].inUse) {
      reported[latchRelays[i].id] = latchRelays[i].state ? 1 : 0;
    }
  }

  String payload;
  serializeJson(reqDoc, payload);

  HTTPClient http;
  String url = String(API_BASE_URL) + "/api/device/sync";
  http.setTimeout(6000);
  if (!http.begin(client, url)) {
    Serial.println("[SYNC] http.begin gagal");
    return;
  }
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + DEVICE_TOKEN);

  int code = http.POST(payload);
  if (code != 200) {
    Serial.printf("[SYNC] HTTP %d\n", code);
    http.end();
    return;
  }

  String resp = http.getString();
  http.end();

  JsonDocument resDoc;
  DeserializationError err = deserializeJson(resDoc, resp);
  if (err) {
    Serial.printf("[SYNC] JSON error: %s\n", err.c_str());
    return;
  }

  // 1. Sinkronisasi dinamis relay latch berdasarkan daftar latchPins dari server
  JsonArray latchPins = resDoc["latchPins"].as<JsonArray>();
  if (!latchPins.isNull()) {
    bool stillActive[MAX_LATCH_RELAYS];
    for (size_t i = 0; i < MAX_LATCH_RELAYS; i++) stillActive[i] = false;

    for (JsonObject item : latchPins) {
      const char* id = item["id"] | "";
      int pinInt = item["pin"] | -1;
      bool desired = (item["state"] | 0) == 1;
      if (strlen(id) == 0 || pinInt < 0 || pinInt > 39) continue;

      applyLatchPinState(id, (uint8_t)pinInt, desired);
      int idx = findLatchIndex(id);
      if (idx >= 0) stillActive[idx] = true;
    }

    // Jika ada perangkat elektronik dihapus dari dashboard, matikan & kosongkan slotnya
    for (size_t i = 0; i < MAX_LATCH_RELAYS; i++) {
      if (latchRelays[i].inUse && !stillActive[i]) {
        if (latchRelays[i].pin == PIN_SERVER1_POWER || latchRelays[i].pin == PIN_SERVER2_POWER) {
          continue;
        }
        setRelayPin(latchRelays[i].pin, false);
        Serial.printf("[RELAY] Dihapus: %s (GPIO %u -> OFF)\n", latchRelays[i].id, latchRelays[i].pin);
        latchRelays[i].inUse = false;
        latchRelays[i].id[0] = '\0';
        latchRelays[i].pin = 0;
        latchRelays[i].state = false;
      }
    }
  }

  // 2. Proses perintah pulse (dengan deduplikasi UUID)
  JsonArray commands = resDoc["commands"].as<JsonArray>();
  if (!commands.isNull()) {
    for (JsonObject cmd : commands) {
      const char* id = cmd["id"] | "";
      const char* relayId = cmd["relayId"] | "";
      const char* action = cmd["action"] | "";
      unsigned long durationMs = cmd["durationMs"] | 500UL;

      if (strlen(id) == 0 || strcmp(action, "pulse") != 0) continue;

      if (!wasCommandExecuted(id)) {
        startPulse(relayId, durationMs);
        markCommandExecuted(id);
      }
      queueAck(id);
    }
  }

  // 3. Langsung kirim ACK setelah perintah dieksekusi
  if (pendingAckCount > 0) {
    sendPendingAcks(client);
  }
}

void setup() {
  initRelaysBootSafe();
  Serial.begin(115200);
  delay(200);
  Serial.println("\n=== IoT Relay Control ESP32 v" FW_VERSION " (Dynamic GPIO) ===");

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.persistent(false);
  ensureWifi();
}

void loop() {
  servicePulses();
  ensureWifi();

  unsigned long now = millis();
  if (now - lastSyncMs >= SYNC_INTERVAL_MS) {
    lastSyncMs = now;
    syncWithServer();
  }

  delay(20);
}
