// Report Section 4.6, Snippet 6: schema validation rules on the devices collection.
db = db.getSiblingDB("iothings");

db.runCommand({
  collMod: "devices",
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["deviceId", "roomId", "typeId", "mqttTopic", "status"],
      properties: {
        deviceId:     { bsonType: "string" },
        roomId:       { bsonType: "string" },
        typeId:       { bsonType: "string" },
        mqttTopic:    { bsonType: "string" },
        status:       { enum: ["online", "offline", "fault"] },
        capabilities: { bsonType: "array", items: { bsonType: "string" } },
        settings:     { bsonType: "object" }
      }
    }
  },
  validationLevel: "strict",
  validationAction: "error"
})

// the test from Figure 6: a device missing four required fields is rejected
try {
  db.devices.insertOne({ deviceId: "dev-bad" });
  print("ERROR: the invalid device was accepted");
} catch (e) {
  print("invalid device rejected as expected:", e.message);
  const rule = e.errInfo.details.schemaRulesNotSatisfied.find(r => r.operatorName === "required");
  print("missing fields:", rule.missingProperties.join(", "));
}
