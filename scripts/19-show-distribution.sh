#!/bin/sh
# Sharding, steps 8-10: show how the readings are spread across the shards.
# Run after 18: sh 19-show-distribution.sh   (the full overview is: mongosh --port 27200 --eval 'sh.status()')

# 8. what each shard owns, from the cluster overview (Screenshot 2)
mongosh --port 27200 --quiet --eval '
  db.getSiblingDB("config").shards.find().forEach(s => print("shard:", s._id, s.host));
  printjson(db.getSiblingDB("admin").aggregate([{ $shardedDataDistribution: {} },
    { $match: { ns: "iothings.system.buckets.deviceReadings" } }]).toArray());'

# 9. which devices each shard holds, and how many readings (Screenshot 3).
#    Time-series readings are stored in buckets; control.count is the number of readings in each.
for p in 27101 27102; do
  echo "--- shard on port $p"
  mongosh --port $p --quiet --eval '
    db.getSiblingDB("iothings").system.buckets.deviceReadings.aggregate([
      { $group: { _id: "$meta", readings: { $sum: "$control.count" } } }, { $sort: { _id: 1 } }
    ]).forEach(d => print(d._id, d.readings));'
done
mongosh --port 27200 --quiet --eval 'print("--- total through the router:", db.getSiblingDB("iothings").deviceReadings.countDocuments())'

# 10. a query for one device visits only its shard; a query across devices visits both (Screenshot 4)
mongosh --port 27200 --quiet --eval '
  const r = db.getSiblingDB("iothings").deviceReadings;
  print("one device  ->", Object.keys(r.find({ deviceId: "dev-004" }).explain().shards).join(", "));
  print("all devices ->", Object.keys(r.find({ metric: "temperature" }).explain().shards).join(", "));'
