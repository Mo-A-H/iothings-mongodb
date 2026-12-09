# IoThings – code for the CMP6233 report (student 23214034)

This folder holds all the code used in the report. The scripts in `scripts/` are the commands from the report's code snippets, saved as files. They are numbered in the order they were run. Run in that order, they rebuild the database from nothing and reproduce the results shown in the report.

## What is in each folder

| Folder | Contents | Report |
|---|---|---|
| `app/ingest.js` | MQTT ingestion service: stores each reading and raises alerts | Section 4.11, Snippet 24 |
| `app/simulate.js` | Device simulator: publishes live readings from the six test devices | Section 4.11, Snippet 25 |
| `app/api.js` | REST API (Express); also serves the web interface | Section 5, Snippet 26 |
| `app/public/index.html` | Web interface: a Customer view and an Admin view, using the API | |
| `app/package.json`, `package-lock.json` | The libraries the app uses (mqtt, mongodb, express) | |
| `scripts/` | Replica set, database, data, CRUD, indexes, failover, MQTT and security, steps 01–16 | Snippets 1–23 |

`node_modules` is not included; step 0 below reinstalls it.

## What you need

- MongoDB Community Server 8.0 and mongosh 2.x
- Node.js 20 or later (the report used Node.js 26)
- Mosquitto 2 (MQTT broker)
- macOS or Linux. On a Mac with Homebrew: `brew tap mongodb/brew && brew install mongodb-community@8.0 mongosh mosquitto node`

## How to run it

Open Terminal in this folder. Every mongosh script after step 02 is run against the whole replica set, using the connection string from Snippet 4:

```
RS="mongodb://localhost:27017,localhost:27018,localhost:27019/?replicaSet=iothingsRS"
```

| Step | Command | Expected result (report figure) |
|---|---|---|
| 0 | `cd app && npm install && cd ..` | mqtt, mongodb and express installed |
| 01 | `sh scripts/01-start-replica-set.sh` | three members started on ports 27017–27019 |
| 02 | `mongosh --port 27017 scripts/02-init-replica-set.js` | one PRIMARY and two SECONDARY members (Figure 3) |
| 03 | `mongosh "$RS" scripts/03-create-collections.js` | six collections, deviceReadings as time-series (Figures 4–5) |
| 04 | `mongosh "$RS" scripts/04-schema-validation.js` | an invalid device is rejected, naming its four missing fields (Figure 6) |
| 05 | `mongosh "$RS" scripts/05-seed-reference-data.js` | 4 device types, 2 homes, 5 rooms, 6 devices |
| 06 | `mongosh "$RS" scripts/06-generate-readings.js` | `readings inserted: 155525` (Figure 40) |
| 07 | `mongosh "$RS" scripts/07-generate-alerts.js` | `alerts created: 5` (Figure 41) |
| 08 | `mongosh "$RS" scripts/08-crud-operations.js` | dev-007 created, read, updated, deleted; device count back to 6 (Figures 12–15) |
| 09 | `mongosh "$RS" scripts/09-indexes.js` | IXSCAN plan, 3 documents examined and 3 returned (Figure 18) |
| 10 | `sh scripts/10-failover-test.sh` | a new primary is elected, no readings lost, old primary rejoins (Figures 19–20) |
| 11 | `sh scripts/11-mqtt-broker.sh` in a **new tab** (leave it running) | broker listening on port 1883 |
| – | `cd app && node ingest.js` in a **new tab** (leave it running) | connected to iothingsRS and subscribed to `iothings/+/+/+` |
| 12 | `sh scripts/12-test-messages.sh` | two readings stored, ALT-0006 raised, two messages rejected (Figure 22) |
| – | `cd app && node simulate.js 5 12` | 72 readings published; smoke in round 6 raises ALT-0007 (Figures 23–24) |
| – | `cd app && node api.js` in a **new tab** | API on http://127.0.0.1:3000; test the endpoints in Table 8 with Postman or curl (Figures 25–34) |
| – | open **http://127.0.0.1:3000** in a browser | the web interface (see below) |
| 13 | stop the API and ingestion service (Ctrl+C), then `mongosh "$RS" scripts/13-users-and-roles.js` | asks for four passwords; lists the four users (Figure 35) |
| 14 | `sh scripts/14-enable-authentication.sh` | members restarted with `--keyFile`; a connection without a login is refused (Figure 36) |
| 15 | `sh scripts/15-start-ingest.sh` in a new tab | asks for the ingestService password, then runs as that user (Figure 38) |
| 16 | `sh scripts/16-start-api.sh` in a new tab | asks for the apiService password, then runs as that user (Figure 38) |

To repeat the end-to-end test (Figure 39), publish a reading above 28 °C:

```
mosquitto_pub -h 127.0.0.1 -t "iothings/home-001/room-001/dev-001" -m '{"metric":"temperature","value":29.8}'
```

The ingestion service stores it and raises the next alert, and `GET /homes/home-001/alerts?acknowledged=false` returns it.

To log in as the analyst (read-only, Figure 37):

```
mongosh "mongodb://localhost:27017,localhost:27018,localhost:27019/iothings?replicaSet=iothingsRS&authSource=admin" -u analyst
```

## Web interface

`api.js` serves a web page at http://127.0.0.1:3000. It works only while the API is running, and only on the same computer.

- **Customer view:**
  - Choose a customer account.
  - See that home's alerts and acknowledge them.
  - See each device's latest reading, grouped by room.
  - Change a device's settings: thermostat target temperature, light brightness, door auto-lock time.
  - Open a device's history chart, with daily or hourly average, minimum and maximum over chosen dates.
- **Admin view:**
  - All homes with their room, device and open-alert counts.
  - Unacknowledged alerts across every home.
  - Every device, with its latest reading and settings; delete a device.
  - A form to register a new device, which the database's schema validation checks.
- The page refreshes itself (customer every 10 s, admin every 15 s). Run `node simulate.js` alongside it to watch readings and alerts arrive live.
- The page uses only the API. It adds two read-only endpoints: `GET /homes` (homes with counts) and `GET /device-types` (types and alert rules).
- The API has no login yet (Section 5.4). Choosing the customer stands in for signing in, and the Admin view is not protected.

## Notes

- **Run once, from an empty start.** Steps 02–07 and 13 create things that already exist on a second run. To start again: `pkill mongod`, then `rm -rf ~/iothings-rs`, then go back to step 01.
- **Dates.** Step 06 generates the 90 days up to the time it is run, so dates differ from the report, which ran in November 2026. The counts are the same. The API's readings and summary endpoints cover the last 24 hours unless given `from` and `to` dates, for example `?metric=temperature&interval=day&from=2026-12-01&to=2026-12-08`.
- **Passwords.** None are stored in any file. mongosh asks for them with `passwordPrompt()`, and the start scripts read them without showing them. If a password contains `@`, `:` or `/`, it must be URL-encoded in a connection string.
- **After authentication is on**, the members must always be started with `--keyFile`. Use the three `mongod` lines in step 14.
- **Shutting down.** Press Ctrl+C in the broker, ingestion and API tabs, then run `pkill mongod`.
- **Report vs script differences:**
  - The report typed `use iothings` and `use admin` in mongosh. Script files cannot use `use`, so they use the equivalent `db = db.getSiblingDB(...)`.
  - The read queries are wrapped in `printjson()` so that their results are shown.
  - The failover script finds whichever member is primary, where the report stopped port 27019 by hand.
- **Testing.** The whole sequence was tested from an empty start on Linux with MongoDB 8.0.23, mongosh 2.12.0, Mosquitto 2.0.20 and Node.js 22. It was originally run on macOS with MongoDB 8.0 (Homebrew).
