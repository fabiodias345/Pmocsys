const { pool } = require('./db');
const { fullAdmin } = require('./access');

function json(response, status, body, request) {
  response.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': (['http://localhost:4173','http://127.0.0.1:4173'].includes(request?.headers?.origin) ? request?.headers?.origin : 'http://localhost:4173'), 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, PUT, OPTIONS' });
  response.end(JSON.stringify(body));
}

const nullable = (value) => String(value ?? '').trim() || null;
const numberOrNull = (value) => value === '' || value == null ? null : Number(value);
async function readBody(request) { let raw = ''; for await (const chunk of request) raw += chunk; return raw ? JSON.parse(raw) : {}; }

function input(body) {
  const company = body.company || {}; const contract = body.contract || {};
  return {
    company: [nullable(company.legalName), nullable(company.tradeName), nullable(company.document), nullable(company.stateRegistration), nullable(company.municipalRegistration), nullable(company.legalNature), nullable(company.adminEmail), nullable(company.phone), nullable(company.whatsapp), nullable(company.addressLine), nullable(company.addressNumber), nullable(company.addressComplement), nullable(company.neighborhood), nullable(company.city), nullable(company.state)?.toUpperCase(), nullable(company.postalCode), nullable(company.legalRepresentativeName), nullable(company.legalRepresentativeCpf), nullable(company.technicalManagerName), nullable(company.technicalManagerRegistry), nullable(company.technicalManagerEmail), nullable(company.technicalManagerPhone), nullable(company.logoUrl), nullable(company.pmocSignerName), nullable(company.pmocSignerCpf), nullable(company.pmocSignerRegistryType), nullable(company.pmocSignerRegistry), nullable(company.pmocSignerSpecialty), nullable(company.pmocSignerEmail), nullable(company.pmocSignerPhone), nullable(company.pmocSignerArtNumber), nullable(company.labLegalName), nullable(company.labTradeName), nullable(company.labDocument), nullable(company.labTechnicalManager), nullable(company.labTechnicalRegistry), nullable(company.labAccreditation), nullable(company.labEmail), nullable(company.labPhone), nullable(company.labAddress)],
    contract: [nullable(contract.processNumber), nullable(contract.contractNumber), nullable(contract.contractingBody) || 'Universidade Estadual de Londrina', nullable(contract.startsOn), nullable(contract.endsOn), numberOrNull(contract.contractValue), nullable(contract.objectSummary), nullable(contract.inspectorName), nullable(contract.inspectorEmail), nullable(contract.inspectorPhone), nullable(contract.documentName), nullable(contract.siteName), nullable(contract.siteDocument), nullable(contract.siteEmail), nullable(contract.sitePhone), nullable(contract.siteAddressLine), nullable(contract.siteAddressNumber), nullable(contract.siteNeighborhood), nullable(contract.siteCity), nullable(contract.siteState)?.toUpperCase(), nullable(contract.sitePostalCode), nullable(contract.site2Name), nullable(contract.site2Phone), nullable(contract.site2AddressLine), nullable(contract.site2AddressNumber), nullable(contract.site2Neighborhood), nullable(contract.site2City), nullable(contract.site2State)?.toUpperCase(), nullable(contract.site2PostalCode), nullable(contract.site3Name), nullable(contract.site3Phone), nullable(contract.site3AddressLine), nullable(contract.site3AddressNumber), nullable(contract.site3Neighborhood), nullable(contract.site3City), nullable(contract.site3State)?.toUpperCase(), nullable(contract.site3PostalCode), nullable(contract.contractManagerName), nullable(contract.contractManagerEmail), nullable(contract.contractManagerPhone), nullable(contract.inspector1Name), nullable(contract.inspector1Email), nullable(contract.inspector1Phone), nullable(contract.inspector2Name), nullable(contract.inspector2Email), nullable(contract.inspector2Phone)],
  };
}

async function profile(companyId) {
  const company = await pool.query('SELECT id, legal_name, trade_name, document, state_registration, municipal_registration, legal_nature, admin_email, phone, whatsapp, address_line, address_number, address_complement, neighborhood, city, state, postal_code, legal_representative_name, legal_representative_cpf, technical_manager_name, technical_manager_registry, technical_manager_email, technical_manager_phone, logo_url, pmoc_signer_name, pmoc_signer_cpf, pmoc_signer_registry_type, pmoc_signer_registry, pmoc_signer_specialty, pmoc_signer_email, pmoc_signer_phone, pmoc_signer_art_number, lab_legal_name, lab_trade_name, lab_document, lab_technical_manager, lab_technical_registry, lab_accreditation, lab_email, lab_phone, lab_address, active FROM companies WHERE id = $1', [companyId]);
  const contract = await pool.query('SELECT id, process_number, contract_number, contracting_body, starts_on, ends_on, contract_value, object_summary, inspector_name, inspector_email, inspector_phone, document_name, site_name, site_document, site_email, site_phone, site_address_line, site_address_number, site_neighborhood, site_city, site_state, site_postal_code, site_2_name, site_2_phone, site_2_address_line, site_2_address_number, site_2_neighborhood, site_2_city, site_2_state, site_2_postal_code, site_3_name, site_3_phone, site_3_address_line, site_3_address_number, site_3_neighborhood, site_3_city, site_3_state, site_3_postal_code, contract_manager_name, contract_manager_email, contract_manager_phone, inspector_1_name, inspector_1_email, inspector_1_phone, inspector_2_name, inspector_2_email, inspector_2_phone, active FROM company_contracts WHERE company_id = $1 AND active = true ORDER BY id DESC LIMIT 1', [companyId]);
  return { company: company.rows[0], contract: contract.rows[0] || null };
}

async function handleCompanyProfile(request, response, user, url) {
  if (url.pathname !== '/company-profile') return false;
  if (!fullAdmin(user)) return json(response, 403, { error: 'admin_required' }, request);
  if (request.method === 'GET') return json(response, 200, await profile(user.companyId, request));
  if (request.method !== 'PUT') return false;
  if (user.role !== 'admin') return json(response, 403, { error: 'admin_required' }, request);
  const data = input(await readBody(request));
  if (!data.company[0] || !data.company[2]) return json(response, 400, { error: 'legal_name_and_cnpj_required' }, request);
  if (data.company[14] && !/^[A-Z]{2}$/.test(data.company[14])) return json(response, 400, { error: 'invalid_state' }, request);
  await pool.query('UPDATE companies SET legal_name = $1, trade_name = $2, document = $3, state_registration = $4, municipal_registration = $5, legal_nature = $6, admin_email = $7, phone = $8, whatsapp = $9, address_line = $10, address_number = $11, address_complement = $12, neighborhood = $13, city = $14, state = $15, postal_code = $16, legal_representative_name = $17, legal_representative_cpf = $18, technical_manager_name = $19, technical_manager_registry = $20, technical_manager_email = $21, technical_manager_phone = $22, logo_url = $23, pmoc_signer_name = $24, pmoc_signer_cpf = $25, pmoc_signer_registry_type = $26, pmoc_signer_registry = $27, pmoc_signer_specialty = $28, pmoc_signer_email = $29, pmoc_signer_phone = $30, pmoc_signer_art_number = $31, lab_legal_name = $32, lab_trade_name = $33, lab_document = $34, lab_technical_manager = $35, lab_technical_registry = $36, lab_accreditation = $37, lab_email = $38, lab_phone = $39, lab_address = $40 WHERE id = $41', [...data.company, user.companyId]);
  const hasContract = data.contract.some((value, index) => index !== 2 && Boolean(value));
  if (hasContract) {
    const columns = ['process_number', 'contract_number', 'contracting_body', 'starts_on', 'ends_on', 'contract_value', 'object_summary', 'inspector_name', 'inspector_email', 'inspector_phone', 'document_name', 'site_name', 'site_document', 'site_email', 'site_phone', 'site_address_line', 'site_address_number', 'site_neighborhood', 'site_city', 'site_state', 'site_postal_code', 'site_2_name', 'site_2_phone', 'site_2_address_line', 'site_2_address_number', 'site_2_neighborhood', 'site_2_city', 'site_2_state', 'site_2_postal_code', 'site_3_name', 'site_3_phone', 'site_3_address_line', 'site_3_address_number', 'site_3_neighborhood', 'site_3_city', 'site_3_state', 'site_3_postal_code', 'contract_manager_name', 'contract_manager_email', 'contract_manager_phone', 'inspector_1_name', 'inspector_1_email', 'inspector_1_phone', 'inspector_2_name', 'inspector_2_email', 'inspector_2_phone'];
    const assignments = columns.map((column) => `${column} = EXCLUDED.${column}`).join(', ');
    await pool.query(`INSERT INTO company_contracts (company_id, ${columns.join(', ')}, active, updated_at) VALUES ($1, ${columns.map((_, index) => `$${index + 2}`).join(', ')}, true, now()) ON CONFLICT (company_id) WHERE active = true DO UPDATE SET ${assignments}, updated_at = now()`, [user.companyId, ...data.contract]);
  }
  return json(response, 200, await profile(user.companyId, request));
}

module.exports = { handleCompanyProfile };
