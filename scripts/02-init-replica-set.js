// Report Section 4.4, Snippet 3: initiate the replica set (run once, the first time only).
// Run: mongosh --port 27017 02-init-replica-set.js
rs.initiate({
  _id: "iothingsRS",
  members: [
    { _id: 0, host: "localhost:27017" },
    { _id: 1, host: "localhost:27018" },
    { _id: 2, host: "localhost:27019" }
  ]
});

// wait until the members have elected a primary, then show who is who (Figure 3)
while (!rs.status().members.some(m => m.stateStr === "PRIMARY")) sleep(1000);
rs.status().members.forEach(m => print(m.name + "  " + m.stateStr));
