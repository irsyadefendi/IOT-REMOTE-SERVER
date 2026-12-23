# IOT Remote Server (ESP32 + Relay + Cloudflare Workers)

Panduan instalasi lengkap dan paket firmware **ESP32 DevKit CP2102 38-pin (`ESP-WROOM-32`)** untuk kontrol jarak jauh **2 PC Server** (listrik utama AC + tombol `PWR_SW` motherboard) dan **hingga 10 perangkat elektronik** melalui domain Cloudflare (**`https://iot.zetta3dofficialstore.com`**) tanpa IP publik dan tanpa port forwarding.

## Isi Repository

| File / Folder | Keterangan |
|---|---|
| [`PANDUAN_INSTALASI_ESP32.txt`](./PANDUAN_INSTALASI_ESP32.txt) | Panduan lengkap dari awal sampai selesai (software, upload ESP32, wiring, keamanan AC 220V, PWA/APK HP, troubleshooting) |
| [`iot_relay_esp32_v1.1.0.zip`](./iot_relay_esp32_v1.1.0.zip) | Paket firmware ESP32 siap pakai (tanpa secret/`config.h`) |
| [`esp32/iot_relay_esp32/iot_relay_esp32.ino`](./esp32/iot_relay_esp32/iot_relay_esp32.ino) | Sketch Arduino utama (Firmware `v1.1.0` Dynamic GPIO) |
| [`esp32/iot_relay_esp32/config.example.h`](./esp32/iot_relay_esp32/config.example.h) | Template konfigurasi (salin menjadi `config.h` lalu isi kredensial) |

## Quick Start ESP32

1. Ekstrak **`iot_relay_esp32_v1.1.0.zip`** (pastikan folder bernama **`iot_relay_esp32`**).
2. Salin `config.example.h` → **`config.h`**.
3. Isi di `config.h`:
   - `WIFI_SSID` & `WIFI_PASSWORD` (**2.4 GHz**)
   - `DEVICE_TOKEN` (samakan dengan secret `DEVICE_TOKEN` di Cloudflare Worker)
   - `ROOT_CA_PEM` (Root CA domain `iot.zetta3dofficialstore.com`)
4. Upload `iot_relay_esp32.ino` lewat **Arduino IDE 2.x** (board: **`ESP32 Dev Module`**, library: **`ArduinoJson v7.x`**).
5. Uji dulu **tanpa AC 220V dan tanpa kabel motherboard**.

> **Catatan keamanan:** File `config.h` yang berisi `DEVICE_TOKEN` dan password Wi-Fi **sengaja tidak disertakan** di repository ini dan sudah dimasukkan ke `.gitignore`.

## Pemetaan Pin Aman (`ESP32 CP2102 38-pin`)

- **PC Server (tetap):**
  - `GPIO 16` → Listrik AC Server 1 (Latch)
  - `GPIO 17` → Tombol `PWR_SW` Server 1 (Pulse, *dry contact*)
  - `GPIO 18` → Listrik AC Server 2 (Latch)
  - `GPIO 19` → Tombol `PWR_SW` Server 2 (Pulse, *dry contact*)
- **Perangkat Elektronik (dinamis dari popup dashboard, maks 10):**
  - Default: `GPIO 21`, `GPIO 22`
  - Tambahan aman: `GPIO 23, 25, 26, 27, 32, 33, 4, 13`
- **Modul Relay yang disarankan:** **Relay mekanis 8-channel 5V Optocoupler Low Trigger (`JD-VCC`)**.
