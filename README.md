# Energy Money Cards

[![Release](https://img.shields.io/github/v/release/airox2001/energy-money-cards)](https://github.com/airox2001/energy-money-cards/releases)
[![License: MIT](https://img.shields.io/github/license/airox2001/energy-money-cards)](LICENSE)

Two Home Assistant cards that turn energy into **money, live**: the number ticks up every second, like a taxi meter.

- **Solar Savings Card** (`custom:solar-savings-card`): how much your solar system is saving you right now and in total
- **Grid Cost Card** (`custom:grid-cost-card`): how much the grid (any supplier) is costing you right now and today

![Solar Savings Card and Grid Cost Card, green and red states (demo data)](images/preview.png)

*Italiano più sotto ⬇️*

## What it shows

- A **money counter with five decimals** that moves every second, from the live power (W) and your price per kWh
- A **status line**: on solar and earning X €/h, house on the grid and spending X €/h, grid not in use
- **Green or red**: a light runs around the border, green when things go your way, red when the house is drawing from the grid (Solar Savings) or the grid is idle (Grid Cost)
- The **energy and the price** under the counter, e.g. `9.4 kWh today · 0.2500 €/kWh`
- An optional **second row** of totals (Today, Month, Year or anything you like), which tick along with the main counter
- Tap the card to open the usual Home Assistant details

## The two cards

| Card | Green when | Red when |
|---|---|---|
| `solar-savings-card` | the house runs on solar and uses at least `threshold_w` | `grid_power` shows the house is on the grid: savings stop |
| `grid-cost-card` | the grid is supplying the house: cost is running | the grid is not in use |

Both cards share the same options and the same visual editor.

## Installation

Search for **Energy Money Cards** in HACS / Marketplace and install it:

- **Home Assistant Marketplace (2026.11 and newer):** Settings → Marketplace, search for *Energy Money Cards* and install it.
- **HACS (2026.10 and older):** open HACS, search for *Energy Money Cards* and download it.

**Manual:** copy `energy-money-cards.js` to `/config/www/` and add the resource `/local/energy-money-cards.js` (JavaScript module) in Settings → Dashboards → Resources.

## Configuration

Both cards can be set up from the **visual editor** (Add card → Solar Savings Card / Grid Cost Card), or in YAML.

| Option | Default | Meaning |
|---|---|---|
| `power` | required | Live power sensor in W. Solar Savings: the house load covered by solar. Grid Cost: the power drawn from the grid |
| `grid_power` | none | (Solar Savings) Grid power sensor in W: while it is above `threshold_w` the savings stop and the card turns red |
| `price` | `0` | Price per kWh from your bill |
| `price_entity` | none | An entity with the price per kWh (e.g. an `input_number`); wins over `price` |
| `total` | none | An entity with the money total (e.g. a utility meter or template sensor in €). The counter starts from it |
| `energy` | none | Energy counter in kWh. Shown under the counter; when `total` is not set, the counter is `energy × price` |
| `period` | none | Label after the kWh, e.g. `today` |
| `details` | none | Second row: a list of `{name, entity}` money totals. Add `live: false` to a line that must not tick |
| `grid_name` | `Grid` (`Rete` in Italian) | Name of the grid or supplier, used in the texts |
| `name` | `Solar savings` / `<grid_name> cost` | Title on the card |
| `currency` | `€` | Currency symbol |
| `language` | `en` | `en` or `it` (`lang` works too) |
| `threshold_w` | `15` | Power below this is treated as zero |
| `step_kwh` | `0.1` | The live part between two updates of `total`/`energy` never goes beyond this many kWh, so a stuck sensor cannot run away |
| `icon` | `mdi:piggy-bank` / `mdi:transmission-tower` | Icon |
| `more_info` | `total`, else `energy`, else `power` | Entity opened when you tap the card |

### Solar savings with daily, monthly and yearly totals

```yaml
type: custom:solar-savings-card
power: sensor.house_load_power          # house load covered by solar (W)
grid_power: sensor.grid_power           # power drawn from the grid (W)
price: 0.25                             # € per kWh from your bill
total: sensor.solar_savings_total       # money saved so far (€)
energy: sensor.solar_energy_today       # kWh
period: today
details:
  - name: Today
    entity: sensor.solar_savings_daily
  - name: Month
    entity: sensor.solar_savings_monthly
  - name: Year
    entity: sensor.solar_savings_yearly
```

### Grid cost for today

```yaml
type: custom:grid-cost-card
power: sensor.grid_power                # power drawn from the grid (W)
price_entity: input_number.energy_price # € per kWh
energy: sensor.grid_energy_today        # kWh imported today
period: today
grid_name: Grid
details:
  - name: Month
    entity: sensor.grid_cost_monthly
  - name: Year
    entity: sensor.grid_cost_yearly
```

### The two side by side

```yaml
type: vertical-stack
cards:
  - type: custom:solar-savings-card
    power: sensor.house_load_power
    grid_power: sensor.grid_power
    price: 0.25
    energy: sensor.solar_energy_today
    period: today
  - type: custom:grid-cost-card
    power: sensor.grid_power
    price: 0.25
    energy: sensor.grid_energy_today
    period: today
```

## Good to know

- The cards only **display** money: they do not store anything. The live part between two sensor updates is an estimate (power × price × time); when `total` or `energy` changes, the card starts again from the real value. A smaller value (daily reset) is taken as a reset.
- If the `power` entity does not exist (a typo, a renamed sensor), the card says **Entity not found: `<id>`** (in Italian **Entità non trovata: `<id>`**) and recovers by itself when the entity appears.
- Set `total` or `energy`: without them the counter starts from 0 and the live estimate stops at `step_kwh` worth of money.
- Money totals per day, month and year are easy to make with **Utility Meter** helpers on a money sensor, or with template sensors (`kWh × price`).
- The price is shown with four decimals, the totals with two. Italian uses a decimal comma.
- The cards take the full width of a section (`getGridOptions`), and their size follows the card width.

---

## Italiano

Due schede per Home Assistant che trasformano l'energia in **soldi, in diretta**: il numero sale ogni secondo, come un tassametro.

- **Solar Savings Card** (`custom:solar-savings-card`): quanto ti fa risparmiare il fotovoltaico adesso e in totale
- **Grid Cost Card** (`custom:grid-cost-card`): quanto ti costa la rete (qualsiasi fornitore) adesso e oggi

![Le due schede in italiano (dati di prova)](images/italian.png)

**Installazione:** cerca **Energy Money Cards** in HACS / Marketplace e installala (Impostazioni → Marketplace da Home Assistant 2026.11; con HACS, nelle versioni precedenti, apri HACS e cercala).
Se l'entità `power` non esiste, la scheda scrive «Entità non trovata: `<id>`» e si riprende da sola quando l'entità compare.

**Configurazione:** dall'editor visuale, oppure in YAML:

```yaml
type: custom:solar-savings-card
power: sensor.consumo_casa              # W coperti dal fotovoltaico
grid_power: sensor.potenza_rete         # W presi dalla rete
price: 0.25                             # € al kWh dalla bolletta
energy: sensor.energia_fv_oggi          # kWh
period: oggi
language: it
```

Con `language: it` le scritte sono in italiano e i numeri hanno la virgola. Le opzioni sono le stesse della tabella sopra.

## License

MIT
