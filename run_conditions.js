const { normalizeRecord } = require('./coros_fit_importer');

function buildRunContext(records) {
  if (!records) return '';
  const lines = [];
  const points = records.map(record => {
    const point = normalizeRecord(record);
    if (!Number.isFinite(record.positionLat) || !Number.isFinite(record.positionLong)) {
      point.latitude = point.longitude = null;
    }
    return point;
  }).filter(p => Number.isFinite(p.timestampMs))
    .sort((a, b) => a.timestampMs - b.timestampMs);
  const positions = points.filter(p => Number.isFinite(p.latitude) && Number.isFinite(p.longitude)
    && (p.latitude !== 0 || p.longitude !== 0));
  const position = p => p ? [p.latitude.toFixed(7), p.longitude.toFixed(7)].join(', ') : '記録なし';
  const start = points.length ? new Date(points[0].timestampMs) : null;
  const jst = start?.toLocaleString('ja-JP', {
    timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  });
  lines.push('FIT 開始timestamp：' + (start ? jst + ' JST（' + start.toISOString() + '）' : '記録なし'),
    '開始position（緯度, 経度）：' + position(positions[0]),
    '終了position（緯度, 経度）：' + position(positions.at(-1)));
  if (records.some(r => r.speed === 0)) lines.push('信号待ちの可能性あり');
  lines.push('開始positionと終了positionの緯度経度から、それぞれの地域名を推定してください。',
    '総合分析に「スタート地点：〇〇市〇〇付近」「ゴール地点：〇〇市〇〇付近」「開始時刻：〇時〇分（日本時間）」の3項目を明記してください。',
    '同じ場所でもスタート地点とゴール地点を省略せず、別々に記載してください。特定できない項目は「不明」としてください。',
    '走行場所と日時に対応する天気・気温・風力は、確認できる場合のみ評価に反映してください。不明な情報を断定しないでください。');
  return '\n走行条件\n' + lines.join('\n') + '\n';
}

module.exports = { buildRunContext };
