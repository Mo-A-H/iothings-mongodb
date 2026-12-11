#!/bin/sh
# Sharding, steps 1-5: build a small sharded cluster for the readings.
# It is separate from replica set iothingsRS (ports 27017-27019) and does not touch it:
#   config server 27100, shard A 27101, shard B 27102, mongos router 27200.
# Each shard is a one-member replica set to keep it light on a laptop; in production
# each shard would have three members, like iothingsRS.
# Run once, from Terminal: sh 17-start-sharded-cluster.sh   (to start it again later: 20-restart-sharded-cluster.sh)

# 1. folders for the config server, the two shards and the logs
mkdir -p ~/iothings-shard/cfg ~/iothings-shard/shardA ~/iothings-shard/shardB ~/iothings-shard/logs

# 2. the config server: records which data lives on which shard
mongod --configsvr --replSet cfgRS --port 27100 --dbpath ~/iothings-shard/cfg --bind_ip localhost --logpath ~/iothings-shard/logs/cfg.log --fork
mongosh --port 27100 --quiet --eval 'rs.initiate({ _id: "cfgRS", configsvr: true, members: [{ _id: 0, host: "localhost:27100" }] })'

# 3. the two shards: each holds part of the data
mongod --shardsvr --replSet shardA --port 27101 --dbpath ~/iothings-shard/shardA --bind_ip localhost --logpath ~/iothings-shard/logs/shardA.log --fork
mongod --shardsvr --replSet shardB --port 27102 --dbpath ~/iothings-shard/shardB --bind_ip localhost --logpath ~/iothings-shard/logs/shardB.log --fork
mongosh --port 27101 --quiet --eval 'rs.initiate({ _id: "shardA", members: [{ _id: 0, host: "localhost:27101" }] })'
mongosh --port 27102 --quiet --eval 'rs.initiate({ _id: "shardB", members: [{ _id: 0, host: "localhost:27102" }] })'

# wait until each of the three has become primary
for p in 27100 27101 27102; do
  until mongosh --port $p --quiet --eval 'db.hello().isWritablePrimary' 2>/dev/null | grep -q true; do sleep 1; done
done

# 4. the mongos router: applications connect here and it sends each query to the right shard
mongos --configdb cfgRS/localhost:27100 --port 27200 --bind_ip localhost --logpath ~/iothings-shard/logs/mongos.log --fork
until mongosh --port 27200 --quiet --eval 'db.adminCommand({ ping: 1 }).ok' 2>/dev/null | grep -q 1; do sleep 1; done

# 5. add the two shards to the cluster and list them (Screenshot 1)
mongosh --port 27200 --quiet --eval '
  sh.addShard("shardA/localhost:27101");
  sh.addShard("shardB/localhost:27102");
  db.getSiblingDB("config").shards.find().forEach(s => print(s._id, s.host));'
