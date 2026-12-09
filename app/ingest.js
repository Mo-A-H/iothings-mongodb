// ingest.js - IoThings MQTT ingestion service
// Subscribes to sensor topics, stores each reading in MongoDB and
// raises an alert when a reading breaks one of its device type's rules.

const mqtt = require('mqtt');
const { MongoClient } = require('mongodb');

const MONGO_URI = process.env.MONGO_URI ||
  'mongodb://localhost:27017,localhost:27018,localhost:27019/?replicaSet=iothingsRS';
const MQTT_URL = process.env.MQTT_URL || 'mqtt://127.0.0.1:1883';
const TOPIC = 'iothings/+/+/+'; // iothings/<homeId>/<roomId>/<deviceId>

// the conditions an alert rule can use
const compare = {
  gt: (value, threshold) => value > threshold,
  lt: (value, threshold) => value < threshold,
};

async function main() {
  const mongo = new MongoClient(MONGO_URI);
  await mongo.connect();
  const db = mongo.db('iothings');
  const devices = db.collection('devices');
  const rooms = db.collection('rooms');
  const readings = db.collection('deviceReadings');
  const alerts = db.collection('alerts');
  const counters = db.collection('counters');
  console.log('Connected to MongoDB replica set iothingsRS');

  // alert IDs carry on from the alerts already stored (ALT-0005 -> ALT-0006)
  const existingAlerts = await alerts.countDocuments();
  await counters.updateOne({ _id: 'alertId' }, { $max: { seq: existingAlerts } }, { upsert: true });

  // there are only a few device types and they rarely change, so load
  // them once with their alert rules instead of on every message
  const types = new Map();
  for (const t of await db.collection('deviceTypes').find().toArray()) types.set(t.typeId, t);
  console.log(`Loaded ${types.size} device types`);

  const broker = mqtt.connect(MQTT_URL, { clientId: 'iothings-ingest' });

  broker.on('connect', () => {
    broker.subscribe(TOPIC, { qos: 1 }, (err) => {
      if (err) console.error('Subscribe failed:', err.message);
      else console.log(`Connected to MQTT broker, subscribed to ${TOPIC}`);
    });
  });
  broker.on('error', (err) => console.error('MQTT error:', err.message));

  broker.on('message', async (topic, payload) => {
    try {
      // 1. parse and check the message
      let msg;
      try {
        msg = JSON.parse(payload.toString());
      } catch {
        return console.warn(`Rejected ${topic}: payload is not valid JSON`);
      }
      if (typeof msg.metric !== 'string' || typeof msg.value !== 'number' || !Number.isFinite(msg.value)) {
        return console.warn(`Rejected ${topic}: needs a text "metric" and a numeric "value"`);
      }
      const timestamp = msg.timestamp ? new Date(msg.timestamp) : new Date();
      if (Number.isNaN(timestamp.getTime())) {
        return console.warn(`Rejected ${topic}: invalid timestamp`);
      }

      // 2. find the device registered on this topic (uses the unique mqttTopic index)
      const device = await devices.findOne({ mqttTopic: topic });
      if (!device) return console.warn(`Rejected ${topic}: no device registered on this topic`);

      // 3. store the reading in the time-series collection
      const { insertedId } = await readings.insertOne({
        deviceId: device.deviceId,
        timestamp,
        metric: msg.metric,
        value: msg.value,
      });
      console.log(`Stored ${device.deviceId} ${msg.metric}=${msg.value}`);

      // 4. check the reading against its device type's alert rules
      const rules = types.get(device.typeId)?.alertRules || [];
      for (const rule of rules) {
        if (rule.metric !== msg.metric) continue;
        if (!compare[rule.condition]?.(msg.value, rule.threshold)) continue;

        const counter = await counters.findOneAndUpdate(
          { _id: 'alertId' }, { $inc: { seq: 1 } }, { returnDocument: 'after' });
        const alertId = 'ALT-' + String(counter.seq).padStart(4, '0');
        const room = await rooms.findOne({ roomId: device.roomId });

        await alerts.insertOne({
          alertId,
          deviceReadingId: insertedId,
          ruleId: rule.ruleId,
          homeId: room.homeId, // copied so a home's alerts need one query
          triggeredAt: timestamp,
          acknowledged: false,
        });
        console.log(`ALERT ${alertId}: ${rule.ruleId} (${rule.severity}) on ${device.deviceId} in ${room.homeId}`);
      }
    } catch (err) {
      console.error(`Failed to process ${topic}:`, err.message);
    }
  });

  // close both connections cleanly on Ctrl + C
  process.on('SIGINT', async () => {
    console.log('\nShutting down');
    broker.end();
    await mongo.close();
    process.exit(0);
  });
}

main().catch((err) => {
  console.error('Startup failed:', err.message);
  process.exit(1);
});
