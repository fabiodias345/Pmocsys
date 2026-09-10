// Previsão do tempo via Open-Meteo (gratuita, sem chave de API).
// Usada para mostrar o clima do dia na aba Agenda e, no futuro, para a regra
// de chuva (higienização da condensadora). Nunca bloqueia o motor: se a API
// estiver fora do ar ou a data fora da janela de previsão, devolve null.
const { pool } = require('./db');

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive';
const TIMEZONE = 'America/Sao_Paulo';

// Códigos WMO -> descrição curta + emoji (básico, exibição na tela).
const WMO = {
  0: { label: 'Céu limpo', icon: '☀️' },
  1: { label: 'Predomínio de sol', icon: '🌤️' },
  2: { label: 'Parcialmente nublado', icon: '⛅' },
  3: { label: 'Nublado', icon: '☁️' },
  45: { label: 'Nevoeiro', icon: '🌫️' },
  48: { label: 'Nevoeiro com geada', icon: '🌫️' },
  51: { label: 'Chuvisco fraco', icon: '🌦️' },
  53: { label: 'Chuvisco', icon: '🌦️' },
  55: { label: 'Chuvisco forte', icon: '🌧️' },
  56: { label: 'Chuvisco congelante', icon: '🌧️' },
  57: { label: 'Chuvisco congelante forte', icon: '🌧️' },
  61: { label: 'Chuva fraca', icon: '🌧️' },
  63: { label: 'Chuva', icon: '🌧️' },
  65: { label: 'Chuva forte', icon: '🌧️' },
  66: { label: 'Chuva congelante', icon: '🌧️' },
  67: { label: 'Chuva congelante forte', icon: '🌧️' },
  71: { label: 'Neve fraca', icon: '❄️' },
  73: { label: 'Neve', icon: '❄️' },
  75: { label: 'Neve forte', icon: '❄️' },
  77: { label: 'Grãos de neve', icon: '❄️' },
  80: { label: 'Pancadas de chuva', icon: '🌦️' },
  81: { label: 'Pancadas de chuva moderadas', icon: '🌧️' },
  82: { label: 'Pancadas de chuva fortes', icon: '⛈️' },
  85: { label: 'Pancadas de neve', icon: '❄️' },
  86: { label: 'Pancadas de neve fortes', icon: '❄️' },
  95: { label: 'Tempestade', icon: '⛈️' },
  96: { label: 'Tempestade com granizo', icon: '⛈️' },
  99: { label: 'Tempestade forte com granizo', icon: '⛈️' },
};

// Descrição amigável a partir do código WMO (função pura, testável).
function wmoInfo(code) {
  return WMO[Number(code)] || { label: 'Sem dados', icon: '—' };
}

// Cache simples em memória: coordenadas por empresa e clima por (empresa,data).
const coordsCache = new Map(); // companyId -> { latitude, longitude } | null
const weatherCache = new Map(); // `${companyId}|${date}` -> { data, at }

const TTL_COORDS = 24 * 60 * 60 * 1000; // 1 dia (cidade não muda)
const TTL_WEATHER = 45 * 60 * 1000; // 45 min (previsão atualiza algumas vezes ao dia)

async function fetchJson(url, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Cidade da primeira unidade ativa da empresa (ex.: Londrina/PR). Se não
// houver, usa as coordenadas padrão de Londrina (sede de operação atual).
async function coordsForCompany(companyId) {
  const cached = coordsCache.get(String(companyId));
  if (cached && cached.at && Date.now() - cached.at < TTL_COORDS) return cached.value;
  let coordinates = { latitude: -23.3045, longitude: -51.1696 }; // Londrina/PR (fallback)
  try {
    const unit = await pool.query(`SELECT u.city, u.state FROM units u JOIN clients c ON c.id = u.client_id WHERE c.company_id = $1 AND u.active = true AND u.city IS NOT NULL AND trim(u.city) <> '' ORDER BY u.id LIMIT 1`, [companyId]);
    if (unit.rows[0]) {
      const city = String(unit.rows[0].city).trim();
      const geo = await fetchJson(`${GEOCODING_URL}?name=${encodeURIComponent(city)}&count=1&language=pt&format=json`);
      if (geo && geo.results && geo.results[0]) {
        coordinates = { latitude: geo.results[0].latitude, longitude: geo.results[0].longitude, city: geo.results[0].name };
      }
    }
  } catch {
    // mantém o fallback de Londrina
  }
  coordsCache.set(String(companyId), { value: coordinates, at: Date.now() });
  return coordinates;
}

const dateKey = (value) => {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const date = value instanceof Date ? value : new Date(value);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
};

function addDays(dateKeyValue, days) {
  const value = new Date(`${dateKeyValue}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return dateKey(value);
}

function todayKey() {
  return dateKey(new Date());
}

// Previsão (ou dado de arquivo, para datas passadas) do dia para a empresa.
// Retorna null quando fora da janela ou a API externa falha (motor segue normal).
async function weatherForCompany(companyId, date) {
  const target = dateKey(date);
  const cacheKey = `${companyId}|${target}`;
  const cached = weatherCache.get(cacheKey);
  if (cached && Date.now() - cached.at < TTL_WEATHER) return cached.value;

  const today = todayKey();
  const maxForecastDay = addDays(today, 15); // Open-Meteo cobre ~16 dias à frente
  const coordinates = await coordsForCompany(companyId);
  let data = null;
  if (target >= today && target <= maxForecastDay) {
    data = await fetchJson(`${FORECAST_URL}?latitude=${coordinates.latitude}&longitude=${coordinates.longitude}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max&timezone=${TIMEZONE}&forecast_days=16`);
  } else if (target < today) {
    data = await fetchJson(`${ARCHIVE_URL}?latitude=${coordinates.latitude}&longitude=${coordinates.longitude}&start_date=${target}&end_date=${target}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=${TIMEZONE}`);
  }
  if (!data || !data.daily || !data.daily.time) return null;

  const index = data.daily.time.indexOf(target);
  if (index === -1) return null;
  const code = data.daily.weather_code ? data.daily.weather_code[index] : null;
  const { label, icon } = wmoInfo(code);
  const precipitation = data.daily.precipitation_sum ? data.daily.precipitation_sum[index] : null;
  const precipitationProbability = data.daily.precipitation_probability_max ? data.daily.precipitation_probability_max[index] : null;
  const result = {
    date: target,
    city: coordinates.city || 'Londrina',
    code: code == null ? null : Number(code),
    label,
    icon,
    tempMax: data.daily.temperature_2m_max ? Math.round(data.daily.temperature_2m_max[index]) : null,
    tempMin: data.daily.temperature_2m_min ? Math.round(data.daily.temperature_2m_min[index]) : null,
    precipitationMm: precipitation == null ? null : Math.round(precipitation * 10) / 10,
    precipitationProbability: precipitationProbability == null ? null : Number(precipitationProbability),
    rain: (precipitation != null && precipitation > 0) || (precipitationProbability != null && precipitationProbability >= 50),
    source: target > today ? 'forecast' : target === today ? 'today' : 'archive',
  };
  weatherCache.set(cacheKey, { value: result, at: Date.now() });
  return result;
}

module.exports = { weatherForCompany, wmoInfo, dateKey, addDays, todayKey };
