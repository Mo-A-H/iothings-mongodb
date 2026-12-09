// Report Section 4.9, Snippets 11-12: create the indexes, then check the plan for a home's open alerts.
db = db.getSiblingDB("iothings");

db.homes.createIndex({ homeId: 1 }, { unique: true })
db.rooms.createIndex({ roomId: 1 }, { unique: true })
db.rooms.createIndex({ homeId: 1 })
db.devices.createIndex({ deviceId: 1 }, { unique: true })
db.devices.createIndex({ mqttTopic: 1 }, { unique: true })
db.devices.createIndex({ roomId: 1 })
db.deviceTypes.createIndex({ typeId: 1 }, { unique: true })
db.alerts.createIndex({ alertId: 1 }, { unique: true })
db.alerts.createIndex({ homeId: 1, acknowledged: 1, triggeredAt: -1 })

// Snippet 12: the winning plan should be an IXSCAN on { homeId, acknowledged, triggeredAt } (Figure 18)
{
  const e = db.alerts.find({ homeId: "home-001", acknowledged: false })
              .sort({ triggeredAt: -1 }).explain("executionStats");
  const w = e.queryPlanner.winningPlan;
  print(JSON.stringify(w.queryPlan || w, null, 2));
  print("documents examined:", e.executionStats.totalDocsExamined,
        " returned:", e.executionStats.nReturned);
}
