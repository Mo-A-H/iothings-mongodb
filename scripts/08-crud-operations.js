// Report Section 4.8, Snippets 7-10: create, read, update and delete.
// Run after 07, because the update acknowledges alert ALT-0001.
db = db.getSiblingDB("iothings");

// Create (Snippet 7): register a new device; the validator checks it first (Figure 12)
db.devices.insertOne({
  deviceId: "dev-007", roomId: "room-002", typeId: "smart-light",
  capabilities: ["switch", "dim"],
  mqttTopic: "iothings/home-001/room-002/dev-007",
  status: "online", settings: { brightness: 50 }
})
print("devices after insert:", db.devices.countDocuments());

// Read (Snippet 8): a home's rooms with their devices, then a thermostat's five latest readings (Figure 13)
printjson(db.rooms.aggregate([
  { $match: { homeId: "home-001" } },
  { $lookup: { from: "devices", localField: "roomId", foreignField: "roomId", as: "devices" } },
  { $project: { _id: 0, name: 1, "devices.deviceId": 1, "devices.typeId": 1, "devices.status": 1 } }
]).toArray())

printjson(db.deviceReadings.find({ deviceId: "dev-001" }).sort({ timestamp: -1 }).limit(5).toArray())

// Update (Snippet 9): change a thermostat's target temperature and acknowledge an alert (Figure 14)
db.devices.updateOne({ deviceId: "dev-001" }, { $set: { "settings.targetTemp": 22.5 } })
db.alerts.updateOne({ alertId: "ALT-0001" }, { $set: { acknowledged: true } })
printjson(db.devices.findOne({ deviceId: "dev-001" }, { _id: 0, deviceId: 1, settings: 1 }))
printjson(db.alerts.findOne({ alertId: "ALT-0001" }, { _id: 0, alertId: 1, acknowledged: 1 }))

// Delete (Snippet 10): remove the test device; the count returns to 6 (Figure 15)
db.devices.deleteOne({ deviceId: "dev-007" })
print("devices after delete:", db.devices.countDocuments());
