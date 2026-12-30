const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { makeMatch, SRC } = require('./helpers');

const C = require(path.join(SRC, 'services', 'championStats.js'));

/** A game on `champ`; items default to none so tests name the ones they mean. */
const game = (champ, extra = {}) => makeMatch({
    championName: champ, teamPosition: 'MIDDLE',
    item0: 0, item1: 0, item2: 0, item3: 0, item4: 0, item5: 0, item6: 3340,
    laneOpponent: 'Zed', ...extra,
});

test('summary uses the Overview formulas (summed KDA, per-game CS/min, KP)', () => {
    const s = C.summarize([
        game('Ahri', { win: 1, kills: 10, deaths: 2, assists: 6, teamKills: 32, totalMinionsKilled: 240, gameDuration: 1800, totalDamageDealtToChampions: 30000 }),
        game('Ahri', { win: 0, kills: 2, deaths: 6, assists: 4, teamKills: 12, totalMinionsKilled: 150, gameDuration: 1500, totalDamageDealtToChampions: 15000 }),
    ]);
    assert.equal(s.games, 2);
    assert.equal(s.wins, 1);
    assert.equal(s.winRate, 0.5);
    assert.equal(s.kda, (10 + 2 + 6 + 4) / (2 + 6));
    assert.equal(s.csPerMin, (8 + 6) / 2);
    assert.equal(s.dmgPerMin, (1000 + 600) / 2);
    assert.equal(s.kp, (0.5 + 0.5) / 2);
    assert.equal(s.impactRank, null, 'no impact stored yet');
    assert.equal(C.summarize([]).games, 0);
});

test('champion table: one row per champion, most played first, with roles', () => {
    const rows = C.championTable([
        game('Ahri'), game('Ahri', { teamPosition: 'TOP' }), game('Ahri'),
        game('Zed', { impactRank: 2 }), game('Zed', { impactRank: 4 }),
        game('Lux', { teamPosition: 'UTILITY' }),
    ]);
    assert.deepEqual(rows.map(r => [r.champion, r.games]), [['Ahri', 3], ['Zed', 2], ['Lux', 1]]);
    assert.deepEqual(rows[0].roles, [{ role: 'MIDDLE', games: 2 }, { role: 'TOP', games: 1 }]);
    assert.equal(rows[0].mainRole, 'MIDDLE');
    assert.equal(rows[1].impactRank, 3);
});

test('sortRows: by any column, nulls always last, ties by games', () => {
    const rows = [
        { champion: 'A', games: 5, winRate: 0.4, impactRank: null },
        { champion: 'B', games: 9, winRate: 0.6, impactRank: 3 },
        { champion: 'C', games: 2, winRate: 0.6, impactRank: 5 },
    ];
    assert.deepEqual(C.sortRows(rows, 'winRate', 'desc').map(r => r.champion), ['B', 'C', 'A']);
    assert.deepEqual(C.sortRows(rows, 'winRate', 'asc').map(r => r.champion), ['A', 'B', 'C']);
    assert.deepEqual(C.sortRows(rows, 'impactRank', 'asc').map(r => r.champion), ['B', 'C', 'A']);
    assert.deepEqual(C.sortRows(rows, 'impactRank', 'desc').map(r => r.champion), ['C', 'B', 'A']);
    assert.deepEqual(C.sortRows(rows, 'champion', 'asc').map(r => r.champion), ['A', 'B', 'C']);
    assert.notEqual(C.sortRows(rows, 'winRate', 'desc'), rows, 'returns a new array');
});

test('sortRows with minGames: small samples sink below the rest on stat columns', () => {
    const rows = [
        { champion: 'OneGame', games: 1, winRate: 1 },
        { champion: 'Main', games: 40, winRate: 0.55 },
        { champion: 'Second', games: 12, winRate: 0.48 },
        { champion: 'Few', games: 3, winRate: 0.67 },
    ];
    assert.deepEqual(C.sortRows(rows, 'winRate', 'desc', { minGames: 5 }).map(r => r.champion),
        ['Main', 'Second', 'OneGame', 'Few']);
    assert.deepEqual(C.sortRows(rows, 'winRate', 'asc', { minGames: 5 }).map(r => r.champion),
        ['Second', 'Main', 'Few', 'OneGame']);
    // Name and game-count sorts are about the list itself, not a rate: no sinking
    assert.deepEqual(C.sortRows(rows, 'champion', 'asc', { minGames: 5 }).map(r => r.champion),
        ['Few', 'Main', 'OneGame', 'Second']);
    assert.deepEqual(C.sortRows(rows, 'games', 'asc', { minGames: 5 }).map(r => r.champion),
        ['OneGame', 'Few', 'Second', 'Main']);
});

test('detail: rune pages and core items with pick and win rates', () => {
    const games = [
        game('Ahri', { win: 1, primaryRune: 8112, secondaryRuneStyle: 8200, item0: 3020, item1: 6655, item2: 1056 }),
        game('Ahri', { win: 1, primaryRune: 8112, secondaryRuneStyle: 8200, item0: 6655, item1: 3089, item2: 6655 }),
        game('Ahri', { win: 0, primaryRune: 8369, secondaryRuneStyle: 8300, item0: 3020, item1: 3089 }),
        game('Ahri', { win: 0, primaryRune: 8112, secondaryRuneStyle: 8300, item0: 6655 }),
        game('Zed',  { win: 1, primaryRune: 8112, secondaryRuneStyle: 8200, item0: 6655 }),
    ];
    const isCore = id => id !== 1056 && id !== 3340;          // Doran's Ring + trinket aren't
    const d = C.championDetail(games, 'Ahri', { isCoreItem: isCore });

    assert.equal(d.summary.games, 4);
    assert.deepEqual(d.runes.map(r => [r.keystone, r.secondary, r.games, r.wins]),
        [[8112, 8200, 2, 2], [8369, 8300, 1, 0], [8112, 8300, 1, 0]]);
    assert.equal(d.runes[0].pickRate, 0.5);
    assert.equal(d.runes[0].winRate, 1);

    // Counted once per game even when bought twice; the trinket slot is ignored
    assert.deepEqual(d.items.map(i => [i.itemId, i.games, i.wins]),
        [[6655, 3, 2], [3020, 2, 1], [3089, 2, 1]]);
    assert.equal(d.items[0].pickRate, 0.75);
});

test('detail: role filter narrows everything, role list still covers all roles', () => {
    const games = [game('Ahri'), game('Ahri'), game('Ahri', { teamPosition: 'TOP', win: 0 })];
    const d = C.championDetail(games, 'Ahri', { role: 'TOP' });
    assert.equal(d.summary.games, 1);
    assert.equal(d.summary.winRate, 0);
    assert.deepEqual(d.roles.map(r => r.role), ['MIDDLE', 'TOP']);
});

test('detail: matchups vs lane opponent, with lane diffs and what you built', () => {
    const games = [
        game('Ahri', { laneOpponent: 'Syndra', win: 0, goldDiff15: -800, csDiff15: -12, item0: 3165, primaryRune: 8112 }),
        game('Ahri', { laneOpponent: 'Syndra', win: 0, goldDiff15: -400, csDiff15: -4, item0: 3165, primaryRune: 8112 }),
        game('Ahri', { laneOpponent: 'Syndra', win: 1, goldDiff15: null, csDiff15: null, item0: 6655, primaryRune: 8369 }),
        game('Ahri', { laneOpponent: 'Zed', win: 1, goldDiff15: 300, csDiff15: 6, item0: 6655 }),
        game('Ahri', { laneOpponent: '', win: 1 }),           // no lane opponent (no position)
        game('Ahri', { laneOpponent: null, win: 1 }),         // not indexed yet
    ];
    const d = C.championDetail(games, 'Ahri');
    assert.deepEqual(d.matchups.map(m => [m.opponent, m.games, m.wins]), [['Syndra', 3, 1], ['Zed', 1, 1]]);
    const syndra = d.matchups[0];
    assert.equal(syndra.gd15, -600, 'averaged over games that have it');
    assert.equal(syndra.csd15, -8);
    assert.deepEqual(syndra.items.map(i => [i.itemId, i.games]), [[3165, 2], [6655, 1]]);
    assert.deepEqual(syndra.runes.map(r => [r.keystone, r.games]), [[8112, 2], [8369, 1]]);
    assert.equal(d.unmatched, 2, 'games without a known lane opponent are counted, not hidden');
});

test('detail: matchups count other players\' games (sample rows)', () => {
    const games = [
        game('Ahri', { laneOpponent: 'Syndra', win: 1, sample: 'level' }),
        game('Ahri', { laneOpponent: 'Syndra', win: 0, sample: 'above' }),
        game('Ahri', { laneOpponent: 'Syndra', win: 1 }),
        game('Ahri', { laneOpponent: 'Zed', win: 1 }),
    ];
    const d = C.championDetail(games, 'Ahri');
    const syndra = d.matchups.find(m => m.opponent === 'Syndra');
    const zed = d.matchups.find(m => m.opponent === 'Zed');
    assert.deepEqual([syndra.games, syndra.wins, syndra.sampleGames, syndra.sampleWins], [3, 2, 2, 1]);
    assert.deepEqual([zed.sampleGames, zed.sampleWins], [0, 0]);
});

test('matchupFor: case-insensitive opponent, sample counts, null when none', () => {
    const games = [
        game('Yorick', { laneOpponent: 'FiddleSticks', win: 1, goldDiff15: 200 }),
        game('Yorick', { laneOpponent: 'FiddleSticks', win: 0, goldDiff15: -400, sample: 'above' }),
        game('Yorick', { laneOpponent: 'Darius', win: 1 }),
    ];
    const m = C.matchupFor(games, 'Fiddlesticks');
    assert.deepEqual([m.games, m.wins, m.sampleGames, m.sampleWins, m.gd15], [2, 1, 1, 0, -100]);
    assert.equal(C.matchupFor(games, 'Zed'), null);
    assert.equal(C.matchupFor(games, ''), null);
});

test('roleLabel', () => {
    assert.equal(C.roleLabel('UTILITY'), 'Support');
    assert.equal(C.roleLabel('BOTTOM'), 'ADC');
    assert.equal(C.roleLabel(''), 'No role');
});

test('championDetail rune rows carry edge and edgeMargin (points vs the champion\'s win rate)', () => {
    const g = (win, primaryRune, i) => makeMatch({ matchId: `R${primaryRune}-${i}`, championName: 'Yorick', win, primaryRune, secondaryRuneStyle: 8400 });
    const games = [
        ...[1, 1, 1, 1, 0].map((w, i) => g(w, 8010, i)),    // 4/5
        ...[1, 1, 0, 0, 0].map((w, i) => g(w, 8021, i)),    // 2/5
    ];
    const d = C.championDetail(games, 'Yorick');
    const page = d.runes.find(r => r.keystone === 8010);
    assert.ok(Math.abs(page.edge - 20) < 1e-9);
    assert.ok(Math.abs(page.edgeMargin - 1.96 * Math.sqrt(0.8 * 0.2 / 5) * 100) < 1e-9);
    assert.ok(Math.abs(d.runes.find(r => r.keystone === 8021).edge + 20) < 1e-9);
    // A page that always won still has a margin
    const perfect = C.championDetail([...[1, 1, 1].map((w, i) => g(w, 8010, i)), g(0, 8021, 9)], 'Yorick').runes.find(r => r.keystone === 8010);
    assert.ok(perfect.edgeMargin > 0);
});

test('roleWinRates: roles best first, modes that have games, champions with enough games', () => {
    const { roleWinRates } = require('../src/services/championStats');
    const games = (n, wins, over) => Array.from({ length: n }, (_, i) => makeMatch({ ...over, win: i < wins ? 1 : 0 }));
    const rows = roleWinRates([
        ...games(4, 3, { teamPosition: 'UTILITY', championName: 'Sona', queueId: 440 }),
        ...games(2, 2, { teamPosition: 'UTILITY', championName: 'Lux', queueId: 400 }),
        ...games(8, 6, { teamPosition: 'UTILITY', championName: 'Thresh', queueId: 700 }),
        ...games(4, 1, { teamPosition: 'TOP', championName: 'Sona', queueId: 710 }),
        ...games(3, 3, { teamPosition: '', championName: 'Ahri' }),
    ], { minGames: 3 });

    assert.deepEqual(rows.map(r => r.role).slice(0, 2), ['UTILITY', 'TOP']);
    assert.equal(rows.length, 5);                       // roles with no games stay, last
    assert.deepEqual([rows[4].games, rows[4].winRate, rows[4].champions], [0, null, []]);

    const [support, top] = rows;
    assert.deepEqual([support.wins, support.losses], [11, 3]);
    assert.deepEqual(support.modes.map(m => [m.key, m.wins, m.losses]), [['flex', 3, 1], ['normal', 8, 2]]);
    assert.deepEqual(top.modes.map(m => m.key), ['premade']);
    // Lux has too few games; Thresh and Sona tie at 75%, more games first
    assert.deepEqual(support.champions.map(c => c.champion), ['Thresh', 'Sona']);
    assert.deepEqual([top.champions[0].wins, top.champions[0].losses], [1, 3]);   // that role's games only
});

test('roleWinRates: at most `limit` champions', () => {
    const { roleWinRates } = require('../src/services/championStats');
    const list = ['A', 'B', 'C', 'D', 'E', 'F'].map(championName => makeMatch({ championName }));
    assert.equal(roleWinRates(list, { minGames: 1 })[0].champions.length, 5);
});
