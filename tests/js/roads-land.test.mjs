import { test } from 'node:test';
import { checkWorlds, dna } from './roadNetwork.mjs';

test('Wegenetz (Landwelten): jede Stadt hängt zusammen, keine Straße endet im Leeren, keine Plattform ist abgeschnitten', () => {
  checkWorlds([dna(4242), dna(11), dna(31337)]);
});
