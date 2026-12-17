/**
 * 2027 걷기 프로젝트 · 월별 미션 아이디어 접수 서버 (Google Apps Script)
 *
 * 사용법: 아이디어를 모을 구글 시트를 하나 만들고 [확장 프로그램 > Apps Script]에 이 코드를 붙여 넣은 뒤,
 *        setup() 을 한 번 실행하고 "웹 앱"으로 배포합니다. (자세한 순서는 ../README.md)
 *
 * 저장 위치(같은 시트 안):
 *   - "아이디어"   : 접수 내용 (미션 아이디어·보상 아이디어 구분 포함, 작성자 정보는 받지 않음)
 *   - "공감기록"   : 공감(👍) 중복 방지용 기록 (브라우저별 임의 코드이며 개인 식별 정보 아님)
 * "아이디어" 시트의 상태 칸에 '숨김'을 적으면 공개 페이지에서 사라집니다. (채택 / 검토중 / 보류 등 자유롭게 메모 가능)
 */

var SHEET_IDEAS = '아이디어';
var SHEET_VOTES = '공감기록';
var HEADERS = ['ID', '접수일시', '구분', '월', '유형', '위닝룰', '참여방식·보상수단', '제목', '설명', '공감수', '상태'];
var COL = { ID: 1, TS: 2, KIND: 3, MONTH: 4, TYPE: 5, RULE: 6, HOW: 7, TITLE: 8, DESC: 9, VOTES: 10, STATUS: 11 };

var MONTHS = ['4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월', '상시(연중)', '잘 모르겠어요', '공통'];
var TYPES = ['새로운 미션', '기존 월 미션 보완', '상시 이벤트'];
var RW_MODES = ['달성자 전원 소액', '단계별 차등(초·중·고)', '추첨', '우수자·랭킹', '팀·그룹 함께', '잘 모르겠어요'];
var RULES = ['도전', '연결', '존중', '잘 모르겠어요'];
var HOWS = ['걸음수 연동', '인증샷', '후기·소감', '함께 걷기', '기부·나눔', '스탬프·퀴즈', '기타'];
var RW_MEANS = ['현금', '배민 쿠폰', '채권', '걷기용품', '상품권·기프티콘', '시간 보상', '기부·나눔', '기타'];

var MAX_TITLE = 40, MAX_DESC = 300, MAX_ETC = 30;
var DAILY_LIMIT_PER_VOTER = 10;   // 한 기기당 하루 접수 한도

/** 처음 한 번만 실행: 시트와 머리글을 만듭니다. */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var s = ss.getSheetByName(SHEET_IDEAS) || ss.insertSheet(SHEET_IDEAS);
  s.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold').setBackground('#E6F6F5');
  s.setFrozenRows(1);
  s.setColumnWidth(COL.TITLE, 260); s.setColumnWidth(COL.DESC, 360);
  var v = ss.getSheetByName(SHEET_VOTES) || ss.insertSheet(SHEET_VOTES);
  v.getRange(1, 1, 1, 3).setValues([['아이디어ID', '투표자', '일시']]).setFontWeight('bold').setBackground('#E6F6F5');
  v.setFrozenRows(1);
  Logger.log('준비 완료: "' + SHEET_IDEAS + '", "' + SHEET_VOTES + '" 시트를 만들었습니다.');
}

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || 'list';
  if (action !== 'list') return json_({ ok: false, error: 'unknown action' });
  try { return json_({ ok: true, ideas: listIdeas_() }); }
  catch (err) { return json_({ ok: false, error: String(err) }); }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (body.action === 'submit') return json_(submit_(body));
    if (body.action === 'vote') return json_(vote_(body));
    return json_({ ok: false, error: 'unknown action' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

function submit_(b) {
  var title = clean_(b.title, MAX_TITLE), desc = clean_(b.desc, MAX_DESC);
  if (title.replace(/^'/, '').length < 2) return { ok: false, error: '제목이 비어 있어요' };
  var kind = b.kind === 'reward' ? '보상' : '미션';
  var month = MONTHS.indexOf(b.month) > -1 ? b.month : null;
  if (!month) return { ok: false, error: '월을 선택해 주세요' };
  var type, rule, how;
  if (kind === '미션') {
    type = TYPES.indexOf(b.type) > -1 ? b.type : TYPES[0];
    rule = RULES.indexOf(b.rule) > -1 ? b.rule : RULES[3];
    how = (Array.isArray(b.how) ? b.how : []).filter(function (h) { return HOWS.indexOf(h) > -1; });
  } else {
    type = RW_MODES.indexOf(b.type) > -1 ? b.type : RW_MODES[5];
    rule = '';
    how = (Array.isArray(b.how) ? b.how : []).map(function (h) {
      h = String(h);
      if (h.indexOf('기타: ') === 0) return '기타: ' + clean_(h.slice(4), MAX_ETC).replace(/^'/, '');
      return RW_MEANS.indexOf(h) > -1 ? h : null;
    }).filter(String);
    if (!how.length) return { ok: false, error: '보상 수단을 골라 주세요' };
  }

  // 한 기기당 하루 접수 한도 (간단한 도배 방지)
  var voter = String(b.voter || '').slice(0, 60);
  if (voter) {
    var cache = CacheService.getScriptCache();
    var key = 'sub_' + voter + '_' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyyMMdd');
    var n = Number(cache.get(key) || 0);
    if (n >= DAILY_LIMIT_PER_VOTER) return { ok: false, error: '오늘은 더 이상 보낼 수 없어요' };
    cache.put(key, String(n + 1), 21600);
  }

  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_IDEAS);
  if (!sheet) return { ok: false, error: 'setup() 을 먼저 실행해 주세요' };
  var id = 'i' + new Date().getTime().toString(36) + Math.random().toString(36).slice(2, 5);
  sheet.appendRow([id, new Date(), kind, month, type, rule, how.join(', '), title, desc, 0, '']);
  return { ok: true, id: id };
}

function vote_(b) {
  var id = String(b.id || ''), voter = String(b.voter || '').slice(0, 60);
  if (!id || !voter) return { ok: false, error: 'bad request' };
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var vs = ss.getSheetByName(SHEET_VOTES), is = ss.getSheetByName(SHEET_IDEAS);
  var rows = vs.getLastRow() > 1 ? vs.getRange(2, 1, vs.getLastRow() - 1, 2).getValues() : [];
  for (var i = 0; i < rows.length; i++) { if (rows[i][0] === id && rows[i][1] === voter) return { ok: true, dup: true }; }
  var cell = is.getRange(2, COL.ID, Math.max(1, is.getLastRow() - 1), 1).createTextFinder(id).matchEntireCell(true).findNext();
  if (!cell) return { ok: false, error: 'not found' };
  var vc = is.getRange(cell.getRow(), COL.VOTES);
  vc.setValue((Number(vc.getValue()) || 0) + 1);
  vs.appendRow([id, voter, new Date()]);
  return { ok: true };
}

function listIdeas_() {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_IDEAS);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, HEADERS.length).getValues();
  var out = [];
  rows.forEach(function (r) {
    if (!r[COL.ID - 1] || String(r[COL.STATUS - 1]).trim() === '숨김') return;
    out.push({
      id: r[COL.ID - 1], ts: new Date(r[COL.TS - 1]).getTime() || 0,
      kind: r[COL.KIND - 1] === '보상' ? 'reward' : 'mission',
      month: r[COL.MONTH - 1], type: r[COL.TYPE - 1], rule: r[COL.RULE - 1],
      how: String(r[COL.HOW - 1] || '').split(', ').filter(String),
      title: String(r[COL.TITLE - 1]).replace(/^'/, ''), desc: String(r[COL.DESC - 1]).replace(/^'/, ''),
      votes: Number(r[COL.VOTES - 1]) || 0
    });
  });
  return out;
}

/** 시트에서 수식으로 해석되지 않도록 앞의 = + - @ 를 막고, 길이를 제한합니다. */
function clean_(v, max) {
  var s = String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
