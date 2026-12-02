// @ts-nocheck  (plain browser script with globals from data.js; not part of the TS build)
/* Live counters for artists.somedudes.xyz. `stats` (data.js) is the snapshot used when the API is slow or down.
 * Calls onUpdate() only when the API answered with a complete, valid object. */
(function () {
  const URL = 'https://musicdude-bcwt.onrender.com/public/artists/stats';
  const TIMEOUT_MS = 6000; // Render can be cold; the snapshot is already on screen meanwhile
  const isNum = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  function valid(s) {
    return s && typeof s.updated === 'string' && !isNaN(Date.parse(s.updated))
      && ['tracksAnalysed', 'librariesImported', 'playsLogged', 'listeningHours', 'moodVotes', 'triviaGames', 'triviaPlayers'].every(k => isNum(s[k]))
      && s.libraries && ['FR', 'IT', 'ES'].every(k => isNum(s.libraries[k]));
  }
  window.loadStats = async function (onUpdate) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(URL, { signal: ctl.signal, headers: { Accept: 'application/json' } });
      if (!res.ok) return;
      const s = await res.json();
      if (!valid(s)) return;
      Object.assign(stats, s, { libraries: { ...stats.libraries, ...s.libraries } });
      onUpdate();
    } catch { /* keep the snapshot */ } finally { clearTimeout(t); }
  };
})();
