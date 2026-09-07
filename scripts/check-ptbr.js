// Regra de linguagem pt-BR: detecta mojibake de acentuação em texto voltado ao
// usuário — "identifica??o", "N?o", "m?ximo", "poss?vel" — antes de publicar.
// Ignora operadores válidos (?? / ?. ) e interrogações seguidas de espaço/aspas.
const fs = require('node:fs');
const path = require('node:path');

const ROOTS = ['apps/web', 'apps/api/src', 'apps/api/test', 'apps/pmoc_app/lib', 'apps/pmoc_app/test', 'packages/shared'];
const ROOT_FILES = ['README.md', 'prd.md', 'resumo.md', 'docs/regras-agenda-operacional.md'];

// Mojibake = "?" no lugar de letra acentuada: letra + "??" + letra, ou
// letra + "?" + letra seguida de limite de palavra (mojibake é uma palavra,
// ternário/query não). Exclui query strings ("?v=2", "?token=") via (?![=&]).
const PATTERN = /[a-zA-Zà-ÿ]\?\?[a-zA-Zà-ÿ]|[a-zA-Zà-ÿ]\?[a-zA-Zà-ÿ]\b(?![=&])/g;

function collect(dir, files) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collect(full, files);
    else if (/\.(js|html|css|sql)$/i.test(entry.name)) files.push(full);
  }
}

const files = [];
for (const root of ROOTS) {
  if (fs.existsSync(root)) collect(root, files);
}
for (const file of ROOT_FILES) {
  if (fs.existsSync(file)) files.push(file);
}

let issues = 0;
for (const file of files) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((line, index) => {
    const matches = line.match(PATTERN);
    if (matches) {
      issues += matches.length;
      console.log(`${file}:${index + 1}: ${line.trim().slice(0, 140)}`);
    }
  });
}

if (issues) {
  console.error(`\ncheck-ptbr: ${issues} ocorrência(s) de mojibake pt-BR.`);
  console.error('Use acentuação correta (UTF-8): "não", "técnico", "possível" — nunca "N?o", "tecnico" com ? no lugar de acento.');
  process.exit(1);
}
console.log('check-ptbr: nenhuma ocorrência de mojibake pt-BR.');