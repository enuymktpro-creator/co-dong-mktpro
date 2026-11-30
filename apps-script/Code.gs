// TỆP GỘP TỰ ĐỘNG từ thư mục apps-script/ (Config.gs + Logic.gs + Code.gs). Sửa ở apps-script/ rồi chạy lại scripts/build-dist.js

/**
 * Cấu hình hệ thống Cơ Động.
 * Đổi ID file hoặc tên tab ở đây nếu Google Sheet thay đổi.
 */
var CFG = {
  // File "CẨM NANG CƠ ĐỘNG" (đo lường kỷ luật, checklist 4 tuần, tham số)
  CAM_NANG_ID: '1lOH-l5wiunaYphAVftNrtC_ga4QwwM5uy_8adRzc3GM',
  // File "Nhắc thu hồi công nợ"
  CONG_NO_ID: '17-ZYspiLXLmaR080EIn6OQ_UIDSXMsT7k6K8ZLS6cHE',

  TAB_KY_LUAT: 'ĐO LƯỜNG KỶ LUẬT DT30',
  TAB_CHECKLIST: 'CHECKLIST 4 TUẦN',
  TAB_THAM_SO: 'THAM SỐ KỶ LUẬT',
  TAB_CONG_NO: 'MKTPRO_SaleAdmin_ViecCanLam',

  // Dòng dữ liệu đầu tiên của mỗi tab
  KY_LUAT_FIRST_ROW: 2,
  CHECKLIST_FIRST_ROW: 3,
  MAX_ROWS: 200,

  // % hoàn thành tối thiểu để được tính ĐẠT
  MUC_TIEU_DAT: 1,

  // Lịch truyền thông cố định (thứ: 0 = Chủ nhật, 1 = Thứ 2 ... 6 = Thứ 7)
  LICH: {
    checklist: { thu: 1, gio: '21:00' },          // bài checklist tuần (chưa chốt, đang để Thứ 2)
    nhac: [{ thu: 3, gio: '21:00' }, { thu: 5, gio: '21:00' }],
    baoCaoNgay: '20:00',
    nghiemThuTruoc: 4                              // nhắc thu file nghiệm thu trước ngày kết thúc N ngày
  },

  // Các khối cần lấy trong sheet công nợ (bắt đầu bằng các mã này)
  CONG_NO_KHOI: ['1.', '2.1', '2.2']
};


/**
 * Logic thuần (không gọi Google API) để có thể kiểm thử bằng Node.
 */

// Vị trí cột (0-based) trong tab ĐO LƯỜNG KỶ LUẬT DT30
var KL = {
  tuan: 0, duAn: 1, gd: 2, tp: 3, batDau: 4, tuanDA: 5,
  coaching: 6, khoe1: 7, khoe2: 8, tagline: 9, bld1: 10, bld2: 11, bld3: 12,
  checklist: 13, mtkdMuon: 14, soLanMuon: 15,
  khoeDat: 16, bldDat: 17, pct: 18, vdKhoe: 19, vdBld: 20, vdMuon: 21, tongVd: 22, thu1: 23, ghiChu: 24,
  WIDTH: 25
};
// Cột (1-based) được phép sửa từ web trong tab kỷ luật
var KL_EDITABLE = { 7: 'bool', 8: 'bool', 9: 'bool', 10: 'bool', 11: 'bool', 12: 'bool', 13: 'bool', 15: 'bool', 16: 'number', 25: 'text' };

// Vị trí cột (0-based) trong tab CHECKLIST 4 TUẦN
var CL = {
  duAn: 0, gd: 1, tp: 2, batDau: 3, ketThuc: 4, tuanHienTai: 5,
  itemStart: 6, itemEnd: 29,           // G..AD
  weeks: [[6, 15], [16, 20], [21, 24], [25, 29]],
  pct: [30, 31, 32, 33],               // AE..AH
  linkMtkd: 34, linkBtcv: 35, ghiChu: 36,
  WIDTH: 37
};
var CL_EDITABLE = (function () {
  var m = {};
  for (var c = 7; c <= 30; c++) m[c] = 'bool';
  m[35] = 'url'; m[36] = 'url'; m[37] = 'text';
  return m;
})();

function toBool_(v) { return v === true || v === 'TRUE' || v === 'true'; }
function toNum_(v) { return (v === '' || v === null || v === undefined || isNaN(Number(v))) ? null : Number(v); }
function toStr_(v) { return v === null || v === undefined ? '' : String(v); }

/** Chuyển 1 dòng giá trị của tab kỷ luật thành object. fmtDate: Date|any -> 'yyyy-mm-dd' | '' */
function mapKyLuatRow(v, rowNumber, fmtDate) {
  return {
    row: rowNumber,
    tuan: fmtDate(v[KL.tuan]), duAn: toStr_(v[KL.duAn]).trim(), gd: toStr_(v[KL.gd]).trim(), tp: toStr_(v[KL.tp]).trim(),
    batDau: fmtDate(v[KL.batDau]), tuanDA: toNum_(v[KL.tuanDA]),
    coaching: toBool_(v[KL.coaching]), khoe1: toBool_(v[KL.khoe1]), khoe2: toBool_(v[KL.khoe2]), tagline: toBool_(v[KL.tagline]),
    bld1: toBool_(v[KL.bld1]), bld2: toBool_(v[KL.bld2]), bld3: toBool_(v[KL.bld3]),
    checklist: toBool_(v[KL.checklist]), mtkdMuon: toBool_(v[KL.mtkdMuon]), soLanMuon: toNum_(v[KL.soLanMuon]) || 0,
    khoeDat: toNum_(v[KL.khoeDat]) || 0, bldDat: toNum_(v[KL.bldDat]) || 0, pct: toNum_(v[KL.pct]),
    vdKhoe: toNum_(v[KL.vdKhoe]), vdBld: toNum_(v[KL.vdBld]), vdMuon: toNum_(v[KL.vdMuon]) || 0, tongVd: toNum_(v[KL.tongVd]) || 0,
    thu1: toStr_(v[KL.thu1]), ghiChu: toStr_(v[KL.ghiChu])
  };
}

/** Chuyển 1 dòng của tab checklist thành object. */
function mapChecklistRow(v, rowNumber, fmtDate) {
  var items = [];
  for (var c = CL.itemStart; c <= CL.itemEnd; c++) items.push(toBool_(v[c]));
  return {
    row: rowNumber,
    duAn: toStr_(v[CL.duAn]).trim(), gd: toStr_(v[CL.gd]).trim(), tp: toStr_(v[CL.tp]).trim(),
    batDau: fmtDate(v[CL.batDau]), ketThuc: fmtDate(v[CL.ketThuc]), tuanHienTai: toNum_(v[CL.tuanHienTai]),
    items: items,
    pct: CL.pct.map(function (c) { return toNum_(v[c]); }),
    linkMtkd: toStr_(v[CL.linkMtkd]), linkBtcv: toStr_(v[CL.linkBtcv]), ghiChu: toStr_(v[CL.ghiChu])
  };
}

/**
 * Đọc các khối trong sheet "MKTPRO_SaleAdmin_ViecCanLam".
 * Sheet chia 4 nhóm cột (dòng 2 là tên nhóm), trong mỗi nhóm có các khối
 * bắt đầu bằng tiêu đề "1. ...", "2.1 ...", "2.2 ...", dòng kế là tiêu đề cột.
 * values: mảng 2 chiều (giá trị hiển thị). codes: danh sách mã khối cần lấy.
 */
function parseCongNo(values, codes) {
  var groups = [];
  var groupRow = values[1] || [];
  for (var c = 0; c < groupRow.length; c++) {
    var name = toStr_(groupRow[c]).trim();
    if (name) groups.push({ col: c, name: name.replace(/^[—\-\s]+/, '') });
  }
  var matchCode = function (title) { return codes.filter(function (k) { return title.indexOf(k + ' ') === 0; })[0]; };
  // Dòng tiêu đề khối: dòng mà ít nhất 1 nhóm có tiêu đề hợp lệ (nhóm khác có thể để trống tiêu đề)
  var titleRows = {};
  for (var r0 = 2; r0 < values.length; r0++) {
    groups.forEach(function (g) {
      var t = toStr_(values[r0][g.col]).trim();
      var k = t && matchCode(t);
      if (k && !titleRows[r0]) titleRows[r0] = k;
    });
  }
  var out = [];
  groups.forEach(function (g, gi) {
    var endCol = gi + 1 < groups.length ? groups[gi + 1].col : (groupRow.length || 999);
    for (var r = 2; r < values.length; r++) {
      if (!titleRows[r]) continue;
      var title = toStr_(values[r][g.col]).trim();
      if (title && !matchCode(title)) continue;           // ô có chữ khác (dòng dữ liệu) -> không phải tiêu đề
      var code = title ? matchCode(title) : titleRows[r];
      if (!title) {
        // nhóm mượn tiêu đề của nhóm bên cạnh: chỉ nhận khi dòng kế là tiêu đề bảng thật
        if (!/^khách hàng$/i.test(toStr_((values[r + 1] || [])[g.col]).trim())) continue;
        title = code;
      }
      // tiêu đề cột ở dòng kế
      var hdrRow = values[r + 1] || [];
      var cols = [];
      for (var c2 = g.col; c2 < endCol; c2++) {
        var h = toStr_(hdrRow[c2]).trim();
        if (!h) { if (cols.length) break; else continue; }
        cols.push({ col: c2, name: h });
      }
      if (!cols.length) continue;
      var rows = [];
      for (var r2 = r + 2; r2 < values.length; r2++) {
        var first = toStr_(values[r2][cols[0].col]).trim();
        if (!first || /^\d(\.\d)?\s/.test(first)) break;
        if (/^#(REF|N\/A|VALUE|ERROR)/.test(first)) continue;
        rows.push(cols.map(function (cc) { return toStr_(values[r2][cc.col]).trim(); }));
      }
      out.push({ nhom: g.name, code: code, tieuDe: title, cot: cols.map(function (x) { return x.name; }), dong: rows });
    }
  });
  return out;
}

/* ---------- Ngày tháng dạng 'yyyy-mm-dd' (tính theo UTC để không lệch múi giờ) ---------- */
function isoToMs_(iso) { var p = iso.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
function msToIso_(ms) { return new Date(ms).toISOString().slice(0, 10); }
function addDays(iso, n) { return msToIso_(isoToMs_(iso) + n * 864e5); }
function diffDays(a, b) { return Math.round((isoToMs_(a) - isoToMs_(b)) / 864e5); }
function dow(iso) { return new Date(isoToMs_(iso)).getUTCDay(); }
function mondayOf(iso) { var d = dow(iso); return addDays(iso, d === 0 ? -6 : 1 - d); }
/** Tuần dự án (1, 2, 3, 4, 5...) tính từ ngày bắt đầu; ngày 1–7 là tuần 1. */
function projectWeek(batDau, iso) { return Math.max(1, Math.floor(diffDays(iso, batDau) / 7) + 1); }

/**
 * Lập danh sách việc truyền thông cho 1 ngày.
 * projects: [{duAn, tp, gd, batDau, ketThuc}] ; lich: CFG.LICH
 */
function tasksForDay(projects, iso, lich) {
  var tasks = [];
  var d = dow(iso);
  projects.forEach(function (p) {
    if (!p.duAn || !p.batDau) return;
    var ketThuc = p.ketThuc || addDays(p.batDau, 30);
    if (diffDays(iso, p.batDau) < 0) return;               // chưa bắt đầu
    var conLai = diffDays(ketThuc, iso);
    var tuan = projectWeek(p.batDau, iso);
    var base = { duAn: p.duAn, tp: p.tp, gd: p.gd, tuan: Math.min(tuan, 4), nhom: 'AE ' + p.duAn };
    if (iso === p.batDau) {
      tasks.push(Object.assign({ loai: 'vinhDanh', gio: 'Ngay khi nhận', tieuDe: 'Vinh danh GĐ + TP/TN, gửi bộ tài liệu' }, base));
      tasks.push(Object.assign({ loai: 'loTrinh', gio: 'Sau tin vinh danh', tieuDe: 'Gửi lộ trình 4 tuần' }, base));
    }
    if (conLai < -7) return;                                // đã quá hạn lâu, không truyền thông định kỳ
    if (tuan <= 4 || conLai >= 0) {
      if (d === lich.checklist.thu) tasks.push(Object.assign({ loai: 'checklist', gio: lich.checklist.gio, tieuDe: 'Checklist tuần ' + Math.min(tuan, 4) }, base));
      lich.nhac.forEach(function (n) {
        if (d === n.thu) tasks.push(Object.assign({ loai: 'nhac', gio: n.gio, tieuDe: 'Nhắc checklist tuần ' + Math.min(tuan, 4) }, base));
      });
    }
    if (conLai === lich.nghiemThuTruoc || conLai === lich.nghiemThuTruoc - 1) {
      tasks.push(Object.assign({ loai: 'nghiemThu', gio: 'Trong ngày', tieuDe: 'Thu file nghiệm thu (còn ' + conLai + ' ngày)', conLai: conLai }, base));
    }
  });
  if (projects.length) tasks.push({ loai: 'baoCaoNgay', gio: lich.baoCaoNgay, tieuDe: 'Tổng hợp báo cáo ngày', nhom: 'Chạy gói DT30 và DT30 mini - MKTPRO', duAn: '', tp: '', gd: '' });
  tasks.sort(function (a, b) { return String(a.gio).localeCompare(String(b.gio)); });
  return tasks;
}

/** Trạng thái dự án theo ngày hôm nay */
function projectStatus(p, iso) {
  var ketThuc = p.ketThuc || addDays(p.batDau, 30);
  var conLai = diffDays(ketThuc, iso);
  var tuan = projectWeek(p.batDau, iso);
  var trangThai = conLai < 0 ? 'Quá hạn nghiệm thu' : (conLai <= 4 ? 'Sắp nghiệm thu' : 'Đang chạy');
  return { tuan: tuan, conLai: conLai, ketThuc: ketThuc, trangThai: trangThai };
}

if (typeof module !== 'undefined') {
  module.exports = { KL: KL, CL: CL, mapKyLuatRow: mapKyLuatRow, mapChecklistRow: mapChecklistRow, parseCongNo: parseCongNo,
    addDays: addDays, diffDays: diffDays, dow: dow, mondayOf: mondayOf, projectWeek: projectWeek, tasksForDay: tasksForDay, projectStatus: projectStatus };
}


/**
 * Web Cơ Động MKTPRO – phần máy chủ (Google Apps Script).
 * Web chạy dưới quyền của người đang xem: ai được chia sẻ file Cẩm nang thì xem được,
 * ai có quyền sửa file thì tick được trên web.
 */

function doGet() {
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('Cơ Động MKTPRO')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/* ---------------- Tiện ích ---------------- */

function tz_() { return Session.getScriptTimeZone() || 'Asia/Ho_Chi_Minh'; }

function fmtDate_(v) {
  if (v instanceof Date && !isNaN(v)) return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  return '';
}

function today_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd'); }

function camNang_() { return SpreadsheetApp.openById(CFG.CAM_NANG_ID); }

function sheet_(name) {
  var sh = camNang_().getSheetByName(name);
  if (!sh) throw new Error('Không tìm thấy tab "' + name + '" trong Cẩm nang Cơ Động.');
  return sh;
}

function userEmail_() {
  try { return (Session.getActiveUser().getEmail() || '').toLowerCase(); } catch (e) { return ''; }
}

function canEdit_() {
  var email = userEmail_();
  if (!email) return false;
  try {
    return camNang_().getEditors().some(function (u) { return (u.getEmail() || '').toLowerCase() === email; });
  } catch (e) {
    return false;
  }
}

function readRows_(sheetName, firstRow, width, keyCol, mapper) {
  var sh = sheet_(sheetName);
  var last = Math.min(sh.getLastRow(), firstRow + CFG.MAX_ROWS - 1);
  if (last < firstRow) return [];
  var values = sh.getRange(firstRow, 1, last - firstRow + 1, width).getValues();
  var out = [];
  values.forEach(function (v, i) {
    if (String(v[keyCol]).trim() === '') return;
    out.push(mapper(v, firstRow + i, fmtDate_));
  });
  return out;
}

/* ---------------- API cho giao diện ---------------- */

function apiBootstrap() {
  var thamSo = {};
  try {
    var v = sheet_(CFG.TAB_THAM_SO).getRange(2, 1, 5, 2).getValues();
    thamSo = { khoeYeuCau: v[0][1], bldYeuCau: v[1][1], phat2: v[2][1], phat3: v[3][1], phatMuon: v[4][1] };
  } catch (e) { /* tab tham số không bắt buộc */ }
  return {
    email: userEmail_(),
    canEdit: canEdit_(),
    today: today_(),
    lich: CFG.LICH,
    mucTieuDat: CFG.MUC_TIEU_DAT,
    thamSo: thamSo
  };
}

function apiKyLuat() {
  return readRows_(CFG.TAB_KY_LUAT, CFG.KY_LUAT_FIRST_ROW, KL.WIDTH, KL.duAn, mapKyLuatRow);
}

function apiChecklist() {
  var sh = sheet_(CFG.TAB_CHECKLIST);
  var labels = sh.getRange(CFG.CHECKLIST_FIRST_ROW - 1, CL.itemStart + 1, 1, CL.itemEnd - CL.itemStart + 1).getDisplayValues()[0];
  var rows = readRows_(CFG.TAB_CHECKLIST, CFG.CHECKLIST_FIRST_ROW, CL.WIDTH, CL.duAn, mapChecklistRow);
  return { labels: labels, weeks: CL.weeks.map(function (w) { return [w[0] - CL.itemStart, w[1] - CL.itemStart]; }), rows: rows };
}

function apiCongNo() {
  var ss = SpreadsheetApp.openById(CFG.CONG_NO_ID);
  var sh = ss.getSheetByName(CFG.TAB_CONG_NO);
  if (!sh) throw new Error('Không tìm thấy tab "' + CFG.TAB_CONG_NO + '" trong file công nợ.');
  var values = sh.getRange(1, 1, Math.min(sh.getLastRow(), 80), Math.min(sh.getLastColumn(), 40)).getDisplayValues();
  return parseCongNo(values, CFG.CONG_NO_KHOI);
}

/** Tải tất cả dữ liệu một lần. Phần công nợ lỗi (không có quyền) thì vẫn trả các phần khác. */
function apiAll() {
  var res = { boot: apiBootstrap(), kyLuat: [], checklist: null, congNo: null, loi: {} };
  try { res.kyLuat = apiKyLuat(); } catch (e) { res.loi.kyLuat = e.message; }
  try { res.checklist = apiChecklist(); } catch (e) { res.loi.checklist = e.message; }
  try { res.congNo = apiCongNo(); } catch (e) { res.loi.congNo = e.message; }
  res.lich = buildLich_(res.checklist ? res.checklist.rows : [], res.boot.today);
  return res;
}

/** Trạng thái từng dự án + việc truyền thông hôm nay và 7 ngày tới. */
function buildLich_(rows, today) {
  var projects = rows.filter(function (p) { return p.batDau; });
  var duAn = projects.map(function (p) {
    var st = projectStatus(p, today);
    return { duAn: p.duAn, gd: p.gd, tp: p.tp, batDau: p.batDau, ketThuc: st.ketThuc, tuan: st.tuan, conLai: st.conLai, trangThai: st.trangThai };
  });
  var ngay = [];
  for (var i = 0; i < 7; i++) {
    var d = addDays(today, i);
    ngay.push({ ngay: d, thu: dow(d), viec: tasksForDay(projects, d, CFG.LICH) });
  }
  return { duAn: duAn, ngay: ngay };
}

/**
 * Ghi 1 ô. tab: 'kyLuat' | 'checklist'. col: số cột (1-based). value: true/false, số hoặc chữ.
 * Trả về dòng sau khi Sheet tính lại công thức.
 */
function apiSetCell(tab, row, col, value) {
  var conf = tab === 'kyLuat'
    ? { name: CFG.TAB_KY_LUAT, first: CFG.KY_LUAT_FIRST_ROW, allow: KL_EDITABLE, width: KL.WIDTH, mapper: mapKyLuatRow }
    : tab === 'checklist'
      ? { name: CFG.TAB_CHECKLIST, first: CFG.CHECKLIST_FIRST_ROW, allow: CL_EDITABLE, width: CL.WIDTH, mapper: mapChecklistRow }
      : null;
  if (!conf) throw new Error('Tab không hợp lệ.');
  row = Number(row); col = Number(col);
  if (!(row >= conf.first && row < conf.first + CFG.MAX_ROWS)) throw new Error('Dòng không hợp lệ.');
  var kind = conf.allow[col];
  if (!kind) throw new Error('Cột này không được sửa từ web.');
  if (!canEdit_()) throw new Error('Bạn chỉ có quyền xem. Nhờ quản lý cấp quyền sửa file Cẩm nang Cơ Động.');

  var v;
  if (kind === 'bool') v = value === true || value === 'true';
  else if (kind === 'number') { v = value === '' ? '' : Number(value); if (v !== '' && (isNaN(v) || v < 0)) throw new Error('Phải nhập số ≥ 0.'); }
  else if (kind === 'url') { v = String(value || '').trim(); if (v && !/^https?:\/\//i.test(v)) throw new Error('Link phải bắt đầu bằng http:// hoặc https://'); }
  else v = String(value || '').slice(0, 2000);

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = sheet_(conf.name);
    sh.getRange(row, col).setValue(v);
    SpreadsheetApp.flush();
    var vals = sh.getRange(row, 1, 1, conf.width).getValues()[0];
    return conf.mapper(vals, row, fmtDate_);
  } finally {
    lock.releaseLock();
  }
}

/** Thêm dự án mới vào tab CHECKLIST 4 TUẦN. */
function apiAddProject(p) {
  if (!canEdit_()) throw new Error('Bạn chỉ có quyền xem.');
  if (!p || !p.duAn || !p.batDau) throw new Error('Cần tên dự án và ngày bắt đầu.');
  var sh = sheet_(CFG.TAB_CHECKLIST);
  var names = sh.getRange(CFG.CHECKLIST_FIRST_ROW, 1, CFG.MAX_ROWS, 1).getValues();
  var target = -1;
  for (var i = 0; i < names.length; i++) {
    var n = String(names[i][0]).trim();
    if (n.toLowerCase() === String(p.duAn).trim().toLowerCase()) throw new Error('Dự án "' + p.duAn + '" đã có trong checklist.');
    if (!n && target < 0) target = CFG.CHECKLIST_FIRST_ROW + i;
  }
  if (target < 0) throw new Error('Bảng checklist đã đầy.');
  var parts = p.batDau.split('-');
  sh.getRange(target, 1, 1, 4).setValues([[String(p.duAn).trim(), String(p.gd || '').trim(), String(p.tp || '').trim(),
    new Date(+parts[0], +parts[1] - 1, +parts[2])]]);
  SpreadsheetApp.flush();
  return apiChecklist();
}

/** Tạo các dòng đo lường cho 1 tuần (ngày Thứ 2) từ danh sách dự án đang chạy. */
function apiAddWeek(mondayIso) {
  if (!canEdit_()) throw new Error('Bạn chỉ có quyền xem.');
  mondayIso = mondayOf(mondayIso || today_());
  var projects = apiChecklist().rows.filter(function (p) {
    if (!p.batDau) return false;
    var st = projectStatus(p, mondayIso);
    return diffDays(addDays(mondayIso, 6), p.batDau) >= 0 && st.conLai >= -7;
  });
  var sh = sheet_(CFG.TAB_KY_LUAT);
  var first = CFG.KY_LUAT_FIRST_ROW;
  var vals = sh.getRange(first, 1, CFG.MAX_ROWS, 2).getValues();
  var have = {};
  var empty = [];
  vals.forEach(function (v, i) {
    var name = String(v[1]).trim();
    if (name) { if (fmtDate_(v[0]) === mondayIso) have[name.toLowerCase()] = true; }
    else empty.push(first + i);
  });
  var add = projects.filter(function (p) { return !have[p.duAn.toLowerCase()]; });
  if (add.length > empty.length) throw new Error('Bảng đo lường không đủ dòng trống.');
  var mp = mondayIso.split('-');
  add.forEach(function (p, i) {
    var bp = p.batDau.split('-');
    sh.getRange(empty[i], 1, 1, 5).setValues([[new Date(+mp[0], +mp[1] - 1, +mp[2]), p.duAn, p.gd, p.tp,
      new Date(+bp[0], +bp[1] - 1, +bp[2])]]);
  });
  SpreadsheetApp.flush();
  return { tuan: mondayIso, daThem: add.map(function (p) { return p.duAn; }), kyLuat: apiKyLuat() };
}
