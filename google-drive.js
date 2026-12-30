(() => {
  const scope = 'https://www.googleapis.com/auth/drive.appdata';
  const fileName = 'tap-saku-backup.json';
  const clientId = window.TAP_SAKU_GOOGLE_CLIENT_ID;
  const localOnly = !!window.Capacitor?.isNativePlatform?.();
  const configured = /^\d+-[^.]+\.apps\.googleusercontent\.com$/.test(clientId || '');
  const loginStatus = $('loginStatus');
  const accountStatus = $('accountStatus');
  let token = '';
  let busy = false;

  function updateControls() {
    $('connectGoogle').hidden = !!token || localOnly;
    for (const id of ['syncNow', 'restoreDrive', 'googleLogout']) {
      $(id).hidden = !token;
      $(id).disabled = busy;
    }
    $('googleLogin').disabled = localOnly || !configured || busy;
    $('localMode').disabled = busy;
  }

  function showLedger(profile) {
    storageSuffix = profile ? `:google:${profile}` : '';
    if (!load()) return;
    month = today().slice(0, 7);
    filter = 'all';
    editing = null;
    $('currency').value = settings.currency || (rows.some(row => !row.currency) ? 'USD' : 'IDR');
    $('reduce').checked = !!settings.reduce;
    $('comic').checked = settings.comic !== false;
    applyTheme();
    preferences();
    $('loginGate').hidden = true;
    document.querySelector('main').hidden = false;
    render();
    $('add').focus();
  }

  async function request(url, options = {}) {
    const response = await fetch(url, {
      ...options,
      headers: {...options.headers, Authorization: `Bearer ${token}`}
    });
    if (response.status === 401) throw Error('Sesi Google berakhir. Keluar lalu masuk kembali.');
    if (!response.ok) throw Error('Google tidak dapat memproses permintaan. Coba lagi.');
    return response.json();
  }

  async function useDrive(action) {
    if (busy || !token) return;
    busy = true;
    updateControls();
    try { await action(); }
    catch (error) { accountStatus.textContent = error.message; }
    finally { busy = false; updateControls(); }
  }

  async function backup() {
    const boundary = `tap_saku_${crypto.randomUUID()}`;
    const metadata = JSON.stringify({name: fileName, parents: ['appDataFolder'], mimeType: 'application/json'});
    const data = JSON.stringify({version: 2, rows, targets: settings.targets || []});
    await request('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
      method: 'POST',
      headers: {'Content-Type': `multipart/related; boundary=${boundary}`},
      body: `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${data}\r\n--${boundary}--\r\n`
    });
    accountStatus.textContent = 'Cadangan baru tersimpan di Google Drive.';
  }

  async function restore() {
    const query = new URLSearchParams({spaces:'appDataFolder', q:`name = '${fileName}' and trashed = false`, orderBy:'createdTime desc', fields:'files(id,createdTime)', pageSize:'1'});
    const {files} = await request(`https://www.googleapis.com/drive/v3/files?${query}`);
    if (!files?.length) {
      accountStatus.textContent = 'Belum ada cadangan di akun ini.';
      return;
    }
    const [file] = files;
    const snapshot = await request(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`);
    if (![1, 2].includes(snapshot?.version) || !validRows(snapshot.rows) ||
        (snapshot.version === 2 && !window.savingsTargets.valid(snapshot.targets))) {
      throw Error('Format cadangan tidak valid.');
    }
    const date = new Date(file.createdTime).toLocaleString('id-ID');
    if (!confirm(`Pulihkan cadangan ${date} (${snapshot.rows.length} transaksi)? Catatan akun yang ada di perangkat ini akan diganti.`)) return;
    // Preserve a local recovery copy before replacing any records.
    localStorage.setItem(storageKey(`${store}:before-restore`), JSON.stringify({rows, settings}));
    if (snapshot.version === 2) {
      const nextSettings = {...settings, targets: snapshot.targets};
      localStorage.setItem(storageKey('ledger-settings'), JSON.stringify(nextSettings));
      settings = nextSettings;
    }
    localStorage.setItem(storageKey(store), JSON.stringify(snapshot.rows));
    rows = snapshot.rows;
    render();
    accountStatus.textContent = 'Cadangan Google Drive dipulihkan.';
  }

  function showLogin(message) {
    $('preferences').close();
    document.querySelector('main').hidden = true;
    $('loginGate').hidden = false;
    loginStatus.textContent = message;
  }

  function login() {
    if (busy || !configured || localOnly) return;
    const oauth = window.google?.accounts?.oauth2;
    if (!oauth) {
      loginStatus.textContent = 'Google belum dimuat. Periksa internet lalu coba lagi.';
      return;
    }
    busy = true;
    updateControls();
    const fail = message => {
      token = '';
      busy = false;
      loginStatus.textContent = message;
      updateControls();
    };
    try {
      oauth.initTokenClient({
        client_id: clientId,
        scope: `openid ${scope}`,
        include_granted_scopes: false,
        error_callback: () => fail('Jendela Google ditutup atau diblokir. Coba lagi.'),
        callback: async response => {
          if (response.error || !response.access_token || !oauth.hasGrantedAllScopes(response, scope)) {
            fail('Izin Google Drive diperlukan untuk membuat cadangan.');
            return;
          }
          try {
            token = response.access_token;
            const profile = await request('https://openidconnect.googleapis.com/v1/userinfo');
            if (typeof profile.sub !== 'string' || !profile.sub) throw Error('Identitas Google tidak tersedia.');
            showLedger(profile.sub);
            accountStatus.textContent = 'Google Drive terhubung. Pilih Cadangkan atau Pulihkan.';
            busy = false;
            updateControls();
          } catch (error) { fail(error.message); }
        }
      }).requestAccessToken({prompt: 'select_account'});
    } catch { fail('Tidak dapat membuka Google. Coba lagi.'); }
  }

  function autoConnect() {
    if (localOnly) {
      loginStatus.textContent = 'Mode Android lokal aktif. Google Drive tersedia melalui versi web.';
      updateControls();
      return;
    }
    if (!configured) {
      loginStatus.textContent = 'Google Drive belum aktif. Masuk lokal tersedia sekarang.';
      updateControls();
      return;
    }
    loginStatus.textContent = 'Menghubungkan ke Google…';
    const tryLogin = () => {
      if (window.google?.accounts?.oauth2) login();
      else setTimeout(tryLogin, 250);
    };
    setTimeout(tryLogin, 250);
    setTimeout(() => {
      if ($('loginGate').hidden || busy) return;
      loginStatus.textContent = 'Jendela Google belum terbuka. Ketuk Masuk dengan Google untuk mencoba lagi.';
      updateControls();
    }, 5000);
  }

  $('localMode').onclick = () => {
    showLedger('');
    accountStatus.textContent = localOnly ? 'Google Drive tersedia di versi web.' : 'Mode lokal. Catatan ini terpisah dari catatan akun Google.';
  };
  $('connectGoogle').onclick = () => showLogin('Masuk untuk membuka catatan akun Google.');
  $('googleLogin').onclick = login;
  $('syncNow').onclick = () => useDrive(backup);
  $('restoreDrive').onclick = () => useDrive(restore);
  $('googleLogout').onclick = () => {
    token = '';
    rows = [];
    settings = {};
    $('list').replaceChildren();
    showLogin('Kamu sudah keluar dari Tap Saku.');
    updateControls();
  };
  if (localOnly) loginStatus.textContent = 'Masuk dengan Google tersedia di versi web. Lanjutkan secara lokal di Android.';
  else if (!configured) loginStatus.textContent = 'Masuk dengan Google belum diaktifkan. Kamu bisa lanjut secara lokal.';
  updateControls();
  autoConnect();
})();
