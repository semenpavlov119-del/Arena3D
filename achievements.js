// Local-file fallback for browsers that restrict fetching adjacent files.
const achievementFallback = "«Коллекционер отчивок» — Выполнить все достижения.\r\n«Пацифист на минуту» — Продержаться целую минуту в активном бою, делая упор только на увороты и позицию.\r\n«Ни капли впустую» — Завершить бой с высокой точностью попаданий (например, выше 65–70%).\r\n«Хирург» — Сделать 25 точных попаданий/хедшотов подряд или за один раунд.\r\n\r\n«Снайперская дуэль» — Снять дальнюю цель с максимальной дистанции.\r\n«На волоске» — Выжить в бою, имея меньше 10% здоровья в критический момент, и победить.\r\n«Ветеран операции» — Завершить кампанию на стандартной сложности.\r\n\r\n«Стальные нервы» — Завершить кампанию на повышенной сложности\r\n«Турист арены» — Сыграть хотя бы один матч или миссию на каждой карте.\r\n«Охотник на элиту» — Суммарно устранить 100 командиров, эгид или смотрителей.\r\n\r\n«Призрачная охота» — Уничтожить 50 невидимок и самозванцев.\r\n«Пространственный сбой» — Выжить под воздействием искривителя и устранить его до конца аномалии.\r\n«За спину!» — Обойти щитоносца с фланга или тыла и нанести критический урон.\r\n\r\n«Сейсмический удар» — Прервать атаку землероя или добить его сразу после выхода из-под земли.\r\n«Массовая зачистка» — Уничтожить 5 и более врагов одной гранатой, взрывом или серией быстрых попаданий.\r\n«Вечный двигатель» — Совершить длинную серию устранений без перерыва между фрагами.\r\n«Маятник меткости» — Сделать 3 хедшота за 3 секунды подряд.\r\n«Мастер режима» — Суммарно совершить 250 хедшотов в режиме «Только хедшоты».\r\n«Только в голову» — Завершить матч или волну в режиме «Только хедшоты».\r\n\r\n«Калибровка черепа» — Совершить 10 хедшотов подряд без единого промаха или попадания в корпус.\r\n«Холодный протокол пройден» — Полностью пройти кампанию с включённым модификатором «Только хедшоты».\r\n«Первый час» — Провести в боях или миссиях суммарно 1 час.\r\n«Десять часов на прицеле» — Провести в игре суммарно 10 часов.\r\n\r\n«Марафонец» — Провести в одной сессии или за один день непрерывной игры заданное время (например, 2–3 часа).\r\n\r\n«Ветеран эфира» — Наиграть суммарно 25–50 часов (хорошая «долгая» цель для самых увлечённых игроков).\r\n«Бессмертный» — Пережить 99 волн необычным способом.";
const achievementNames = {
  "all": "Коллекционер отчивок",
  "peace": "Пацифист на минуту",
  "accuracy": "Ни капли впустую",
  "surgeon": "Хирург",
  "sniper": "Снайперская дуэль",
  "clutch": "На волоске",
  "campaign": "Ветеран операции",
  "hard": "Стальные нервы",
  "tourist": "Турист арены",
  "elite": "Охотник на элиту",
  "ghosts": "Призрачная охота",
  "rift": "Пространственный сбой",
  "flank": "За спину!",
  "seismic": "Сейсмический удар",
  "sweep": "Массовая зачистка",
  "streak": "Вечный двигатель",
  "pendulum": "Маятник меткости",
  "master": "Мастер режима",
  "only": "Только в голову",
  "calibration": "Калибровка черепа",
  "protocol": "Холодный протокол пройден",
  "hour": "Первый час",
  "ten": "Десять часов на прицеле",
  "marathon": "Марафонец",
  "veteran": "Ветеран эфира",
  "immortal": "Бессмертный"
  ,"invasion_node": "Первый узел"
  ,"invasion_win": "Защитник карты"
  ,"invasion_hard": "Неприступный"
};

const awards = (() => {
    const key = 'arena.achievements.v1';
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(key)) || {}; } catch {}
    const stats = Object.assign({ unlocked: [], maps: [], elite: 0, ghosts: 0, heads: 0, seconds: 0 }, saved);
    const save = () => { try { localStorage.setItem(key, JSON.stringify(stats)); } catch {} };
    const parse = text => Array.from(text.matchAll(/^\s*«([^»]+)»\s*—\s*(.+)$/gm), m => [m[1], m[2].trim()]);
    let rows = parse(achievementFallback);
    const invasionRows = [
        ['Первый узел','Активировать энергетический узел во Вторжении.'],
        ['Защитник карты','Победить финального босса во Вторжении.'],
        ['Неприступный','Пройти Вторжение на высокой сложности.']
    ];
    const invasionEnglish = {
        'Первый узел':['First Node','Activate an energy node in Invasion.'],
        'Защитник карты':['Map Defender','Defeat the final boss in Invasion.'],
        'Неприступный':['Unyielding','Complete Invasion on hard difficulty.']
    };
    rows.push(...invasionRows);
    let elapsed = 0, session = 0, nextSave = 10, round, toastTimer;
    let fullCampaign = false;
    function reset() {
        round = { shots: 0, hits: 0, heads: 0, chain: 0, recentHeads: [], recentKills: [], streak: 0, lastKill: -Infinity, peace: 0, critical: false };
    }
    reset();
    function unlock(id) {
        const name = achievementNames[id];
        if (stats.unlocked.includes(name)) return;
        stats.unlocked.push(name);
        save();
        const toast = document.getElementById('award-toast');
        toast.textContent = '🏆 ' + name;
        clearTimeout(toastTimer);
        toast.hidden = false;
        toastTimer = setTimeout(() => toast.hidden = true, 3500);
        if (id !== 'all' && rows.every(([n]) => n === achievementNames.all || stats.unlocked.includes(n))) unlock('all');
    }
    function render() {
        const list = document.getElementById('award-list');
        list.replaceChildren();
        const count = rows.filter(([name]) => stats.unlocked.includes(name)).length;
        document.getElementById('award-title').textContent = (document.documentElement.lang === 'en' ? 'Achievements' : 'Достижения') + ' · ' + count + ' / ' + rows.length;
        for (const [name, description] of rows) {
            const row = document.createElement('p'), title = document.createElement('strong');
            const translated = document.documentElement.lang === 'en' ? invasionEnglish[name] : null;
            title.textContent = (stats.unlocked.includes(name) ? '🏆 ' : '◇ ') + (translated?.[0] || name);
            row.append(title, document.createElement('br'), translated?.[1] || description);
            list.append(row);
        }
    }
    if (location.protocol !== 'file:') fetch('Достижения.txt', {cache:'no-cache'}).then(r => r.ok ? r.text() : '').then(text => {
        const entries = parse(text);
        if (entries.length) { rows = [...entries, ...invasionRows]; render(); }
    }).catch(() => {});
    const dialog = document.getElementById('awards-dialog');
    document.getElementById('show-awards').onclick = () => { render(); dialog.showModal(); };
    document.getElementById('close-awards').onclick = () => dialog.close();
    window.addEventListener('pagehide', save);
    return {
        reset,
        campaign(start) { fullCampaign = start === 0; },
        finishCampaign() {
            if (!fullCampaign) return;
            if (difficulty === 'medium') unlock('campaign');
            if (difficulty === 'hard') unlock('hard');
            if (headshotOnlyMode) unlock('protocol');
        },
        attack() { round.peace = 0; },
        shot() { round.peace = 0; round.shots++; },
        hit(head) {
            round.hits++;
            if (!head) { round.chain = 0; round.recentHeads = []; return; }
            if (++round.heads >= 25) unlock('surgeon');
            if (++round.chain >= 10) unlock('calibration');
            round.recentHeads = round.recentHeads.filter(t => elapsed-t <= 3);
            round.recentHeads.push(elapsed);
            if (round.recentHeads.length >= 3) unlock('pendulum');
            if (headshotOnlyMode && ++stats.heads >= 250) unlock('master');
        },
        miss() { round.chain = 0; round.recentHeads = []; },
        unlock,
        critical() { round.critical = true; },
        win() {
            if (!player1.alive) return;
            if (round.critical) unlock('clutch');
            if (round.shots && round.hits / round.shots > .7) unlock('accuracy');
            if (headshotOnlyMode) unlock('only');
        },
        kill(d) {
            if (['commander','aegis','warden'].includes(d.bossType) && ++stats.elite >= 100) unlock('elite');
            if ((d.isInvisible || d.bossType === 'impostor') && ++stats.ghosts >= 50) unlock('ghosts');
            if (d.bossType === 'rift' && d.playerInPulse && d.pulseStrength > 0) unlock('rift');
            if (d.bossType === 'burrower' && d.justEmerged && d.abilityTimer >= 5) unlock('seismic');
            round.recentKills = round.recentKills.filter(t => elapsed-t <= 3);
            round.recentKills.push(elapsed);
            if (round.recentKills.length >= 5) unlock('sweep');
            round.streak = elapsed-round.lastKill <= 3 ? round.streak+1 : 1;
            round.lastKill = elapsed;
            if (round.streak >= 10) unlock('streak');
        },
        tick(dt) {
            if (document.hidden || !player1.alive) return;
            elapsed += dt; session += dt; stats.seconds += dt;
            if (!stats.maps.includes(currentMapId)) {
                stats.maps.push(currentMapId); save();
                if ([...document.querySelectorAll('.map-btn[data-map]')].every(b => stats.maps.includes(b.dataset.map))) unlock('tourist');
            }
            round.peace = enemies.length ? round.peace + dt : 0;
            if (round.peace >= 60) unlock('peace');
            if (stats.seconds >= 3600) unlock('hour');
            if (stats.seconds >= 36000) unlock('ten');
            if (stats.seconds >= 90000) unlock('veteran');
            if (session >= 7200) unlock('marathon');
            if (elapsed >= nextSave) { save(); nextSave = elapsed + 10; }
        }
    };
})();
