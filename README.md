# IoThings – MongoDB smart-home sensor database

This folder holds all the code used in the report. The scripts in `scripts/` are the commands from the report's code snippets, saved as files. They are numbered in the order they were run. Run in that order, they rebuild the database from nothing and reproduce the results shown in the report.

## What is in each folder

| Folder | Contents | Report |
|---|---|---|
| `app/ingest.js` | MQTT ingestion service: stores each reading and raises alerts | Section 4.11, Snippet 24 |
| `app/simulate.js` | Device simulator: publishes live readings from the six test devices | Section 4.11, Snippet 25 |
| `app/api.js` | REST API (Express); also serves the web interface | Section 5, Snippet 26 |
| `app/public/index.html` | Web interface: a Customer view and an Admin view, using the API | |
| `app/package.json`, `package-lock.json` | The libraries the app uses (mqtt, mongodb, express) | |
| `scripts/` | Replica set, database, data, CRUD, indexes, failover, MQTT, security and sharding, steps 01–21 | Sections 4–5, Appendix A |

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
| 02 | `mongosh --port 27017 scripts/02-init-replica-set.js` | one PRIMARY and two SECONDARY members (Section 4.4) |
| 03 | `mongosh "$RS" scripts/03-create-collections.js` | six collections, deviceReadings as time-series (Section 4.5) |
| 04 | `mongosh "$RS" scripts/04-schema-validation.js` | an invalid device is rejected, naming its four missing fields (Section 4.6) |
| 05 | `mongosh "$RS" scripts/05-seed-reference-data.js` | 4 device types, 2 homes, 5 rooms, 6 devices |
| 06 | `mongosh "$RS" scripts/06-generate-readings.js` | `readings inserted: 155525` (Appendix A) |
| 07 | `mongosh "$RS" scripts/07-generate-alerts.js` | `alerts created: 5` (Appendix A) |
| 08 | `mongosh "$RS" scripts/08-crud-operations.js` | dev-007 created, read, updated, deleted; device count back to 6 (Section 4.8) |
| 09 | `mongosh "$RS" scripts/09-indexes.js` | IXSCAN plan, 3 documents examined and 3 returned (Section 4.9) |
| 10 | `sh scripts/10-failover-test.sh` | a new primary is elected, no readings lost, old primary rejoins (Section 4.10) |
| 11 | `sh scripts/11-mqtt-broker.sh` in a **new tab** (leave it running) | broker listening on port 1883 |
| – | `cd app && node ingest.js` in a **new tab** (leave it running) | connected to iothingsRS and subscribed to `iothings/+/+/+` |
| 12 | `sh scripts/12-test-messages.sh` | two readings stored, ALT-0006 raised, two messages rejected (Section 4.11) |
| – | `cd app && node simulate.js 5 12` | 72 readings published; smoke in round 6 raises ALT-0007 (Section 4.11) |
| – | `cd app && node api.js` in a **new tab** | API on http://127.0.0.1:3000; test the endpoints in Table 8 with Postman or curl (Sections 5.1–5.2) |
| – | open **http://127.0.0.1:3000** in a browser | the web interface (see below) |
| 13 | stop the API and ingestion service (Ctrl+C), then `mongosh "$RS" scripts/13-users-and-roles.js` | asks for four passwords; lists the four users (Section 5.3) |
| 14 | `sh scripts/14-enable-authentication.sh` | members restarted with `--keyFile`; a connection without a login is refused (Section 5.3) |
| 15 | `sh scripts/15-start-ingest.sh` in a new tab | asks for the ingestService password, then runs as that user (Section 5.3); connects through the mongos router once step 17 has been run |
| 16 | `sh scripts/16-start-api.sh` in a new tab | asks for the apiService password, then runs as that user (Section 5.3); connects through the mongos router once step 17 has been run |
| 17 | stop the API and ingestion service (Ctrl+C), back up with `cp -R ~/iothings-rs ~/iothings-rs-backup`, then `sh scripts/17-start-sharded-cluster.sh` | iothingsRS restarted as shard 1, new replica set iothingsRS2 as shard 2, config server and mongos router started; asks for the four passwords; both shards listed (Section 4.12) |
| 18 | `sh scripts/18-shard-readings.sh` | the existing `deviceReadings` sharded on a hashed `deviceId` and split across both shards; every reading still counted through the router |
| 19 | `sh scripts/19-show-distribution.sh` | four devices on one shard and two on the other; a one-device query visits one shard, a query across devices visits both (Section 4.12) |

To repeat the end-to-end test (Section 5.3), publish a reading above 28 °C:

```
mosquitto_pub -h 127.0.0.1 -t "iothings/home-001/room-001/dev-001" -m '{"metric":"temperature","value":29.8}'
```

The ingestion service stores it and raises the next alert, and `GET /homes/home-001/alerts?acknowledged=false` returns it.

To log in as the analyst (read-only, Section 5.3):

```
mongosh "mongodb://localhost:27017,localhost:27018,localhost:27019/iothings?replicaSet=iothingsRS&authSource=admin" -u analyst
```

After step 17, log in through the router instead: `mongosh "mongodb://localhost:27040/iothings?authSource=admin" -u analyst`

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
- The API has no login yet (Section 5.5). Choosing the customer stands in for signing in, and the Admin view is not protected.

## Sharding (steps 17–21)

Step 17 turns replica set `iothingsRS` into the first shard of a sharded cluster and adds a second three-member replica set as the second shard. Both shards are replica sets, so each keeps three copies of its data.

| Part | Name | Ports | What it does |
| --- | --- | --- | --- |
| Shard 1 | `iothingsRS` | 27017–27019 | The existing replica set and its data |
| Shard 2 | `iothingsRS2` | 27027–27029 | A new three-member replica set |
| Config server | `iothingsCfg` | 27030 | Records which data lives on which shard |
| Router | `mongos` | 27040 | Applications, Compass and mongosh connect here; it sends each query to the right shard |

- The readings are sharded on a **hashed device ID**: each device's readings stay together on one shard, and the devices spread across both shards. In a time-series collection the shard key is shown as `{ meta: 'hashed' }`, because the metaField (`deviceId`) is stored as `meta`.
- The readings already existed, so step 18 splits the hash range in half and moves one half to `iothingsRS2`. MongoDB deletes the moved copies from `iothingsRS` after about 15 minutes; until then step 19 shows them as orphaned, and queries ignore them.
- Once `iothingsRS` is a shard, MongoDB refuses direct connections to it. Connect to the router instead: `mongodb://localhost:27040/?authSource=admin`. Step 17 creates the four users on the cluster with the same roles as step 13.
- Every member, the config server and the router use the key file from step 14, so authentication stays on.
- The config server is a one-member replica set, to keep it light on a laptop; in production it would have three members. For the same reason, `mongos` warns that it is running with fewer than 3 config servers; that warning is expected here.
- To start the cluster again after stopping: `sh scripts/20-restart-sharded-cluster.sh` (it starts the config server first, which the shards wait for). To stop it: `sh scripts/21-stop-sharded-cluster.sh`.
- For the full cluster overview: `mongosh "mongodb://localhost:27040/?authSource=admin" -u iothingsAdmin --eval 'sh.status()'`.

## Notes

- **Run once, from an empty start.** Steps 02–07 and 13 create things that already exist on a second run. To start again: `pkill mongod`, then `rm -rf ~/iothings-rs`, then go back to step 01.
- **Dates.** Step 06 generates the 90 days up to the time it is run, so dates differ from the report, which ran in November 2026. The counts are the same. The API's readings and summary endpoints cover the last 24 hours unless given `from` and `to` dates, for example `?metric=temperature&interval=day&from=2026-12-01&to=2026-12-08`.
- **Passwords.** None are stored in any file. mongosh asks for them with `passwordPrompt()`, and the start scripts read them without showing them. If a password contains `@`, `:` or `/`, it must be URL-encoded in a connection string.
- **After authentication is on**, the members must always be started with `--keyFile`. Use the three `mongod` lines in step 14.
- **Shutting down.** Press Ctrl+C in the broker, ingestion and API tabs, then `pkill mongod` (or, after step 17, `sh scripts/21-stop-sharded-cluster.sh`).
- **Report vs script differences:**
  - The report typed `use iothings` and `use admin` in mongosh. Script files cannot use `use`, so they use the equivalent `db = db.getSiblingDB(...)`.
  - The read queries are wrapped in `printjson()` so that their results are shown.
  - The failover script finds whichever member is primary, where the report stopped port 27019 by hand.
- **Testing.** The whole sequence, including the sharding steps, was tested from an empty start on Linux with MongoDB 8.0.23, mongosh 2.12.0, Mosquitto 2.0.20 and Node.js 22. It was originally run on macOS with MongoDB 8.0 (Homebrew).
