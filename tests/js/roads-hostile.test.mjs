import { test } from 'node:test';
import { checkWorlds, dna } from './roadNetwork.mjs';

test('Wegenetz (Wüste, Eis und Fels): jede Stadt hängt zusammen, keine Straße endet im Leeren, keine Plattform ist abgeschnitten', () => {
  checkWorlds([dna(9, 'desert', { sea_level: -0.4 }, 310), dna(12, 'ice', { sea_level: -0.2 }, 210), dna(15, 'barren', { sea_level: -1, atmosphere_strength: 0, craters: 0.8 })]);
});
