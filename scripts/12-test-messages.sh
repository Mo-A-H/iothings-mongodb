#!/bin/sh
# Report Section 4.11, Snippet 16: four test messages for the ingestion service (app/ingest.js).
# Expected (Figure 22): the first two are stored, 31.2 raises an R-TEMP-HIGH alert,
# the third is rejected as invalid JSON and the fourth as an unknown device.
mosquitto_pub -h 127.0.0.1 -t "iothings/home-001/room-001/dev-001" -m '{"metric":"temperature","value":21.4}'
mosquitto_pub -h 127.0.0.1 -t "iothings/home-001/room-001/dev-001" -m '{"metric":"temperature","value":31.2}'
mosquitto_pub -h 127.0.0.1 -t "iothings/home-001/room-001/dev-001" -m 'not json'
mosquitto_pub -h 127.0.0.1 -t "iothings/home-009/room-099/dev-999" -m '{"metric":"temperature","value":20}'
