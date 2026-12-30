(async () => {
  const $ = (id) => document.getElementById(id);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;
  $('tab').textContent = tab.title || tab.url;
  const refresh = async () => {
    const s = await chrome.runtime.sendMessage({ t: 'status', tabId: tab.id });
    $('st').textContent = 'Debugger: ' + (s.attached ? 'on' : 'off');
    $('st').className = 'pill' + (s.attached ? ' on' : '');
    $('cnt').textContent = s.count + ' request';
    $('toggle').textContent = s.attached ? 'Detach debugger' : 'Attach debugger';
    return s;
  };
  let s = await refresh();
  $('toggle').onclick = async () => {
    const r = await chrome.runtime.sendMessage({ t: s.attached ? 'detach' : 'attach', tabId: tab.id });
    if (r && r.error) $('cnt').textContent = r.error;
    s = await refresh();
  };
  $('dash').onclick = () => { chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html?tab=' + tab.id) }); window.close(); };
  $('sticky').onclick = () => { chrome.tabs.sendMessage(tab.id, { t: 'sticky:add' }).catch(() => {}); window.close(); };
  const st = $('stack');
  try {
    const f = await chrome.tabs.sendMessage(tab.id, { t: 'stack' });
    st.textContent = '';
    if (!f || !f.length) st.textContent = 'Tidak ada teknologi terdeteksi.';
    else f.forEach((x) => st.append(DD.h('span', { class: 'chip' }, x.name + (x.version ? ' ' + x.version : ''))));
  } catch { st.textContent = 'Tidak tersedia di halaman ini (reload halaman).'; }
})();
