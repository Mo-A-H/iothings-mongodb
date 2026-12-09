// Report Section 5.3, Snippet 18: the custom ingestWriter role and the four users.
// Run while authentication is still off, BEFORE 14-enable-authentication.sh:
//   mongosh "mongodb://localhost:27017,localhost:27018,localhost:27019/?replicaSet=iothingsRS" 13-users-and-roles.js
// passwordPrompt() asks for each password in turn (admin, ingestService, apiService, analyst),
// so no password is stored in this file.
db = db.getSiblingDB("iothings");   // "use iothings"
db.createRole({
  role: "ingestWriter",
  privileges: [
    { resource: { db: "iothings", collection: "devices" },        actions: ["find"] },
    { resource: { db: "iothings", collection: "rooms" },          actions: ["find"] },
    { resource: { db: "iothings", collection: "deviceTypes" },    actions: ["find"] },
    { resource: { db: "iothings", collection: "deviceReadings" }, actions: ["insert"] },
    { resource: { db: "iothings", collection: "alerts" },         actions: ["find", "insert"] },
    { resource: { db: "iothings", collection: "counters" },       actions: ["find", "insert", "update"] }
  ],
  roles: []
})
 
db = db.getSiblingDB("admin");      // "use admin"
print("Choose a password for iothingsAdmin:");
db.createUser({ user: "iothingsAdmin", pwd: passwordPrompt(), roles: ["root"] })
print("Choose a password for ingestService:");
db.createUser({ user: "ingestService", pwd: passwordPrompt(), roles: [{ role: "ingestWriter", db: "iothings" }] })
print("Choose a password for apiService:");
db.createUser({ user: "apiService",    pwd: passwordPrompt(), roles: [{ role: "readWrite", db: "iothings" }] })
print("Choose a password for analyst:");
db.createUser({ user: "analyst",       pwd: passwordPrompt(), roles: [{ role: "read", db: "iothings" }] })

printjson(db.getUsers().users.map(u => ({ user: u.user, roles: u.roles })));
