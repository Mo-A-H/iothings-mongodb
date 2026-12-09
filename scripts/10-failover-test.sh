#!/bin/sh
# Report Section 4.10, Snippet 13: stop the primary, check the set elects a new one and
# no data is lost, then restart the stopped member. Run in Terminal: sh 10-failover-test.sh
# In the report the primary was on port 27019; this finds whichever member is primary now.
RS="mongodb://localhost:27017,localhost:27018,localhost:27019/iothings?replicaSet=iothingsRS"
PRIMARY=$(mongosh "$RS" --quiet --eval 'db.hello().primary')
PORT=${PRIMARY##*:}
N=$((PORT - 27016))
echo "Current primary: $PRIMARY - stopping it"

# stop the primary
mongosh --port "$PORT" --quiet --eval 'db.getSiblingDB("admin").shutdownServer()'   # a "connection closed" error here is expected
sleep 15

# check the members and the data (Figure 19)
mongosh "$RS" --quiet --eval '
  rs.status().members.map(m => m.name + "  " + m.stateStr).forEach(s => print(s));
  print("readings:", db.deviceReadings.countDocuments());'

# restart the stopped member; it rejoins as a secondary (Figure 20)
mongod --replSet iothingsRS --port "$PORT" --dbpath ~/iothings-rs/db$N --bind_ip localhost --logpath ~/iothings-rs/logs/db$N.log --fork
sleep 10
mongosh "$RS" --quiet --eval 'rs.status().members.forEach(m => print(m.name + "  " + m.stateStr))'
