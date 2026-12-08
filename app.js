'use strict';

/* ══════════════════════════════════════════════════════════════════════════
   CONFIGURAÇÃO DE LAYOUT (unidades lógicas — pixels em escala 1x)
   ══════════════════════════════════════════════════════════════════════════ */
const CFG = {
  /* QR code */
  QR_SIZE: 360,           // tamanho do módulo QR (sem margens externas)
  QR_BORDER_GAP_RATIO: 0.015, // afastamento proporcional ao tamanho do QR
  QR_BORDER_GAP_MIN: 4,    // afastamento mínimo em px (escala 1x)
  QR_BORDER_WIDTH: 5,      // espessura da borda decorativa
  QR_BORDER_RADIUS: 3,    // raio de canto da borda decorativa

  /* Card Wi-Fi */
  CARD_W:    440,
  CARD_H:    216,
  HEADER_H:  76,          // altura da faixa superior do card
  LABEL_W:   112,         // largura da coluna de rótulos
  RADIUS:    10,          // raio de borda do card

  /* Combo (QR + card) */
  MARGIN:    34,          // margem externa do combo
  QR_CARD_GAP: 22,        // espaço entre QR e card
};

/* Exportação: sempre na qualidade máxima. */
const EXPORT_SCALE = 4;

/* Escala de fonte do texto do card (rótulos e valores). */
const CARD_TEXT_SCALE = 2;
const MAX_NETWORKS_PER_RECORD = 4;
const QR_PAIR_GAP = 28;
const QR_LABEL_H = 22;
const QR_LABEL_GAP = 8;

/* Fonte dos valores de senha no cartão: diferencia I, l, 1, O e 0. */
const CARD_SECRET_FONT = "'JetBrains Mono', Consolas, 'DejaVu Sans Mono', monospace";
const CARD_NAME_FONT = "'Arial Black', 'Arial Bold', Arial, sans-serif";

/* Derivados */
CFG.ROW_H = (CFG.CARD_H - CFG.HEADER_H) / 2;   // altura de cada linha da tabela

/* ══════════════════════════════════════════════════════════════════════════
   ESTADO DO FORMULÁRIO
   ══════════════════════════════════════════════════════════════════════════ */
const DEFAULT_STATE = Object.freeze({
  ssid:              '',
  ssid5g:            '',
  dualBand:          true,
  password:          '',
  securityType:      'WPA',
  hidden:            false,
  eapMethod:         'PEAP',
  identity:          '',
  eapPassword:       '',
  phase2:            '',
  anonymousIdentity: '',
  adminPassword:     '',
  contract:          '',
  extraNetworks:     [],
});

const state = { ...DEFAULT_STATE, extraNetworks: [] };

function cloneState(s = state) {
  return JSON.parse(JSON.stringify(s));
}

/* ══════════════════════════════════════════════════════════════════════════
   CARREGAMENTO DE IMAGENS E FONTES
   ══════════════════════════════════════════════════════════════════════════ */
const imgs = { logo: null, wifi: null };

function loadImg(key, src) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload  = () => { imgs[key] = img; schedulePreview(true); resolve(); };
    img.onerror = () => resolve();       // falha silenciosa: o card ainda renderiza
    img.src = src;
  });
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

let assetsReady = Promise.resolve();
let assetsLoaded = false;

function loadAssets() {
  const imagesReady = Promise.all([
    loadImg('logo', 'assets/logo_espaconet.png'),
    loadImg('wifi', 'assets/wifi.png'),
  ]);

  let fontsReady = Promise.resolve();
  if (document.fonts && typeof document.fonts.load === 'function') {
    fontsReady = Promise.race([
      document.fonts.load(`800 32px 'JetBrains Mono'`, 'Il1O0 abcABC123').catch(() => {}),
      wait(2500),
    ]).then(() => schedulePreview(true));
    document.fonts.addEventListener?.('loadingdone', () => schedulePreview(true));
  }

  assetsReady = Promise.all([imagesReady, fontsReady]).then(() => { assetsLoaded = true; });
}

/* ══════════════════════════════════════════════════════════════════════════
   GERAÇÃO DE PAYLOAD Wi-Fi QR (padrão ZXing)
   ══════════════════════════════════════════════════════════════════════════ */

/**
 * Escapa caracteres especiais do padrão Wi-Fi QR:
 *   \ ; , " :  →  precedidos de \
 */
function escWifi(str) {
  return String(str).replace(/[\\;,":]/g, ch => '\\' + ch);
}

function buildPayload(s) {
  const ssid   = escWifi(s.ssid);
  const hidden = s.hidden ? 'true' : 'false';

  if (s.securityType === 'WPA2-EAP') {
    let p = `WIFI:T:WPA2-EAP;S:${ssid};`;
    p += `E:${s.eapMethod};`;
    p += `I:${escWifi(s.identity)};`;
    p += `P:${escWifi(s.eapPassword)};`;
    if (s.phase2)           p += `PH2:${escWifi(s.phase2)};`;
    if (s.anonymousIdentity) p += `A:${escWifi(s.anonymousIdentity)};`;
    p += `H:${hidden};;`;
    return p;
  }

  if (s.securityType === 'nopass') {
    return `WIFI:T:nopass;S:${ssid};H:${hidden};;`;
  }

  const type = s.securityType === 'WEP' ? 'WEP' : 'WPA';
  return `WIFI:T:${type};S:${ssid};P:${escWifi(s.password)};H:${hidden};;`;
}

function normalizeExtraNetworks(extraNetworks) {
  if (!Array.isArray(extraNetworks)) return [];
  return extraNetworks
    .map(n => ({
      ssid: String((n && n.ssid) || ''),
      password: String((n && n.password) || ''),
    }))
    .slice(0, MAX_NETWORKS_PER_RECORD - 1);
}

function getBaseNetworkPassword(s) {
  return s.securityType === 'nopass' ? '' : s.password;
}

function getRenderableNetworks(s) {
  const networks = [{
    ssid: String(s.ssid || '').trim(),
    password: getBaseNetworkPassword(s),
    ssid5g: s.dualBand ? null : String(s.ssid5g || '').trim(),
    adminPassword: String(s.adminPassword || ''),
  }];

  if (s.securityType !== 'WPA2-EAP') {
    normalizeExtraNetworks(s.extraNetworks).forEach(n => {
      networks.push({
        ssid: n.ssid.trim(),
        password: s.securityType === 'nopass' ? '' : n.password,
        ssid5g: null,
        adminPassword: '',
      });
    });
  }

  return networks.slice(0, MAX_NETWORKS_PER_RECORD);
}

function buildNetworkPayload(network) {
  return buildPayload({
    ...state,
    ssid: network.ssid,
    password: network.password,
  });
}

function getNetworkQrEntries(network) {
  const entries = [{ label: network.ssid5g ? '2.4 GHz' : '', ssid: network.ssid, password: network.password }];
  if (network.ssid5g) {
    entries.push({ label: '5 GHz', ssid: network.ssid5g, password: network.password });
  }
  return entries;
}

/* ══════════════════════════════════════════════════════════════════════════
   VALIDAÇÃO
   ══════════════════════════════════════════════════════════════════════════ */
function plural(n, one, many) {
  return n === 1 ? one : many;
}

function passwordError(pw) {
  if (!pw) return 'Informe a senha.';
  if (pw.length < 8) {
    const missing = 8 - pw.length;
    return `A senha precisa de mais ${missing} ${plural(missing, 'caractere', 'caracteres')} (mínimo 8).`;
  }
  return '';
}

function needsWifiPassword(s) {
  return s.securityType === 'WPA' || s.securityType === 'WEP';
}

/** Retorna { idDoCampo: mensagem } para cada campo inválido. */
function validate(s) {
  const err = {};
  if (!s.ssid.trim()) err.ssid = 'Informe o nome da rede.';
  if (!s.dualBand && !s.ssid5g.trim()) err.ssid5g = 'Informe o nome da rede 5 GHz.';
  if (needsWifiPassword(s)) {
    const msg = passwordError(s.password);
    if (msg) err.password = msg;
  }
  if (s.securityType === 'WPA2-EAP') {
    if (!s.identity.trim()) err.identity = 'Informe o Identity (usuário).';
    if (!s.eapPassword) err.eapPassword = 'Informe o Password Enterprise.';
  } else {
    normalizeExtraNetworks(s.extraNetworks).forEach((network, index) => {
      if (!network.ssid.trim()) err[`extraNetworkSsid${index}`] = 'Informe o nome da rede.';
      if (s.securityType !== 'nopass') {
        const msg = passwordError(network.password);
        if (msg) err[`extraNetworkPassword${index}`] = msg;
      }
    });
  }
  return err;
}

/** Mensagem com contexto para a lista da prévia. */
function errorSummary(field, msg) {
  const match = /^extraNetwork(?:Ssid|Password)(\d+)$/.exec(field);
  if (!match) return msg;
  return `Rede adicional ${Number(match[1]) + 1}: ${msg.charAt(0).toLowerCase()}${msg.slice(1)}`;
}

/* ══════════════════════════════════════════════════════════════════════════
   RENDERIZAÇÃO DE TEXTO COM AUTO-FIT
   ══════════════════════════════════════════════════════════════════════════ */

/**
 * Desenha `text` dentro de uma caixa, ajustando o tamanho de fonte
 * de maxPx até minPx. Se ainda não couber, quebra em 2 linhas ou trunca.
 */
function drawFittedText(ctx, text, boxX, boxY, boxW, boxH, maxPx, minPx, font, weight = '') {
  if (!text) return;

  const PAD  = Math.round(boxW * 0.025) + 5;  // padding lateral interno
  const availW = boxW - PAD * 2;
  const midY   = boxY + boxH / 2;
  const setFont = size => { ctx.font = `${weight} ${size}px ${font}`.trim(); };

  ctx.textBaseline = 'middle';
  ctx.textAlign    = 'left';
  ctx.fillStyle    = '#111';

  /* 1. Tenta caber em 1 linha reduzindo a fonte */
  let fz = maxPx;
  setFont(fz);
  while (fz > minPx && ctx.measureText(text).width > availW) {
    fz -= 0.5;
    setFont(fz);
  }

  if (ctx.measureText(text).width <= availW) {
    ctx.fillText(text, boxX + PAD, midY);
    return;
  }

  /* 2. Na fonte mínima, tenta 2 linhas */
  setFont(minPx);
  const lineH = minPx * 1.35;

  // Encontra ponto de divisão: máx chars que cabem na 1ª linha
  let splitAt = 1;
  for (let i = 1; i <= text.length; i++) {
    if (ctx.measureText(text.substring(0, i)).width <= availW) splitAt = i;
    else break;
  }

  const line1 = text.substring(0, splitAt);
  const line2 = text.substring(splitAt);

  if (ctx.measureText(line2).width <= availW) {
    ctx.fillText(line1, boxX + PAD, midY - lineH / 2);
    ctx.fillText(line2, boxX + PAD, midY + lineH / 2);
  } else {
    let t2 = line2;
    while (t2.length > 0 && ctx.measureText(t2 + '…').width > availW) {
      t2 = t2.slice(0, -1);
    }
    ctx.fillText(line1, boxX + PAD, midY - lineH / 2);
    ctx.fillText(t2 + '…', boxX + PAD, midY + lineH / 2);
  }
}

/* ══════════════════════════════════════════════════════════════════════════
   HELPER: roundRect path
   ══════════════════════════════════════════════════════════════════════════ */
function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y,     x + w, y + r,     r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x,     y + h, x,     y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x,     y,     x + r, y,         r);
  ctx.closePath();
}

/* ══════════════════════════════════════════════════════════════════════════
   GERAÇÃO DO QR CODE (canvas)
   ══════════════════════════════════════════════════════════════════════════ */
function makeQRCanvas(payload, size) {
  try {
    const qr = qrcode(0, 'M');        // tipo=0 (auto), ECC=M (bom para impressão)
    qr.addData(payload, 'Byte');       // modo Byte suporta UTF-8 completo
    qr.make();

    const mods     = qr.getModuleCount();
    const modPx    = Math.floor(size / (mods + 8));  // 4 módulos de quiet zone cada lado
    const quietPx  = Math.floor((size - mods * modPx) / 2);

    const c   = document.createElement('canvas');
    c.width   = size;
    c.height  = size;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = '#000000';
    for (let row = 0; row < mods; row++) {
      for (let col = 0; col < mods; col++) {
        if (qr.isDark(row, col)) {
          ctx.fillRect(quietPx + col * modPx, quietPx + row * modPx, modPx, modPx);
        }
      }
    }
    return c;
  } catch (e) {
    console.error('QR generation error:', e);
    return null;
  }
}

function drawQRBorder(ctx, x, y, size, s) {
  const gap    = Math.max(CFG.QR_BORDER_GAP_MIN * s, size * CFG.QR_BORDER_GAP_RATIO);
  const lineW  = CFG.QR_BORDER_WIDTH * s;
  const radius = CFG.QR_BORDER_RADIUS * s;

  const bX = x - gap;
  const bY = y - gap;
  const bS = size + (gap * 2);

  const grad = ctx.createLinearGradient(bX, bY, bX + bS, bY + bS);
  grad.addColorStop(0, '#7AB517');
  grad.addColorStop(1, '#E07B00');

  ctx.save();
  ctx.strokeStyle = grad;
  ctx.lineWidth   = lineW;
  ctx.lineJoin    = 'round';
  roundRectPath(ctx, bX, bY, bS, bS, radius);
  ctx.stroke();
  ctx.restore();
}

/* ══════════════════════════════════════════════════════════════════════════
   RENDERIZAÇÃO DO CARD
   ══════════════════════════════════════════════════════════════════════════ */
/* Linhas (rótulo + valor) do card de uma rede, na ordem em que aparecem. */
function getCardRows(network) {
  const rows = network.ssid5g
    ? [['2.4 GHz', network.ssid], ['5 GHz', network.ssid5g]]
    : [['Nome', network.ssid]];
  if (network.password) rows.push(['Senha', network.password]);
  if (network.adminPassword) rows.push(['Admin', network.adminPassword]);
  return rows;
}

const SECRET_ROWS = new Set(['Senha', 'Admin']);

function renderCard(ctx, x, y, network, s) {
  const cardRows = getCardRows(network);
  const rowCount = cardRows.length;
  const W  = CFG.CARD_W  * s;
  const H  = (CFG.HEADER_H + CFG.ROW_H * rowCount) * s;
  const hH = CFG.HEADER_H * s;
  const lW = CFG.LABEL_W  * s;
  const rH = CFG.ROW_H    * s;
  const r  = CFG.RADIUS   * s;

  const lw = 1.5 * s;      // espessura das linhas internas

  /* ── Sombra sutil */
  ctx.save();
  ctx.shadowColor   = 'rgba(0,0,0,0.14)';
  ctx.shadowBlur    = 8 * s;
  ctx.shadowOffsetY = 2 * s;
  ctx.fillStyle = '#fff';
  roundRectPath(ctx, x, y, W, H, r);
  ctx.fill();
  ctx.restore();

  /* ── Borda externa */
  ctx.strokeStyle = '#1a1a1a';
  ctx.lineWidth   = 2 * s;
  roundRectPath(ctx, x, y, W, H, r);
  ctx.stroke();

  /* ── Área do cabeçalho (clip para respeitar bordas arredondadas) */
  ctx.save();
  roundRectPath(ctx, x, y, W, H, r);
  ctx.clip();

  ctx.fillStyle = '#f7f7f7';
  ctx.fillRect(x, y, W, hH);

  ctx.strokeStyle = '#1a1a1a';
  ctx.lineWidth   = lw;
  ctx.beginPath();
  ctx.moveTo(x,     y + hH);
  ctx.lineTo(x + W, y + hH);
  ctx.stroke();

  /* ── Coluna de rótulos (fundo levemente cinza) */
  ctx.fillStyle = '#efefef';
  ctx.fillRect(x, y + hH, lW, H - hH);

  ctx.strokeStyle = '#1a1a1a';
  ctx.lineWidth   = lw;
  ctx.beginPath();
  ctx.moveTo(x + lW, y + hH);
  ctx.lineTo(x + lW, y + H);
  ctx.stroke();

  for (let i = 1; i < rowCount; i++) {
    ctx.beginPath();
    ctx.moveTo(x,     y + hH + rH * i);
    ctx.lineTo(x + W, y + hH + rH * i);
    ctx.stroke();
  }

  ctx.restore();  // fim do clip

  /* ── Ícone WiFi (esquerda do cabeçalho) */
  if (imgs.wifi) {
    const iH  = 54 * s;
    const iW  = iH * 1.38;
    const iX  = x + 14 * s;
    const iY  = y + (hH - iH) / 2;
    ctx.drawImage(imgs.wifi, iX, iY, iW, iH);
  }

  /* ── Logo EspaçoNet (direita do cabeçalho) */
  if (imgs.logo) {
    const maxW  = 148 * s;
    const maxH  = 52 * s;
    const ratio = imgs.logo.width / imgs.logo.height;
    let lw2 = maxW, lh = lw2 / ratio;
    if (lh > maxH) { lh = maxH; lw2 = lh * ratio; }
    const lX = x + W - lw2 - 14 * s;
    const lY = y + (hH - lh) / 2;
    ctx.drawImage(imgs.logo, lX, lY, lw2, lh);
  }

  /* ── Rótulos (reduz a fonte se algum rótulo não couber na coluna) */
  const labelMaxW = lW - 12 * s;
  ctx.fillStyle    = '#333';
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';
  cardRows.forEach(([label], i) => {
    let fz = 13 * CARD_TEXT_SCALE * s;
    ctx.font = `bold ${fz}px Arial, sans-serif`;
    while (fz > 9 * s && ctx.measureText(label).width > labelMaxW) {
      fz -= 0.5 * s;
      ctx.font = `bold ${fz}px Arial, sans-serif`;
    }
    ctx.fillText(label, x + lW / 2, y + hH + rH * (i + 0.5));
  });

  /* ── Valores (senhas em fonte que diferencia I, l, 1, O e 0) */
  cardRows.forEach(([label, value], i) => {
    const secret = SECRET_ROWS.has(label);
    drawFittedText(
      ctx, value, x + lW, y + hH + rH * i, W - lW, rH,
      14 * CARD_TEXT_SCALE * s, 8.5 * CARD_TEXT_SCALE * s,
      secret ? CARD_SECRET_FONT : CARD_NAME_FONT,
      secret ? '800' : ''
    );
  });
}

/* ══════════════════════════════════════════════════════════════════════════
   RENDERIZAÇÃO DO COMBO (QR + card)
   ══════════════════════════════════════════════════════════════════════════ */
function getGridMetrics(kind, scale, networks = getRenderableNetworks(state)) {
  const hasDualQr = networks.some(n => n.ssid5g);
  const maxCardH = Math.max(...networks.map(n => CFG.HEADER_H + CFG.ROW_H * getCardRows(n).length));
  const qrBlockW = hasDualQr ? (CFG.QR_SIZE * 2 + QR_PAIR_GAP) : CFG.QR_SIZE;
  const labelBlockH = hasDualQr ? QR_LABEL_H + QR_LABEL_GAP : 0;
  const count = Math.max(1, networks.length);
  const cols = count === 1 ? 1 : 2;
  const rows = Math.ceil(count / cols);
  const gap = count === 1 ? 0 : CFG.MARGIN * scale;

  let tileW;
  let tileH;
  if (kind === 'card') {
    tileW = (CFG.CARD_W + CFG.MARGIN * 2) * scale;
    tileH = (maxCardH + CFG.MARGIN * 2) * scale;
  } else if (kind === 'qr') {
    tileW = (qrBlockW + CFG.MARGIN * 2) * scale;
    tileH = (CFG.MARGIN + labelBlockH + CFG.QR_SIZE + CFG.MARGIN) * scale;
  } else {
    tileW = (Math.max(CFG.CARD_W, qrBlockW) + CFG.MARGIN * 2) * scale;
    tileH = (CFG.MARGIN + labelBlockH + CFG.QR_SIZE + CFG.QR_CARD_GAP + maxCardH + CFG.MARGIN) * scale;
  }

  return {
    count,
    cols,
    rows,
    gap,
    tileW,
    tileH,
    hasDualQr,
    width: cols * tileW + (cols - 1) * gap,
    height: rows * tileH + (rows - 1) * gap,
  };
}

function renderQrLabel(ctx, text, centerX, y, s) {
  if (!text) return;
  ctx.save();
  ctx.fillStyle = '#333';
  ctx.font = `bold ${13 * s}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, centerX, y + (QR_LABEL_H * s) / 2);
  ctx.restore();
}

function renderNetworkQrBlock(ctx, network, x, y, tileW, s, includeLabels) {
  const entries = getNetworkQrEntries(network);
  const qrSize = CFG.QR_SIZE * s;
  const pairGap = QR_PAIR_GAP * s;
  const labelBlockH = includeLabels ? (QR_LABEL_H + QR_LABEL_GAP) * s : 0;
  const blockW = entries.length === 2 ? qrSize * 2 + pairGap : qrSize;
  let qrX = x + (tileW - blockW) / 2;
  const labelY = y + CFG.MARGIN * s;
  const qrY = labelY + labelBlockH;

  entries.forEach(entry => {
    if (includeLabels) renderQrLabel(ctx, entry.label, qrX + qrSize / 2, labelY, s);
    const qrC = makeQRCanvas(buildNetworkPayload(entry), qrSize);
    if (qrC) {
      ctx.drawImage(qrC, qrX, qrY);
      drawQRBorder(ctx, qrX, qrY, qrSize, s);
    }
    qrX += qrSize + pairGap;
  });

  return qrY + qrSize;
}

function renderNetworkComboTile(ctx, network, x, y, s, metrics) {
  const tileW = metrics.tileW;
  const qrBottom = renderNetworkQrBlock(ctx, network, x, y, tileW, s, metrics.hasDualQr);
  const cardX = x + (tileW - CFG.CARD_W * s) / 2;
  const cardY = qrBottom + CFG.QR_CARD_GAP * s;
  renderCard(ctx, cardX, cardY, network, s);
}

function renderNetworkCardTile(ctx, network, x, y, s) {
  renderCard(ctx, x + CFG.MARGIN * s, y + CFG.MARGIN * s, network, s);
}

function renderNetworkGrid(kind, scale, networks = getRenderableNetworks(state)) {
  const s = scale;
  const metrics = getGridMetrics(kind, s, networks);
  const c = document.createElement('canvas');
  c.width = metrics.width;
  c.height = metrics.height;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);

  networks.forEach((network, index) => {
    const col = index % metrics.cols;
    const row = Math.floor(index / metrics.cols);
    const x = col * (metrics.tileW + metrics.gap);
    const y = row * (metrics.tileH + metrics.gap);

    if (kind === 'card') renderNetworkCardTile(ctx, network, x, y, s);
    else if (kind === 'qr') renderNetworkQrBlock(ctx, network, x, y, metrics.tileW, s, metrics.hasDualQr);
    else renderNetworkComboTile(ctx, network, x, y, s, metrics);
  });

  return c;
}

function renderComboTiles(scale, networks = getRenderableNetworks(state)) {
  const s = scale;
  const metrics = getGridMetrics('combo', s, networks);

  return networks.map(network => {
    const c = document.createElement('canvas');
    c.width = metrics.tileW;
    c.height = metrics.tileH;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    renderNetworkComboTile(ctx, network, 0, 0, s, metrics);
    return c;
  });
}

function renderCombo(scale, networks) {
  return renderNetworkGrid('combo', scale, networks);
}

function renderCardOnly(scale, networks) {
  return renderNetworkGrid('card', scale, networks);
}

function renderQROnly(scale, networks) {
  return renderNetworkGrid('qr', scale, networks);
}

/* ══════════════════════════════════════════════════════════════════════════
   UTILITÁRIOS DE INTERFACE
   ══════════════════════════════════════════════════════════════════════════ */
const $ = id => document.getElementById(id);

const SECURITY_LABELS = { WPA: 'WPA', WEP: 'WEP', nopass: 'Aberta', 'WPA2-EAP': 'Enterprise' };
const PREVIEW_DEBOUNCE_MS = 180;
const UNDO_MS = 6000;
const PRINT_OPTIONS_KEY = 'wifi-qr-print-options';
const TEMP_LINK_MAX_BYTES = 3 * 1024 * 1024;
const TEMP_LINK_MAX_SIDE = 6000;

const ICONS = {
  spinner: '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="spin"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>',
  save: '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>',
  check: '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  trash: '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
  more: '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  history: '<svg class="empty-icon" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
  offline: '<svg class="empty-icon" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><line x1="1" y1="1" x2="23" y2="23"/><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/><path d="M10.71 5.05A16 16 0 0 1 22.58 9"/><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg>',
  search: '<svg class="empty-icon" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>',
};

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[ch]);
}

/** Nome de arquivo seguro a partir do SSID. */
function fileSlug(text) {
  const slug = String(text || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 40);
  return slug || 'rede';
}

const mqMobile = window.matchMedia('(max-width: 600px)');
const mqDrawer = window.matchMedia('(min-width: 601px) and (max-width: 1279px)');
const isMobile = () => mqMobile.matches;
const isDrawerMode = () => mqDrawer.matches;

/* ── Toast ─────────────────────────────────────────────────────────────── */
let toastTimer = null;
let toastAction = null;

function hideToast() {
  clearTimeout(toastTimer);
  toastAction = null;
  $('toast').classList.remove('show');
}

/**
 * Mostra um aviso no rodapé.
 * options.action = { label, onClick } adiciona um botão (ex.: Desfazer).
 * options.persistent mantém o aviso até o usuário fechar.
 */
function showToast(message, { type = 'info', action = null, duration = 3500, persistent = false } = {}) {
  const toast = $('toast');
  const actionBtn = $('toastAction');
  const closeBtn = $('toastClose');

  clearTimeout(toastTimer);
  $('toastText').textContent = message;
  toast.classList.toggle('toast-error', type === 'error');
  toast.classList.toggle('toast-success', type === 'success');
  toastAction = action;
  actionBtn.hidden = !action;
  actionBtn.textContent = action ? action.label : '';
  closeBtn.hidden = !(persistent || action);
  toast.classList.add('show');

  if (!persistent) toastTimer = setTimeout(hideToast, duration);
}

/* ── Botão com estado de carregamento ──────────────────────────────────── */
/**
 * Espera a tela pintar. Uma aba em segundo plano não pinta (o navegador
 * pausa requestAnimationFrame), então desiste depois de maxWait ms.
 */
function afterPaint(maxWait = 100) {
  return new Promise(resolve => {
    const timer = setTimeout(resolve, maxWait);
    requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(timer); resolve(); }));
  });
}

async function withButtonLoading(btn, label, asyncFn, { waitForPaint = true } = {}) {
  const original = btn.innerHTML;
  const width = btn.offsetWidth;
  btn.disabled = true;
  btn.classList.add('btn-loading');
  btn.style.minWidth = width ? `${width}px` : '';
  btn.innerHTML = `${ICONS.spinner} ${escapeHtml(label)}`;
  /* Deixa a interface atualizar antes do trabalho pesado */
  if (waitForPaint) await afterPaint();
  try {
    return await asyncFn();
  } finally {
    btn.classList.remove('btn-loading');
    btn.style.minWidth = '';
    btn.innerHTML = original;
    btn.disabled = !isOutputReady() && btn.classList.contains('output-btn');
    if (!btn.classList.contains('output-btn')) btn.disabled = false;
  }
}

/* ── Diálogo de escolha ────────────────────────────────────────────────── */
/**
 * Abre um diálogo modal com botões. Resolve com o `value` do botão
 * escolhido, ou null se o usuário fechar (Esc).
 */
function askChoice({ title, text, actions }) {
  const dialog = $('confirmDialog');
  if (dialog.open) dialog.close();
  $('confirmTitle').textContent = title;
  $('confirmText').textContent = text;
  const wrap = $('confirmActions');
  wrap.innerHTML = '';
  const returnFocus = document.activeElement;

  return new Promise(resolve => {
    let result = null;
    let focusBtn = null;
    actions.forEach(action => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `dialog-btn${action.variant ? ` dialog-btn-${action.variant}` : ''}`;
      b.textContent = action.label;
      b.addEventListener('click', () => { result = action.value; dialog.close(); });
      wrap.appendChild(b);
      if (action.autofocus) focusBtn = b;
    });
    dialog.addEventListener('close', () => {
      resolve(result);
      if (returnFocus && document.contains(returnFocus) && result === null) returnFocus.focus();
    }, { once: true });
    dialog.showModal();
    (focusBtn || wrap.querySelector('button')).focus();
  });
}

/* ── Menus (Imagem ▾ e ⋯ do histórico) ─────────────────────────────────── */
let activeMenu = null;

function menuItems(menu) {
  return [...menu.querySelectorAll('[role="menuitem"]:not([disabled])')];
}

function closeMenu({ focusButton = false } = {}) {
  if (!activeMenu) return;
  const { button, menu } = activeMenu;
  menu.hidden = true;
  button.setAttribute('aria-expanded', 'false');
  activeMenu = null;
  if (focusButton) button.focus();
}

function openMenu(button, menu, focusLast = false) {
  closeMenu();
  menu.hidden = false;
  button.setAttribute('aria-expanded', 'true');
  activeMenu = { button, menu };
  const items = menuItems(menu);
  const target = focusLast ? items[items.length - 1] : items[0];
  if (target) target.focus();
}

function bindMenu(button, menu, onSelect) {
  button.addEventListener('click', () => {
    if (activeMenu && activeMenu.menu === menu) closeMenu();
    else openMenu(button, menu);
  });
  button.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      openMenu(button, menu, e.key === 'ArrowUp');
    }
  });
  menu.addEventListener('keydown', e => {
    const items = menuItems(menu);
    const index = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(index + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(index - 1 + items.length) % items.length].focus(); }
    else if (e.key === 'Home') { e.preventDefault(); items[0].focus(); }
    else if (e.key === 'End') { e.preventDefault(); items[items.length - 1].focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu({ focusButton: true }); }
    else if (e.key === 'Tab') { closeMenu(); }
  });
  menu.addEventListener('click', e => {
    const item = e.target.closest('[role="menuitem"]');
    if (!item) return;
    onSelect(item);
  });
}

document.addEventListener('pointerdown', e => {
  if (!activeMenu) return;
  if (activeMenu.menu.contains(e.target) || activeMenu.button.contains(e.target)) return;
  closeMenu();
});

/* ══════════════════════════════════════════════════════════════════════════
   VÍNCULO ENTRE FORMULÁRIO E HISTÓRICO
   ══════════════════════════════════════════════════════════════════════════ */
/*
 * mode:
 *   null    → formulário solto (salvar cria um registro novo)
 *   'saved' → formulário mostra um registro salvo (salvar atualiza)
 *   'edit'  → o usuário pediu Editar; "Sair sem salvar" volta ao que havia antes
 */
const session = {
  linkedId: null,
  mode: null,
  baseline: null,
  record: null,
  beforeEdit: null,
};

let saving = false;
const touched = new Set();

/** Dados enviados ao servidor (também servem de "impressão digital" do formulário). */
function buildSavePayload(s = state) {
  const isEnterprise = s.securityType === 'WPA2-EAP';
  const isOpen = s.securityType === 'nopass';
  return {
    ssid:              s.ssid,
    ssid5g:            s.dualBand ? '' : s.ssid5g,
    dualBand:          s.dualBand,
    password:          isOpen || isEnterprise ? '' : s.password,
    security:          s.securityType,
    hidden:            s.hidden,
    eapMethod:         isEnterprise ? s.eapMethod : null,
    identity:          isEnterprise ? s.identity : '',
    eapPassword:       isEnterprise ? s.eapPassword : '',
    phase2:            isEnterprise ? s.phase2 : '',
    anonymousIdentity: isEnterprise ? s.anonymousIdentity : '',
    adminPassword:     s.adminPassword || null,
    contract:          s.contract || null,
    extraNetworks:     isEnterprise ? [] : normalizeExtraNetworks(s.extraNetworks)
      .map(n => ({ ssid: n.ssid, password: isOpen ? '' : n.password })),
  };
}

function fingerprint(s = state) {
  return JSON.stringify(buildSavePayload(s));
}

const EMPTY_FINGERPRINT = fingerprint(DEFAULT_STATE);

function isFormEmpty() {
  return fingerprint() === EMPTY_FINGERPRINT;
}

function isLinkedDirty() {
  return !!session.linkedId && fingerprint() !== session.baseline;
}

/** Há algo no formulário que se perderia ao substituí-lo? */
function hasUnsavedWork() {
  return session.linkedId ? isLinkedDirty() : !isFormEmpty();
}

function linkForm(record, mode, baseline = fingerprint()) {
  session.linkedId = String(record.id);
  session.mode = mode;
  session.baseline = baseline;
  session.record = record;
  if (mode !== 'edit') session.beforeEdit = null;
  updateSaveUi();
}

function unlinkForm() {
  session.linkedId = null;
  session.mode = null;
  session.baseline = null;
  session.record = null;
  session.beforeEdit = null;
  updateSaveUi();
}

function takeSnapshot() {
  return {
    state: cloneState(),
    session: { ...session },
    touched: [...touched],
  };
}

function restoreSnapshot(snapshot) {
  applyStateToForm(snapshot.state);
  Object.assign(session, snapshot.session);
  touched.clear();
  snapshot.touched.forEach(key => touched.add(key));
  refreshAll();
}

function recordToState(record) {
  return {
    ssid:              record.ssid || '',
    ssid5g:            record.ssid5g || '',
    dualBand:          record.dualBand !== false,
    password:          record.password || '',
    securityType:      record.security || 'WPA',
    hidden:            !!record.hidden,
    eapMethod:         record.eapMethod || 'PEAP',
    identity:          record.identity || '',
    eapPassword:       record.eapPassword || '',
    phase2:            record.phase2 || '',
    anonymousIdentity: record.anonymousIdentity || '',
    adminPassword:     record.adminPassword || '',
    contract:          record.contract || '',
    extraNetworks:     normalizeExtraNetworks(record.extraNetworks),
  };
}

/* ══════════════════════════════════════════════════════════════════════════
   SINCRONIZAÇÃO ESTADO ⇄ FORMULÁRIO
   ══════════════════════════════════════════════════════════════════════════ */
const TEXT_FIELDS = ['ssid', 'ssid5g', 'password', 'identity', 'eapPassword', 'phase2', 'anonymousIdentity', 'adminPassword', 'contract'];
const BASE_VALIDATED_FIELDS = ['ssid', 'ssid5g', 'password', 'identity', 'eapPassword'];

function updateCounter(id) {
  const el = $(id);
  const counter = $(`${id}-counter`);
  if (!el || !counter) return;
  const len = el.value.length;
  counter.textContent = `${len}/32`;
  counter.classList.toggle('at-limit', len >= 32);
}

/* Muda sempre que o formulário inteiro é trocado (limpar, abrir, desfazer). */
let formGeneration = 0;

function applyStateToForm(newState) {
  formGeneration++;
  Object.assign(state, DEFAULT_STATE, cloneState(newState));
  state.extraNetworks = normalizeExtraNetworks(state.extraNetworks);

  TEXT_FIELDS.forEach(id => { $(id).value = state[id]; });
  $('securityType').value = state.securityType;
  $('eapMethod').value = state.eapMethod;
  $('hidden').checked = state.hidden;
  document.querySelectorAll('input[name="bandMode"]').forEach(r => {
    r.checked = r.value === (state.dualBand ? 'same' : 'split');
  });
  updateCounter('ssid');
  updateCounter('ssid5g');
  updateVisibility();
  renderExtraNetworksForm();
}

function updateVisibility() {
  const isEnterprise = state.securityType === 'WPA2-EAP';
  const isOpen = state.securityType === 'nopass';

  $('ssid5gGroup').hidden = state.dualBand;
  $('ssidLabelText').textContent = state.dualBand ? 'Nome da rede (SSID)' : 'Nome da rede 2.4 GHz (SSID)';
  $('ssid').placeholder = state.dualBand ? 'Ex: MinhaRede' : 'Ex: MinhaRede_2.4G';
  $('bandModeHint').textContent = state.dualBand
    ? 'Um QR e um cartão para as duas bandas.'
    : 'Um QR para cada banda e um cartão com os dois nomes.';

  $('passwordGroup').hidden = isOpen || isEnterprise;
  const enterprise = $('enterpriseFields');
  enterprise.classList.toggle('enterprise-open', isEnterprise);
  enterprise.inert = !isEnterprise;

  $('hiddenLabel').textContent = state.hidden ? 'Sim' : 'Não';
}

/* ── Erros por campo ───────────────────────────────────────────────────── */
function validatedFieldIds() {
  const ids = [...BASE_VALIDATED_FIELDS];
  state.extraNetworks.forEach((_, i) => ids.push(`extraNetworkSsid${i}`, `extraNetworkPassword${i}`));
  return ids;
}

function refreshFieldErrors() {
  const errors = validate(state);
  validatedFieldIds().forEach(id => {
    const input = $(id);
    const errorEl = $(`${id}-error`);
    const msg = touched.has(id) ? (errors[id] || '') : '';
    if (errorEl) errorEl.textContent = msg;
    if (input) {
      input.classList.toggle('is-invalid', !!msg);
      if (msg) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    }
  });
}

function markAllTouched() {
  validatedFieldIds().forEach(id => touched.add(id));
}

function focusFirstInvalid() {
  const first = document.querySelector('#wifiForm .is-invalid');
  if (!first) return;
  if (isMobile()) setMobileTab('form');
  if (isDrawerMode()) closeHistoryDrawer({ returnFocus: false });
  first.focus({ preventScroll: true });
  first.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

/* ── Aviso de caracteres parecidos ─────────────────────────────────────── */
const CONFUSABLE_PAIRS = [['I', 'l e 1'], ['l', 'I e 1'], ['1', 'I e l'], ['O', '0'], ['0', 'O']];

function confusableWarning(value) {
  const found = CONFUSABLE_PAIRS.filter(([ch]) => String(value || '').includes(ch)).map(([ch]) => ch);
  if (!found.length) return '';
  const tail = ' No cartão, a senha sai numa fonte que diferencia cada um.';
  if (found.length === 1) {
    const ch = found[0];
    const similar = CONFUSABLE_PAIRS.find(([c]) => c === ch)[1];
    return `Tem “${ch}”, que pode ser confundido com ${similar}.${tail}`;
  }
  const quoted = found.map(ch => `“${ch}”`);
  const list = `${quoted.slice(0, -1).join(', ')} e ${quoted[quoted.length - 1]}`;
  return `Tem ${list}, fáceis de confundir.${tail}`;
}

function setWarning(id, message) {
  const el = $(`${id}-warn`);
  if (!el) return;
  el.textContent = message;
  el.hidden = !message;
}

function refreshWarnings() {
  const isOpen = state.securityType === 'nopass';
  setWarning('password', needsWifiPassword(state) ? confusableWarning(state.password) : '');
  setWarning('adminPassword', confusableWarning(state.adminPassword));
  state.extraNetworks.forEach((network, i) => {
    setWarning(`extraNetworkPassword${i}`, isOpen ? '' : confusableWarning(network.password));
  });
}

/* ── Botões de salvar, limpar e faixa de edição ────────────────────────── */
function updateSaveUi() {
  const saveBtn = $('saveBtn');
  const linked = !!session.linkedId;
  const dirty = isLinkedDirty();

  if (!saving) {
    const views = {
      new:   { state: 'new',   html: `${ICONS.save} Salvar no histórico` },
      dirty: { state: 'dirty', html: `${ICONS.save} Salvar alterações` },
      edit:  { state: 'clean', html: 'Sem alterações' },
      saved: { state: 'clean', html: `${ICONS.check} Salvo no histórico` },
    };
    const view = !linked ? 'new' : dirty ? 'dirty' : session.mode === 'edit' ? 'edit' : 'saved';
    if (saveBtn.dataset.view !== view) {
      saveBtn.innerHTML = views[view].html;
      saveBtn.dataset.view = view;
      saveBtn.dataset.state = views[view].state;
    }
    const clean = views[view].state === 'clean';
    saveBtn.classList.toggle('is-saved', clean);
    saveBtn.setAttribute('aria-disabled', String(clean));
  }

  $('saveAsNewBtn').hidden = !(linked && dirty);

  const clearBtn = $('clearBtn');
  clearBtn.textContent = linked ? 'Nova rede' : 'Limpar formulário';
  clearBtn.hidden = !linked && isFormEmpty();

  /* Faixa no topo do formulário */
  const banner = $('editModeBanner');
  const record = session.record;
  if (session.mode === 'edit' && record) {
    banner.hidden = false;
    banner.classList.remove('is-dirty');
    $('editBannerTitle').textContent = `Editando “${record.ssid}”`;
    $('editBannerMeta').textContent = record.contract ? `· contrato ${record.contract}` : '· sem contrato';
    $('exitEditBtn').textContent = 'Sair sem salvar';
  } else if (linked && dirty && record) {
    banner.hidden = false;
    banner.classList.add('is-dirty');
    $('editBannerTitle').textContent = 'Alterações não salvas';
    $('editBannerMeta').textContent = `em “${record.ssid}”`;
    $('exitEditBtn').textContent = 'Desfazer alterações';
  } else {
    banner.hidden = true;
  }

  updateHistoryMarks();
}

/** Chamado a cada mudança no formulário. */
function onStateChange() {
  refreshFieldErrors();
  refreshWarnings();
  updateSaveUi();
  updateLinkStaleness();
  schedulePreview();
}

function refreshAll() {
  updateVisibility();
  renderExtraNetworksForm();
  onStateChange();
}

/* ══════════════════════════════════════════════════════════════════════════
   REDES ADICIONAIS
   ══════════════════════════════════════════════════════════════════════════ */
function renderExtraNetworksForm({ focusIndex = null } = {}) {
  const list = $('extraNetworksList');
  const addBtn = $('addExtraNetworkBtn');
  const hint = $('extraNetworksHint');
  const section = $('extraNetworksSection');

  state.extraNetworks = normalizeExtraNetworks(state.extraNetworks);
  const isEnterprise = state.securityType === 'WPA2-EAP';
  const isOpen = state.securityType === 'nopass';
  const count = state.extraNetworks.length;
  const remaining = MAX_NETWORKS_PER_RECORD - 1 - count;

  $('extraNetworksTitle').textContent = `Redes adicionais (${count})`;
  section.classList.toggle('is-disabled', isEnterprise);
  list.hidden = isEnterprise;
  addBtn.disabled = isEnterprise || remaining <= 0;
  addBtn.textContent = isEnterprise
    ? 'Indisponível'
    : remaining > 0
      ? `+ Adicionar · ${remaining === 1 ? 'resta 1' : `restam ${remaining}`}`
      : `Limite de ${MAX_NETWORKS_PER_RECORD} redes`;

  if (isEnterprise) {
    hint.textContent = count
      ? 'Não disponível em WPA2-EAP. As redes já digitadas voltam se você trocar o tipo de segurança.'
      : 'Não disponível em WPA2-EAP (Enterprise).';
  } else if (!count) {
    hint.textContent = `Para redes separadas, como a de visitantes. Até ${MAX_NETWORKS_PER_RECORD} redes por cadastro.`;
  } else {
    hint.textContent = remaining > 0 ? 'Cada rede adicional ganha um QR e um cartão próprios.' : `Até ${MAX_NETWORKS_PER_RECORD} redes por cadastro.`;
  }

  list.innerHTML = state.extraNetworks.map((network, index) => `
    <div class="extra-network-card" data-index="${index}">
      <div class="extra-network-header">
        <strong>Rede adicional ${index + 1}</strong>
        <button type="button" class="icon-btn icon-btn-danger" data-remove-extra="${index}"
                aria-label="Remover rede adicional ${index + 1}${network.ssid ? ` (${escapeHtml(network.ssid)})` : ''}"
                title="Remover rede">${ICONS.trash}</button>
      </div>
      <div class="form-group">
        <label for="extraNetworkSsid${index}">Nome da rede (SSID) <span class="required" aria-hidden="true">*</span></label>
        <input type="text" id="extraNetworkSsid${index}" data-extra-index="${index}" data-extra-field="ssid"
               value="${escapeHtml(network.ssid)}" maxlength="32" placeholder="Ex: MinhaRede_Visitante"
               aria-required="true" aria-describedby="extraNetworkSsid${index}-error extraNetworkSsid${index}-counter">
        <div class="field-meta">
          <span class="error-msg" id="extraNetworkSsid${index}-error"></span>
          <span class="char-counter" id="extraNetworkSsid${index}-counter">0/32</span>
        </div>
      </div>
      <div class="form-group"${isOpen ? ' hidden' : ''}>
        <label for="extraNetworkPassword${index}">Senha <span class="required" aria-hidden="true">*</span></label>
        <input type="text" id="extraNetworkPassword${index}" data-extra-index="${index}" data-extra-field="password"
               value="${escapeHtml(network.password)}" maxlength="128" placeholder="Senha da rede adicional"
               aria-required="true" aria-describedby="extraNetworkPassword${index}-error extraNetworkPassword${index}-warn">
        <span class="error-msg" id="extraNetworkPassword${index}-error"></span>
        <p class="field-warn" id="extraNetworkPassword${index}-warn" hidden></p>
      </div>
    </div>
  `).join('');

  state.extraNetworks.forEach((_, index) => updateCounter(`extraNetworkSsid${index}`));
  refreshFieldErrors();
  refreshWarnings();

  if (focusIndex !== null) {
    const input = $(`extraNetworkSsid${focusIndex}`);
    if (input) input.focus();
  }
}

/** Ajusta as marcações de "tocado" das redes adicionais após inserir/remover. */
function shiftExtraTouched(index, delta) {
  const keep = [];
  touched.forEach(key => {
    const match = /^extraNetwork(Ssid|Password)(\d+)$/.exec(key);
    if (!match) { keep.push(key); return; }
    const i = Number(match[2]);
    if (delta < 0) {
      if (i === index) return;
      keep.push(i > index ? `extraNetwork${match[1]}${i - 1}` : key);
    } else {
      keep.push(i >= index ? `extraNetwork${match[1]}${i + 1}` : key);
    }
  });
  touched.clear();
  keep.forEach(key => touched.add(key));
}

function addExtraNetwork() {
  if (state.securityType === 'WPA2-EAP') return;
  if (1 + state.extraNetworks.length >= MAX_NETWORKS_PER_RECORD) return;
  state.extraNetworks.push({ ssid: '', password: '' });
  renderExtraNetworksForm({ focusIndex: state.extraNetworks.length - 1 });
  onStateChange();
}

function removeExtraNetwork(index) {
  const [removed] = state.extraNetworks.splice(index, 1);
  if (!removed) return;
  shiftExtraTouched(index, -1);
  renderExtraNetworksForm();
  onStateChange();

  const nextTrash = document.querySelector(`[data-remove-extra="${Math.min(index, state.extraNetworks.length - 1)}"]`);
  (nextTrash || $('addExtraNetworkBtn')).focus();

  const name = removed.ssid.trim() ? `“${removed.ssid.trim()}”` : `Rede adicional ${index + 1}`;
  showToast(`${name} removida.`, {
    duration: UNDO_MS,
    action: {
      label: 'Desfazer',
      onClick: () => {
        if (state.extraNetworks.length >= MAX_NETWORKS_PER_RECORD - 1) return;
        state.extraNetworks.splice(index, 0, removed);
        shiftExtraTouched(index, 1);
        renderExtraNetworksForm({ focusIndex: index });
        onStateChange();
      },
    },
  });
}

/* ══════════════════════════════════════════════════════════════════════════
   PRÉVIA AO VIVO
   ══════════════════════════════════════════════════════════════════════════ */
let previewTimer = null;
let previewSelection = 'all';
let previewTabsSignature = '';

function schedulePreview(immediate = false) {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(updatePreview, immediate ? 0 : PREVIEW_DEBOUNCE_MS);
}

function isOutputReady() {
  return Object.keys(validate(state)).length === 0;
}

function getPreviewTabs(networks) {
  if (networks.length < 2) return [];
  const tabs = [{ key: 'main', label: networks[0].ssid5g ? 'Principal · 2.4 e 5 GHz' : 'Principal' }];
  networks.slice(1).forEach((n, i) => tabs.push({ key: `extra-${i}`, label: n.ssid || `Rede ${i + 2}` }));
  tabs.push({ key: 'all', label: 'Todas' });
  return tabs;
}

function getPreviewNetworks(networks) {
  if (networks.length < 2 || previewSelection === 'all') return networks;
  if (previewSelection === 'main') return [networks[0]];
  const index = Number(previewSelection.split('-')[1]) + 1;
  return networks[index] ? [networks[index]] : networks;
}

function selectPreviewTab(key, { focus = false } = {}) {
  previewSelection = key;
  previewTabsSignature = '';
  updatePreview();
  if (focus) {
    const tab = document.querySelector(`#previewTabs [data-key="${key}"]`);
    if (tab) tab.focus();
  }
}

function renderPreviewTabs(tabs) {
  const el = $('previewTabs');
  if (!tabs.length) {
    el.hidden = true;
    el.innerHTML = '';
    previewTabsSignature = '';
    previewSelection = 'all';
    return;
  }
  if (!tabs.some(t => t.key === previewSelection)) previewSelection = 'all';

  const signature = JSON.stringify(tabs) + previewSelection;
  el.hidden = false;
  if (signature === previewTabsSignature) return;
  previewTabsSignature = signature;

  const focusedKey = el.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  el.innerHTML = '';
  tabs.forEach(tab => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'preview-tab';
    b.setAttribute('role', 'tab');
    b.dataset.key = tab.key;
    b.id = `previewTab-${tab.key}`;
    b.setAttribute('aria-controls', 'previewContainer');
    const selected = tab.key === previewSelection;
    b.setAttribute('aria-selected', String(selected));
    b.tabIndex = selected ? 0 : -1;
    b.textContent = tab.label;
    el.appendChild(b);
  });
  if (focusedKey) {
    const again = el.querySelector(`[data-key="${focusedKey}"]`);
    if (again) again.focus();
  }
}

function setOutputsEnabled(enabled) {
  document.querySelectorAll('.output-btn').forEach(btn => {
    if (!btn.classList.contains('btn-loading')) btn.disabled = !enabled;
  });
  if (!enabled && activeMenu && activeMenu.menu.id === 'imageMenu') closeMenu();
}

function updatePreview() {
  clearTimeout(previewTimer);
  const errors = validate(state);
  const valid = Object.keys(errors).length === 0;
  const zoomBtn = $('previewZoomBtn');
  const msgEl = $('validationMessage');
  const textEl = $('validationText');

  setOutputsEnabled(valid);

  if (!valid) {
    zoomBtn.hidden = true;
    msgEl.hidden = false;
    renderPreviewTabs([]);
    const nothingTyped = !state.ssid.trim() && !state.password && !state.extraNetworks.length;
    msgEl.classList.toggle('is-empty', nothingTyped);
    if (nothingTyped) {
      textEl.textContent = 'Digite o nome da rede e a senha. O cartão aparece aqui.';
    } else {
      const items = Object.entries(errors).map(([field, msg]) => `<li>${escapeHtml(errorSummary(field, msg))}</li>`).join('');
      textEl.innerHTML = `<p class="validation-title">Falta pouco para a prévia:</p><ul>${items}</ul>`;
    }
    return;
  }

  const networks = getRenderableNetworks(state);
  renderPreviewTabs(getPreviewTabs(networks));
  const shown = getPreviewNetworks(networks);

  try {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const combo = renderCombo(dpr, shown);
    const canvas = $('previewCanvas');
    canvas.width = combo.width;
    canvas.height = combo.height;
    canvas.style.width = `${Math.round(combo.width / dpr)}px`;
    canvas.getContext('2d').drawImage(combo, 0, 0);
    msgEl.hidden = true;
    zoomBtn.hidden = false;
    zoomBtn.setAttribute('aria-label', `Ampliar prévia de ${shown.map(n => n.ssid).join(', ')}`);
  } catch (e) {
    console.error('Preview render failed:', e);
  }
}

function openZoom() {
  if (!isOutputReady()) return;
  const shown = getPreviewNetworks(getRenderableNetworks(state));
  const combo = renderCombo(2, shown);
  const canvas = $('zoomCanvas');
  canvas.width = combo.width;
  canvas.height = combo.height;
  canvas.getContext('2d').drawImage(combo, 0, 0);
  $('zoomDialog').showModal();
}

/* ══════════════════════════════════════════════════════════════════════════
   SALVAR NO HISTÓRICO
   ══════════════════════════════════════════════════════════════════════════ */
function normalizeKey(value) {
  return String(value || '').trim().toLowerCase();
}

function findDuplicate(payload) {
  const ssid = normalizeKey(payload.ssid);
  const contract = normalizeKey(payload.contract);
  for (const record of records.values()) {
    if (normalizeKey(record.ssid) === ssid && normalizeKey(record.contract) === contract) return record;
  }
  return null;
}

function serverMessage(data, status) {
  if (data && Array.isArray(data.errors) && data.errors.length) return data.errors.join(' ');
  if (data && data.error) return data.error;
  return `O servidor respondeu com erro ${status}.`;
}

function failureText(error) {
  return error instanceof TypeError ? 'Sem conexão com o servidor. Confira a internet.' : error.message;
}

function setSaveLoading(on) {
  const btn = $('saveBtn');
  saving = on;
  btn.classList.toggle('btn-loading', on);
  if (on) {
    btn.innerHTML = `${ICONS.spinner} Salvando…`;
    btn.dataset.state = 'saving';
    btn.dataset.view = 'saving';
    btn.setAttribute('aria-disabled', 'true');
  }
  $('saveAsNewBtn').disabled = on;
  if (!on) updateSaveUi();
}

/**
 * Salva o formulário.
 *   asNew        → sempre cria um registro novo
 *   targetId     → força atualizar esse registro (usado no "Tentar de novo")
 *   skipDuplicate→ não pergunta sobre registro igual
 */
async function save({ asNew = false, targetId, skipDuplicate = false } = {}) {
  if (saving) return;

  const errors = validate(state);
  if (Object.keys(errors).length) {
    markAllTouched();
    refreshFieldErrors();
    focusFirstInvalid();
    return;
  }

  const payload = buildSavePayload(state);
  const sentFingerprint = JSON.stringify(payload);
  let id = targetId;

  if (id === undefined) {
    id = null;
    if (!asNew && session.linkedId) {
      if (sentFingerprint === session.baseline) {
        showToast('Já está salvo no histórico.');
        return;
      }
      id = session.linkedId;
    }
  }

  if (!asNew && !id && !skipDuplicate) {
    const dup = findDuplicate(payload);
    if (dup) {
      const contractText = dup.contract ? ` com o contrato ${dup.contract}` : ' sem contrato';
      const choice = await askChoice({
        title: 'Já existe essa rede no histórico',
        text: `“${dup.ssid}”${contractText} foi salva ${relativeTime(dup.createdAt)}. Quer atualizar esse registro ou salvar outro?`,
        actions: [
          { label: 'Cancelar', value: null },
          { label: 'Salvar outro', value: 'new' },
          { label: 'Atualizar existente', value: 'update', variant: 'primary', autofocus: true },
        ],
      });
      if (!choice) return;
      if (choice === 'update') id = String(dup.id);
    }
  }

  setSaveLoading(true);
  const generation = formGeneration;
  try {
    const res = await fetch(id ? `/api/networks/${encodeURIComponent(id)}` : '/api/networks', {
      method: id ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: sentFingerprint,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) throw new Error(serverMessage(data, res.status));

    upsertRecord(data);
    /* Só vincula se o formulário ainda é o mesmo que foi enviado */
    const sameForm = generation === formGeneration;
    if (sameForm) linkForm(data, 'saved', sentFingerprint);
    showToast(id ? `Alterações em “${data.ssid}” salvas.` : `“${data.ssid}” salva no histórico.`, { type: 'success' });
    if (sameForm && isMobile()) setMobileTab('preview');
  } catch (error) {
    showToast(`Não foi possível salvar. ${failureText(error)}`, {
      type: 'error',
      persistent: true,
      action: { label: 'Tentar de novo', onClick: () => save({ asNew, targetId: id, skipDuplicate: true }) },
    });
  } finally {
    setSaveLoading(false);
  }
}

/* ══════════════════════════════════════════════════════════════════════════
   LIMPAR, CARREGAR E SAIR DA EDIÇÃO
   ══════════════════════════════════════════════════════════════════════════ */
function clearForm() {
  const wasLinked = !!session.linkedId;
  const snapshot = takeSnapshot();
  applyStateToForm(DEFAULT_STATE);
  touched.clear();
  unlinkForm();
  refreshAll();
  $('ssid').focus();
  showToast(wasLinked ? 'Formulário pronto para uma nova rede.' : 'Formulário limpo.', {
    duration: UNDO_MS,
    action: { label: 'Desfazer', onClick: () => restoreSnapshot(snapshot) },
  });
}

async function confirmReplaceForm() {
  if (!hasUnsavedWork()) return true;
  const choice = await askChoice({
    title: 'Substituir o formulário?',
    text: 'O que está no formulário ainda não foi salvo e será perdido.',
    actions: [
      { label: 'Substituir', value: 'replace', variant: 'danger' },
      { label: 'Continuar editando', value: null, variant: 'primary', autofocus: true },
    ],
  });
  return choice === 'replace';
}

/**
 * Coloca um registro do histórico no formulário.
 *   'saved'    → abrir (vinculado; prévia pronta para imprimir)
 *   'edit'     → editar (vinculado; "Sair sem salvar" volta ao anterior)
 *   'template' → usar como base para uma rede nova (sem vínculo)
 */
async function loadRecord(record, mode) {
  const id = String(record.id);
  const alreadyHere = session.linkedId === id && !isLinkedDirty();
  if (!alreadyHere && !(await confirmReplaceForm())) return;

  const before = takeSnapshot();
  applyStateToForm(recordToState(record));
  touched.clear();

  if (mode === 'template') {
    unlinkForm();
  } else {
    linkForm(record, mode);
    if (mode === 'edit') session.beforeEdit = alreadyHere ? session.beforeEdit || before : before;
  }
  refreshAll();
  updatePreview();

  if (isDrawerMode()) closeHistoryDrawer({ returnFocus: false });
  if (mode === 'saved') {
    if (isMobile()) setMobileTab('preview');
    const printBtn = $('printBtn');
    if (!printBtn.disabled) printBtn.focus({ preventScroll: true });
    $('previewPanel').scrollIntoView({ block: 'start', behavior: 'smooth' });
  } else {
    if (isMobile()) setMobileTab('form');
    $('ssid').focus({ preventScroll: true });
    $('formPanel').scrollIntoView({ block: 'start', behavior: 'smooth' });
    if (mode === 'template') showToast(`Base: “${record.ssid}”. Ao salvar, vira uma rede nova.`);
  }
}

function exitEdit() {
  if (session.mode === 'edit' && session.beforeEdit) {
    restoreSnapshot(session.beforeEdit);
    showToast('Edição cancelada. Nada foi alterado no histórico.');
  } else if (session.record) {
    const record = session.record;
    applyStateToForm(recordToState(record));
    touched.clear();
    linkForm(record, 'saved');
    refreshAll();
    showToast('Alterações desfeitas.');
  }
}

/* ══════════════════════════════════════════════════════════════════════════
   OPÇÕES DE IMPRESSÃO
   ══════════════════════════════════════════════════════════════════════════ */
const printOptions = {
  size: 'default',
  orientation: 'landscape',
  copies: 1,
  customW: 9.2,
  customH: 12.0,
};

function loadPrintOptions() {
  try {
    const saved = JSON.parse(localStorage.getItem(PRINT_OPTIONS_KEY) || 'null');
    if (!saved || typeof saved !== 'object') return;
    if (['default', 'full', 'custom'].includes(saved.size)) printOptions.size = saved.size;
    if (['portrait', 'landscape'].includes(saved.orientation)) printOptions.orientation = saved.orientation;
    if (Number.isInteger(saved.copies) && saved.copies >= 1 && saved.copies <= 10) printOptions.copies = saved.copies;
    if (Number.isFinite(saved.customW) && saved.customW >= 1 && saved.customW <= 20) printOptions.customW = saved.customW;
    if (Number.isFinite(saved.customH) && saved.customH >= 1 && saved.customH <= 28) printOptions.customH = saved.customH;
  } catch { /* opções padrão */ }
}

function savePrintOptions() {
  try { localStorage.setItem(PRINT_OPTIONS_KEY, JSON.stringify(printOptions)); } catch { /* sem armazenamento */ }
}

function applyPrintOptionsToForm() {
  document.querySelectorAll('input[name="printSize"]').forEach(r => { r.checked = r.value === printOptions.size; });
  document.querySelectorAll('input[name="printOrientation"]').forEach(r => { r.checked = r.value === printOptions.orientation; });
  $('printCustomW').value = printOptions.customW.toFixed(1);
  $('printCustomH').value = printOptions.customH.toFixed(1);
  $('printCopies').value = String(printOptions.copies);
  $('copiesDisplay').textContent = String(printOptions.copies);
  $('copiesDown').disabled = printOptions.copies <= 1;
  $('copiesUp').disabled = printOptions.copies >= 10;
  $('printCustomInputs').hidden = printOptions.size !== 'custom';
  updatePrintSummary();
}

function updatePrintSummary() {
  const size = printOptions.size === 'full'
    ? 'Folha inteira'
    : printOptions.size === 'custom'
      ? `${printOptions.customW.toFixed(1).replace('.', ',')} × ${printOptions.customH.toFixed(1).replace('.', ',')} cm`
      : 'Padrão';
  const orientation = printOptions.orientation === 'landscape' ? 'Deitada' : 'Em pé';
  const copies = `${printOptions.copies} ${plural(printOptions.copies, 'cópia', 'cópias')}`;
  $('printSummaryText').textContent = `${size} · ${orientation} · ${copies}`;
}

function onPrintOptionsChange() {
  savePrintOptions();
  applyPrintOptionsToForm();
  updateLinkStaleness();
}

function getComboAspectRatio() {
  const metrics = getGridMetrics('combo', 1);
  return metrics.tileW / metrics.tileH;
}

function getPrintSize() {
  if (printOptions.size === 'full') return { pw: '18cm', ph: '26cm' };
  if (printOptions.size === 'custom') {
    return { pw: `${printOptions.customW.toFixed(1)}cm`, ph: `${printOptions.customH.toFixed(1)}cm` };
  }
  const h = 12;
  return { pw: `${(h * getComboAspectRatio()).toFixed(1)}cm`, ph: `${h}cm` };
}

function getPrintPayload(scale = EXPORT_SCALE) {
  return {
    ...getPrintSize(),
    rotated: printOptions.orientation === 'landscape',
    copies: printOptions.copies,
    dataUrls: renderComboTiles(scale).map(canvas => canvas.toDataURL('image/png')),
  };
}

function printSignature() {
  return JSON.stringify(printOptions);
}

/* ══════════════════════════════════════════════════════════════════════════
   SAÍDAS: IMPRIMIR, PDF, IMAGEM E LINK
   ══════════════════════════════════════════════════════════════════════════ */
function currentSlug() {
  return fileSlug(state.ssid.trim());
}

function downloadCanvas(canvas, filename) {
  return new Promise(resolve => {
    canvas.toBlob(blob => {
      const a = document.createElement('a');
      const url = URL.createObjectURL(blob);
      a.download = filename;
      a.href = url;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      resolve();
    }, 'image/png');
  });
}

const DOWNLOADS = {
  combo: { render: renderCombo, file: slug => `WiFi-${slug}.png`, done: 'Imagem completa baixada.' },
  card:  { render: renderCardOnly, file: slug => `Cartao-${slug}.png`, done: 'Cartão baixado.' },
  qr:    { render: renderQROnly, file: slug => `QR-${slug}.png`, done: 'QR baixado.' },
};

async function downloadImage(kind) {
  if (!isOutputReady()) return;
  const config = DOWNLOADS[kind];
  const btn = $('imageMenuBtn');
  await withButtonLoading(btn, 'Gerando…', async () => {
    await assetsReady;
    await downloadCanvas(config.render(EXPORT_SCALE), config.file(currentSlug()));
  });
  btn.focus();
  showToast(config.done, { type: 'success' });
}

/* Módulo da página de impressão: carregado na abertura do app, para que o
   clique em Imprimir não espere a rede. */
let printPageLoader = null;
let renderPrintPage = null;

function loadPrintPage() {
  if (!printPageLoader) {
    printPageLoader = import('/lib/print-page.mjs')
      .then(module => (renderPrintPage = module.renderPrintPage))
      .catch(error => { printPageLoader = null; throw error; });
  }
  return printPageLoader;
}

function writePrintWindow(win, html) {
  if (win.closed) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}

function showPrintError(win) {
  if (!win.closed) win.close();
  showToast('Não foi possível preparar a impressão. Tente de novo.', { type: 'error' });
}

/*
 * Ao abrir a nova aba, esta fica em segundo plano: o navegador pausa
 * requestAnimationFrame e atrasa timers. Por isso nada aqui espera uma
 * pintura da tela; com tudo carregado, a página sai no próprio clique.
 */
async function printCards() {
  if (!isOutputReady()) return;
  const win = window.open('', '_blank');
  if (!win) {
    showToast('O navegador bloqueou a nova aba. Permita pop-ups para imprimir.', { type: 'error', persistent: true });
    return;
  }

  if (assetsLoaded && renderPrintPage) {
    try {
      writePrintWindow(win, renderPrintPage(getPrintPayload()));
    } catch {
      showPrintError(win);
    }
    return;
  }

  /* Primeiros segundos do app: imagens, fonte ou módulo ainda carregando. */
  win.document.write('<!DOCTYPE html><title>Preparando impressão…</title><p style="font-family:system-ui,sans-serif;padding:24px">Preparando impressão…</p>');
  try {
    await withButtonLoading($('printBtn'), 'Preparando…', async () => {
      const [render] = await Promise.all([loadPrintPage(), assetsReady]);
      writePrintWindow(win, render(getPrintPayload()));
    }, { waitForPaint: false });
  } catch {
    showPrintError(win);
  }
}

async function savePdf() {
  if (!isOutputReady()) return;
  const btn = $('savePdfBtn');
  await withButtonLoading(btn, 'Gerando…', async () => {
    await assetsReady;
    const { pw, ph } = getPrintSize();
    const isLandscape = printOptions.orientation === 'landscape';
    const copies = printOptions.copies;

    const dataUrls = renderComboTiles(EXPORT_SCALE).map(src => {
      if (!isLandscape) return src.toDataURL('image/png');
      const rotated = document.createElement('canvas');
      rotated.width = src.height;
      rotated.height = src.width;
      const rc = rotated.getContext('2d');
      rc.translate(src.height, 0);
      rc.rotate(Math.PI / 2);
      rc.drawImage(src, 0, 0);
      return rotated.toDataURL('image/png');
    });
    /* Cada imagem é processada uma vez; as cópias reaproveitam pelo alias. */
    const pdfImages = Array.from({ length: copies }, () => dataUrls.map((url, index) => ({ url, alias: `tile${index}` }))).flat();

    // Dimensões em mm (invertidas se deitada, pois a imagem já está girada)
    const imgW = (isLandscape ? parseFloat(ph) : parseFloat(pw)) * 10;
    const imgH = (isLandscape ? parseFloat(pw) : parseFloat(ph)) * 10;

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const pageW = 210, pageH = 297;
    const margin = 5, gap = 4;
    const cols = Math.max(1, Math.floor((pageW - 2 * margin + gap) / (imgW + gap)));

    let y = margin;
    for (let i = 0; i < pdfImages.length; ) {
      if (i > 0 && y + imgH > pageH - margin) {
        doc.addPage();
        y = margin;
      }
      const rowCount = Math.min(cols, pdfImages.length - i);
      const rowW = rowCount * imgW + (rowCount - 1) * gap;
      let x = (pageW - rowW) / 2;
      for (let j = 0; j < rowCount; j++) {
        const { url, alias } = pdfImages[i + j];
        /* 'FAST' comprime a imagem dentro do PDF: sem isso, 4 redes geram ~170 MB */
        doc.addImage(url, 'PNG', x, y, imgW, imgH, alias, 'FAST');
        x += imgW + gap;
      }
      i += rowCount;
      y += imgH + gap;
    }

    doc.save(`WiFi-${currentSlug()}.pdf`);
  });
  showToast('PDF baixado.', { type: 'success' });
}

/**
 * Monta os dados do link temporário na qualidade máxima. Se passar do
 * limite do servidor (3 MiB ou 6000 px por lado), reduz só para o link.
 */
function buildLinkPayload() {
  for (const scale of [EXPORT_SCALE, 3, 2]) {
    const metrics = getGridMetrics('combo', scale);
    if (metrics.tileW > TEMP_LINK_MAX_SIDE || metrics.tileH > TEMP_LINK_MAX_SIDE) continue;
    const payload = getPrintPayload(scale);
    const bytes = JSON.stringify(payload).length;
    if (bytes <= TEMP_LINK_MAX_BYTES - 4096) return { payload, scale, bytes };
  }
  throw new Error('Os cartões ficaram grandes demais para um link. Use Imprimir ou PDF.');
}

async function createTemporaryLink(payload) {
  const response = await fetch('/api/temporary-links', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error((result && result.error) || 'Não foi possível criar o link.');
  return {
    url: new URL(result.path, window.location.origin).href,
    expiresAt: result.expiresAt,
  };
}

/** Começa a cópia ainda dentro do clique (exigência do Safari) e espera o endereço. */
async function copyWhenReady(urlPromise) {
  try {
    const clipboard = navigator.clipboard;
    if (clipboard && clipboard.write && typeof ClipboardItem === 'function') {
      const blob = urlPromise.then(url => new Blob([url], { type: 'text/plain' }));
      await Promise.all([blob, clipboard.write([new ClipboardItem({ 'text/plain': blob })])]);
    } else {
      await clipboard.writeText(await urlPromise);
    }
    return true;
  } catch {
    return false;
  }
}

function formatExpiry(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);
  if (date.toDateString() === today.toDateString()) return `expira hoje às ${time}`;
  if (date.toDateString() === tomorrow.toDateString()) return `expira amanhã às ${time}`;
  return `expira em ${date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às ${time}`;
}

let linkInfo = null; // { formFingerprint, printSig, ssid, reduced }

function updateLinkStaleness() {
  const box = $('temporaryLinkResult');
  if (!linkInfo || box.hidden) return;
  const stale = linkInfo.formFingerprint !== fingerprint() || linkInfo.printSig !== printSignature();
  box.classList.toggle('is-stale', stale);
  const note = $('temporaryLinkNote');
  if (stale) {
    note.textContent = 'Você mudou o formulário ou a impressão depois de criar este link. Ele ainda mostra a versão antiga: gere outro para incluir as mudanças.';
  } else {
    note.textContent = `Mostra “${linkInfo.ssid}” como está agora. Se mudar algo, gere outro link.`
      + (linkInfo.reduced ? ' A imagem do link saiu em qualidade um pouco menor para caber no limite do servidor.' : '');
  }
}

async function makeTemporaryLink() {
  if (!isOutputReady()) return;
  const btn = $('temporaryLinkBtn');
  let resolveUrl;
  let rejectUrl;
  const urlPromise = new Promise((resolve, reject) => { resolveUrl = resolve; rejectUrl = reject; });
  urlPromise.catch(() => {});
  const copied = copyWhenReady(urlPromise);
  const snapshotFingerprint = fingerprint();
  const snapshotPrint = printSignature();
  const ssid = state.ssid.trim();

  await withButtonLoading(btn, 'Criando…', async () => {
    try {
      await assetsReady;
      const { payload, scale } = buildLinkPayload();
      const { url, expiresAt } = await createTemporaryLink(payload);
      resolveUrl(url);
      const wasCopied = await copied;

      linkInfo = { formFingerprint: snapshotFingerprint, printSig: snapshotPrint, ssid, reduced: scale < EXPORT_SCALE };
      $('temporaryLinkUrl').value = url;
      $('openTemporaryLink').href = url;
      $('temporaryLinkStatus').textContent = wasCopied ? 'Link copiado' : 'Link criado';
      $('temporaryLinkExpiry').textContent = `· ${formatExpiry(expiresAt)}`;
      $('temporaryLinkResult').hidden = false;
      updateLinkStaleness();
      showToast(wasCopied ? 'Link copiado. É só colar na conversa.' : 'Link criado. Use “Copiar de novo” para copiar.', { type: 'success' });
    } catch (error) {
      rejectUrl(error);
      showToast(`Não foi possível criar o link. ${failureText(error)}`, { type: 'error', persistent: true });
    }
  });
}

async function copyLinkAgain() {
  const input = $('temporaryLinkUrl');
  try {
    await navigator.clipboard.writeText(input.value);
    showToast('Link copiado.', { type: 'success' });
  } catch {
    input.focus();
    input.select();
    showToast('Não deu para copiar sozinho. O link está selecionado: use Ctrl+C.');
  }
}

/* ══════════════════════════════════════════════════════════════════════════
   HISTÓRICO
   ══════════════════════════════════════════════════════════════════════════ */
const records = new Map();         // id (string) → registro
const pendingDeletes = new Map();  // id → { record, timer, sending, link }
let latestTimestamp = null;
let pollInterval = null;
let historyLoad = 'loading';       // 'loading' | 'ok' | 'error'
const POLL_MS = 5000;

function relativeTime(iso) {
  const date = new Date(iso);
  const diff = Date.now() - date.getTime();
  if (Number.isNaN(diff)) return '';
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'ontem';
  if (days < 7) return `há ${days} dias`;
  return `em ${date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })}`;
}

function fullDate(iso) {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

function refreshRelativeTimes() {
  document.querySelectorAll('#historyList time[data-time]').forEach(el => {
    el.textContent = relativeTime(el.dataset.time).replace(/^em /, '');
  });
}

function getHistorySearchText(record) {
  const extras = normalizeExtraNetworks(record.extraNetworks).map(n => n.ssid);
  return [record.ssid, record.ssid5g, record.contract, ...extras].filter(Boolean).join(' ').toLowerCase();
}

function historyItemEl(id) {
  return document.querySelector(`#historyList .history-item[data-id="${CSS.escape(id)}"]`);
}

function createHistoryItem(record) {
  const id = String(record.id);
  const count = 1 + normalizeExtraNetworks(record.extraNetworks).length;
  const metaParts = [];
  if (record.contract) metaParts.push(`Contrato ${record.contract}`);
  metaParts.push(SECURITY_LABELS[record.security] || record.security);
  if (count > 1) metaParts.push(`${count} redes`);
  if (record.hidden) metaParts.push('Oculta');

  const item = document.createElement('div');
  item.className = 'history-item';
  item.dataset.id = id;
  item.dataset.search = getHistorySearchText(record);
  item.dataset.createdAt = record.createdAt;
  item.innerHTML = `
    <button type="button" class="history-open" title="Abrir na prévia">
      <span class="history-ssid"></span>
      <span class="history-meta"><span class="history-meta-text"></span> · <time></time></span>
    </button>
    <span class="history-tag" hidden></span>
    <div class="history-actions">
      <button type="button" class="history-edit">Editar</button>
      <div class="menu-wrap">
        <button type="button" class="history-more" aria-haspopup="menu" aria-expanded="false" aria-controls="historyMenu-${escapeHtml(id)}">${ICONS.more}</button>
        <div class="menu menu-right" id="historyMenu-${escapeHtml(id)}" role="menu" hidden>
          <button type="button" role="menuitem" data-action="template">Usar como base para nova rede</button>
          <button type="button" role="menuitem" data-action="delete" class="menu-danger">Excluir</button>
        </div>
      </div>
    </div>
  `;

  item.querySelector('.history-ssid').textContent = record.ssid;
  item.querySelector('.history-meta-text').textContent = metaParts.join(' · ');
  const time = item.querySelector('time');
  time.dateTime = record.createdAt;
  time.dataset.time = record.createdAt;
  time.title = fullDate(record.createdAt);
  time.textContent = relativeTime(record.createdAt).replace(/^em /, '');
  item.querySelector('.history-edit').setAttribute('aria-label', `Editar ${record.ssid}`);
  const more = item.querySelector('.history-more');
  more.setAttribute('aria-label', `Mais ações para ${record.ssid}`);

  item.querySelector('.history-open').addEventListener('click', () => loadRecord(records.get(id) || record, 'saved'));
  item.querySelector('.history-edit').addEventListener('click', () => loadRecord(records.get(id) || record, 'edit'));
  bindMenu(more, item.querySelector('.menu'), menuItem => {
    closeMenu();
    const current = records.get(id) || record;
    if (menuItem.dataset.action === 'template') loadRecord(current, 'template');
    else if (menuItem.dataset.action === 'delete') deleteRecord(id);
  });

  return item;
}

/** Insere o item mantendo a ordem do mais novo para o mais antigo. */
function insertHistoryItem(item) {
  const list = $('historyList');
  const createdAt = new Date(item.dataset.createdAt).getTime();
  const after = [...list.querySelectorAll('.history-item')]
    .find(el => new Date(el.dataset.createdAt).getTime() < createdAt);
  if (after) list.insertBefore(item, after);
  else list.appendChild(item);
}

function upsertRecord(record) {
  const id = String(record.id);
  records.set(id, record);
  const fresh = createHistoryItem(record);
  const existing = historyItemEl(id);
  if (existing) existing.replaceWith(fresh);
  else {
    fresh.classList.add('is-new');
    insertHistoryItem(fresh);
  }
  if (session.linkedId === id) session.record = record;
  afterHistoryChange();
}

function addRecordsFromServer(list) {
  list.forEach(record => {
    const id = String(record.id);
    if (records.has(id) || pendingDeletes.has(id)) return;
    records.set(id, record);
    const item = createHistoryItem(record);
    if (historyLoad === 'ok') item.classList.add('is-new');
    insertHistoryItem(item);
  });
  afterHistoryChange();
}

function updateHistoryMarks() {
  document.querySelectorAll('#historyList .history-item').forEach(item => {
    const linked = item.dataset.id === session.linkedId;
    item.classList.toggle('is-linked', linked);
    const tag = item.querySelector('.history-tag');
    tag.hidden = !linked;
    tag.textContent = linked ? (session.mode === 'edit' ? 'Editando' : 'No formulário') : '';
    const open = item.querySelector('.history-open');
    if (linked) open.setAttribute('aria-current', 'true');
    else open.removeAttribute('aria-current');
  });
}

function setHistoryPlaceholder(kind) {
  const list = $('historyList');
  const old = $('historyPlaceholder');
  if (old) old.remove();
  if (!kind) return;

  const box = document.createElement('div');
  box.id = 'historyPlaceholder';
  box.className = `history-empty${kind === 'error' ? ' is-error' : ''}`;
  if (kind === 'error') {
    box.innerHTML = `${ICONS.offline}<p>Não foi possível carregar o histórico.</p><button type="button" class="btn-small" id="historyRetry">Tentar de novo</button>`;
    box.querySelector('#historyRetry').addEventListener('click', async e => {
      await withButtonLoading(e.currentTarget, 'Carregando…', fetchHistory);
    });
  } else if (kind === 'search') {
    const q = $('historySearch').value.trim();
    box.innerHTML = `${ICONS.search}<p></p><button type="button" class="btn-small" id="historySearchReset">Limpar busca</button>`;
    box.querySelector('p').textContent = `Nenhuma rede com “${q}” no nome ou contrato.`;
    box.querySelector('#historySearchReset').addEventListener('click', () => clearSearch());
  } else {
    box.innerHTML = `${ICONS.history}<p>Nenhuma rede salva ainda.</p><p class="history-empty-sub">As redes que você salvar aparecem aqui.</p>`;
  }
  list.appendChild(box);
}

function applyHistoryFilter() {
  const input = $('historySearch');
  const q = input.value.trim().toLowerCase();
  const items = [...document.querySelectorAll('#historyList .history-item')];
  let visible = 0;
  items.forEach(item => {
    const show = !q || item.dataset.search.includes(q);
    item.hidden = !show;
    if (show) visible++;
  });

  $('historySearchClear').hidden = !input.value;
  const results = $('historyResults');
  results.textContent = q && items.length ? `${visible} de ${items.length} ${plural(items.length, 'rede', 'redes')}` : '';
  results.hidden = !results.textContent;

  if (historyLoad === 'loading') return;
  if (historyLoad === 'error' && !items.length) setHistoryPlaceholder('error');
  else if (!items.length) setHistoryPlaceholder('empty');
  else if (q && !visible) setHistoryPlaceholder('search');
  else setHistoryPlaceholder(null);
}

function clearSearch() {
  const input = $('historySearch');
  input.value = '';
  applyHistoryFilter();
  input.focus();
}

function afterHistoryChange() {
  $('historyCount').textContent = String(records.size);
  applyHistoryFilter();
  updateHistoryMarks();
}

/* ── Exclusão com desfazer ─────────────────────────────────────────────── */
function deleteRecord(id) {
  const record = records.get(id);
  const item = historyItemEl(id);
  if (!record || !item) return;

  const visibleSiblings = el => {
    let next = el;
    while ((next = next.nextElementSibling)) if (next.matches('.history-item:not([hidden])')) return next;
    let prev = el;
    while ((prev = prev.previousElementSibling)) if (prev.matches('.history-item:not([hidden])')) return prev;
    return null;
  };
  const neighbor = visibleSiblings(item);

  item.remove();
  records.delete(id);

  let link = null;
  if (session.linkedId === id) {
    link = { mode: session.mode === 'edit' ? 'saved' : session.mode, baseline: session.baseline };
    unlinkForm();
  }

  const pending = { record, link, sending: false, timer: setTimeout(() => commitDelete(id), UNDO_MS) };
  pendingDeletes.set(id, pending);
  afterHistoryChange();
  (neighbor ? neighbor.querySelector('.history-open') : $('historySearch')).focus();

  showToast(`“${record.ssid}” excluída.`, {
    duration: UNDO_MS,
    action: { label: 'Desfazer', onClick: () => undoDelete(id) },
  });
}

function restoreDeleted(pending) {
  upsertRecord(pending.record);
  if (pending.link && !session.linkedId && fingerprint() === pending.link.baseline) {
    linkForm(pending.record, pending.link.mode, pending.link.baseline);
  }
}

function undoDelete(id) {
  const pending = pendingDeletes.get(id);
  if (!pending || pending.sending) return;
  clearTimeout(pending.timer);
  pendingDeletes.delete(id);
  restoreDeleted(pending);
  showToast(`“${pending.record.ssid}” voltou para o histórico.`);
}

async function commitDelete(id) {
  const pending = pendingDeletes.get(id);
  if (!pending) return;
  pending.sending = true;
  pending.timer = null;
  try {
    const res = await fetch(`/api/networks/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!res.ok && res.status !== 404) {
      const data = await res.json().catch(() => null);
      throw new Error(serverMessage(data, res.status));
    }
    pendingDeletes.delete(id);
  } catch (error) {
    pendingDeletes.delete(id);
    restoreDeleted(pending);
    showToast(`Não foi possível excluir “${pending.record.ssid}”. ${failureText(error)}`, { type: 'error', persistent: true });
  }
}

/* Ao fechar a página, envia as exclusões que ainda esperavam o "Desfazer". */
window.addEventListener('pagehide', () => {
  pendingDeletes.forEach((pending, id) => {
    if (pending.sending) return;
    clearTimeout(pending.timer);
    pending.sending = true;
    fetch(`/api/networks/${encodeURIComponent(id)}`, { method: 'DELETE', keepalive: true }).catch(() => {});
  });
});

/* ── Busca e atualização periódica ─────────────────────────────────────── */
function setSyncStatus(status, text) {
  const dot = document.querySelector('.sync-dot');
  if (dot) dot.className = `sync-dot ${status}`;
  $('syncText').textContent = text;
}

async function fetchHistory() {
  try {
    const url = latestTimestamp
      ? `/api/networks?since=${encodeURIComponent(latestTimestamp)}`
      : '/api/networks?limit=50';
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { networks } = await res.json();
    if (!Array.isArray(networks)) throw new Error('Resposta inesperada.');

    const skeleton = $('historySkeleton');
    if (skeleton) skeleton.remove();

    addRecordsFromServer(networks);
    historyLoad = 'ok';
    networks.forEach(n => {
      if (!latestTimestamp || n.createdAt > latestTimestamp) latestTimestamp = n.createdAt;
    });
    applyHistoryFilter();
    setSyncStatus('ok', 'Sincronizado');
  } catch (e) {
    console.error('Erro ao buscar histórico:', e);
    const skeleton = $('historySkeleton');
    if (skeleton) skeleton.remove();
    if (historyLoad !== 'ok') historyLoad = 'error';
    applyHistoryFilter();
    setSyncStatus('error', 'Sem conexão');
  }
}

function startPolling() {
  clearInterval(pollInterval);
  fetchHistory();
  pollInterval = setInterval(fetchHistory, POLL_MS);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    clearInterval(pollInterval);
    pollInterval = null;
  } else {
    startPolling();
  }
});

/* ══════════════════════════════════════════════════════════════════════════
   LAYOUT: GAVETA DO HISTÓRICO E ABAS DO CELULAR
   ══════════════════════════════════════════════════════════════════════════ */
let drawerOpen = false;

function openHistoryDrawer() {
  if (!isDrawerMode()) return;
  drawerOpen = true;
  document.body.classList.add('drawer-open');
  $('historyPanel').inert = false;
  $('drawerBackdrop').hidden = false;
  $('historyToggle').setAttribute('aria-expanded', 'true');
  requestAnimationFrame(() => $('historySearch').focus({ preventScroll: true }));
}

function closeHistoryDrawer({ returnFocus = true } = {}) {
  if (!drawerOpen) return;
  drawerOpen = false;
  document.body.classList.remove('drawer-open');
  $('drawerBackdrop').hidden = true;
  $('historyToggle').setAttribute('aria-expanded', 'false');
  if (isDrawerMode()) $('historyPanel').inert = true;
  if (returnFocus) $('historyToggle').focus();
}

function setMobileTab(tab) {
  document.body.dataset.tab = tab;
  document.querySelectorAll('.mobile-tabs button').forEach(b => {
    const active = b.dataset.tab === tab;
    b.classList.toggle('is-active', active);
    if (active) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  if (isMobile()) window.scrollTo({ top: 0 });
  if (tab === 'preview') schedulePreview(true);
}

function syncLayoutMode() {
  const panel = $('historyPanel');
  if (isDrawerMode()) {
    panel.inert = !drawerOpen;
  } else {
    drawerOpen = false;
    document.body.classList.remove('drawer-open');
    $('drawerBackdrop').hidden = true;
    $('historyToggle').setAttribute('aria-expanded', 'false');
    panel.inert = false;
  }
  schedulePreview(true);
}

window.wifiApp = { setMobileTab, openHistoryDrawer, closeHistoryDrawer, isDrawerMode, isMobile };

/* ══════════════════════════════════════════════════════════════════════════
   LIGAÇÃO DOS EVENTOS
   ══════════════════════════════════════════════════════════════════════════ */
function setupForm() {
  const form = $('wifiForm');

  TEXT_FIELDS.forEach(id => {
    $(id).addEventListener('input', e => {
      state[id] = e.target.value;
      if (id === 'ssid' || id === 'ssid5g') updateCounter(id);
      onStateChange();
    });
  });

  /* Erro só depois que o usuário sai de um campo preenchido */
  form.addEventListener('focusout', e => {
    const input = e.target;
    if (!(input instanceof HTMLInputElement) || !input.id) return;
    if (!validatedFieldIds().includes(input.id)) return;
    if (input.value.trim() !== '') {
      touched.add(input.id);
      refreshFieldErrors();
    }
  });

  form.addEventListener('submit', e => {
    e.preventDefault();
    if ($('saveBtn').dataset.state === 'clean') {
      showToast(session.mode === 'edit' ? 'Nada foi alterado ainda.' : 'Já está salvo no histórico.');
      return;
    }
    save();
  });

  $('saveAsNewBtn').addEventListener('click', () => save({ asNew: true }));
  $('clearBtn').addEventListener('click', clearForm);
  $('exitEditBtn').addEventListener('click', exitEdit);

  $('securityType').addEventListener('change', e => {
    state.securityType = e.target.value;
    updateVisibility();
    renderExtraNetworksForm();
    onStateChange();
  });

  $('eapMethod').addEventListener('change', e => {
    state.eapMethod = e.target.value;
    onStateChange();
  });

  $('hidden').addEventListener('change', e => {
    state.hidden = e.target.checked;
    updateVisibility();
    onStateChange();
  });

  document.querySelectorAll('input[name="bandMode"]').forEach(radio => {
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      state.dualBand = radio.value === 'same';
      updateVisibility();
      onStateChange();
      if (!state.dualBand) $('ssid5g').focus();
    });
  });

  $('togglePassword').addEventListener('click', () => {
    const pw = $('password');
    pw.type = pw.type === 'password' ? 'text' : 'password';
    const isOpen = pw.type === 'text';
    const label = isOpen ? 'Ocultar senha' : 'Mostrar senha';
    const btn = $('togglePassword');
    btn.classList.toggle('is-open', isOpen);
    btn.setAttribute('aria-pressed', String(isOpen));
    btn.setAttribute('aria-label', label);
    btn.title = label;
  });

  /* Redes adicionais (delegação: a lista é recriada) */
  $('addExtraNetworkBtn').addEventListener('click', addExtraNetwork);
  const extraList = $('extraNetworksList');
  extraList.addEventListener('input', e => {
    const input = e.target.closest('[data-extra-field]');
    if (!input) return;
    const index = Number(input.dataset.extraIndex);
    if (!state.extraNetworks[index]) return;
    state.extraNetworks[index][input.dataset.extraField] = input.value;
    if (input.dataset.extraField === 'ssid') updateCounter(input.id);
    onStateChange();
  });
  extraList.addEventListener('click', e => {
    const btn = e.target.closest('[data-remove-extra]');
    if (btn) removeExtraNetwork(Number(btn.dataset.removeExtra));
  });

  /* Botões (i) de ajuda */
  document.querySelectorAll('.info-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const panel = $(btn.getAttribute('aria-controls'));
      const open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', String(open));
      panel.hidden = !open;
    });
  });
}

function setupOutputs() {
  /* Abas da prévia */
  const tabs = $('previewTabs');
  tabs.addEventListener('click', e => {
    const tab = e.target.closest('[role="tab"]');
    if (tab) selectPreviewTab(tab.dataset.key);
  });
  tabs.addEventListener('keydown', e => {
    const all = [...tabs.querySelectorAll('[role="tab"]')];
    const index = all.indexOf(document.activeElement);
    if (index < 0) return;
    let next = null;
    if (e.key === 'ArrowRight') next = all[(index + 1) % all.length];
    else if (e.key === 'ArrowLeft') next = all[(index - 1 + all.length) % all.length];
    else if (e.key === 'Home') next = all[0];
    else if (e.key === 'End') next = all[all.length - 1];
    if (next) {
      e.preventDefault();
      selectPreviewTab(next.dataset.key, { focus: true });
    }
  });

  /* Zoom */
  $('previewZoomBtn').addEventListener('click', openZoom);
  const zoom = $('zoomDialog');
  $('zoomClose').addEventListener('click', () => zoom.close());
  zoom.addEventListener('click', e => { if (e.target === zoom) zoom.close(); });

  /* Saídas */
  $('printBtn').addEventListener('click', printCards);
  $('savePdfBtn').addEventListener('click', savePdf);
  $('temporaryLinkBtn').addEventListener('click', makeTemporaryLink);
  $('copyTemporaryLink').addEventListener('click', copyLinkAgain);
  bindMenu($('imageMenuBtn'), $('imageMenu'), item => {
    closeMenu();
    downloadImage(item.dataset.download);
  });

  /* Opções de impressão */
  const optionsToggle = $('printOptionsToggle');
  optionsToggle.addEventListener('click', () => {
    const open = optionsToggle.getAttribute('aria-expanded') !== 'true';
    optionsToggle.setAttribute('aria-expanded', String(open));
    optionsToggle.textContent = open ? 'Pronto' : 'Alterar';
    $('printOptions').hidden = !open;
  });

  document.querySelectorAll('input[name="printSize"]').forEach(r => {
    r.addEventListener('change', () => {
      if (!r.checked) return;
      printOptions.size = r.value;
      onPrintOptionsChange();
    });
  });
  document.querySelectorAll('input[name="printOrientation"]').forEach(r => {
    r.addEventListener('change', () => {
      if (!r.checked) return;
      printOptions.orientation = r.value;
      onPrintOptionsChange();
    });
  });

  const customW = $('printCustomW');
  const customH = $('printCustomH');
  customW.addEventListener('input', () => {
    const w = parseFloat(customW.value);
    if (!(w > 0)) return;
    const h = w / getComboAspectRatio();
    customH.value = h.toFixed(1);
    printOptions.customW = Math.min(20, Math.max(1, w));
    printOptions.customH = Math.min(28, Math.max(1, h));
    savePrintOptions();
    updatePrintSummary();
    updateLinkStaleness();
  });
  customH.addEventListener('input', () => {
    const h = parseFloat(customH.value);
    if (!(h > 0)) return;
    const w = h * getComboAspectRatio();
    customW.value = w.toFixed(1);
    printOptions.customH = Math.min(28, Math.max(1, h));
    printOptions.customW = Math.min(20, Math.max(1, w));
    savePrintOptions();
    updatePrintSummary();
    updateLinkStaleness();
  });
  [customW, customH].forEach(input => input.addEventListener('change', onPrintOptionsChange));

  $('copiesDown').addEventListener('click', () => {
    if (printOptions.copies > 1) { printOptions.copies--; onPrintOptionsChange(); }
  });
  $('copiesUp').addEventListener('click', () => {
    if (printOptions.copies < 10) { printOptions.copies++; onPrintOptionsChange(); }
  });
}

function setupHistory() {
  const search = $('historySearch');
  search.addEventListener('input', applyHistoryFilter);
  $('historySearchClear').addEventListener('click', clearSearch);

  $('historyToggle').addEventListener('click', () => {
    if (drawerOpen) closeHistoryDrawer();
    else openHistoryDrawer();
  });
  $('historyClose').addEventListener('click', () => closeHistoryDrawer());
  $('drawerBackdrop').addEventListener('click', () => closeHistoryDrawer());

  document.querySelectorAll('.mobile-tabs button').forEach(btn => {
    btn.addEventListener('click', () => setMobileTab(btn.dataset.tab));
  });

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !drawerOpen) return;
    if (document.querySelector('dialog[open]') || activeMenu) return;
    if (document.getElementById('tutorialOverlay').classList.contains('is-active')) return;
    closeHistoryDrawer();
  });

  mqDrawer.addEventListener('change', syncLayoutMode);
  mqMobile.addEventListener('change', syncLayoutMode);
  window.addEventListener('resize', () => schedulePreview());

  setInterval(refreshRelativeTimes, 60000);
}

function setupToast() {
  $('toastAction').addEventListener('click', () => {
    const action = toastAction;
    hideToast();
    if (action) action.onClick();
  });
  $('toastClose').addEventListener('click', hideToast);
}

/* ══════════════════════════════════════════════════════════════════════════
   INICIALIZAÇÃO
   ══════════════════════════════════════════════════════════════════════════ */
function init() {
  setupToast();
  setupForm();
  setupOutputs();
  setupHistory();

  loadPrintOptions();
  applyPrintOptionsToForm();
  applyStateToForm(DEFAULT_STATE);
  syncLayoutMode();
  refreshAll();
  updatePreview();

  loadAssets();
  loadPrintPage().catch(() => { /* tenta de novo no clique */ });
  startPolling();
}

init();
