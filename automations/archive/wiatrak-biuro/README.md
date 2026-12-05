# Archiwum: wiatrak w biurze → tymczasowo choinka (sezon 2026/27)

**Zarchiwizowano:** 2026-12-05
**Przywrócić:** latem 2027, kiedy wiatrak wróci do biura.

Gniazdko `switch.biuro_wiatrak` (z czujnikami `sensor.biuro_wiatrak_power` /
`sensor.biuro_wiatrak_summation_delivered`) zostało przeniesione do salonu i steruje
lampkami na choince. Encje **nie zmieniły nazw**: zmieniły się tylko automatyzacje i dashboardy.

## Co jest w tym folderze

| Plik | Zawartość |
|---|---|
| `automations.yaml` | Oryginalne automatyzacje `wiatrak_biuro_wlacz_upal` i `wiatrak_biuro_wylacz` (verbatim z HA) |
| `tryb-noc-fragmenty.txt` | Linie z `tryb_noc_aktywuj`, które wyłączały wiatrak (i treść powiadomienia 💨) |
| `dashboards.json` | Oryginalna karta z dashboardu Dom (Piętro → Sypialnia i łazienka) + wpisy w dashboardzie Energia |
| `fan-biuro.yaml` | Wcześniejszy plik referencyjny wiatraka z `automations/` |

## Co zmieniono na czas choinki

1. **Automatyzacje** (`/config/automations.yaml` + `automations/automations.yaml` w repo):
   automatyzacje wiatraka zastąpione blokiem `# ── Choinka (TYMCZASOWO…`:
   - `choinka_wlacz_rano`: ruch na górze (`binary_sensor.ruch_i_swiatlo_gora`) między 05:00 a 11:00 → ON
   - `choinka_wylacz_dzien`: brak ruchu na górze przez 30 min, od 05:00 do zachodu słońca → OFF
   - `choinka_wlacz_wieczor`: zachód słońca lub powrót po zmroku (do 23:30) → ON na stałe
   - `choinka_wylacz_failsafe`: 01:00 lub pusty dom przez 10 min → OFF
2. **Tryb nocny** (`tryb_noc_aktywuj`): zmienna `wiatrak_wlaczony` → `choinka_wlaczona`, a teksty
   „wiatrak wyłączony” / „💨 Wiatrak wyłączony.” → „choinka wyłączona” / „🎄 Choinka wyłączona.”
   Sama akcja (`switch.turn_off` na `switch.biuro_wiatrak`) bez zmian.
3. **Dashboard Dom:** karta przeniesiona z Piętro → Sypialnia i łazienka do Parter → Salon,
   jako `name: Choinka`, `variant: tree`.
4. **Dashboard Energia:** nazwy „Wiatrak” / „Biuro wiatrak” → „Choinka”, kolor `#EF9F27` → `#5FBF77`.

## Jak przywrócić wiatrak (latem)

1. Fizycznie: wtyczka z powrotem do biura, wiatrak podłączony.
2. W `/config/automations.yaml` usuń cały blok `# ── Choinka (TYMCZASOWO…` (4 automatyzacje `choinka_*`)
   i wklej w to miejsce zawartość `automations.yaml` z tego folderu.
3. W `tryb_noc_aktywuj` cofnij zmiany według `tryb-noc-fragmenty.txt`
   (`choinka_wlaczona` → `wiatrak_wlaczony`, teksty 🎄 → 💨).
4. Dashboard Dom: usuń kartę „Choinka” z Salonu, wstaw kartę z `dashboards.json` z powrotem
   do siatki Piętro → Sypialnia i łazienka (za `switch.biuro`).
5. Dashboard Energia: przywróć nazwy i kolory z `dashboards.json`.
6. Skopiuj `/config/automations.yaml` do `automations/automations.yaml` w repo, zrestartuj HA
   (`check_config` → restart).

Wariant `tree` w `aha-switch-socket-card` i typ `choinka` w `log-history-card` mogą zostać:
nic nie psują i przydadzą się w kolejne święta.

> Najprościej: „Volta, przywróć wiatrak z archiwum” — ten plik to pełna instrukcja.
