#!/bin/sh
# Sharding, steps 9-11: show how the readings are spread across the two shards.
# Run after 18: sh 19-show-distribution.sh   (the full overview is sh.status() through the router)
printf "Password for iothingsAdmin: "; read -s ADMIN_PW; echo
mongosh "mongodb://localhost:27040/?authSource=admin" -u iothingsAdmin -p "$ADMIN_PW" --quiet --eval '
  // 9. the shards, and how much each owns (Screenshot 2). Time-series readings are stored in buckets.
  db.getSiblingDB("config").shards.find().forEach(s => print("shard:", s._id, s.host));
  db.getSiblingDB("admin").aggregate([{ $shardedDataDistribution: {} },
    { $match: { ns: "iothings.system.buckets.deviceReadings" } }]).next().shards
    .forEach(s => print(s.shardName, "buckets:", s.numOwnedDocuments, "orphaned:", s.numOrphanedDocs));

  // 10. which shard holds each device, and how many readings it has (Screenshot 3)
  const r = db.getSiblingDB("iothings").deviceReadings;
  r.distinct("deviceId").sort().forEach(dv =>
    print(dv, "->", Object.keys(r.find({ deviceId: dv }).explain().shards).join(", "), r.countDocuments({ deviceId: dv })));
  print("total through the router:", r.countDocuments());

  // 11. a query for one device visits only its shard; a query across devices visits both (Screenshot 4)
  print("one device  ->", Object.keys(r.find({ deviceId: "dev-004" }).explain().shards).join(", "));
  print("all devices ->", Object.keys(r.find({ metric: "temperature" }).explain().shards).join(", "));'
