import { test } from 'node:test';
import { checkWorlds, dna } from './roadNetwork.mjs';

test('Wegenetz (Wasserwelten): jede Stadt hängt zusammen, keine Straße endet im Leeren, keine Plattform ist abgeschnitten', () => {
  checkWorlds([dna(6, 'ocean', { sea_level: 0.45 }), dna(77, 'ocean', { sea_level: 0.35 }), dna(8, 'ocean', { sea_level: 2 })]);
});
