#!/bin/sh
# Sharding, steps 7-8: shard the existing readings by a hashed device ID and spread them over both shards.
# Run after 17: sh 18-shard-readings.sh
printf "Password for iothingsAdmin: "; read -s ADMIN_PW; echo
mongosh "mongodb://localhost:27040/?authSource=admin" -u iothingsAdmin -p "$ADMIN_PW" --quiet --eval '
  const d = db.getSiblingDB("iothings");
  // 7. a hashed index on the shard key, then shard the time-series collection on it.
  //    "hashed" scrambles each device ID, so each device stays on one shard and devices spread evenly.
  d.deviceReadings.createIndex({ deviceId: "hashed" });
  printjson(sh.shardCollection("iothings.deviceReadings", { deviceId: "hashed" }).ok);
  // 8. the readings already existed, so they start in one chunk on iothingsRS. Split the hash range
  //    in half and move the upper half to iothingsRS2. Time-series data lives in the buckets
  //    collection, where the device ID is stored as "meta".
  const ns = "iothings.system.buckets.deviceReadings";
  printjson(sh.splitAt(ns, { meta: NumberLong("0") }).ok);
  printjson(db.adminCommand({ moveRange: ns, min: { meta: NumberLong("0") }, toShard: "iothingsRS2" }).ok);
  print("readings through the router:", d.deviceReadings.countDocuments());'
