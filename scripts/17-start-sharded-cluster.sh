#!/bin/sh
# Sharding, steps 1-6: turn replica set iothingsRS into the first shard of a sharded cluster
# and add a second three-member replica set as the second shard.
#   shard 1: iothingsRS   ports 27017-27019 (the existing replica set and its data)
#   shard 2: iothingsRS2  ports 27027-27029 (new)
#   config server: iothingsCfg  port 27030
#   mongos router:              port 27040  <- Compass, the API and ingestion connect here
# Every member uses the same key file as iothingsRS, so authentication stays on.
# Run once, from Terminal: sh 17-start-sharded-cluster.sh   (to start it again later: 20-restart-sharded-cluster.sh)
# Back up first, with the servers stopped: cp -R ~/iothings-rs ~/iothings-rs-backup
KEY=~/iothings-rs/keyfile
printf "Password for iothingsAdmin: "; read -s ADMIN_PW; echo

# 1. restart the three iothingsRS members as a shard (--shardsvr); the data stays where it is
pkill mongos; pkill mongod
while pgrep mongod >/dev/null; do sleep 1; done
mongod --shardsvr --replSet iothingsRS --port 27017 --dbpath ~/iothings-rs/db1 --bind_ip localhost --logpath ~/iothings-rs/logs/db1.log --fork --keyFile $KEY
mongod --shardsvr --replSet iothingsRS --port 27018 --dbpath ~/iothings-rs/db2 --bind_ip localhost --logpath ~/iothings-rs/logs/db2.log --fork --keyFile $KEY
mongod --shardsvr --replSet iothingsRS --port 27019 --dbpath ~/iothings-rs/db3 --bind_ip localhost --logpath ~/iothings-rs/logs/db3.log --fork --keyFile $KEY

# 2. the second shard: a new three-member replica set, iothingsRS2
mkdir -p ~/iothings-rs2/db1 ~/iothings-rs2/db2 ~/iothings-rs2/db3 ~/iothings-rs2/logs
mongod --shardsvr --replSet iothingsRS2 --port 27027 --dbpath ~/iothings-rs2/db1 --bind_ip localhost --logpath ~/iothings-rs2/logs/db1.log --fork --keyFile $KEY
mongod --shardsvr --replSet iothingsRS2 --port 27028 --dbpath ~/iothings-rs2/db2 --bind_ip localhost --logpath ~/iothings-rs2/logs/db2.log --fork --keyFile $KEY
mongod --shardsvr --replSet iothingsRS2 --port 27029 --dbpath ~/iothings-rs2/db3 --bind_ip localhost --logpath ~/iothings-rs2/logs/db3.log --fork --keyFile $KEY
mongosh --port 27027 --quiet --eval 'rs.initiate({ _id: "iothingsRS2", members: [{ _id: 0, host: "localhost:27027" }, { _id: 1, host: "localhost:27028" }, { _id: 2, host: "localhost:27029" }] })'

# 3. the config server: records which data lives on which shard
mkdir -p ~/iothings-cfg/db ~/iothings-cfg/logs
mongod --configsvr --replSet iothingsCfg --port 27030 --dbpath ~/iothings-cfg/db --bind_ip localhost --logpath ~/iothings-cfg/logs/cfg.log --fork --keyFile $KEY
mongosh --port 27030 --quiet --eval 'rs.initiate({ _id: "iothingsCfg", configsvr: true, members: [{ _id: 0, host: "localhost:27030" }] })'

# wait until each replica set has a primary
for s in "iothingsRS/localhost:27017,localhost:27018,localhost:27019" "iothingsRS2/localhost:27027,localhost:27028,localhost:27029" "iothingsCfg/localhost:27030"; do
  set=${s%%/*}; hosts=${s#*/}
  until mongosh "mongodb://$hosts/?replicaSet=$set" --quiet --eval 'db.hello().isWritablePrimary' 2>/dev/null | grep -q true; do sleep 1; done
done

# 4. the mongos router: applications connect here and it sends each query to the right shard
mongos --configdb iothingsCfg/localhost:27030 --port 27040 --bind_ip localhost --logpath ~/iothings-cfg/logs/mongos.log --fork --keyFile $KEY
until mongosh --port 27040 --quiet --eval 'db.adminCommand({ ping: 1 }).ok' 2>/dev/null | grep -q 1; do sleep 1; done

# 5. the cluster's administrator (the first user can be created from localhost), then add both shards (Screenshot 1)
ADMIN_PW="$ADMIN_PW" mongosh --port 27040 --quiet --eval 'db.getSiblingDB("admin").createUser({ user: "iothingsAdmin", pwd: process.env.ADMIN_PW, roles: ["root"] })'
mongosh "mongodb://localhost:27040/?authSource=admin" -u iothingsAdmin -p "$ADMIN_PW" --quiet --eval '
  sh.addShard("iothingsRS/localhost:27017,localhost:27018,localhost:27019");
  sh.addShard("iothingsRS2/localhost:27027,localhost:27028,localhost:27029");
  db.getSiblingDB("config").shards.find().forEach(s => print(s._id, s.host));'

# 6. the role and the three service users, now held by the cluster (same as 13-users-and-roles.js)
printf "Password for ingestService: "; read -s INGEST_PW; echo
printf "Password for apiService: ";    read -s API_PW; echo
printf "Password for analyst: ";       read -s ANALYST_PW; echo
INGEST_PW="$INGEST_PW" API_PW="$API_PW" ANALYST_PW="$ANALYST_PW" \
mongosh "mongodb://localhost:27040/?authSource=admin" -u iothingsAdmin -p "$ADMIN_PW" --quiet --eval '
  db.getSiblingDB("iothings").createRole({ role: "ingestWriter", privileges: [
    { resource: { db: "iothings", collection: "devices" },        actions: ["find"] },
    { resource: { db: "iothings", collection: "rooms" },          actions: ["find"] },
    { resource: { db: "iothings", collection: "deviceTypes" },    actions: ["find"] },
    { resource: { db: "iothings", collection: "deviceReadings" }, actions: ["insert"] },
    { resource: { db: "iothings", collection: "alerts" },         actions: ["find", "insert"] },
    { resource: { db: "iothings", collection: "counters" },       actions: ["find", "insert", "update"] } ], roles: [] });
  const admin = db.getSiblingDB("admin");
  admin.createUser({ user: "ingestService", pwd: process.env.INGEST_PW,  roles: [{ role: "ingestWriter", db: "iothings" }] });
  admin.createUser({ user: "apiService",    pwd: process.env.API_PW,     roles: [{ role: "readWrite", db: "iothings" }] });
  admin.createUser({ user: "analyst",       pwd: process.env.ANALYST_PW, roles: [{ role: "read", db: "iothings" }] });
  print("users:", admin.getUsers().users.map(u => u.user).join(", "));'
