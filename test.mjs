// `node test.mjs`: what must never go wrong, without the internet.
import assert from 'node:assert/strict';
import { card, count, place, room, shown, sky, table } from './draw.mjs';

// a private commit never reaches the public picture, and neither does anything below the first line
const commit = (name, isPrivate, message) => ({ repository: { name, private: isPrivate }, commit: { message } });
assert.deepEqual(shown([commit('secret', true, 'Plan'), commit('app', undefined, 'Odd'), commit('Gvnone', false, 'This'), commit('app', false, 'Title\n\nBody')]), [{ repo: 'app', text: 'Title' }]);

// streaks: an empty today doesn't end one, an empty yesterday does
assert.deepEqual(count([1, 1, 1, 0, 2, 3, 0]), { total: 8, active: 5, best: 3, streak: 2 });
assert.equal(count([1, 1, 0, 0]).streak, 0);
assert.equal(count([0, 1, 1]).streak, 2);

// the weather codes of Open-Meteo
assert.deepEqual([0, 1, 2, 3, 45, 51, 67, 71, 77, 80, 82, 85, 86, 95, 99].map(sky),
  ['clear', 'clear', 'clouds', 'grey', 'fog', 'rain', 'rain', 'snow', 'snow', 'rain', 'rain', 'snow', 'snow', 'storm', 'storm']);
const at = (time, is_day) => place({ current: { time, is_day, weather_code: 0, temperature_2m: 0 }, daily: { sunrise: ['2027-01-01T08:45'], sunset: ['2027-01-01T16:46'] } }).time;
assert.deepEqual([at('2027-01-01T12:00', 1), at('2027-01-01T16:30', 1), at('2027-01-01T17:00', 0), at('2027-01-01T23:00', 0)], ['day', 'dusk', 'dusk', 'night']);

// every sky at every hour gives a whole picture, also without commits or with letters the font doesn't have
for (const time of ['day', 'dusk', 'night']) for (const code of [0, 2, 3, 45, 61, 71, 95]) {
  const here = { code, temp: -0.4, cold: true, time };
  const s = room({ antwerp: here, ulaanbaatar: here, ...count([1]), commits: code ? [{ repo: 'x', text: '<script>&"Ж' + 'w'.repeat(200) }] : [] });
  assert.ok(s.endsWith('</svg>\n') && !/undefined|NaN|script/.test(s), `${time} ${code}`);
}
// the table has room for every kind of year: 2028 is a leap year that starts on a Saturday and needs 54 weeks
for (const [year, n] of [[2027, 365], [2028, 366], [2033, 365]]) {
  const days = Array.from({ length: n }, (_, i) => ({ date: new Date(Date.UTC(year, 0, 1 + i)).toISOString().slice(0, 10), contributionCount: 1, contributionLevel: 'NONE' }));
  assert.ok(days.at(-1).date === `${year}-12-31` && !/undefined|NaN/.test(table(days)));
  assert.ok(22 + Math.floor((new Date(days[0].date).getUTCDay() + n - 1) / 7) * 5 + 4 <= 300);
}
for (const name of ['life', 'bemoz', 'charcade', 'freight', 'trip', 'cair']) assert.doesNotMatch(card(name), /undefined|NaN/);
console.log('ok');
