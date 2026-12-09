// Appendix A.1, Snippet 21: device types (with alert rules), homes, rooms and devices.
db = db.getSiblingDB("iothings");

db.deviceTypes.insertMany([
  { typeId: "thermostat", name: "Smart Thermostat", alertRules: [
      { ruleId: "R-TEMP-HIGH", metric: "temperature", condition: "gt", threshold: 28, severity: "warning" },
      { ruleId: "R-TEMP-LOW",  metric: "temperature", condition: "lt", threshold: 12, severity: "warning" } ] },
  { typeId: "smoke-alarm", name: "Smoke Alarm", alertRules: [
      { ruleId: "R-SMOKE", metric: "smoke", condition: "gt", threshold: 0, severity: "critical" } ] },
  { typeId: "smart-light", name: "Smart Light", alertRules: [] },
  { typeId: "door-lock",   name: "Smart Door Lock", alertRules: [] }
])
 
db.homes.insertMany([
  { homeId: "home-001", customerRef: "CUST-1001", postcode: "B1 1AA" },
  { homeId: "home-002", customerRef: "CUST-1002", postcode: "B15 1AA" }
])
 
db.rooms.insertMany([
  { roomId: "room-001", homeId: "home-001", name: "Living Room", floor: 0 },
  { roomId: "room-002", homeId: "home-001", name: "Kitchen",     floor: 0 },
  { roomId: "room-003", homeId: "home-001", name: "Bedroom",     floor: 1 },
  { roomId: "room-004", homeId: "home-002", name: "Living Room", floor: 0 },
  { roomId: "room-005", homeId: "home-002", name: "Hallway",     floor: 0 }
])
 
db.devices.insertMany([
  { deviceId: "dev-001", roomId: "room-001", typeId: "thermostat",  capabilities: ["read-temp", "set-temp"],
    mqttTopic: "iothings/home-001/room-001/dev-001", status: "online",  settings: { targetTemp: 21 } },
  { deviceId: "dev-002", roomId: "room-002", typeId: "smoke-alarm", capabilities: ["detect-smoke"],
    mqttTopic: "iothings/home-001/room-002/dev-002", status: "online",  settings: {} },
  { deviceId: "dev-003", roomId: "room-003", typeId: "smart-light", capabilities: ["switch", "dim"],
    mqttTopic: "iothings/home-001/room-003/dev-003", status: "online",  settings: { brightness: 70 } },
  { deviceId: "dev-004", roomId: "room-004", typeId: "thermostat",  capabilities: ["read-temp", "set-temp"],
    mqttTopic: "iothings/home-002/room-004/dev-004", status: "online",  settings: { targetTemp: 20 } },
  { deviceId: "dev-005", roomId: "room-004", typeId: "smart-light", capabilities: ["switch", "dim"],
    mqttTopic: "iothings/home-002/room-004/dev-005", status: "offline", settings: { brightness: 40 } },
  { deviceId: "dev-006", roomId: "room-005", typeId: "door-lock",   capabilities: ["lock", "unlock"],
    mqttTopic: "iothings/home-002/room-005/dev-006", status: "online",  settings: { autoLockMinutes: 5 } }
])

print("deviceTypes:", db.deviceTypes.countDocuments(), " homes:", db.homes.countDocuments(),
      " rooms:", db.rooms.countDocuments(), " devices:", db.devices.countDocuments());
