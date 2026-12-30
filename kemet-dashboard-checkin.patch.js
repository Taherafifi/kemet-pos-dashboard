// ── Device checkin from apps (no GitHub token in apps) ──
// INSERT this block in dashboard.js right before:
//   // OTA push via GitHub API (no local files needed)

app.use('/api/license', (req, res, next) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.get('/api/license/blocklist.json', async (req, res) => {
  try { res.json(await getBlocklist()); }
  catch (e) { res.json({ blocked: [], messages: {} }); }
});

app.post('/api/license/checkin', async (req, res) => {
  try {
    const b = req.body || {};
    const cleanHwid = String(b.hwid || b.machineCode || '').replace(/[\s\-]/g, '').toUpperCase();
    if (!/^[0-9A-F]{32}$/.test(cleanHwid)) return res.status(400).json({ error: 'invalid hwid' });
    const s = (v, n) => String(v == null ? '' : v).slice(0, n || 200);
    const num = v => (typeof v === 'number' && isFinite(v)) ? v : 0;
    const info = {
      hwid: cleanHwid.match(/.{4}/g).join('-'),
      clientName: s(b.clientName), computerName: s(b.computerName),
      platform: s(b.platform), licenseType: s(b.licenseType, 20),
      activatedAt: num(b.activatedAt), expiryTimestamp: num(b.expiryTimestamp),
      expiryDays: num(b.expiryDays), daysRemaining: num(b.daysRemaining),
      totalRuntimeMinutes: num(b.totalRuntimeMinutes), launchCount: num(b.launchCount),
      lastOnline: new Date().toISOString(), appType: s(b.appType, 20),
      ip: s(b.ip, 60), city: s(b.city), district: s(b.district), region: s(b.region),
      country: s(b.country), isp: s(b.isp), zip: s(b.zip, 30), timezone: s(b.timezone),
      lat: s(b.lat, 30), lon: s(b.lon, 30), mapUrl: s(b.mapUrl, 300),
      gpsLat: num(b.gpsLat), gpsLon: num(b.gpsLon), gpsAccuracy: num(b.gpsAccuracy),
      gpsMapUrl: s(b.gpsMapUrl, 300)
    };
    const files = { ['device_' + cleanHwid + '.json']: { content: JSON.stringify(info, null, 2) } };
    // Record queued activation nonces (one-time use) server-side
    const pending = Array.isArray(b.pendingNonces) ? b.pendingNonces.slice(0, 50) : [];
    if (pending.length) {
      const gist = await githubAPI('GET', '/gists/' + DEVICE_GIST_ID);
      let used = {};
      try { used = JSON.parse(gist.files['used_nonces.json'].content); } catch {}
      for (const p of pending) {
        if (p && /^[0-9a-f]{32}$/i.test(p.nonce || ''))
          used[p.nonce] = { hwid: cleanHwid, clientName: s(p.clientName), usedAt: Date.now() };
      }
      files['used_nonces.json'] = { content: JSON.stringify(used, null, 2) };
    }
    const r = await githubAPI('PATCH', '/gists/' + DEVICE_GIST_ID, { files });
    if (!r || !r.files) return res.status(502).json({ error: 'gist write failed' });
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
