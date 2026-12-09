// Report Section 4.5, Snippet 5: create the iothings database and its collections.
// Every script from here on is run against the whole replica set (Snippet 4):
//   mongosh "mongodb://localhost:27017,localhost:27018,localhost:27019/?replicaSet=iothingsRS" 03-create-collections.js
db = db.getSiblingDB("iothings");   // the same as typing "use iothings" in mongosh

db.createCollection("homes")
db.createCollection("rooms")
db.createCollection("devices")
db.createCollection("deviceTypes")
db.createCollection("alerts")
db.createCollection("deviceReadings", {
  timeseries: {
    timeField: "timestamp",
    metaField: "deviceId",
    granularity: "minutes"        // readings arrive every 5 minutes
  },
  expireAfterSeconds: 31536000    // keep 12 months of raw readings
});

print("collections:", db.getCollectionNames().filter(n => !n.startsWith("system.")).sort().join(", "));
