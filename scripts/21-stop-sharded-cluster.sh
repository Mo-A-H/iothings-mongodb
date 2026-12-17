#!/bin/sh
# Stop the sharded cluster: the router first, then the shards and the config server.
# The data is kept; start it again with 20-restart-sharded-cluster.sh.
# Run: sh 21-stop-sharded-cluster.sh
pkill mongos
while pgrep mongos >/dev/null; do sleep 1; done
pkill mongod
while pgrep mongod >/dev/null; do sleep 1; done
echo "Sharded cluster stopped."
