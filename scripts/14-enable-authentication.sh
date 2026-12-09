#!/bin/sh
# Report Section 5.3, Snippet 19: create the key file and restart the members with --keyFile,
# which turns on authentication between the members and for every client.
# Run in Terminal after 13-users-and-roles.js: sh 14-enable-authentication.sh
# From now on, always start the members with these three commands (they need --keyFile).
if [ ! -f ~/iothings-rs/keyfile ]; then
  openssl rand -base64 756 > ~/iothings-rs/keyfile
  chmod 400 ~/iothings-rs/keyfile
fi
pkill mongod
while pgrep mongod >/dev/null; do sleep 1; done     # wait until all three have stopped

mongod --replSet iothingsRS --port 27017 --dbpath ~/iothings-rs/db1 --bind_ip localhost --logpath ~/iothings-rs/logs/db1.log --fork --keyFile ~/iothings-rs/keyfile
mongod --replSet iothingsRS --port 27018 --dbpath ~/iothings-rs/db2 --bind_ip localhost --logpath ~/iothings-rs/logs/db2.log --fork --keyFile ~/iothings-rs/keyfile
mongod --replSet iothingsRS --port 27019 --dbpath ~/iothings-rs/db3 --bind_ip localhost --logpath ~/iothings-rs/logs/db3.log --fork --keyFile ~/iothings-rs/keyfile

# log in as the administrator afterwards with:
#   mongosh "mongodb://localhost:27017,localhost:27018,localhost:27019/?replicaSet=iothingsRS&authSource=admin" -u iothingsAdmin
