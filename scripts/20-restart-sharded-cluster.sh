#!/bin/sh
# Start the sharded cluster again after it was stopped (the data is kept).
# Run: sh 20-restart-sharded-cluster.sh
mongod --configsvr --replSet cfgRS --port 27100 --dbpath ~/iothings-shard/cfg --bind_ip localhost --logpath ~/iothings-shard/logs/cfg.log --fork
mongod --shardsvr --replSet shardA --port 27101 --dbpath ~/iothings-shard/shardA --bind_ip localhost --logpath ~/iothings-shard/logs/shardA.log --fork
mongod --shardsvr --replSet shardB --port 27102 --dbpath ~/iothings-shard/shardB --bind_ip localhost --logpath ~/iothings-shard/logs/shardB.log --fork
for p in 27100 27101 27102; do
  until mongosh --port $p --quiet --eval 'db.hello().isWritablePrimary' 2>/dev/null | grep -q true; do sleep 1; done
done
mongos --configdb cfgRS/localhost:27100 --port 27200 --bind_ip localhost --logpath ~/iothings-shard/logs/mongos.log --fork
until mongosh --port 27200 --quiet --eval 'db.adminCommand({ ping: 1 }).ok' 2>/dev/null | grep -q 1; do sleep 1; done
mongosh --port 27200 --quiet --eval 'print("readings:", db.getSiblingDB("iothings").deviceReadings.countDocuments())'
