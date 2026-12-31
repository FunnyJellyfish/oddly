// writes prompts.json from oVision's own osiri-way.js, next to what oSiri used before
import fs from 'fs'; import { fixed } from '../../vision/osiri-way.js'; const apps = fs.readFileSync(new URL('./apps.txt', import.meta.url), 'utf8').trim().split(', '), old = JSON.parse(fs.readFileSync(new URL('./old.json', import.meta.url)));
fs.writeFileSync(new URL('./prompts.json', import.meta.url), JSON.stringify({ now: old, way: fixed(apps, new Date('2026-12-31T12:00')) }, null, 1));
