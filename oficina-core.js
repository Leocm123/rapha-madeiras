// Núcleo da Oficina: estado, peças e API (demonstração em localStorage ou Neon).
window.OF = (function () {
  var CFG = window.OFICINA_CONFIG || {};
  var LIVE = !!(CFG.neonDataApiUrl && CFG.neonAuthUrl);
  var KEY = 'raphaOficina.demo.v1';

  // Peças e seus tamanhos naturais (px no palco)
  var PECAS = {
    placar: { nome: 'Placar X1', w: 760, h: 214 },
    meta:   { nome: 'Meta', w: 900, h: 118 },
    canal:  { nome: '@ do canal', w: 640, h: 104 }
  };
  var PALCOS = { vertical: { w: 1080, h: 1920 }, horizontal: { w: 1920, h: 1080 } };

  var PADRAO = {
    cenas: {
      vertical: {
        placar: { x: 160, y: 230, s: 1, on: true },
        meta:   { x: 90, y: 1772, s: 1, on: true },
        canal:  { x: 220, y: 1500, s: 1, on: false }
      },
      horizontal: {
        placar: { x: 580, y: 40, s: 1, on: true },
        meta:   { x: 40, y: 930, s: 0.9, on: true },
        canal:  { x: 1240, y: 940, s: 0.9, on: true }
      }
    },
    estado: {
      tela: '',              // '', 'comecando', 'volto', 'encerrando'
      comecandoHora: '21:00',
      placar: { a: 'JOGADOR 1', b: 'JOGADOR 2', pa: 0, pb: 0, titulo: 'X1 DO CHAT', vencedor: '' },
      meta: { texto: 'PRESENTE PRA PATROA', atual: 0, alvo: 50, prefixo: 'R$' },
      canal: { itens: ['@professormadeiras', 'youtube.com/@raphamadeiras', 'twitch.tv/professormadeiras', 'discord: Madeireiros'] }
    },
    site: { semLive: '', recado: '' },   // semLive = data (AAAA-MM-DD, horário de Brasília) em que não tem live
    v: 0
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function isObj(o) { return o && typeof o === 'object' && !Array.isArray(o); }
  function merge(base, extra) {
    var out = clone(base);
    if (!isObj(extra)) return out;
    Object.keys(extra).forEach(function (k) {
      out[k] = isObj(out[k]) && isObj(extra[k]) ? merge(out[k], extra[k]) : clone(extra[k]);
    });
    return out;
  }

  // ---------- modo demonstração ----------
  function demoApi() {
    var subs = [];
    function ler() {
      try { return merge(PADRAO, JSON.parse(localStorage.getItem(KEY) || '{}')); }
      catch (e) { return clone(PADRAO); }
    }
    function avisar() { var d = ler(); subs.forEach(function (f) { f(d); }); }
    window.addEventListener('storage', function (e) { if (e.key === KEY) avisar(); });
    return {
      modo: 'demo',
      carregar: function () { return Promise.resolve(ler()); },
      salvar: function (patch) {
        var d = merge(ler(), patch); d.v = (d.v || 0) + 1;
        try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {}
        avisar(); return Promise.resolve(d);
      },
      ouvir: function (f) { subs.push(f); },
      sessao: function () { return Promise.resolve({ admin: true, demo: true }); },
      entrar: function () { return Promise.resolve(); },
      sair: function () { return Promise.resolve(); },
      zerar: function () { try { localStorage.removeItem(KEY); } catch (e) {} avisar(); }
    };
  }

  // ---------- Neon (entra quando o projeto existir) ----------
  function neonApi() {
    var subs = [], ultimo = null, client = null;
    var pronto = import('https://esm.sh/@neon/neon-js@0.10.2/supabase').then(function (m) {
      client = m.createClient({ auth: { url: CFG.neonAuthUrl, allowAnonymous: true }, dataApi: { url: CFG.neonDataApiUrl } });
      return client;
    });
    function ler() {
      return pronto.then(function (c) { return c.from('oficina').select('dados').eq('id', 1).maybeSingle(); })
        .then(function (r) { if (r.error) throw r.error; return merge(PADRAO, (r.data && r.data.dados) || {}); });
    }
    function poll() {
      ler().then(function (d) {
        if (JSON.stringify(d) !== ultimo) { ultimo = JSON.stringify(d); subs.forEach(function (f) { f(d); }); }
      }).catch(function () {});
    }
    setInterval(poll, CFG.pollMs || 2000);
    return {
      modo: 'neon',
      carregar: ler,
      salvar: function (patch) {
        return ler().then(function (atual) {
          var d = merge(atual, patch); d.v = (d.v || 0) + 1;
          return client.rpc('oficina_salvar', { novos: d }).then(function (r) {
            if (r.error) throw r.error; ultimo = JSON.stringify(d); subs.forEach(function (f) { f(d); }); return d;
          });
        });
      },
      ouvir: function (f) { subs.push(f); },
      sessao: function () {
        return pronto.then(function (c) { return c.auth.getSession(); }).then(function (r) {
          var s = r.data && r.data.session; if (!s) return null;
          return client.rpc('oficina_sou_admin').then(function (a) { return { admin: !!a.data, email: s.user.email }; });
        });
      },
      entrar: function () { return pronto.then(function (c) { return c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.href.split('#')[0] } }); }); },
      sair: function () { return pronto.then(function (c) { return c.auth.signOut(); }); },
      zerar: function () {}
    };
  }

  return { LIVE: LIVE, PECAS: PECAS, PALCOS: PALCOS, PADRAO: PADRAO, merge: merge, clone: clone, api: LIVE ? neonApi() : demoApi() };
})();
