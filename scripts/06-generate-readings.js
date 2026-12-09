// Appendix A.2, Snippet 22: three months of readings, one per device every five minutes,
// with five planted incidents for the alert rules. The 90 days end at the time the script
// is run, so the dates will differ from the report (which ran in November 2026).
// Expected result: readings inserted: 155525 (Figure 40). Takes around a minute.
db = db.getSiblingDB("iothings");

{
  const DAYS = 90, STEP = 5 * 60 * 1000;   // 3 months, one reading every 5 minutes
  const end = new Date(); end.setUTCSeconds(0, 0);
  end.setUTCMinutes(end.getUTCMinutes() - end.getUTCMinutes() % 5);
  const start = new Date(end.getTime() - DAYS * 24 * 3600 * 1000);
  const temp = (base, ts) => {
    const h = ts.getUTCHours() + ts.getUTCMinutes() / 60;
    return Math.round((base + 2 * Math.sin((h - 6) / 24 * 2 * Math.PI) + (Math.random() - 0.5) * 0.6) * 10) / 10;
  };
  let batch = [], total = 0;
  const flush = () => { if (batch.length) { db.deviceReadings.insertMany(batch, { ordered: false }); total += batch.length; batch = []; } };
  for (let t = start.getTime(); t < end.getTime(); t += STEP) {
    const ts = new Date(t), hour = ts.getUTCHours(), min = ts.getUTCMinutes();
    batch.push(
      { deviceId: "dev-001", timestamp: ts, metric: "temperature", value: temp(20, ts) },
      { deviceId: "dev-004", timestamp: ts, metric: "temperature", value: temp(19, ts) },
      { deviceId: "dev-002", timestamp: ts, metric: "smoke",       value: 0 },
      { deviceId: "dev-003", timestamp: ts, metric: "brightness",  value: (hour >= 18 && hour < 23) ? 70 : 0 },
      { deviceId: "dev-005", timestamp: ts, metric: "brightness",  value: (hour >= 19 && hour < 23) ? 40 : 0 },
      { deviceId: "dev-006", timestamp: ts, metric: "locked",
        value: ((hour === 8 && min < 10) || (hour === 17 && min >= 30 && min < 40)) ? 0 : 1 }
    );
    if (batch.length >= 10000) flush();
  }
  // five planted incidents, so the alert rules have something to catch
  const ago = d => new Date(end.getTime() - d * 24 * 3600 * 1000 + 2 * 60 * 1000);
  batch.push(
    { deviceId: "dev-001", timestamp: ago(60), metric: "temperature", value: 29.5 },
    { deviceId: "dev-004", timestamp: ago(30), metric: "temperature", value: 10.8 },
    { deviceId: "dev-001", timestamp: ago(5),  metric: "temperature", value: 30.2 },
    { deviceId: "dev-002", timestamp: ago(45), metric: "smoke",       value: 1 },
    { deviceId: "dev-002", timestamp: ago(2),  metric: "smoke",       value: 1 }
  );
  flush();
  print("readings inserted:", total);
}
