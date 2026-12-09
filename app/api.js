// api.js - IoThings REST API
// Gives apps and analysts access to the sensor data stored in MongoDB,
// and serves the customer and admin web pages in the public folder.
// Run with: node api.js   (listens on http://127.0.0.1:3000)

const path = require('path');
const express = require('express');
const { MongoClient } = require('mongodb');

const MONGO_URI = process.env.MONGO_URI ||
  'mongodb://localhost:27017,localhost:27018,localhost:27019/?replicaSet=iothingsRS';
const PORT = Number(process.env.PORT || 3000);
const MAX_READINGS = 1000; // cap on readings returned by one request

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public'))); // the web interface at http://127.0.0.1:3000

let db; // set once MongoDB is connected

// ---------- helpers ----------
// a request error with an HTTP status, turned into JSON by the error handler
function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

// read ?from= and ?to=; the default window is the last 24 hours
function timeRange(query) {
  const to = query.to ? new Date(query.to) : new Date();
  const from = query.from ? new Date(query.from) : new Date(to.getTime() - 24 * 3600 * 1000);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    throw httpError(400, 'from and to must be valid dates, e.g. 2026-12-01T00:00:00Z');
  }
  if (from >= to) throw httpError(400, 'from must be earlier than to');
  return { $gte: from, $lt: to };
}

async function requireDevice(deviceId) {
  const device = await db.collection('devices').findOne({ deviceId }, { projection: { _id: 0 } });
  if (!device) throw httpError(404, `Device ${deviceId} not found`);
  return device;
}

// ---------- health ----------
// GET /health - checks the API can reach the replica set
app.get('/health', async (req, res) => {
  const hello = await db.admin().command({ hello: 1 });
  res.json({ status: 'ok', replicaSet: hello.setName, primary: hello.primary });
});

// ---------- homes and device types (used by the web interface) ----------
// GET /homes - every home with its number of rooms, devices and unacknowledged alerts
app.get('/homes', async (req, res) => {
  const homes = await db.collection('homes').aggregate([
    { $lookup: { from: 'rooms', localField: 'homeId', foreignField: 'homeId', as: 'rooms' } },
    { $lookup: { from: 'devices', localField: 'rooms.roomId', foreignField: 'roomId', as: 'devices' } },
    { $lookup: { from: 'alerts', localField: 'homeId', foreignField: 'homeId', as: 'open',
                 pipeline: [{ $match: { acknowledged: false } }, { $count: 'n' }] } },
    { $project: { _id: 0, homeId: 1, customerRef: 1, postcode: 1, rooms: { $size: '$rooms' },
                  devices: { $size: '$devices' }, openAlerts: { $ifNull: [{ $first: '$open.n' }, 0] } } },
    { $sort: { homeId: 1 } },
  ]).toArray();
  res.json({ count: homes.length, homes });
});

// GET /device-types - the device types and their alert rules
app.get('/device-types', async (req, res) => {
  const types = await db.collection('deviceTypes').find({}, { projection: { _id: 0 } }).sort({ typeId: 1 }).toArray();
  res.json({ count: types.length, types });
});

// ---------- devices ----------
// GET /homes/:homeId/devices - a home's devices, grouped by room
app.get('/homes/:homeId/devices', async (req, res) => {
  const rooms = await db.collection('rooms').aggregate([
    { $match: { homeId: req.params.homeId } },
    { $lookup: { from: 'devices', localField: 'roomId', foreignField: 'roomId', as: 'devices' } },
    { $project: { _id: 0, roomId: 1, name: 1, floor: 1, 'devices.deviceId': 1, 'devices.typeId': 1, 'devices.status': 1, 'devices.settings': 1 } },
    { $sort: { roomId: 1 } },
  ]).toArray();
  if (rooms.length === 0) throw httpError(404, `Home ${req.params.homeId} not found`);
  res.json({ homeId: req.params.homeId, rooms });
});

// POST /devices - register a new device (checked by the collection's validator)
app.post('/devices', async (req, res) => {
  const { deviceId, roomId, typeId, mqttTopic } = req.body;
  if (!deviceId || !roomId || !typeId || !mqttTopic) {
    throw httpError(400, 'deviceId, roomId, typeId and mqttTopic are required');
  }
  if (!(await db.collection('rooms').findOne({ roomId }))) throw httpError(400, `Room ${roomId} does not exist`);
  if (!(await db.collection('deviceTypes').findOne({ typeId }))) throw httpError(400, `Device type ${typeId} does not exist`);

  const device = {
    deviceId, roomId, typeId, mqttTopic,
    capabilities: req.body.capabilities || [],
    status: req.body.status || 'online',
    settings: req.body.settings || {},
  };
  await db.collection('devices').insertOne(device);
  delete device._id;
  res.status(201).json(device);
});

// PATCH /devices/:deviceId/settings - change some of a device's settings
app.patch('/devices/:deviceId/settings', async (req, res) => {
  const changes = req.body;
  if (!changes || typeof changes !== 'object' || Array.isArray(changes) || Object.keys(changes).length === 0) {
    throw httpError(400, 'Send a JSON object of settings to change, e.g. { "targetTemp": 22 }');
  }
  // update only the named settings, leaving the others as they are
  const set = {};
  for (const [key, value] of Object.entries(changes)) {
    if (!/^[A-Za-z][A-Za-z0-9]*$/.test(key)) throw httpError(400, `Invalid setting name: ${key}`);
    set[`settings.${key}`] = value;
  }
  const device = await db.collection('devices').findOneAndUpdate(
    { deviceId: req.params.deviceId }, { $set: set },
    { returnDocument: 'after', projection: { _id: 0 } });
  if (!device) throw httpError(404, `Device ${req.params.deviceId} not found`);
  res.json(device);
});

// DELETE /devices/:deviceId - remove a decommissioned device (its readings are kept)
app.delete('/devices/:deviceId', async (req, res) => {
  const result = await db.collection('devices').deleteOne({ deviceId: req.params.deviceId });
  if (result.deletedCount === 0) throw httpError(404, `Device ${req.params.deviceId} not found`);
  res.json({ deleted: req.params.deviceId });
});

// ---------- readings ----------
// GET /devices/:deviceId/readings?metric=&from=&to=&limit= - readings in a time window, newest first
app.get('/devices/:deviceId/readings', async (req, res) => {
  await requireDevice(req.params.deviceId);
  const filter = { deviceId: req.params.deviceId, timestamp: timeRange(req.query) };
  if (req.query.metric) filter.metric = req.query.metric;
  const limit = Math.min(Number(req.query.limit) || 100, MAX_READINGS);

  const readings = await db.collection('deviceReadings')
    .find(filter, { projection: { _id: 0, deviceId: 0 } })
    .sort({ timestamp: -1 })
    .limit(limit)
    .toArray();
  res.json({ deviceId: req.params.deviceId, count: readings.length, readings });
});

// GET /devices/:deviceId/summary?metric=&interval=hour|day&from=&to= - usage summary for customers
app.get('/devices/:deviceId/summary', async (req, res) => {
  await requireDevice(req.params.deviceId);
  const interval = req.query.interval || 'hour';
  if (!['hour', 'day'].includes(interval)) throw httpError(400, 'interval must be hour or day');
  if (!req.query.metric) throw httpError(400, 'metric is required, e.g. ?metric=temperature');

  const summary = await db.collection('deviceReadings').aggregate([
    { $match: { deviceId: req.params.deviceId, metric: req.query.metric, timestamp: timeRange(req.query) } },
    { $group: {
        _id: { $dateTrunc: { date: '$timestamp', unit: interval } },
        average: { $avg: '$value' }, min: { $min: '$value' }, max: { $max: '$value' }, readings: { $sum: 1 } } },
    { $sort: { _id: 1 } },
    { $project: { _id: 0, period: '$_id', average: { $round: ['$average', 2] }, min: 1, max: 1, readings: 1 } },
  ]).toArray();
  res.json({ deviceId: req.params.deviceId, metric: req.query.metric, interval, periods: summary.length, summary });
});

// ---------- alerts ----------
// GET /homes/:homeId/alerts?acknowledged=false - a home's alerts, newest first
app.get('/homes/:homeId/alerts', async (req, res) => {
  const filter = { homeId: req.params.homeId };
  if (req.query.acknowledged !== undefined) {
    if (!['true', 'false'].includes(req.query.acknowledged)) throw httpError(400, 'acknowledged must be true or false');
    filter.acknowledged = req.query.acknowledged === 'true';
  }
  const alerts = await db.collection('alerts')
    .find(filter, { projection: { _id: 0 } })
    .sort({ triggeredAt: -1 })
    .toArray();
  res.json({ homeId: req.params.homeId, count: alerts.length, alerts });
});

// PATCH /alerts/:alertId/acknowledge - mark an alert as seen by the customer
app.patch('/alerts/:alertId/acknowledge', async (req, res) => {
  const alert = await db.collection('alerts').findOneAndUpdate(
    { alertId: req.params.alertId }, { $set: { acknowledged: true } },
    { returnDocument: 'after', projection: { _id: 0 } });
  if (!alert) throw httpError(404, `Alert ${req.params.alertId} not found`);
  res.json(alert);
});

// ---------- errors ----------
app.use((req, res) => res.status(404).json({ error: `No route for ${req.method} ${req.path}` }));

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Request body is not valid JSON' });
  if (err.code === 11000) return res.status(409).json({ error: 'A device with that deviceId or mqttTopic already exists' });
  if (err.code === 121) return res.status(400).json({ error: 'Document failed validation', details: err.errInfo?.details });
  const status = err.status || 500;
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Internal server error' : err.message });
});

// ---------- start ----------
async function main() {
  const client = new MongoClient(MONGO_URI);
  await client.connect();
  db = client.db('iothings');
  // listen on this machine only (127.0.0.1), like the broker and the database
  app.listen(PORT, '127.0.0.1', () => console.log(`IoThings API connected to iothingsRS, listening on http://127.0.0.1:${PORT} (this machine only)`));
  process.on('SIGINT', async () => { await client.close(); process.exit(0); });
}

main().catch((err) => { console.error('Startup failed:', err.message); process.exit(1); });
