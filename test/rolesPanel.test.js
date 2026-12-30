const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { stubDatabase, SRC } = require('./helpers');

stubDatabase([]);
global.window = global.window || {};
const { parseMinGames } = require(path.join(SRC, 'components', 'rolesPanel.js'));

test('Roles page: a typed minimum is rounded and kept between 2 and 50', () => {
    assert.equal(parseMinGames('7'), 7);
    assert.equal(parseMinGames(' 12.4 '), 12);
    assert.equal(parseMinGames('1'), 2);     // also the old picker's "any number of games"
    assert.equal(parseMinGames('999'), 50);
});

test('Roles page: an empty or broken minimum is refused, not read as 0', () => {
    for (const bad of ['', '  ', 'abc', null, undefined]) assert.equal(parseMinGames(bad), null);
});
