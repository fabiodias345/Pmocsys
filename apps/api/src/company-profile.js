const { pool } = require('./db');
const { fullAdmin } = require('./access');

function json(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': 'http://localhost:4173', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, PUT, OPTIONS' });
  response.end(JSON.stringify(body));
}

const nullable = (value) => String(value ?? '').trim() || null;
const numberOrNull = (value) => value === '' || value == null ? null : Number(value);
async function readBody(request) { let raw = ''; for await (const chunk of request) raw += chunk; return raw ? JSON.parse(raw) : {}; }

function input(body) {
  const company = body.company || {}; const contract = body.contract || {};
  return {
    company: [nullable(company.legalName), nullable(company.tradeName), nullable(company.document), nullable(company.stateRegistration), nullable(company.municipalRegistration), nullable(company.legalNature), nullable(company.adminEmail), nullable(company.phone), nullable(company.whatsapp), nullable(company.addressLine), nullable(company.addressNumber), nullable(company.addressComplement), nullable(company.neighborhood), nullable(company.city), nullable(company.state)?.toUpperCase(), nullable(company.postalCode), nullable(company.legalRepresentativeName), nullable(company.legalRepresentativeCpf), nullable(company.technicalManagerName), nullable(company.technicalManagerRegistry), nullable(company.technicalManagerEmail), nullable(company.technicalManagerPhone), nullable(company.logoUrl), nullable(company.pmocSignerName), nullable(company.pmocSignerCpf), nullable(company.pmocSignerRegistryType), nullable(company.pmocSignerRegistry), nullable(company.pmocSignerSpecialty), nullable(company.pmocSignerEmail), nullable(company.pmocSignerPhone), nullable(company.pmocSignerArtNumber)],
    contract: [nullable(contract.processNumber), nullable(contract.contractNumber), nullable(contract.contractingBody) || 'Universidade Estadual de Londrina', nullable(contract.startsOn), nullable(contract.endsOn), numberOrNull(contract.contractValue), nullable(contract.objectSummary), nullable(contract.inspectorName), nullable(contract.inspectorEmail), nullable(contract.inspectorPhone), nullable(contract.documentName), nullable(contract.siteName), nullable(contract.siteDocument), nullable(contract.siteEmail), nullable(contract.sitePhone), nullable(contract.siteAddressLine), nullable(contract.siteAddressNumber), nullable(contract.siteNeighborhood), nullable(contract.siteCity), nullable(contract.siteState)?.toUpperCase(), nullable(contract.sitePostalCode), nullable(contract.contractManagerName), nullable(contract.contractManagerEmail), nullable(contract.contractManagerPhone), nullable(contract.inspector1Name), nullable(contract.inspector1Email), nullable(contract.inspector1Phone), nullable(contract.inspector2Name), nullable(contract.inspector2Email), nullable(contract.inspector2Phone)],
  };
}

async function profile(companyId) {
  const company = await pool.query('SELECT id, legal_name, trade_name, document, state_registration, municipal_registration, legal_nature, admin_email, phone, whatsapp, address_line, address_number, address_complement, neighborhood, city, state, postal_code, legal_representative_name, legal_representative_cpf, technical_manager_name, technical_manager_registry, technical_manager_email, technical_manager_phone, logo_url, pmoc_signer_name, pmoc_signer_cpf, pmoc_signer_registry_type, pmoc_signer_registry, pmoc_signer_specialty, pmoc_signer_email, pmoc_signer_phone, pmoc_signer_art_number, active FROM companies WHERE id = $1', [companyId]);
  const contract = await pool.query('SELECT id, process_number, contract_number, contracting_body, starts_on, ends_on, contract_value, object_summary, inspector_name, inspector_email, inspector_phone, document_name, site_name, site_document, site_email, site_phone, site_address_line, site_address_number, site_neighborhood, site_city, site_state, site_postal_code, contract_manager_name, contract_manager_email, contract_manager_phone, inspector_1_name, inspector_1_email, inspector_1_phone, inspector_2_name, inspector_2_email, inspector_2_phone, active FROM company_contracts WHERE company_id = $1 AND active = true ORDER BY id DESC LIMIT 1', [companyId]);
  return { company: company.rows[0], contract: contract.rows[0] || null };
}

async function handleCompanyProfile(request, response, user, url) {
  if (url.pathname !== '/company-profile') return false;
  if (!fullAdmin(user)) return json(response, 403, { error: 'admin_required' });
  if (request.method === 'GET') return json(response, 200, await profile(user.companyId));
  if (request.method !== 'PUT') return false;
  if (user.role !== 'admin') return json(response, 403, { error: 'admin_required' });
  const data = input(await readBody(request));
  if (!data.company[0] || !data.company[2]) return json(response, 400, { error: 'legal_name_and_cnpj_required' });
  if (data.company[14] && !/^[A-Z]{2}$/.test(data.company[14])) return json(response, 400, { error: 'invalid_state' });
  await pool.query('UPDATE companies SET legal_name = $1, trade_name = $2, document = $3, state_registration = $4, municipal_registration = $5, legal_nature = $6, admin_email = $7, phone = $8, whatsapp = $9, address_line = $10, address_number = $11, address_complement = $12, neighborhood = $13, city = $14, state = $15, postal_code = $16, legal_representative_name = $17, legal_representative_cpf = $18, technical_manager_name = $19, technical_manager_registry = $20, technical_manager_email = $21, technical_manager_phone = $22, logo_url = $23, pmoc_signer_name = $24, pmoc_signer_cpf = $25, pmoc_signer_registry_type = $26, pmoc_signer_registry = $27, pmoc_signer_specialty = $28, pmoc_signer_email = $29, pmoc_signer_phone = $30, pmoc_signer_art_number = $31 WHERE id = $32', [...data.company, user.companyId]);
  const hasContract = data.contract.some((value, index) => index !== 2 && Boolean(value));
  if (hasContract) await pool.query('INSERT INTO company_contracts (company_id, process_number, contract_number, contracting_body, starts_on, ends_on, contract_value, object_summary, inspector_name, inspector_email, inspector_phone, document_name, site_name, site_document, site_email, site_phone, site_address_line, site_address_number, site_neighborhood, site_city, site_state, site_postal_code, contract_manager_name, contract_manager_email, contract_manager_phone, inspector_1_name, inspector_1_email, inspector_1_phone, inspector_2_name, inspector_2_email, inspector_2_phone, active, updated_at) VALUES (, , , , , , , , , , , , $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30, $31, true, now()) ON CONFLICT (company_id) WHERE active = true DO UPDATE SET process_number = EXCLUDED.process_number, contract_number = EXCLUDED.contract_number, contracting_body = EXCLUDED.contracting_body, starts_on = EXCLUDED.starts_on, ends_on = EXCLUDED.ends_on, contract_value = EXCLUDED.contract_value, object_summary = EXCLUDED.object_summary, inspector_name = EXCLUDED.inspector_name, inspector_email = EXCLUDED.inspector_email, inspector_phone = EXCLUDED.inspector_phone, document_name = EXCLUDED.document_name, site_name = EXCLUDED.site_name, site_document = EXCLUDED.site_document, site_email = EXCLUDED.site_email, site_phone = EXCLUDED.site_phone, site_address_line = EXCLUDED.site_address_line, site_address_number = EXCLUDED.site_address_number, site_neighborhood = EXCLUDED.site_neighborhood, site_city = EXCLUDED.site_city, site_state = EXCLUDED.site_state, site_postal_code = EXCLUDED.site_postal_code, contract_manager_name = EXCLUDED.contract_manager_name, contract_manager_email = EXCLUDED.contract_manager_email, contract_manager_phone = EXCLUDED.contract_manager_phone, inspector_1_name = EXCLUDED.inspector_1_name, inspector_1_email = EXCLUDED.inspector_1_email, inspector_1_phone = EXCLUDED.inspector_1_phone, inspector_2_name = EXCLUDED.inspector_2_name, inspector_2_email = EXCLUDED.inspector_2_email, inspector_2_phone = EXCLUDED.inspector_2_phone, updated_at = now()', [user.companyId, ...data.contract]);
  return json(response, 200, await profile(user.companyId));
}

module.exports = { handleCompanyProfile };
