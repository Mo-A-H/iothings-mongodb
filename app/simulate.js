// simulate.js - publishes live readings from the six IoThings test devices
// Usage: node simulate.js [secondsBetweenRounds] [rounds]
// Each round sends one reading per device. In round 6 the kitchen smoke
// alarm reports smoke, so the ingestion service should raise a critical alert.

const mqtt = require('mqtt');

const MQTT_URL = process.env.MQTT_URL || 'mqtt://127.0.0.1:1883';
const INTERVAL = Number(process.argv[2] || 5);  // seconds between rounds
const ROUNDS = Number(process.argv[3] || 12);   // rounds before stopping
const SMOKE_ROUND = 6;

// the same six devices and topics as the database (Appendix A)
const devices = [
  { id: 'dev-001', topic: 'iothings/home-001/room-001/dev-001', metric: 'temperature', base: 20 },
  { id: 'dev-002', topic: 'iothings/home-001/room-002/dev-002', metric: 'smoke' },
  { id: 'dev-003', topic: 'iothings/home-001/room-003/dev-003', metric: 'brightness', on: [18, 23], level: 70 },
  { id: 'dev-004', topic: 'iothings/home-002/room-004/dev-004', metric: 'temperature', base: 19 },
  { id: 'dev-005', topic: 'iothings/home-002/room-004/dev-005', metric: 'brightness', on: [19, 23], level: 40 },
  { id: 'dev-006', topic: 'iothings/home-002/room-005/dev-006', metric: 'locked' },
];

// the same daily patterns used to generate the historical data
function valueFor(d, now, round) {
  const hour = now.getUTCHours() + now.getUTCMinutes() / 60;
  switch (d.metric) {
    case 'temperature':
      return Math.round((d.base + 2 * Math.sin((hour - 6) / 24 * 2 * Math.PI) + (Math.random() - 0.5) * 0.6) * 10) / 10;
    case 'smoke':
      return round === SMOKE_ROUND ? 1 : 0;
    case 'brightness':
      return hour >= d.on[0] && hour < d.on[1] ? d.level : 0;
    case 'locked':
      return 1;
  }
}

const client = mqtt.connect(MQTT_URL, { clientId: 'iothings-simulator' });
client.on('error', (err) => { console.error('MQTT error:', err.message); process.exit(1); });

client.on('connect', () => {
  console.log(`Simulator connected: ${ROUNDS} rounds, one every ${INTERVAL} s, ${devices.length} devices`);
  let round = 0;
  const tick = () => {
    round += 1;
    const now = new Date();
    const sent = [];
    for (const d of devices) {
      const value = valueFor(d, now, round);
      client.publish(d.topic, JSON.stringify({ metric: d.metric, value, timestamp: now.toISOString() }), { qos: 1 });
      sent.push(`${d.id} ${d.metric}=${value}`);
    }
    console.log(`Round ${round}: ${sent.join(' | ')}`);
    if (round >= ROUNDS) {
      clearInterval(timer);
      client.end(false, () => console.log(`Done: ${round * devices.length} readings published`));
    }
  };
  tick();
  const timer = setInterval(tick, INTERVAL * 1000);
});
