#!/usr/bin/env node
// Lance les scénarios Maestro en parallèle : plusieurs processus Maestro, chacun avec son propre navigateur sans
// fenêtre (--headless). Maestro ne sait pas répartir lui-même les scénarios web (« --shard-split » demande plusieurs
// appareils) : ce script s'en charge, en équilibrant les groupes selon la durée habituelle de chaque scénario.
//
// Utilisation (depuis la racine du dépôt) :
//   node e2e/maestro/run-parallel.mjs                 tous les scénarios, 3 navigateurs
//   node e2e/maestro/run-parallel.mjs --workers 4     4 navigateurs
//   node e2e/maestro/run-parallel.mjs 02 17           seulement les scénarios 02 et 17
//   node e2e/maestro/run-parallel.mjs --rapide        le jeu rapide (parcours essentiels, environ 1 min)
//   node e2e/maestro/run-parallel.mjs --fenetre       avec les fenêtres du navigateur (pour regarder)
//
// Les scénarios 04 et 15 se connectent avec le compte apprenant de démonstration : ils ne sont lancés que si
// DEV_LEARNER_PASSWORD est défini dans l'environnement. Le scénario 11 (back-office) demande DEV_ADMIN_PASSWORD.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const here = resolve(import.meta.dirname);
const args = process.argv.slice(2);
const option = (name) => args.includes(name);
const workersArg = args.indexOf('--workers');
const workers = workersArg >= 0 ? Math.max(1, Number(args[workersArg + 1]) || 3) : 3;
const wanted = args.filter((arg, index) => !arg.startsWith('--') && args[index - 1] !== '--workers');

// Durée habituelle de chaque scénario, en secondes (mesurée sur le serveur de développement) : sert à équilibrer.
const DURATION = { '01': 17, '02': 21, '03': 22, '04': 50, '05': 3, '06': 2, '07': 14, '08': 48, '09': 14, '10': 20, '11': 30, '12': 17, '13': 44, '14': 34, '15': 46, '16': 39, '17': 60, '18': 55 };
// Jeu rapide : un scénario par grand parcours (accueil, entraînement, progression, offre, essai sans compte exclu).
const RAPIDE = ['01', '02', '05', '06', '09', '16'];

const maestro =
  process.env.MAESTRO_BIN ??
  [join(homedir(), 'maestro', 'maestro', 'bin', process.platform === 'win32' ? 'maestro.bat' : 'maestro'), join(homedir(), '.maestro', 'bin', 'maestro')].find(
    (path) => existsSync(path),
  ) ??
  'maestro';

const needs = { '04': 'DEV_LEARNER_PASSWORD', '15': 'DEV_LEARNER_PASSWORD', '11': 'DEV_ADMIN_PASSWORD' };
let flows = readdirSync(here)
  .filter((file) => /^\d\d-.*\.yaml$/.test(file))
  .map((file) => ({ id: file.slice(0, 2), file }));
if (option('--rapide')) flows = flows.filter((flow) => RAPIDE.includes(flow.id));
if (wanted.length > 0) flows = flows.filter((flow) => wanted.some((id) => flow.file.startsWith(id)));
const skipped = flows.filter((flow) => needs[flow.id] && !process.env[needs[flow.id]]);
flows = flows.filter((flow) => !skipped.includes(flow));

// Répartition gloutonne : le scénario le plus long va dans le groupe le moins chargé.
const groups = Array.from({ length: Math.min(workers, flows.length) }, () => ({ flows: [], load: 0 }));
for (const flow of [...flows].sort((a, b) => (DURATION[b.id] ?? 20) - (DURATION[a.id] ?? 20))) {
  const group = groups.reduce((min, candidate) => (candidate.load < min.load ? candidate : min));
  group.flows.push(flow);
  group.load += DURATION[flow.id] ?? 20;
}

const env = [];
for (const name of ['DEV_LEARNER_PASSWORD', 'DEV_ADMIN_PASSWORD']) if (process.env[name]) env.push('-e', `${name}=${process.env[name]}`);
const logDir = join(tmpdir(), 'maestro-parallele');
mkdirSync(logDir, { recursive: true });

const started = Date.now();
console.log(`${flows.length} scénarios, ${groups.length} navigateurs${option('--fenetre') ? '' : ' sans fenêtre'}.`);
for (const flow of skipped) console.log(`  ignoré : ${flow.file} (définir ${needs[flow.id]} pour le lancer)`);

const runGroup = (group, index) =>
  new Promise((done) => {
    // Sans fenêtre, le navigateur prend une petite taille par défaut : on lui donne celle d'un écran d'ordinateur portable.
    const display = option('--fenetre') ? [] : ['--headless', '--screen-size', '1366x900'];
    const argv = ['test', ...display, '--config', join(here, 'config.yaml'), ...env, ...group.flows.map((flow) => join(here, flow.file))];
    const child = spawn(maestro, argv, { shell: process.platform === 'win32', env: { ...process.env, MAESTRO_CLI_NO_ANALYTICS: '1' } });
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('close', (code) => {
      writeFileSync(join(logDir, `groupe-${index + 1}.log`), output);
      done({ code, output, group });
    });
  });

const results = await Promise.all(groups.map(runGroup));
let failed = 0;
for (const [index, { output, group, code }] of results.entries()) {
  const lines = output.split(/\r?\n/).filter((line) => /\[(Passed|Failed)\]/.test(line));
  for (const line of lines) console.log(line.trim());
  failed += lines.filter((line) => line.includes('[Failed]')).length;
  // Un groupe d'un seul scénario n'affiche pas de résumé : on s'en tient au code de sortie de Maestro.
  if (lines.length === 0) {
    for (const flow of group.flows) console.log(`[${code === 0 ? 'Passed' : 'Failed'}] ${flow.file}`);
    if (code !== 0) {
      failed += group.flows.length;
      console.log(`  voir ${join(logDir, `groupe-${index + 1}.log`)}`);
    }
  }
}
const seconds = Math.round((Date.now() - started) / 1000);
console.log(`\n${flows.length - failed} sur ${flows.length} réussis en ${Math.floor(seconds / 60)} min ${seconds % 60} s. Journaux : ${logDir}`);
process.exit(failed > 0 ? 1 : 0);
