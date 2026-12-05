const pmId = (a, b) => 'pm_' + [a.toLowerCase(), b.toLowerCase()].sort().join('__');

async function startApp() {
  try { contacts = JSON.parse(localStorage.getItem('sg_c_' + me.username) || '[]'); } catch (e) { contacts = []; }
  renderChats();
  await selChat(actChat);
  await loadStories();
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(() => loadMsgs(false), 3000);
}

function addContact(u) {
  if (u.username === me.username || contacts.find(x => x.username === u.username)) return;
  contacts.unshift({ username: u.username, display_name: u.display_name, avatar: u.avatar || '' });
  localStorage.setItem('sg_c_' + me.username, JSON.stringify(contacts));
  renderChats();
}

function renderChats() {
  const l = $('chatList'); l.innerHTML = '';
  const addRow = (id, type, title, uname, av, prev, isCh) => {
    const d = document.createElement('div');
    d.className = 'chat-item' + (actChat.id === id ? ' active' : '');
    const avH = isCh ? '📢' : (av ? '<img src="' + av + '"/>' : (title === 'Избранное' ? '🔖' : (title[0] || '?').toUpperCase()));
    d.innerHTML = '<div class="av' + (isCh ? ' ch' : '') + '"' + (title === 'Избранное' ? ' style="background:#4fa3f7"' : '') + '>' + avH + '</div><div class="c-info"><div class="c-top"><div class="c-name">' + esc(title) + (uname ? bdg(uname) : '') + '</div></div><div class="c-prev">' + esc(prev) + '</div></div>';
    d.onclick = () => selChat({ id, type, title, username: uname, avatar: av });
    l.appendChild(d);
  };
  addRow('channel_gbr69', 'channel', 'ShogeeGram', 'gbr69', '', 'Канал • владелец @gbr69', true);
  addRow(pmId(me.username, me.username), 'pm', 'Избранное', me.username, '', 'Сохраненные заметки', false);
  contacts.forEach(c => addRow(pmId(me.username, c.username), 'pm', c.display_name, c.username, c.avatar, '@' + c.username, false));
}

async function selChat(c) {
  actChat = c; repTo = null; $('replyBar').style.display = 'none';
  document.body.classList.add('m-open'); renderChats();
  const av = $('actAv');
  if (c.id === 'channel_gbr69') {
    av.className = 'av ch'; av.innerHTML = '📢';
    $('actTitle').innerHTML = 'ShogeeGram' + bdg('gbr69');
    $('actStat').textContent = 'Канал • владелец @gbr69';
  } else {
    av.className = 'av'; av.innerHTML = c.avatar ? '<img src="' + c.avatar + '"/>' : (c.title[0] || '?').toUpperCase();
    $('actTitle').innerHTML = esc(c.title) + bdg(c.username);
    $('actStat').textContent = '@' + c.username + ' • в сети';
  }
  const canW = c.id !== 'channel_gbr69' || me.username.toLowerCase() === 'gbr69';
  $('inBar').style.display = canW ? 'flex' : 'none';
  $('roBan').style.display = canW ? 'none' : 'block';
  $('msgBox').innerHTML = '<div style="text-align:center;color:var(--mt);font-size:13px">Загрузка...</div>';
  await loadMsgs(true);
}

let sT = null;
$('uSearch').oninput = e => {
  clearTimeout(sT);
  const q = e.target.value.trim().toLowerCase().replace(/^@/, ''), dr = $('searchDrop');
  if (!q) { dr.style.display = 'none'; return; }
  sT = setTimeout(async () => {
    try {
      const data = await sb('shogee_users?select=username,display_name,avatar&username=ilike.*' + encodeURIComponent(q) + '*&limit=8');
      dr.innerHTML = '';
      if (!data.length) dr.innerHTML = '<div style="font-size:13px;color:var(--mt)">Не найден</div>';
      else data.forEach(u => {
        const r = document.createElement('div'); r.className = 'sr-row';
        r.innerHTML = '<div class="av" style="width:34px;height:34px;font-size:14px">' + (u.avatar ? '<img src="' + u.avatar + '"/>' : u.display_name[0].toUpperCase()) + '</div><div><div style="font-weight:600;font-size:14px">' + esc(u.display_name) + bdg(u.username) + '</div><div style="font-size:12px;color:var(--mt)">@' + u.username + '</div></div>';
        r.onclick = () => {
          addContact(u); dr.style.display = 'none'; $('uSearch').value = '';
          selChat({ id: pmId(me.username, u.username), type: 'pm', title: u.display_name, username: u.username, avatar: u.avatar });
        };
        dr.appendChild(r);
      });
      dr.style.display = 'block';
    } catch (err) {}
  }, 300);
};

async function loadMsgs(scrollBottom) {
  try {
    const data = await sb('shogee_messages?select=*&chat_id=eq.' + encodeURIComponent(actChat.id) + '&order=created_at.asc&limit=100');
    const b = $('msgBox');
    if (b.firstChild && !b.firstChild.id) b.innerHTML = '';
    const ids = new Set(data.map(m => 'msg_' + m.id));
    Array.from(b.children).forEach(el => { if (el.id && !ids.has(el.id)) el.remove(); });
    for (const m of data) {
      drawMsg(m);
      const v = Array.isArray(m.views) ? m.views : [];
      if (!v.includes(me.username)) {
        sb('shogee_messages?id=eq.' + m.id, 'PATCH', { views: [...v, me.username] }).catch(() => {});
      }
    }
    if (scrollBottom) b.scrollTop = b.scrollHeight;
  } catch (e) {}
}

function drawMsg(m) {
  if ((m.deleted_for || []).includes(me.username)) return;
  const b = $('msgBox');
  let d = $('msg_' + m.id);
  const isNew = !d;
  if (isNew) { d = document.createElement('div'); d.id = 'msg_' + m.id; }
  const isOut = m.sender_username === me.username;
  d.className = actChat.type === 'channel' ? 'msg ch-post' : 'msg ' + (isOut ? 'out' : 'in');
  const dt = new Date(m.created_at), tm = String(dt.getHours()).padStart(2, '0') + ':' + String(dt.getMinutes()).padStart(2, '0');
  let h = actChat.type === 'channel' ? '<div class="p-auth">' + esc(m.sender_name) + ' (@' + esc(m.sender_username) + ')' + bdg(m.sender_username) + '</div>' : '';
  if (m.reply_to && m.reply_to.sender_name) {
    h += '<div class="rep-box"><div class="rep-auth">' + esc(m.reply_to.sender_name) + '</div><div class="rep-txt">' + esc(m.reply_to.text || '') + '</div></div>';
  }
  if (m.audio_data) {
    const bars = [35,65,90,50,80,100,45,70,95,60,40,85,75,55,90,65,45,80,50,30].map(x => '<div class="tg-wbar" style="height:' + x + '%"></div>').join('');
    h += '<div class="tg-vp" data-src="' + m.audio_data + '"><button type="button" class="tg-vplay">▶</button><div class="tg-vbody"><div class="tg-wave">' + bars + '</div><div class="tg-vtime">0:00</div></div></div>';
  } else if (m.media_data && m.media_type === 'image') {
    h += '<img class="m-media" src="' + m.media_data + '"/>';
  } else if (m.media_data && m.media_type === 'video') {
    h += '<video class="m-media" controls playsinline src="' + m.media_data + '"></video>';
  } else {
    h += '<div>' + esc(m.text || '') + '</div>';
  }

  const rObj = m.reactions || {}, rKeys = Object.keys(rObj).filter(k => Array.isArray(rObj[k]) && rObj[k].length > 0);
  if (rKeys.length) {
    h += '<div class="reacts">' + rKeys.map(em => '<span class="r-pill ' + (rObj[em].includes(me.username) ? 'active' : '') + '" data-em="' + em + '">' + em + ' <b>' + rObj[em].length + '</b></span>').join('') + '</div>';
  }
  const vc = Math.max(1, (m.views || []).length);
  h += '<div class="m-meta"><span>👁 ' + vc + '</span><span>' + tm + '</span></div>';

  if (d.getAttribute('data-sig') === h) return;
  d.setAttribute('data-sig', h);
  d.innerHTML = h;

  const vp = d.querySelector('.tg-vp');
  if (vp) {
    const pb = vp.querySelector('.tg-vplay'), tl = vp.querySelector('.tg-vtime'), wb = vp.querySelectorAll('.tg-wbar');
    pb.onclick = ev => {
      ev.stopPropagation();
      if (actAud && actAud.vp !== vp) { actAud.a.pause(); actAud.pb.textContent = '▶'; }
      if (!vp._a) {
        vp._a = new Audio(vp.getAttribute('data-src'));
        vp._a.ontimeupdate = () => {
          const cur = vp._a.currentTime || 0, dur = vp._a.duration || 1, s = Math.floor(cur);
          tl.textContent = '0:' + (s < 10 ? '0' + s : s);
          wb.forEach((x, i) => x.classList.toggle('played', i / wb.length <= cur / dur));
        };
        vp._a.onended = () => { pb.textContent = '▶'; wb.forEach(x => x.classList.remove('played')); };
      }
      if (vp._a.paused) { vp._a.play(); pb.textContent = '⏸'; actAud = { a: vp._a, pb, vp }; }
      else { vp._a.pause(); pb.textContent = '▶'; }
    };
  }
  const im = d.querySelector('img.m-media');
  if (im) im.onclick = ev => { ev.stopPropagation(); $('vAuth').textContent = m.sender_name; $('vImg').src = m.media_data; $('vImg').style.display = 'block'; $('vCap').textContent = ''; $('viewer').style.display = 'flex'; };
  d.querySelectorAll('.r-pill').forEach(p => p.onclick = async ev => { ev.stopPropagation(); await togReact(m.id, p.getAttribute('data-em')); });
  d.onclick = ev => { if (ev.target.tagName === 'VIDEO') return; selMsg = m; $('delAll').style.display = isOut ? 'block' : 'none'; $('actModal').style.display = 'flex'; };

  if (isNew) { b.appendChild(d); b.scrollTop = b.scrollHeight; }
}

async function togReact(id, em) {
  const rows = await sb('shogee_messages?select=reactions&id=eq.' + id);
  if (!rows.length) return;
  const r = rows[0].reactions || {}, l = Array.isArray(r[em]) ? [...r[em]] : [], i = l.indexOf(me.username);
  if (i === -1) l.push(me.username); else l.splice(i, 1);
  r[em] = l;
  await sb('shogee_messages?id=eq.' + id, 'PATCH', { reactions: r });
  await loadMsgs(false);
}

async function sendTxt() {
  const i = $('msgInp'), t = i.value.trim(); if (!t) return;
  i.value = ''; syncBtn();
  const rp = repTo ? { ...repTo } : null; repTo = null; $('replyBar').style.display = 'none';
  await sb('shogee_messages', 'POST', { chat_id: actChat.id, sender_username: me.username, sender_name: me.display_name, text: t, reply_to: rp, views: [me.username] });
  await loadMsgs(true);
}

async function toggleRec() {
  const b = $('vsBtn');
  if (!isRec) {
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: true });
      rec = new MediaRecorder(st); chunks = [];
      rec.ondataavailable = e => chunks.push(e.data);
      rec.onstop = () => {
        const r = new FileReader();
        r.onloadend = async () => {
          const rp = repTo ? { ...repTo } : null; repTo = null; $('replyBar').style.display = 'none';
          await sb('shogee_messages', 'POST', { chat_id: actChat.id, sender_username: me.username, sender_name: me.display_name, audio_data: r.result, reply_to: rp, views: [me.username] });
          await loadMsgs(true);
        };
        r.readAsDataURL(new Blob(chunks, { type: 'audio/webm' }));
        st.getTracks().forEach(x => x.stop());
      };
      rec.start(); isRec = true; b.classList.add('rec'); $('msgInp').placeholder = 'Запись ГС... нажми микрофон';
    } catch (e) { alert('Нет доступа к микрофону!'); }
  } else {
    rec.stop(); isRec = false; b.classList.remove('rec'); $('msgInp').placeholder = 'Сообщение...';
  }
}

async function delMsg(all) {
  if (!selMsg) return; const id = selMsg.id; $('actModal').style.display = 'none';
  if (all) await sb('shogee_messages?id=eq.' + id, 'DELETE');
  else await sb('shogee_messages?id=eq.' + id, 'PATCH', { deleted_for: [...(selMsg.deleted_for || []), me.username] });
  const el = $('msg_' + id); if (el) el.remove();
}

async function loadStories() {
  const bar = $('storiesBar');
  bar.innerHTML = '<div class="st-item" id="addSt"><div class="st-ring add"><div class="st-av" style="background:none">➕</div></div><div class="st-name">История</div></div>';
  $('addSt').onclick = () => { stImg = ''; $('stPrev').style.display = 'none'; $('stCap').value = ''; $('stModal').style.display = 'flex'; };
  try {
    const since = new Date(Date.now() - 864e5).toISOString();
    const data = await sb('shogee_stories?select=*&created_at=gte.' + encodeURIComponent(since) + '&order=created_at.desc');
    data.forEach(s => {
      const d = document.createElement('div'); d.className = 'st-item';
      d.innerHTML = '<div class="st-ring"><div class="st-av">' + (s.avatar ? '<img src="' + s.avatar + '"/>' : s.display_name[0].toUpperCase()) + '</div></div><div class="st-name">' + esc(s.display_name) + '</div>';
      d.onclick = () => { $('vAuth').textContent = s.display_name + ' (@' + s.username + ')'; $('vImg').src = s.image_data || ''; $('vImg').style.display = s.image_data ? 'block' : 'none'; $('vCap').textContent = s.caption || ''; $('viewer').style.display = 'flex'; };
      bar.appendChild(d);
    });
  } catch (e) {}
}

async function pubStory() {
  const c = $('stCap').value.trim(); if (!stImg && !c) return; $('stModal').style.display = 'none';
  await sb('shogee_stories', 'POST', { username: me.username, display_name: me.display_name, avatar: me.avatar || '', image_data: stImg, caption: c });
  await loadStories();
}

function openSet() {
  setAv = me.avatar || ''; $('setName').value = me.display_name; $('setUname').textContent = '@' + me.username; $('setStat').textContent = '';
  if (setAv) { $('setAvPh').style.display = 'none'; $('setAvPrev').src = setAv; $('setAvPrev').style.display = 'block'; }
  $('setModal').style.display = 'flex';
}

async function saveSet() {
  const n = $('setName').value.trim() || me.display_name;
  const res = await sb('shogee_users?username=eq.' + encodeURIComponent(me.username), 'PATCH', { display_name: n, avatar: setAv });
  if (res.length) { me = res[0]; localStorage.setItem('sg_user', JSON.stringify(me)); $('setStat').textContent = 'Сохранено!'; renderChats(); }
}

try {
  const sv = localStorage.getItem('sg_user');
  if (sv) { me = JSON.parse(sv); $('authScreen').style.display = 'none'; startApp(); }
} catch (e) {}
