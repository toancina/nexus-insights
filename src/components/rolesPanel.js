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
const MIN_GAMES_CHOICES = [1, 3, 5, 10, 20];
const DEFAULT_MIN_GAMES = 10;

const ICONS = { TOP: 'top', JUNGLE: 'jungle', MIDDLE: 'middle', BOTTOM: 'bottom', UTILITY: 'utility' };

let minGames = (() => {
    try {
        const saved = Number(localStorage.getItem(MIN_GAMES_KEY));
        return MIN_GAMES_CHOICES.includes(saved) ? saved : DEFAULT_MIN_GAMES;
    } catch { return DEFAULT_MIN_GAMES; }
})();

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
    const need = `${minGames}+ ${minGames === 1 ? 'game' : 'games'}`;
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

function wire() {
    const select = document.getElementById('rolesMinGames');
    if (!select || select.dataset.wired) return;
    select.dataset.wired = '1';
    select.innerHTML = MIN_GAMES_CHOICES
        .map(n => `<option value="${n}">${n === 1 ? 'Any number of games' : `At least ${n} games`}</option>`).join('');
    select.value = String(minGames);
    select.addEventListener('change', () => {
        minGames = Number(select.value);
        try { localStorage.setItem(MIN_GAMES_KEY, String(minGames)); } catch { /* this run only */ }
        openRolesPanel();
    });
}

/** Called by switchTopTab('roles'), and when the filters change. */
function openRolesPanel() {
    const host = document.getElementById('rolesList');
    if (!host) return;
    wire();
    const games = window.championPoolMatches || [];
    if (!games.length) {
        host.innerHTML = '<div class="tm-empty">No games with the current filters.</div>';
        return;
    }
    host.innerHTML = roleWinRates(games, { minGames, limit: TOP_CHAMPIONS }).map(roleCard).join('');
}

window.openRolesPanel = openRolesPanel;

module.exports = { openRolesPanel };
