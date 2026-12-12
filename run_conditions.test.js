const { buildRunContext } = require('./run_conditions');

test('timestamps and valid coordinates are chronological, only raw zero triggers the note', () => {
  const records = [
    { timestamp: new Date(3000), positionLat: 2 ** 29, positionLong: 2 ** 30, speed: null },
    { timestamp: new Date(1000), positionLat: null, positionLong: 123, enhancedSpeed: 0 },
    { timestamp: new Date(2000), positionLat: 2 ** 28, positionLong: 2 ** 30, speed: 1 }
  ];
  const context = buildRunContext(records);
  expect(context).toContain('09:00:01 JST');
  expect(context).toContain('1970-01-01T00:00:01.000Z');
  expect(context).toContain('開始position（緯度, 経度）：22.5000000, 90.0000000');
  expect(context).toContain('終了position（緯度, 経度）：45.0000000, 90.0000000');
  expect(context).not.toContain('信号待ち');
  expect(buildRunContext([...records, { speed: 0 }])).toContain('信号待ちの可能性あり');
});
