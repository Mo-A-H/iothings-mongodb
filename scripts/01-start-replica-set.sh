#!/bin/sh
# Report Section 4.4, Snippets 1-2: start the three members of replica set iothingsRS.
# Run in Terminal (not mongosh): sh 01-start-replica-set.sh
# On a Mac the Homebrew MongoDB service is stopped first so it does not hold port 27017.
if command -v brew >/dev/null 2>&1; then brew services stop mongodb-community@8.0; fi
mkdir -p ~/iothings-rs/db1 ~/iothings-rs/db2 ~/iothings-rs/db3 ~/iothings-rs/logs

mongod --replSet iothingsRS --port 27017 --dbpath ~/iothings-rs/db1 --bind_ip localhost --logpath ~/iothings-rs/logs/db1.log --fork
mongod --replSet iothingsRS --port 27018 --dbpath ~/iothings-rs/db2 --bind_ip localhost --logpath ~/iothings-rs/logs/db2.log --fork
mongod --replSet iothingsRS --port 27019 --dbpath ~/iothings-rs/db3 --bind_ip localhost --logpath ~/iothings-rs/logs/db3.log --fork
