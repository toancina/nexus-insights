const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { stubDatabase, SRC } = require('./helpers');

stubDatabase([]);
global.window = global.window || {};
const { parseMinGames, gamesNeeded } = require(path.join(SRC, 'components', 'rolesPanel.js'));

test('Roles page: a typed minimum is rounded and kept between 1 and 50', () => {
    assert.equal(parseMinGames('7'), 7);
    assert.equal(parseMinGames(' 12.4 '), 12);
    assert.equal(parseMinGames('1'), 1);
    assert.equal(parseMinGames('0'), 1);
    assert.equal(parseMinGames('999'), 50);
});

test('Roles page: an empty or broken minimum is refused, not read as 0', () => {
    for (const bad of ['', '  ', 'abc', null, undefined]) assert.equal(parseMinGames(bad), null);
});

test('Roles page: "played once" and the minimum are separate; the stricter one wins', () => {
    assert.equal(gamesNeeded(1, false), 1);
    assert.equal(gamesNeeded(1, true), 2);
    assert.equal(gamesNeeded(5, false), 5);
    assert.equal(gamesNeeded(5, true), 5);
});
