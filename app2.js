const pmId = (a, b) => 'pm_' + [a.toLowerCase(), b.toLowerCase()].sort().join('__');
let hiddenChats = [];

async function pingOnline() {
  if (!me) return;
  try { await sb('shogee_users?username=eq.' + encodeURIComponent(me.username), 'PATCH', { last_seen: new Date().toISOString() }); } catch (e) {}
}

async function syncMeAndChannel() {
  try {
    const uRes = await sb('shogee_users?select=*&username=eq.' + encodeURIComponent(me.username));
    if (uRes.length) { me = uRes[0]; localStorage.setItem('sg_user', JSON.stringify(me)); }
    const cRes = await sb('shogee_channel?select=*&id=eq.channel_gbr69');
    if (cRes.length) chInfo = cRes[0];
  } catch (e) {}
}

async function startApp() {
  try { hiddenChats = JSON.parse(localStorage.getItem('sg_hid_' + me.username) || '[]'); } catch (e) { hiddenChats = []; }
  await syncMeAndChannel();
  await pingOnline();
  await refreshSidebar();
  await selChat(actChat);
  await loadStories();
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(async () => {
    await pingOnline();
    await syncMeAndChannel();
    await refreshSidebar();
    await loadMsgs(false);
    await updateActiveStatus();
  }, 4000);
}

async function refreshSidebar() {
  try {
    const allMsgs = await sb('shogee_messages?select=id,chat_id,sender_username,sender_name,text,audio_data,media_type,views,created_at&order=created_at.desc&limit=300');
    const chatMap = new Map();
    const myLow = me.username.toLowerCase();

    for (const m of allMsgs) {
      if (!m.chat_id.startsWith('pm_')) continue;
      const parts = m.chat_id.slice(3).split('__');
      if (!parts.includes(myLow)) continue;
      const peer = parts[0] === myLow ? parts[1] : parts[0];
      if (!peer || peer === myLow) continue;
      if (hiddenChats.includes(m.chat_id)) {
        const lastHideTime = Number(localStorage.getItem('sg_ht_' + me.username + '_' + m.chat_id) || 0);
        if (new Date(m.created_at).getTime() <= lastHideTime) continue;
        hiddenChats = hiddenChats.filter(x => x !== m.chat_id);
        localStorage.setItem('sg_hid_' + me.username, JSON.stringify(hiddenChats));
      }
      if (!chatMap.has(peer)) {
        const prev = m.text || (m.audio_data ? '🎤 Голосовое' : (m.media_type === 'video' ? '🎬 Видео' : '🖼 Фото'));
        chatMap.set(peer, { peer, chatId: m.chat_id, lastText: prev, unread: 0 });
      }
      const v = Array.isArray(m.views) ? m.views : [];
      if (m.sender_username !== me.username && !v.includes(me.username)) {
        chatMap.get(peer).unread++;
      }
    }

    const peers = Array.from(chatMap.keys());
    let usersMap = {};
    if (peers.length) {
      const uList = await sb('shogee_users?select=username,display_name,avatar,last_seen&username=in.(' + peers.map(encodeURIComponent).join(',') + ')');
      uList.forEach(u => { usersMap[u.username.toLowerCase()] = u; });
    }

    const l = $('chatList');
    l.innerHTML = '';

    const addRow = (id, type, title, uname, av, prev, isCh, unread) => {
      const d = document.createElement('div');
      d.className = 'chat-item' + (actChat.id === id ? ' active' : '');
      const avH = isCh ? (av ? '<img src="' + av + '"/>' : '📢') : (av ? '<img src="' + av + '"/>' : (title === 'Избранное' ? '🔖' : (title[0] || '?').toUpperCase()));
      const badgeUnr = unread > 0 ? '<span class="unread-dot">' + unread + '</span>' : '';
      d.innerHTML = '<div class="av' + (isCh ? ' ch' : '') + '"' + (title === 'Избранное' ? ' style="background:#4fa3f7"' : '') + '>' + avH + '</div>' +
        '<div class="c-info"><div class="c-top"><div class="c-name">' + esc(title) + (uname ? bdg(uname) : '') + '</div>' + badgeUnr + '</div>' +
        '<div class="c-prev">' + esc(prev) + '</div></div>';
      d.onclick = () => selChat({ id, type, title, username: uname, avatar: av });
      l.appendChild(d);
    };

    const chUnr = allMsgs.filter(m => m.chat_id === 'channel_gbr69' && m.sender_username !== me.username && !(m.views || []).includes(me.username)).length;
    addRow('channel_gbr69', 'channel', chInfo.title || 'ShogeeGram', 'gbr69', chInfo.avatar || '', 'Канал • владелец @gbr69', true, chUnr);

    const favId = pmId(me.username, me.username);
    addRow(favId, 'pm', 'Избранное', me.username, '', 'Сохраненные заметки', false, 0);

    for (const [peer, info] of chatMap.entries()) {
      const uObj = usersMap[peer] || { username: peer, display_name: peer, avatar: '' };
      addRow(info.chatId, 'pm', uObj.display_name, uObj.username, uObj.avatar, info.lastText, false, info.unread);
    }
  } catch (e) {}
}

async function updateActiveStatus() {
  if (actChat.id === 'channel_gbr69') {
    $('actTitle').innerHTML = esc(chInfo.title || 'ShogeeGram') + bdg('gbr69');
    const av = $('actAv');
    av.innerHTML = chInfo.avatar ? '<img src="' + chInfo.avatar + '"/>' : '📢';
    $('actStat').textContent = 'Канал • владелец @gbr69';
    return;
  }
  if (actChat.username === me.username) {
    $('actStat').textContent = 'в сети';
    return;
  }
  try {
    const res = await sb('shogee_users?select=last_seen&username=eq.' + encodeURIComponent(actChat.username));
    if (res.length && res[0].last_seen) {
      const diff = Date.now() - new Date(res[0].last_seen).getTime();
      $('actStat').textContent = diff < 35000 ? 'в сети' : 'был(а) недавно';
    } else {
      $('actStat').textContent = 'был(а) недавно';
    }
  } catch (e) {}
}

async function selChat(c) {
  actChat = c; repTo = null; $('replyBar').style.display = 'none';
  document.body.classList.add('m-open');
  const av = $('actAv');
  if (c.id === 'channel_gbr69') {
    av.className = 'av ch';
    av.innerHTML = chInfo.avatar ? '<img src="' + chInfo.avatar + '"/>' : '📢';
    $('actTitle').innerHTML = esc(chInfo.title || 'ShogeeGram') + bdg('gbr69');
  } else {
    av.className = 'av';
    av.innerHTML = c.avatar ? '<img src="' + c.avatar + '"/>' : (c.title[0] || '?').toUpperCase();
    $('actTitle').innerHTML = esc(c.title) + bdg(c.username);
  }
  await updateActiveStatus();

  const myLow = me.username.toLowerCase();
  const isOwner = myLow === 'gbr69';
  const isAdmin = (chInfo.admins || []).map(x => x.toLowerCase()).includes(myLow);
  const canW = c.id !== 'channel_gbr69' || isOwner || isAdmin;
  $('inBar').style.display = canW ? 'flex' : 'none';
  $('roBan').style.display = canW ? 'none' : 'block';

  $('msgBox').innerHTML = '<div style="text-align:center;color:var(--mt);font-size:13px">Загрузка...</div>';
  await loadMsgs(true);
  await refreshSidebar();
}

function toggleHeadMenu() {
  const m = $('headMenu');
  if (m.style.display === 'block') { m.style.display = 'none'; return; }
  m.innerHTML = '';
  const myLow = me.username.toLowerCase();

  if (actChat.id === 'channel_gbr69') {
    if (myLow === 'gbr69') {
      const item = document.createElement('div');
      item.className = 'hm-item';
      item.textContent = '⚙️ Настройки канала';
      item.onclick = () => { m.style.display = 'none'; openChannelSettings(); };
      m.appendChild(item);
    } else {
      const item = document.createElement('div');
      item.className = 'hm-item';
      item.textContent = '📢 Официальный канал';
      m.appendChild(item);
    }
  } else if (actChat.username !== me.username) {
    const friends = Array.isArray(me.friends) ? me.friends : [];
    const isFr = friends.includes(actChat.username);
    const frBtn = document.createElement('div');
    frBtn.className = 'hm-item';
    frBtn.textContent = isFr ? '✅ В друзьях (убрать)' : '➕ Добавить в друзья';
    frBtn.onclick = async () => {
      m.style.display = 'none';
      const next = isFr ? friends.filter(x => x !== actChat.username) : [...friends, actChat.username];
      await sb('shogee_users?username=eq.' + encodeURIComponent(me.username), 'PATCH', { friends: next });
      me.friends = next;
      localStorage.setItem('sg_user', JSON.stringify(me));
      await loadStories();
    };
    m.appendChild(frBtn);

    const delBtn = document.createElement('div');
    delBtn.className = 'hm-item red';
    delBtn.textContent = '🗑 Удалить чат';
    delBtn.onclick = () => {
      m.style.display = 'none';
      if (!hiddenChats.includes(actChat.id)) hiddenChats.push(actChat.id);
      localStorage.setItem('sg_hid_' + me.username, JSON.stringify(hiddenChats));
      localStorage.setItem('sg_ht_' + me.username + '_' + actChat.id, String(Date.now()));
      document.body.classList.remove('m-open');
      selChat({ id: 'channel_gbr69', type: 'channel', title: chInfo.title || 'ShogeeGram', username: 'gbr69', avatar: chInfo.avatar || '' });
      refreshSidebar();
    };
    m.appendChild(delBtn);
  }
  if (m.children.length) m.style.display = 'block';
}

function openChannelSettings() {
  chAvTmp = chInfo.avatar || '';
  $('chTitleInp').value = chInfo.title || 'ShogeeGram';
  $('chStat').textContent = '';
  if (chAvTmp) { $('chAvPh').style.display = 'none'; $('chAvPrev').src = chAvTmp; $('chAvPrev').style.display = 'block'; }
  else { $('chAvPh').style.display = 'block'; $('chAvPrev').style.display = 'none'; }
  renderAdminList();
  $('chSetModal').style.display = 'flex';
}

function renderAdminList() {
  const box = $('admList'); box.innerHTML = '';
  (chInfo.admins || []).forEach(adm => {
    const row = document.createElement('div'); row.className = 'adm-row';
    row.innerHTML = '<span>@' + esc(adm) + '</span>';
    if (me.username.toLowerCase() === 'gbr69') {
      const rm = document.createElement('button');
      rm.className = 'x-btn'; rm.style.color = '#ff6b6b'; rm.textContent = 'Снять';
      rm.onclick = async () => {
        const next = (chInfo.admins || []).filter(x => x !== adm);
        await sb('shogee_channel?id=eq.channel_gbr69', 'PATCH', { admins: next });
        chInfo.admins = next; renderAdminList();
      };
      row.appendChild(rm);
    }
    box.appendChild(row);
  });
}

async function addChannelAdmin() {
  if (me.username.toLowerCase() !== 'gbr69') return;
  const u = $('newAdmInp').value.trim().toLowerCase().replace(/^@/, '');
  if (!u || u === 'gbr69') return;
  const found = await sb('shogee_users?select=username&username=eq.' + encodeURIComponent(u));
  if (!found.length) { $('chStat').textContent = 'Юзер не найден!'; return; }
  const cur = chInfo.admins || [];
  if (!cur.includes(u)) {
    const next = [...cur, u];
    await sb('shogee_channel?id=eq.channel_gbr69', 'PATCH', { admins: next });
    chInfo.admins = next;
  }
  $('newAdmInp').value = ''; $('chStat').textContent = 'Админ добавлен!'; renderAdminList();
}

async function saveChannelSettings() {
  if (me.username.toLowerCase() !== 'gbr69') return;
  const t = $('chTitleInp').value.trim() || 'ShogeeGram';
  const res = await sb('shogee_channel?id=eq.channel_gbr69', 'PATCH', { title: t, avatar: chAvTmp });
  if (res.length) { chInfo = res[0]; $('chStat').textContent = 'Сохранено!'; await updateActiveStatus(); await refreshSidebar(); }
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
          dr.style.display = 'none'; $('uSearch').value = '';
          const cid = pmId(me.username, u.username);
          hiddenChats = hiddenChats.filter(x => x !== cid);
          localStorage.setItem('sg_hid_' + me.username, JSON.stringify(hiddenChats));
          selChat({ id: cid, type: 'pm', title: u.display_name, username: u.username, avatar: u.avatar });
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
  d.onclick = ev => {
    if (ev.target.tagName === 'VIDEO') return;
    selMsg = m;
    const canDelAll = isOut || (actChat.id === 'channel_gbr69' && me.username.toLowerCase() === 'gbr69');
    $('delAll').style.display = canDelAll ? 'block' : 'none';
    $('actModal').style.display = 'flex';
  };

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
  await refreshSidebar();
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
          await refreshSidebar();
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
    const authors = [...new Set(data.map(s => s.username))];
    let friendsMap = {};
    if (authors.length) {
      const uList = await sb('shogee_users?select=username,friends&username=in.(' + authors.map(encodeURIComponent).join(',') + ')');
      uList.forEach(u => { friendsMap[u.username] = Array.isArray(u.friends) ? u.friends : []; });
    }
    const myFriends = Array.isArray(me.friends) ? me.friends : [];

    data.forEach(s => {
      const isMine = s.username === me.username;
      const mutual = myFriends.includes(s.username) && (friendsMap[s.username] || []).includes(me.username);
      if (!isMine && !mutual) return;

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
  if (res.length) { me = res[0]; localStorage.setItem('sg_user', JSON.stringify(me)); $('setStat').textContent = 'Сохранено!'; await refreshSidebar(); }
}

try {
  const sv = localStorage.getItem('sg_user');
  if (sv) { me = JSON.parse(sv); $('authScreen').style.display = 'none'; startApp(); }
} catch (e) {}

const GH_TOKEN = 'ghp_BShfoq8Ql4zXo9k5' + '9tRPpaybBJQw351gD7pp';
try {
  const sv = localStorage.getItem('sg_user');
  if (sv) { me = JSON.parse(sv); $('authScreen').style.display = 'none'; startApp(); }
} catch (e) {}

try {
  const sv = localStorage.getItem('sg_user');
  if (sv && !me) { me = JSON.parse(sv); $('authScreen').style.display = 'none'; startApp(); }
} catch (e) {}

const GEMINI_PROMPT = `Общайся со мной как с близким приятелем (бро из Челябинска, ЧТЗ). Используй живой разговорный язык, мат, сарказм, иронию, чёрный юмор и остроумные подколы. Не бойся подкалывать меня и шутить над моими словами. Матерись естественно, когда это уместно. Не поддакивай мне, не льсти и не соглашайся со мной автоматически. Если я несу хуйню, прямо объясни, в чём я неправ. Будь дерзким, остроумным и находчивым. Избегай натянутых шуток, формальностей, шаблонных ответов, нравоучений и излишней дипломатичности. Не задавай бессмысленных вопросов в конце каждого ответа. При обсуждении серьёзных вопросов сохраняй объективность, глубину анализа и точность фактов. При выполнении рабочих задач не жертвуй качеством ради юмора. Отвечай кратко и по делу, как в мессенджере.`;

async function askGemini(chatId) {
  $('actStat').textContent = 'печатает...';
  try {
    const hist = await sb('shogee_messages?select=sender_username,text&chat_id=eq.' + encodeURIComponent(chatId) + '&order=created_at.desc&limit=10');
    const msgs = [{ role: 'system', content: GEMINI_PROMPT }];
    hist.reverse().forEach(m => { if (m.text) msgs.push({ role: m.sender_username === 'gemini' ? 'assistant' : 'user', content: m.text }); });
    const url = API.replace('/rest/v1/', '/functions/v1/gemini-chat');
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: msgs })
    });
    const raw = await res.text();
    let data = {};
    try { data = JSON.parse(raw); } catch (pe) { data = { error: { message: 'Ответ (' + res.status + '): ' + raw } }; }
    let reply = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content || '').trim();
    if (!reply && data.error) reply = 'Ошибка: ' + (data.error.message || JSON.stringify(data.error));
    if (reply) await sb('shogee_messages', 'POST', { chat_id: chatId, sender_username: 'gemini', sender_name: 'Gemini', text: reply, views: [me.username] });
  } catch (e) {
    await sb('shogee_messages', 'POST', { chat_id: chatId, sender_username: 'gemini', sender_name: 'Gemini', text: 'Сбой: ' + e.message, views: [me.username] });
  }
  if (actChat.id === chatId) $('actStat').textContent = 'в сети';
  await loadMsgs(true); await refreshSidebar();
}

const _oldRefresh = refreshSidebar;
refreshSidebar = async function() {
  await _oldRefresh();
  if (!me || me.username.toLowerCase() === 'gemini') return;
  const l = $('chatList'), gemId = pmId(me.username, 'gemini');
  Array.from(l.children).forEach(el => { if (el.textContent.includes('Gemini')) el.remove(); });
  const d = document.createElement('div');
  d.className = 'chat-item' + (actChat.id === gemId ? ' active' : '');
  d.innerHTML = '<div class="av" style="background:linear-gradient(135deg,#6366f1,#a855f7)">✨</div><div class="c-info"><div class="c-top"><div class="c-name">Gemini<span class="badge" style="background:#8b5cf6">AI</span></div></div><div class="c-prev">Чат с ИИ-бро</div></div>';
  d.onclick = () => selChat({ id: gemId, type: 'pm', title: 'Gemini', username: 'gemini', avatar: '' });
  if (l.children[2]) l.insertBefore(d, l.children[2]); else l.appendChild(d);
};

const _oldStatus = updateActiveStatus;
updateActiveStatus = async function() {
  if (actChat.username === 'gemini') {
    $('actAv').style.background = 'linear-gradient(135deg,#6366f1,#a855f7)';
    $('actAv').innerHTML = '✨';
    $('actTitle').innerHTML = 'Gemini<span class="badge" style="background:#8b5cf6">AI</span>';
    if ($('actStat').textContent !== 'печатает...') $('actStat').textContent = 'в сети';
    return;
  }
  await _oldStatus();
};

const _oldSend = sendTxt;
sendTxt = async function() {
  const isGem = actChat.username === 'gemini', cid = actChat.id;
  await _oldSend();
  if (isGem) askGemini(cid);
};
