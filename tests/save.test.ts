import { describe, expect, it } from 'vitest';
import { deserialize, fingerprint, pack, serialize, unpack } from '../src/sim/save';
import { game, play } from './helpers';
describe('determinism and saves', () => {
  it('replays identically from the same seed and commands', () => { const a = game({ seed: 'TWIN' }), b = game({ seed: 'TWIN' }); play(a, 900); play(b, 900); expect(fingerprint(a)).toBe(fingerprint(b)); }, 90000);
  it('survives export and import bit for bit', () => { const s = game({ seed: 'SAVE' }); play(s, 700); const f = fingerprint(s), t = deserialize(unpack(pack(serialize(s)))); expect(fingerprint(t)).toBe(f); }, 60000);
  it('continues from a save exactly as if it had never stopped', () => { const s = game({ seed: 'CONT' }); play(s, 500); const t = deserialize(unpack(pack(serialize(s)))); for (let d = 0; d < 500; d++) { s.tick(); t.tick(); } expect(fingerprint(t)).toBe(fingerprint(s)); }, 90000);
  it('rejects files that are not saves', () => { expect(() => unpack(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9]))).toThrow(/not an Island State save/); const d = serialize(game({ startPop: 'landing' })); expect(() => deserialize({ ...d, v: 99 })).toThrow(/newer version/); });
});
