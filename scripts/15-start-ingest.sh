#!/bin/sh
# Report Section 5.3, Snippet 20: start app/ingest.js as its own database user, ingestService.
# The password is read without being shown and passed in the connection string, so it is
# never stored in the code. Run from this folder after step 14: sh 15-start-ingest.sh
# (Before authentication is on, the service can simply be started with: cd ../app && node ingest.js)
# In zsh, as in the report, the read line can also be written: read -s "INGEST_PW?Password for ingestService: "
printf "Password for ingestService: "
stty -echo 2>/dev/null; read INGEST_PW; stty echo 2>/dev/null; echo
cd "$(dirname "$0")/../app" || exit 1
# After 17-start-sharded-cluster.sh, iothingsRS is a shard and refuses direct connections,
# so the service connects through the mongos router (port 27040) whenever it is running.
if mongosh --port 27040 --quiet --eval 'db.adminCommand({ ping: 1 }).ok' 2>/dev/null | grep -q 1; then
  HOSTS="localhost:27040/?authSource=admin"
else
  HOSTS="localhost:27017,localhost:27018,localhost:27019/?replicaSet=iothingsRS&authSource=admin"
fi
MONGO_URI="mongodb://ingestService:${INGEST_PW}@$HOSTS" node ingest.js
