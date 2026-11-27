// BeckScreen — General › Remote access (Windows, Linux): this computer's 12-digit ID, the password
// a phone needs to connect by ID, and the switch. Off by default. shared/remoteid.js keeps it.
//   const r = UI.remoteIdCard(); page.append(r.el); r.update(relayState) on each state.
'use strict';

(() => {
  const t = (...a) => I18n.t(...a);
  UI.remoteIdCard = function remoteIdCard() {
    const { el } = UI;
    const api = () => UI.api || {};
    let view = { on: false, ready: false, idText: '', hasPassword: false };
    let relay = {};

    const onSw = UI.switch((v) => set({ on: v }), { label: t('Remote access by ID') });
    const onRow = UI.row(t('Remote access by ID'), '', [onSw]);

    const idText = el('span', { class: 'remote-id', text: '' });
    idText.style.cssText = 'font: 600 20px/1.2 ui-monospace, Consolas, monospace; letter-spacing: 1px; user-select: all;';
    const copy = UI.button(t('Copy'), () => { try { navigator.clipboard.writeText(view.id || ''); copy.textContent = t('Copied'); setTimeout(() => { copy.textContent = t('Copy'); }, 1500); } catch {} }, 'small');
    const idRow = UI.row(t('This computer’s ID'), t('Give this ID and the password to the person who should connect. The ID never changes.'), [idText, copy]);

    const pw = el('input', { type: 'password', attrs: { placeholder: t('New password (10 characters or more)'), autocomplete: 'new-password', 'aria-label': t('Password') } });
    const show = UI.button(t('Show'), () => { pw.type = pw.type === 'password' ? 'text' : 'password'; show.textContent = pw.type === 'password' ? t('Show') : t('Hide'); }, 'small');
    const savePw = UI.button(t('Save'), () => { if (pw.value) set({ password: pw.value }).then((ok) => { if (ok) pw.value = ''; }); }, 'small');
    const pwRow = UI.row(t('Password'), '', [pw, show, savePw]);

    const how = UI.row(t('How it works'), t('On the phone: Connect › Connect by ID, then the ID and the password. The first time, click Allow here; after that the phone reconnects by itself. Each device can be removed under Connections. A new password removes every device that connected by ID. Needs the relay above to be connected.'), []);
    const card = UI.card(t('Remote access'), [onRow, idRow, pwRow, how]);

    let error = '';
    async function set(v) {
      if (!api().remoteSet) return false;
      const r = await api().remoteSet(v);
      error = r && !r.ok ? r.error || '' : '';
      if (r && r.view) view = r.view;
      render();
      return !!(r && r.ok);
    }
    async function refresh() {
      if (!api().remoteGet) return;
      try { view = (await api().remoteGet()) || view; } catch {}
      render();
    }
    function render() {
      onSw.set(!!view.on);
      idText.textContent = view.idText || '—';
      copy.disabled = !view.id;
      onRow.setHint(error ? t(error)
        : !view.hasPassword ? t('Off. Set a password below, then switch it on.')
          : !view.on ? t('Off: nobody can connect by ID')
            : relay.state === 'ready' ? t('On: a phone with the ID and the password can ask to connect')
              : t('On, but the relay isn’t connected, so the ID can’t be reached yet'));
      pwRow.setHint(view.hasPassword ? t('A password is set. Saving a new one removes every device that connected by ID.') : t('No password yet'));
      idRow.hidden = !view.id;
    }
    refresh();
    return {
      el: card,
      update(relayState) {
        const was = relay.state;
        relay = relayState || {};
        if (was !== relay.state) refresh(); else render();
      },
    };
  };
})();
