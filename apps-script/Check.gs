/**
 * Room Totonoe — 設定の確認（投稿はしない）
 *
 * checkSetup を実行すると、次を順に確かめて、結果をログに出し、同じ内容をメールで送る。
 *  1. スクリプト プロパティがそろっているか
 *  2. トリガーが予定どおり 6 つあるか（古い関数名・重複が無いか）
 *  3. GitHub を読めるか（docs/writing-guide.md）
 *  4. Threads のトークンが使えるか（自分のアカウント名を読むだけ。投稿はしない）と、有効期限
 *  5. 楽天から今日のジャンルの商品を探せるか（保存はしない）
 *  6. 今日のジャンルと、queue/ に今日のファイルがあるか
 * 最後に届くメールが、失敗の通知メールの届き方の確認も兼ねる。
 */

const EXPECTED_TRIGGERS = ['collectCandidates', 'postMorningDaily', 'postTipDaily', 'postDaily', 'collectInsights', 'refreshThreadsToken'];

function checkSetup() {
  const lines = [];
  let ng = 0;
  const ok = function (msg) { lines.push('OK  ' + msg); };
  const bad = function (msg) { lines.push('NG  ' + msg); ng++; };
  const step = function (name, fn) {
    try { fn(); } catch (e) { bad(name + '：' + e.message); }
  };

  // 1. スクリプト プロパティ
  ['THREADS_APP_ID', 'THREADS_APP_SECRET', 'THREADS_TOKEN', 'THREADS_USER_ID', 'GITHUB_TOKEN',
    'RAKUTEN_APP_ID', 'RAKUTEN_ACCESS_KEY', 'RAKUTEN_AFFILIATE_ID'].forEach(function (k) {
    if (props_().getProperty(k)) ok('プロパティ ' + k);
    else bad('プロパティ ' + k + ' が未設定です');
  });

  // 2. トリガー
  step('トリガー', function () {
    const names = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
    EXPECTED_TRIGGERS.forEach(function (fn) {
      const n = names.filter(function (x) { return x === fn; }).length;
      if (n === 1) ok('トリガー ' + fn);
      else if (n === 0) bad('トリガー ' + fn + ' がありません（setupAllTriggers を実行してください）');
      else bad('トリガー ' + fn + ' が ' + n + ' 個あります（1つを残して削除してください）');
    });
    names.filter(function (x) { return EXPECTED_TRIGGERS.indexOf(x) < 0; }).forEach(function (x) {
      bad('予定に無いトリガー ' + x + ' があります（古いコードのものなら削除してください）');
    });
  });

  // 3. GitHub
  step('GitHub', function () {
    const f = ghGetFile('docs/writing-guide.md');
    if (f) ok('GitHub を読めます'); else bad('GitHub：docs/writing-guide.md が見つかりません');
  });

  // 4. Threads
  step('Threads', function () {
    const me = fetchJson_(THREADS_GRAPH + '/v1.0/me?' + query_({ fields: 'id,username', access_token: requireProp_('THREADS_TOKEN') }));
    ok('Threads のトークンが使えます（@' + me.username + '）');
    const exp = props_().getProperty('THREADS_TOKEN_EXPIRES');
    if (exp) {
      const days = Math.floor((new Date(exp) - new Date()) / 86400000);
      if (days > 7) ok('トークンの有効期限：あと ' + days + ' 日（' + exp.slice(0, 10) + '）');
      else bad('トークンの有効期限が近いです：あと ' + days + ' 日。refreshThreadsToken を実行してください');
    }
  });

  // 5. 楽天
  const key = todayGenreKey_();
  step('楽天', function () {
    const items = pickItems_(GENRES[key], 3);
    ok('楽天から商品を探せます（' + items.length + '件）');
  });

  // 6. 今日のジャンルとファイル
  ok('今日（' + todayKey_() + '）のジャンル：' + key + '（' + GENRES[key].label + '）');
  step('今日のファイル', function () {
    ['candidates', 'morning', 'tips', 'posts'].forEach(function (dir) {
      const has = !!ghGetFile('queue/' + dir + '/' + todayKey_() + '.json');
      lines.push((has ? 'あり ' : 'なし ') + 'queue/' + dir + '/' + todayKey_() + '.json');
    });
    lines.push('（候補は7時台、朝・昼・夜の文章は8:37ごろにできます。それより前は「なし」で正常です）');
  });

  const summary = ng ? 'NG が ' + ng + ' 件あります' : 'すべて OK です';
  const body = summary + '\n\n' + lines.join('\n');
  Logger.log(body);
  try {
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), '[Room Totonoe] 設定の確認：' + summary,
      body + '\n\nこのメールが届いていれば、失敗したときの通知メールも同じように届きます。');
    Logger.log('確認メールを送りました：' + Session.getEffectiveUser().getEmail());
  } catch (e) {
    Logger.log('NG  確認メールを送れませんでした：' + e.message);
  }
}
