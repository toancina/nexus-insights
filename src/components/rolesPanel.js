/**
 * rolesPanel.js — the Roles page.
 *
 * Your five roles from best to worst win rate, each split by game mode, with
 * the five champions you win most with in it. Counts the same games as the
 * Champions and Teammates pages (game-mode + period filters, remakes out);
 * the numbers come from services/championStats.js `roleWinRates`.
 */

const { roleWinRates } = require('../services/championStats');
const { getChampionIcon } = require('./matchCard');
const { escapeHtml } = require('./dom');
const { wrTextColor, LOW_SAMPLE } = require('./winRateColor');

const TOP_CHAMPIONS = 5;
const MIN_GAMES_KEY = 'nexus.rolesMinGames';
const HIDE_KEY = 'nexus.rolesHidePlayedOnce';
// The slider and the box in index.html have the same range
const MIN_GAMES_LOW = 1;
const MIN_GAMES_HIGH = 50;
const DEFAULT_MIN_GAMES = 1;

const ICONS = { TOP: 'top', JUNGLE: 'jungle', MIDDLE: 'middle', BOTTOM: 'bottom', UTILITY: 'utility' };

const store = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch { /* this run only */ } },
};

/** What was typed or saved as a whole number in range, or null if it isn't one. */
function parseMinGames(value) {
    const text = String(value ?? '').trim();
    const n = Math.round(Number(text));
    if (!text || !Number.isFinite(n)) return null;
    return Math.max(MIN_GAMES_LOW, Math.min(MIN_GAMES_HIGH, n));
}

let minGames = parseMinGames(store.get(MIN_GAMES_KEY)) ?? DEFAULT_MIN_GAMES;
let hideOnce = store.get(HIDE_KEY) !== '0';

/** The two controls are separate; a champion has to pass both. */
const gamesNeeded = (min, hidePlayedOnce) => Math.max(min, hidePlayedOnce ? 2 : 1);

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Win rate on the shared colour scale; faded under LOW_SAMPLE games. */
function wr(row, digits = 0) {
    if (!row.games) return '<b class="rp-wr">–</b>';
    const low = row.games < LOW_SAMPLE;
    return `<b class="rp-wr${low ? ' is-low' : ''}" style="color:${wrTextColor(row.winRate)}"${low ? ` title="Only ${plural(row.games, 'game')}"` : ''}>${(row.winRate * 100).toFixed(digits)}%</b>`;
}

const record = row => `<span class="rp-record">${row.wins}–${row.losses}</span>`;

function championRow(c, i) {
    return `
        <li class="rp-champ">
            <span class="rp-pos">${i + 1}</span>
            <img class="ch-icon" src="${escapeHtml(getChampionIcon(c.champion))}" alt="" onerror="this.style.visibility='hidden'">
            <span class="rp-name">${escapeHtml(c.champion)}</span>
            ${record(c)}
            ${wr(c)}
        </li>`;
}

/** Why the list is shorter than five, so a gap never looks like a bug. */
function shortListNote(role) {
    const found = role.champions.length;
    if (!role.games || found >= TOP_CHAMPIONS) return '';
    const least = gamesNeeded(minGames, hideOnce);
    if (least === 1) return `<p class="rp-note">You've only played ${plural(found, 'champion')} here.</p>`;
    const need = `${least}+ games`;
    return `<p class="rp-note">${found ? `Only ${plural(found, 'champion')} with ${need} here.` : `No champion with ${need} here.`}</p>`;
}

function roleCard(role, i) {
    return `
        <article class="rp-card">
            <header class="rp-head">
                <span class="rp-pos">${role.games ? i + 1 : '–'}</span>
                <img class="rb-icon" alt="" src="https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-champ-select/global/default/svg/position-${ICONS[role.role]}.svg">
                <h3 class="rp-role">${escapeHtml(role.label)}</h3>
                ${record(role)}
                ${wr(role, 1)}
            </header>
            ${role.modes.length ? `<div class="rp-modes">${role.modes.map(m => `
                <span class="rp-mode" title="${escapeHtml(m.label)}: ${m.wins} won, ${m.losses} lost">${escapeHtml(m.label)} ${wr(m)} ${record(m)}</span>`).join('')}
            </div>` : ''}
            ${role.champions.length ? `<ol class="rp-champs">${role.champions.map(championRow).join('')}</ol>` : ''}
            ${role.games ? shortListNote(role) : '<p class="rp-note">No games in this role with the current filters.</p>'}
        </article>`;
}

/** Show the current setting; leaves the box alone while it is being typed in. */
function syncControls() {
    const [check, slider, box] = ['rolesHideOnce', 'rolesMinSlider', 'rolesMinGames'].map(id => document.getElementById(id));
    // From 2 games up the slider already hides champions played once
    check.disabled = minGames > 1;
    check.checked = hideOnce || minGames > 1;
    check.closest('label').title = minGames > 1
        ? `Champions played once are already hidden: the minimum is ${minGames} games`
        : 'Hides champions with a single game, like 1–0, which always show 100% or 0%. The role win rates still count every game.';
    slider.value = minGames;
    if (document.activeElement !== box) box.value = minGames;
}

function wire() {
    const box = document.getElementById('rolesMinGames');
    if (!box || box.dataset.wired) return;
    box.dataset.wired = '1';

    document.getElementById('rolesHideOnce').addEventListener('change', (e) => {
        hideOnce = e.target.checked;
        store.set(HIDE_KEY, hideOnce ? '1' : '0');
        openRolesPanel();
    });
    const setMin = (n) => {
        minGames = n;
        store.set(MIN_GAMES_KEY, String(n));
        openRolesPanel();
    };
    document.getElementById('rolesMinSlider').addEventListener('input', e => setMin(Number(e.target.value)));

    // Applied on Enter or when leaving the box; Escape puts the value back
    box.addEventListener('change', () => {
        const n = parseMinGames(box.value) ?? minGames;
        box.value = n;
        setMin(n);
    });
    box.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') box.blur();
        if (e.key === 'Escape') { box.value = minGames; box.blur(); }
    });
}

/** Called by switchTopTab('roles'), and when the filters change. */
function openRolesPanel() {
    const host = document.getElementById('rolesList');
    if (!host) return;
    wire();
    syncControls();
    const games = window.championPoolMatches || [];
    if (!games.length) {
        host.innerHTML = '<div class="tm-empty">No games with the current filters.</div>';
        return;
    }
    host.innerHTML = roleWinRates(games, { minGames: gamesNeeded(minGames, hideOnce), limit: TOP_CHAMPIONS }).map(roleCard).join('');
}

window.openRolesPanel = openRolesPanel;

module.exports = { openRolesPanel, parseMinGames, gamesNeeded };
