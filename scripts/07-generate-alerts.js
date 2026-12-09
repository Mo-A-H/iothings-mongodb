// Appendix A.3, Snippet 23: check every reading against its device type's alert rules and
// create an alert for each breach. Expected result: alerts created: 5 (Figure 41).
db = db.getSiblingDB("iothings");

{
  let n = 0;
  db.deviceTypes.find({ "alertRules.0": { $exists: true } }).forEach(type => {
    db.devices.find({ typeId: type.typeId }).forEach(dev => {
      const room = db.rooms.findOne({ roomId: dev.roomId });
      type.alertRules.forEach(rule => {
        const op = rule.condition === "gt" ? "$gt" : "$lt";
        db.deviceReadings.find({ deviceId: dev.deviceId, metric: rule.metric, value: { [op]: rule.threshold } }).forEach(rd => {
          n++;
          db.alerts.insertOne({
            alertId: "ALT-" + String(n).padStart(4, "0"),
            deviceReadingId: rd._id,
            ruleId: rule.ruleId,
            homeId: room.homeId,
            triggeredAt: rd.timestamp,
            acknowledged: false
          });
        });
      });
    });
  });
  print("alerts created:", n);
}
