#!/usr/bin/env node
// Point d'entrée : node collector/collect.mjs
// Lance le collecteur avec le vrai réseau. À exécuter dans GitHub Actions.

import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { run } from './run.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Décode selon l'en-tête Content-Type ; sinon UTF-8 strict, puis windows-1252. */
function decode(buffer, contentType) {
    const charset = /charset=([^;\s]+)/i.exec(contentType || '')?.[1];
    if (charset) {
        try {
            return new TextDecoder(charset).decode(buffer);
        } catch {
            /* charset inconnu : on essaie la suite */
        }
    }
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    } catch {
        return new TextDecoder('windows-1252').decode(buffer);
    }
}

async function fetchText(url) {
    const res = await fetch(url, {
        headers: { 'User-Agent': 'windy-plugin-qc-climat (usage personnel, GitHub Actions)' },
        signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} pour ${url}`);
    return decode(await res.arrayBuffer(), res.headers.get('content-type'));
}

try {
    await run({
        fetchText,
        dataDir: path.join(root, 'data'),
        outFile: path.join(root, 'docs', 'stations.json'),
        debugDir: path.join(root, 'tmp'),
    });
} catch (err) {
    console.error(`ERREUR : ${err.message}`);
    process.exit(1);
}
