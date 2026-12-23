#pragma once

// Salin file ini menjadi config.h lalu isi nilainya.
// JANGAN commit config.h ke Git!

// Wi-Fi 2.4 GHz (ESP32 tidak mendukung 5 GHz)
#define WIFI_SSID "NAMA_WIFI_24GHZ"
#define WIFI_PASSWORD "PASSWORD_WIFI"

// URL Cloudflare Worker (tanpa garis miring di akhir)
#define API_BASE_URL "https://iot.zetta3dofficialstore.com"

// Harus sama persis dengan secret DEVICE_TOKEN di Cloudflare Worker:
//   npx wrangler secret put DEVICE_TOKEN
#define DEVICE_TOKEN "GANTI_DENGAN_DEVICE_TOKEN_RAHASIA"

// Interval sinkronisasi ke Cloudflare Worker (ms).
// 3000ms = ~28.800 req/hari (aman di bawah limit gratis 100.000 req/hari).
#define SYNC_INTERVAL_MS 3000

// Kebanyakan modul relay 5V pasaran bersifat Active-LOW (LOW = ON, HIGH = OFF).
// Ubah ke false jika modul relay kamu Active-HIGH.
#define RELAY_ACTIVE_LOW true

// Pin khusus 2 PC Server (tetap):
#define PIN_SERVER1_POWER   16  // Relay 1: Listrik AC 220V Server 1 (latch)
#define PIN_SERVER1_PWR_BTN 17  // Relay 2: Tombol PWR_SW Motherboard Server 1 (pulse)
#define PIN_SERVER2_POWER   18  // Relay 3: Listrik AC 220V Server 2 (latch)
#define PIN_SERVER2_PWR_BTN 19  // Relay 4: Tombol PWR_SW Motherboard Server 2 (pulse)

// Pin perangkat elektronik (dikelola dinamis dari dashboard web v1.1.0+, tanpa re-flash!):
// Default: device1 = GPIO 21, device2 = GPIO 22
// Tambahan aman (maks 10 perangkat elektronik total):
//   GPIO 23, 25, 26, 27, 32, 33, 4, 13

// Keamanan TLS:
// Untuk produksi, isi ROOT_CA_PEM dengan sertifikat Root CA domain iot.zetta3dofficialstore.com
// (mis. GTS Root R4 / ISRG Root X1) dan biarkan USE_INSECURE_TLS false.
// Ubah USE_INSECURE_TLS ke true HANYA untuk uji coba cepat di meja kerja.
#define USE_INSECURE_TLS false

// Ambil via: openssl s_client -showcerts -connect iot.zetta3dofficialstore.com:443 </dev/null
static const char ROOT_CA_PEM[] PROGMEM = R"EOF(
-----BEGIN CERTIFICATE-----
GANTI_DENGAN_ROOT_CA_CERTIFICATE_CLOUDFLARE_DOMAINMU
-----END CERTIFICATE-----
)EOF";

#define FW_VERSION "1.1.0"
