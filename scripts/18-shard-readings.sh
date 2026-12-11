#!/bin/sh
# Sharding, steps 6-7: shard the readings by device ID, then load the same test data
# as the replica set (scripts 05 and 06) through the mongos router.
# Run after 17: sh 18-shard-readings.sh
cd "$(dirname "$0")" || exit 1

# 6. create deviceReadings as a sharded time-series collection. "hashed" scrambles each device ID
#    to choose its shard, so each device's readings stay together and devices spread evenly.
mongosh --port 27200 --quiet --eval '
  printjson(sh.shardCollection("iothings.deviceReadings", { deviceId: "hashed" }, false,
    { timeseries: { timeField: "timestamp", metaField: "deviceId", granularity: "minutes" } }));'

# 7. the reference data and the 155,525 readings, written through the router
mongosh --port 27200 --quiet 05-seed-reference-data.js
mongosh --port 27200 --quiet 06-generate-readings.js
