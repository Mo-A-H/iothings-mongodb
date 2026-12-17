#!/bin/sh
# Start the sharded cluster again after it was stopped (the data is kept).
# Run: sh 20-restart-sharded-cluster.sh
KEY=~/iothings-rs/keyfile
# the config server first: shards that belong to a cluster wait for it while they start
mongod --configsvr --replSet iothingsCfg --port 27030 --dbpath ~/iothings-cfg/db --bind_ip localhost --logpath ~/iothings-cfg/logs/cfg.log --fork --keyFile $KEY
until mongosh --port 27030 --quiet --eval 'db.hello().isWritablePrimary' 2>/dev/null | grep -q true; do sleep 1; done
# then the two shards
mongod --shardsvr --replSet iothingsRS --port 27017 --dbpath ~/iothings-rs/db1 --bind_ip localhost --logpath ~/iothings-rs/logs/db1.log --fork --keyFile $KEY
mongod --shardsvr --replSet iothingsRS --port 27018 --dbpath ~/iothings-rs/db2 --bind_ip localhost --logpath ~/iothings-rs/logs/db2.log --fork --keyFile $KEY
mongod --shardsvr --replSet iothingsRS --port 27019 --dbpath ~/iothings-rs/db3 --bind_ip localhost --logpath ~/iothings-rs/logs/db3.log --fork --keyFile $KEY
mongod --shardsvr --replSet iothingsRS2 --port 27027 --dbpath ~/iothings-rs2/db1 --bind_ip localhost --logpath ~/iothings-rs2/logs/db1.log --fork --keyFile $KEY
mongod --shardsvr --replSet iothingsRS2 --port 27028 --dbpath ~/iothings-rs2/db2 --bind_ip localhost --logpath ~/iothings-rs2/logs/db2.log --fork --keyFile $KEY
mongod --shardsvr --replSet iothingsRS2 --port 27029 --dbpath ~/iothings-rs2/db3 --bind_ip localhost --logpath ~/iothings-rs2/logs/db3.log --fork --keyFile $KEY
for s in "iothingsRS/localhost:27017,localhost:27018,localhost:27019" "iothingsRS2/localhost:27027,localhost:27028,localhost:27029" "iothingsCfg/localhost:27030"; do
  set=${s%%/*}; hosts=${s#*/}
  until mongosh "mongodb://$hosts/?replicaSet=$set" --quiet --eval 'db.hello().isWritablePrimary' 2>/dev/null | grep -q true; do sleep 1; done
done
mongos --configdb iothingsCfg/localhost:27030 --port 27040 --bind_ip localhost --logpath ~/iothings-cfg/logs/mongos.log --fork --keyFile $KEY
until mongosh --port 27040 --quiet --eval 'db.adminCommand({ ping: 1 }).ok' 2>/dev/null | grep -q 1; do sleep 1; done
echo "Sharded cluster running. Connect to the router: mongodb://localhost:27040/?authSource=admin"
