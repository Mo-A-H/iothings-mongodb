#!/bin/sh
# Stop the sharded cluster: the router first, then the shards, then the config server.
# A "connection closed" message for each is normal. It does not stop replica set iothingsRS.
# Run: sh 21-stop-sharded-cluster.sh
for p in 27200 27101 27102 27100; do
  mongosh --port $p --quiet --eval 'db.getSiblingDB("admin").shutdownServer()'
done
