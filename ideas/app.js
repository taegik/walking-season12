(function () {
  "use strict";
  var CFG = window.IDEA_CONFIG || {};
  var D = window.WALK_DATA || {};
  var MONTHS = ["4월","5월","6월","7월","8월","9월","10월","11월","12월","상시(연중)","잘 모르겠어요"];
  var TYPES = ["새로운 미션","기존 월 미션 보완","상시 이벤트"];
  var RULES = [
    { v: "도전", h: "내 목표에 한 걸음 더" },
    { v: "연결", h: "사람과 사람을 잇는" },
    { v: "존중", h: "서로·환경을 아끼는" },
    { v: "잘 모르겠어요", h: "" }
  ];
  var HOWS = ["걸음수 연동","인증샷","후기·소감","함께 걷기","기부·나눔","스탬프·퀴즈","기타"];
  var RW_MEANS = ["현금","배민 쿠폰","채권","걷기용품","상품권·기프티콘","시간 보상","기부·나눔","기타"];
  var RW_MODES = ["달성자 전원 소액","단계별 차등(초·중·고)","추첨","우수자·랭킹","팀·그룹 함께","잘 모르겠어요"];
  var RW_MONTHS = ["모든 미션 공통"].concat(MONTHS.slice(0, 9));

  /* ---------- helpers ---------- */
  function $(id){ return document.getElementById(id); }
  function el(tag, attrs, kids){
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function(k){
      if (k === "class") n.className = attrs[k];
      else if (k === "text") n.textContent = attrs[k];
      else if (k.indexOf("on") === 0) n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function(c){ if (c) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function num(n){ return Number(n).toLocaleString("ko-KR"); }
  function toast(msg){
    var t = $("toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(function(){ t.hidden = true; }, 2600);
  }
  function lsGet(k, d){ try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch(e){ return d; } }
  function lsSet(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} }
  function scrollTo(id){ var n = $(id); if (n) n.scrollIntoView({ behavior: "smooth", block: "start" }); }

  var LIVE = !!CFG.appsScriptUrl;
  var isClosed = CFG.closeAt && Date.now() > Date.parse(CFG.closeAt);

  /* ---------- voter id ---------- */
  var voter = lsGet("walk27_voter", null);
  if (!voter) { voter = "v" + Math.random().toString(36).slice(2) + Date.now().toString(36); lsSet("walk27_voter", voter); }
  var voted = lsGet("walk27_voted", []);

  /* ---------- API (live: Apps Script / preview: localStorage) ---------- */
  function timeoutFetch(url, opt){
    var c = new AbortController(); var t = setTimeout(function(){ c.abort(); }, 20000);
    opt = opt || {}; opt.signal = c.signal;
    return fetch(url, opt).then(function(r){ clearTimeout(t); return r.json(); });
  }
  var SAMPLE = [
    { id: "s1", month: "5월", type: "기존 월 미션 보완", rule: "연결", how: ["인증샷","함께 걷기"], title: "가족 인증샷에 반려동물도 인정해 주세요", desc: "(예시) 이렇게 한 줄 아이디어를 적어 주시면 돼요.", kind: "mission", votes: 3, ts: 3, sample: true },
    { id: "s2", month: "상시(연중)", type: "상시 이벤트", rule: "도전", how: ["걸음수 연동"], title: "비 오는 날 걸으면 추가 포인트", desc: "(예시) 설문에서 나온 의견을 참고한 예시입니다.", kind: "mission", votes: 2, ts: 2, sample: true },
    { id: "s4", kind: "reward", month: "공통", type: "달성자 전원 소액", rule: "", how: ["상품권·기프티콘"], title: "달성하면 커피 쿠폰 한 장", desc: "(예시) 이런 식으로 보상 아이디어를 적어 주세요.", votes: 2, ts: 2.5, sample: true },
    { id: "s3", month: "8월", type: "새로운 미션", rule: "존중", how: ["인증샷"], title: "퇴근길 한 정거장 먼저 내려 걷기", desc: "(예시)", kind: "mission", votes: 1, ts: 1, sample: true }
  ];
  var api = {
    list: function(){
      if (!LIVE) {
        var mine = lsGet("walk27_preview", []);
        var votes = lsGet("walk27_preview_votes", {});
        return Promise.resolve(SAMPLE.concat(mine).map(function(i){
          var c = JSON.parse(JSON.stringify(i)); c.votes = (i.votes || 0) + (votes[i.id] || 0); return c;
        }));
      }
      return timeoutFetch(CFG.appsScriptUrl + "?action=list&_=" + Date.now()).then(function(r){
        if (!r || !r.ok) throw new Error((r && r.error) || "목록을 불러오지 못했어요");
        return r.ideas || [];
      });
    },
    submit: function(p){
      if (!LIVE) {
        var mine = lsGet("walk27_preview", []);
        mine.push({ id: "p" + Date.now(), kind: p.kind, month: p.month, type: p.type, rule: p.rule, how: p.how, title: p.title, desc: p.desc, votes: 0, ts: Date.now() });
        lsSet("walk27_preview", mine);
        return Promise.resolve({ ok: true });
      }
      return timeoutFetch(CFG.appsScriptUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(Object.assign({ action: "submit", voter: voter }, p)) });
    },
    vote: function(id){
      if (!LIVE) {
        var v = lsGet("walk27_preview_votes", {}); v[id] = (v[id] || 0) + 1; lsSet("walk27_preview_votes", v);
        return Promise.resolve({ ok: true });
      }
      return timeoutFetch(CFG.appsScriptUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "vote", id: id, voter: voter }) });
    }
  };

  /* ---------- 1. history ---------- */
  function renderHistory(){
    var t = D.total;
    var kp = [
      [num(t.people) + "명", "12시즌 누적 참여(임직원+가족·지인)"],
      [(t.steps / 100000000).toFixed(1) + "억 보", "누적 걸음수"],
      [num(t.co2) + "톤", "누적 CO₂ 감축 환산"],
      [Math.round(t.family / t.people * 100) + "%", "가족·지인 비중"]
    ];
    var k = $("kpis");
    kp.forEach(function(x){ k.appendChild(el("div", { class: "kpi" }, [el("b", { text: x[0] }), el("span", { text: x[1] })])); });

    var max = Math.max.apply(null, D.seasons.map(function(s){ return s.staff + s.family; }));
    var peak = D.seasons.reduce(function(a, s){ return (s.staff + s.family) > (a.staff + a.family) ? s : a; });
    var wrap = $("seasonBars");
    D.seasons.forEach(function(s){
      var tot = s.staff + s.family, H = 130;
      var stack = el("div", { class: "stack", style: "height:" + Math.round(tot / max * H) + "px", title: "시즌" + s.s + " · 임직원 " + num(s.staff) + " · 가족·지인 " + num(s.family) }, [
        el("i", { class: "f", style: "height:" + (s.family / tot * 100) + "%" }),
        el("i", { class: "st", style: "height:" + (s.staff / tot * 100) + "%" })
      ]);
      wrap.appendChild(el("div", { class: "sb" + (s === peak ? " peak" : "") }, [
        el("div", { class: "tot", text: num(tot) }), stack,
        el("div", { class: "lab", text: String(s.s) }), el("div", { class: "mode", text: s.mode })
      ]));
    });

    function mini(id, arr){
      var box = $(id);
      arr.forEach(function(r){
        box.appendChild(el("div", { class: "mb" }, [
          el("span", { text: r.s }),
          el("div", { class: "track" }, [el("i", { style: "width:" + r.v + "%" })]),
          el("em", { text: r.v + "%" })
        ]));
      });
    }
    mini("spotCoupon", D.spots.coupon); mini("spotFamily", D.spots.family);
  }

  /* ---------- 2. voices ---------- */
  function renderVoices(){
    var box = $("surveyBlocks");
    D.survey.forEach(function(sv){
      var card = el("div", { class: "sv" }, [el("h4", { text: sv.title })]);
      sv.rows.forEach(function(r){
        var row = el("div", { class: "svrow" }, [el("div", { class: "l", text: r.l })]);
        [["a", r.a], ["b", r.b]].forEach(function(p){
          if (p[1] == null) return;
          row.appendChild(el("div", { class: "b" }, [
            el("div", { class: "t" }, [el("i", { class: p[0], style: "width:" + Math.min(100, p[1]) + "%" })]),
            el("span", { class: "n", text: p[1] + "%" })
          ]));
        });
        card.appendChild(row);
      });
      box.appendChild(card);
    });
    var chips = $("seedChips");
    D.seeds.forEach(function(s){
      chips.appendChild(el("button", { type: "button", class: "chip seed", onclick: function(){
        setKind("mission");
        var f = $("fTitle");
        if (!f.value.trim()) { f.value = s.t; updCount(); }
        toast("‘" + s.t + "’ 을(를) 아이디어 칸에 넣었어요");
        scrollTo("submit");
      } }, [s.t, el("small", { text: s.src })]));
    });
  }

  function renderRewards(){
    var h = $("rewardHist");
    D.rewards.forEach(function(r){
      h.appendChild(el("div", { class: "rh" }, [el("b", { text: r.name }), el("div", { class: "u", text: r.use }), el("div", { class: "n", text: r.note })]));
    });
    var m = $("rewardModes");
    D.rewardModes.forEach(function(r){
      m.appendChild(el("div", { class: "md" }, [el("b", { text: r.t }), el("div", { class: "d", text: r.d }), el("div", { class: "s", text: r.s }), el("div", { class: "n", text: r.n })]));
    });
    var c = $("rewardSeedChips");
    D.rewardSeeds.forEach(function(s){
      c.appendChild(el("button", { type: "button", class: "chip seed", onclick: function(){
        setKind("reward");
        var f = $("fTitle"); if (!f.value.trim()) { f.value = s.t; updCount(); }
        toast("‘" + s.t + "’ 을(를) 보상 아이디어 칸에 넣었어요"); scrollTo("submit");
      } }, [s.t, el("small", { text: s.src })]));
    });
  }

  /* ---------- 3. missions ---------- */
  var ideaCountByMonth = {};
  function renderMissions(){
    var g = $("missionGrid"); g.innerHTML = "";
    D.missions.forEach(function(m){
      var key = m.m + "월";
      var cnt = ideaCountByMonth[key] || 0;
      g.appendChild(el("div", { class: "mc r-" + m.rule + (m.dashed ? " dashed" : "") }, [
        el("div", { class: "top" }, [el("span", { class: "mo", text: key }), el("span", { class: "rule r-" + m.rule, text: m.rule })]),
        el("div", { class: "nm", text: m.name }),
        el("div", { class: "ds", text: m.desc }),
        cnt ? el("div", { class: "count", text: "💡 모인 아이디어 " + cnt + "개" }) : null,
        el("button", { type: "button", onclick: function(){ setKind("mission"); pick.month.set(key); pick.type.set("기존 월 미션 보완"); pick.rule.set(m.rule); toast(key + "에 제안해 볼까요?"); scrollTo("submit"); } }, ["이 달에 제안하기"])
      ]));
    });
  }
  function renderExtras(){
    var g = $("extraGrid");
    D.extras.forEach(function(x){
      g.appendChild(el("div", { class: "ec" }, [
        el("div", { class: "top" }, [el("span", { class: "rule r-" + x.rule, text: x.rule })]),
        el("div", { class: "nm", text: x.name }),
        el("div", { class: "ds", text: x.desc }),
        el("span", { class: "how", text: "참여 방식 · " + x.how }),
        el("button", { type: "button", onclick: function(){
          setKind("mission"); var f = $("fTitle"); if (!f.value.trim()) { f.value = x.name + " 좋아요"; updCount(); }
          pick.rule.set(x.rule); toast("‘" + x.name + "’ 에 의견을 남겨 보세요"); scrollTo("submit");
        } }, ["이거 좋아요 · 의견 남기기"])
      ]));
    });
  }

  /* ---------- 4. form ---------- */
  function Picker(id, opts, single, onChange){
    var root = $(id), sel = [];
    var btns = {};
    opts.forEach(function(o){
      var v = typeof o === "string" ? o : o.v, h = typeof o === "string" ? "" : o.h;
      var b = el("button", { type: "button", class: "chip", "aria-pressed": "false" }, [v, h ? el("small", { text: h }) : null]);
      b.addEventListener("click", function(){ toggle(v); });
      btns[v] = b; root.appendChild(b);
    });
    function paint(){ Object.keys(btns).forEach(function(k){ var on = sel.indexOf(k) > -1; btns[k].classList.toggle("on", on); btns[k].setAttribute("aria-pressed", on); }); }
    function toggle(v){
      var i = sel.indexOf(v);
      if (single) sel = (i > -1) ? [] : [v]; else { if (i > -1) sel.splice(i, 1); else sel.push(v); }
      paint(); if (onChange) onChange(sel.slice());
    }
    return { get: function(){ return single ? (sel[0] || "") : sel.slice(); }, set: function(v){ sel = [v]; paint(); if (onChange) onChange([v]); }, clear: function(){ sel = []; paint(); if (onChange) onChange([]); } };
  }
  var pick = {};
  var kind = "mission";
  function setKind(k){
    kind = k;
    $("tabMission").classList.toggle("on", k === "mission"); $("tabReward").classList.toggle("on", k === "reward");
    $("tabMission").setAttribute("aria-selected", k === "mission"); $("tabReward").setAttribute("aria-selected", k === "reward");
    $("missionFields").hidden = k !== "mission"; $("rewardFields").hidden = k !== "reward";
    $("titleLegend").textContent = k === "mission" ? "⑤ 아이디어를 한 줄로 알려 주세요" : "④ 보상 아이디어를 한 줄로 알려 주세요";
    $("fTitle").placeholder = k === "mission" ? "예) 점심시간 10분 동료와 걷기 인증" : "예) 달성자 전원에게 커피 쿠폰 한 장";
    msg("");
  }
  function initForm(){
    pick.month = Picker("monthPick", MONTHS, true);
    pick.type = Picker("typePick", TYPES, true);
    pick.rule = Picker("rulePick", RULES, true);
    pick.how = Picker("howPick", HOWS, false);
    pick.rwMeans = Picker("rwMeansPick", RW_MEANS, false, function(sel){ $("rwEtc").hidden = sel.indexOf("기타") < 0; if ($("rwEtc").hidden) $("rwEtc").value = ""; });
    pick.rwMode = Picker("rwModePick", RW_MODES, true);
    pick.rwMonth = Picker("rwMonthPick", RW_MONTHS, true);
    $("tabMission").addEventListener("click", function(){ setKind("mission"); });
    $("tabReward").addEventListener("click", function(){ setKind("reward"); });
    $("fTitle").addEventListener("input", updCount);
    $("fDesc").addEventListener("input", updCount);
    $("ideaForm").addEventListener("submit", onSubmit);
    if (isClosed) { $("closedNotice").hidden = false; $("ideaForm").hidden = true; }
  }
  function updCount(){ $("titleCount").textContent = $("fTitle").value.length; $("descCount").textContent = $("fDesc").value.length; }
  function msg(text, cls){ var m = $("formMsg"); m.textContent = text; m.className = "form-msg " + (cls || ""); }

  function onSubmit(e){
    e.preventDefault();
    if ($("ideaForm").elements.hp.value) return;           // 봇 방지
    if (isClosed) return;
    var p = { kind: kind, title: $("fTitle").value.trim(), desc: $("fDesc").value.trim() };
    if (kind === "mission") {
      p.month = pick.month.get(); p.type = pick.type.get() || "새로운 미션"; p.rule = pick.rule.get() || "잘 모르겠어요"; p.how = pick.how.get();
      if (!p.month) return msg("① 어느 달에 있으면 좋을지 골라 주세요.", "err");
      if (p.title.length < 2) return msg("⑤ 아이디어를 한 줄로 적어 주세요. (2자 이상)", "err");
    } else {
      var means = pick.rwMeans.get(), etc = $("rwEtc").value.trim();
      if (!means.length) return msg("① 보상 수단을 하나 이상 골라 주세요.", "err");
      if (means.indexOf("기타") > -1 && !etc) return msg("기타 보상이 어떤 건지 적어 주세요.", "err");
      p.how = means.map(function(m){ return m === "기타" ? "기타: " + etc : m; });
      p.type = pick.rwMode.get() || "잘 모르겠어요";
      var rm = pick.rwMonth.get(); p.month = (!rm || rm === "모든 미션 공통") ? "공통" : rm; p.rule = "";
      if (p.title.length < 2) return msg("④ 보상 아이디어를 한 줄로 적어 주세요. (2자 이상)", "err");
    }
    var btn = $("submitBtn"); btn.disabled = true; btn.textContent = "보내는 중…"; msg("");
    api.submit(p).then(function(r){
      if (!r || !r.ok) throw new Error((r && r.error) || "접수에 실패했어요");
      msg("아이디어가 접수되었어요. 고맙습니다! 🙌", "ok"); toast("아이디어가 접수되었어요 🙌");
      ["fTitle","fDesc","rwEtc"].forEach(function(i){ $(i).value = ""; }); $("rwEtc").hidden = true;
      Object.keys(pick).forEach(function(k){ pick[k].clear(); }); updCount();
      return loadWall();
    }).catch(function(err){
      msg("잠시 문제가 생겼어요. 다시 한 번 눌러 주세요. (" + (err && err.message ? err.message : "네트워크") + ")", "err");
    }).then(function(){ btn.disabled = false; btn.textContent = "아이디어 보내기"; });
  }

  /* ---------- 5. wall ---------- */
  var ideas = [], filter = "전체", kindF = "전체", sortBy = "votes";
  function loadWall(){
    return api.list().then(function(list){ ideas = list; countByMonth(); renderWall(); renderMissions(); })
      .catch(function(){ $("wallList").innerHTML = ""; $("wallEmpty").hidden = false; $("wallEmpty").textContent = "아이디어를 불러오지 못했어요. 새로고침 해 주세요."; });
  }
  function countByMonth(){ ideaCountByMonth = {}; ideas.forEach(function(i){ if (!i.sample && i.kind !== "reward") ideaCountByMonth[i.month] = (ideaCountByMonth[i.month] || 0) + 1; }); }
  function initFilter(){
    var f = $("wallFilter");
    var kf = $("kindFilter");
    ["전체","미션","보상"].forEach(function(k){
      kf.appendChild(el("button", { type: "button", class: "chip" + (k === "전체" ? " on" : ""), onclick: function(){
        kindF = k; Array.prototype.forEach.call(kf.children, function(c){ c.classList.toggle("on", c.textContent === k); }); renderWall();
      } }, [k]));
    });
    ["전체"].concat(MONTHS.slice(0, 10), ["공통"]).forEach(function(m){
      var b = el("button", { type: "button", class: "chip" + (m === "전체" ? " on" : ""), onclick: function(){
        filter = m; Array.prototype.forEach.call(f.children, function(c){ c.classList.toggle("on", c.textContent === m); }); renderWall();
      } }, [m]);
      f.appendChild(b);
    });
    Array.prototype.forEach.call(document.querySelectorAll(".sortbtn"), function(b){
      b.addEventListener("click", function(){
        sortBy = b.dataset.sort;
        Array.prototype.forEach.call(document.querySelectorAll(".sortbtn"), function(x){ x.classList.toggle("active", x === b); });
        renderWall();
      });
    });
  }
  function renderWall(){
    var list = ideas.filter(function(i){
      var isR = i.kind === "reward";
      return (filter === "전체" || i.month === filter) && (kindF === "전체" || (kindF === "보상") === isR);
    });
    list.sort(function(a, b){ return sortBy === "votes" ? ((b.votes - a.votes) || (b.ts - a.ts)) : (b.ts - a.ts); });
    var box = $("wallList"); box.innerHTML = "";
    $("wallEmpty").hidden = list.length > 0;
    if (!list.length) $("wallEmpty").textContent = "아직 모인 아이디어가 없어요. 첫 번째 주인공이 되어 주세요!";
    list.forEach(function(i){
      var on = voted.indexOf(i.id) > -1;
      var isR = i.kind === "reward";
      var meta = el("div", { class: "meta" }, [
        el("span", { class: "kind" + (isR ? " reward" : ""), text: isR ? "🎁 보상" : "💡 미션" }),
        el("span", { class: "m", text: i.month === "공통" ? "모든 미션" : i.month })
      ]);
      if (!isR && i.rule && i.rule !== "잘 모르겠어요") meta.appendChild(el("span", { text: i.rule }));
      if (i.type && !(isR && i.type === "잘 모르겠어요")) meta.appendChild(el("span", { text: i.type }));
      (i.how || []).forEach(function(h){ meta.appendChild(el("span", { class: isR ? "rw" : "", text: h })); });
      var like = el("button", { type: "button", class: "like" + (on ? " on" : ""), "aria-label": "공감" }, ["👍 " + (i.votes || 0)]);
      like.addEventListener("click", function(){
        if (voted.indexOf(i.id) > -1) return toast("이미 공감했어요");
        voted.push(i.id); lsSet("walk27_voted", voted);
        i.votes = (i.votes || 0) + 1; like.textContent = "👍 " + i.votes; like.classList.add("on");
        api.vote(i.id).then(function(r){ if (!r || !r.ok) throw new Error(); }).catch(function(){
          voted = voted.filter(function(x){ return x !== i.id; }); lsSet("walk27_voted", voted);
          i.votes--; like.textContent = "👍 " + i.votes; like.classList.remove("on"); toast("공감이 전달되지 않았어요. 다시 눌러 주세요");
        });
      });
      box.appendChild(el("article", { class: "idea" }, [
        meta, el("h5", { text: i.title }), i.desc ? el("p", { text: i.desc }) : null,
        el("div", { class: "bottom" }, [el("span", { class: "by", text: "" }), i.sample ? el("span", { class: "sample-tag", text: "예시" }) : like])
      ]));
    });
  }

  /* ---------- init ---------- */
  function init(){
    document.title = CFG.pageTitle ? CFG.pageTitle + " · 월별 미션 아이디어" : document.title;
    if (CFG.periodText) { var pb = $("periodBadge"); pb.textContent = CFG.periodText + " 접수"; pb.hidden = false; }
    if (!LIVE) $("previewBanner").hidden = false;
    renderHistory(); renderVoices(); renderRewards(); renderExtras(); initForm(); initFilter(); renderMissions(); loadWall();
  }
  init();
})();
