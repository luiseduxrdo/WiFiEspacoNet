import { neon } from '@neondatabase/serverless';

const MAX_NETWORKS_PER_RECORD = 4;

function normalizeExtraNetworks(extraNetworks, security) {
  if (!Array.isArray(extraNetworks)) return [];
  return extraNetworks
    .map(n => ({
      ssid: String((n && n.ssid) || '').trim(),
      password: security === 'nopass' ? '' : String((n && n.password) || ''),
    }))
    .slice(0, MAX_NETWORKS_PER_RECORD - 1);
}

function validatePayload(body) {
  const {
    ssid, password, security, dualBand = true, ssid5g,
    identity, eapPassword, extraNetworks,
  } = body;
  const errors = [];
  const extras = normalizeExtraNetworks(extraNetworks, security);
  const networkCount = 1 + extras.length;

  if (!ssid || !ssid.trim())
    errors.push('SSID é obrigatório.');
  if (!['WPA', 'WEP', 'nopass', 'WPA2-EAP'].includes(security))
    errors.push('Tipo de segurança inválido.');
  if (dualBand === false && (!ssid5g || !ssid5g.trim()))
    errors.push('SSID 5 GHz é obrigatório.');
  if (security !== 'nopass' && security !== 'WPA2-EAP' && !password)
    errors.push('Senha é obrigatória.');
  else if (security !== 'nopass' && security !== 'WPA2-EAP' && password.length < 8)
    errors.push('A senha precisa ter pelo menos 8 caracteres.');
  if (security === 'WPA2-EAP') {
    if (!identity || !identity.trim())
      errors.push('Identity é obrigatório para Enterprise.');
    if (!eapPassword)
      errors.push('Password Enterprise é obrigatório.');
    if (extras.length)
      errors.push('Redes adicionais não estão disponíveis para WPA2-EAP.');
  }
  if (networkCount > MAX_NETWORKS_PER_RECORD)
    errors.push(`Limite de ${MAX_NETWORKS_PER_RECORD} redes por cadastro.`);
  if (security !== 'WPA2-EAP') {
    extras.forEach((network, index) => {
      if (!network.ssid)
        errors.push(`SSID da rede adicional ${index + 1} é obrigatório.`);
      if (security !== 'nopass' && !network.password)
        errors.push(`Senha da rede adicional ${index + 1} é obrigatória.`);
      else if (security !== 'nopass' && network.password.length < 8)
        errors.push(`Senha da rede adicional ${index + 1} precisa ter pelo menos 8 caracteres.`);
    });
  }

  return { errors, extras };
}

function mapRow(r) {
  return {
    id:                r.id,
    ssid:              r.ssid,
    ssid5g:            r.ssid_5g || '',
    dualBand:          r.dual_band !== false,
    password:          r.password,
    security:          r.security,
    hidden:            r.hidden,
    eapMethod:         r.eap_method,
    identity:          r.identity,
    eapPassword:       r.eap_password,
    phase2:            r.phase2,
    anonymousIdentity: r.anonymous_identity,
    adminPassword:     r.admin_password || '',
    contract:          r.contract,
    extraNetworks:     Array.isArray(r.extra_networks) ? r.extra_networks : [],
    createdAt:         r.created_at,
  };
}

export default async function handler(req, res) {
  const sql    = neon(process.env.DATABASE_URL);
  const { id } = req.query;

  if (req.method === 'DELETE') {
    try {
      await sql`DELETE FROM wifi_networks WHERE id = ${id}`;
      return res.status(204).end();
    } catch (err) {
      console.error('DELETE /api/networks/[id] error:', err);
      return res.status(500).json({ error: 'Erro ao excluir rede.' });
    }
  }

  if (req.method === 'PUT') {
    try {
      const {
        ssid, ssid5g, dualBand = true, password, security, hidden,
        eapMethod, identity, eapPassword, phase2, anonymousIdentity,
        adminPassword, contract,
      } = req.body;
      const { errors, extras } = validatePayload(req.body);
      if (errors.length) return res.status(400).json({ errors });

      const [row] = await sql`
        UPDATE wifi_networks SET
          ssid               = ${ssid.trim()},
          ssid_5g            = ${ssid5g ? ssid5g.trim() : ''},
          dual_band          = ${dualBand !== false},
          password           = ${password || ''},
          security           = ${security},
          hidden             = ${!!hidden},
          eap_method         = ${eapMethod || null},
          identity           = ${identity || null},
          eap_password       = ${eapPassword || null},
          phase2             = ${phase2 || null},
          anonymous_identity = ${anonymousIdentity || null},
          admin_password     = ${adminPassword || null},
          contract           = ${contract || null},
          extra_networks     = CAST(${JSON.stringify(extras)} AS jsonb)
        WHERE id = ${id}
        RETURNING id, ssid, ssid_5g, dual_band, password, security, hidden,
                  eap_method, identity, eap_password, phase2, anonymous_identity,
                  admin_password, contract, extra_networks, created_at
      `;

      if (!row) return res.status(404).json({ error: 'Registro não encontrado.' });

      return res.status(200).json(mapRow(row));
    } catch (err) {
      console.error('PUT /api/networks/[id] error:', err);
      return res.status(500).json({ error: 'Erro ao editar rede.' });
    }
  }

  return res.status(405).json({ error: 'Método não permitido.' });
}
