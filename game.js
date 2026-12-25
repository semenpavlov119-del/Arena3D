let ysdk = null;
let yandexPlayer = null;
let yandexPlayerInitialization = Promise.resolve();
let yandexGameReadySent = false;
let yandexGameplayActive = false;
let yandexPlatformPaused = false;
let resumeAfterYandexPlatformPause = false;

async function initYandexSDK() {
    ysdk = await (window.yandexSdkPromise || YaGames.init());
    if (!ysdk) throw new Error('Yandex Games SDK loader is unavailable');
    setupYandexLifecycleEvents();
    applyYandexLanguage();
    yandexPlayerInitialization = initYandexPlayer();
    console.log("Yandex SDK initialized");
}

function applyYandexLanguage() {
    // https://yandex.ru/dev/games/doc/ru/sdk/sdk-environment — ysdk.environment.i18n.lang
    // отдаёт код интерфейса Яндекс Игр в формате ISO 639-1. Обязательное требование
    // модерации: определять язык на старте (см. requirements/2/14), а не в процессе игры —
    // поэтому applyYandexLanguage() вызывается синхронно внутри initYandexSDK(),
    // до showMenu()/bootGame().
    const platformLanguage = String(ysdk?.environment?.i18n?.lang || '').toLowerCase();
    // Для языков, которых нет в I18N, но чья аудитория чаще понимает русский
    // (страны СНГ), используем 'ru' как резервный язык вместо 'en'.
    const russianFallbackLanguages = ['az', 'be', 'hy', 'ka', 'kk', 'ky', 'ru', 'tg', 'tt', 'uk', 'uz'];
    currentLang = Object.prototype.hasOwnProperty.call(I18N, platformLanguage)
        ? platformLanguage
        : (russianFallbackLanguages.includes(platformLanguage) ? 'ru' : 'en');
    console.log(`Yandex SDK language autodetect: platform="${platformLanguage || 'unknown'}" -> currentLang="${currentLang}"`);
    applyLanguage();
}

async function initYandexPlayer() {
    if (!ysdk?.getPlayer) return;
    try {
        yandexPlayer = await ysdk.getPlayer();
        await loadYandexPlayerProgress();
    } catch (error) {
        yandexPlayer = null;
        console.warn('Yandex Player is unavailable; local progress will be used', error);
    }
}

function setupYandexLifecycleEvents() {
    if (typeof ysdk?.on !== 'function') return;
    ysdk.on('game_api_pause', handleYandexPlatformPause);
    ysdk.on('game_api_resume', handleYandexPlatformResume);
}

function handleYandexPlatformPause() {
    if (yandexPlatformPaused) return;
    yandexPlatformPaused = true;
    resumeAfterYandexPlatformPause = gameState === 'playing';
    mouseHeld1 = false;
    pauseAllMusic();

    if (resumeAfterYandexPlatformPause) {
        setGameState('paused', false);
        pauseMenu.classList.remove('menu-hidden');
        yandexGameplayActive = false;
        document.exitPointerLock?.();
    }
}

function handleYandexPlatformResume() {
    if (!yandexPlatformPaused) return;
    yandexPlatformPaused = false;

    if (resumeAfterYandexPlatformPause && gameState === 'paused' && !document.hidden && !operation?.afterChoice) {
        setGameState('playing', false);
        pauseMenu.classList.add('menu-hidden');
        yandexGameplayActive = true;
        resumeGameMusic();
    }
    resumeAfterYandexPlatformPause = false;
    resumeMenuMusic();
}

function notifyYandexGameReady() {
    if (yandexGameReadySent || !ysdk?.features?.LoadingAPI) return;
    try {
        ysdk.features.LoadingAPI.ready();
        yandexGameReadySent = true;
    } catch (error) {
        console.error('Failed to send Yandex Game Ready event', error);
    }
}

function setYandexGameplayActive(isActive) {
    if (yandexGameplayActive === isActive || !ysdk?.features?.GameplayAPI) return;
    try {
        if (isActive) ysdk.features.GameplayAPI.start();
        else ysdk.features.GameplayAPI.stop();
        yandexGameplayActive = isActive;
    } catch (error) {
        console.error(`Failed to send Yandex Gameplay ${isActive ? 'start' : 'stop'} event`, error);
    }
}

function waitForSplashToBecomeInteractive() {
    const splash = document.getElementById('splash-screen');
    if (!splash || splash.dataset.ready === 'true' || splash.style.display === 'none') {
        return Promise.resolve();
    }
    return new Promise(resolve => {
        document.addEventListener('game-splash-ready', resolve, { once: true });
    });
}

// ==================== Локализация (RU / EN) ====================
const I18N = {
    ru: {
        page_title: '3D FPS – Арена',
        menu_title: 'АРЕНА',
        lang_label: 'Язык',
        diff_label: 'Сложность',
        diff_easy: 'Лёгкий',
        diff_medium: 'Средний',
        diff_hard: 'Сложный',
        headshot_mode_label: 'Спец-режим',
        headshot_mode_btn: '🎯 Только хэдшоты',
        headshot_mode_hint: 'Хардкор: только пистолет, боссы не спавнятся, засчитываются только хэдшоты',
        headshot_mode_locked_hint: 'Заблокировано: пройдите кампанию или продержитесь 10 волн в одиночной игре',
        headshot_mode_best_wave: 'лучшая волна',
        headshot_mode_unlocked: '🎯 Режим "Только хэдшоты" разблокирован!',
        btn_solo: 'Одиночная игра',
        btn_invasion: 'Вторжение', invasion_floor: n => `Этаж ${n}`, invasion_total: 'Вторжение', invasion_target: (n,m) => `Узел ${n} · ${m} м`, invasion_boss_target: m => `Босс · ${m} м`, invasion_node: 'E — очистить энергетический узел', invasion_respawn: n => `Возрождение через ${n} с`, invasion_boss: 'Босс!', invasion_points: n => `Точек: ${n}`, invasion_win: 'Вторжение отражено!', invasion_loss: 'Карта захвачена',
        btn_campaign: 'Кампания',
        btn_tutorial: 'Обучение',
        btn_pvp: 'Дуэль (1x1)',
        net_server: 'Через сервер',
        net_lan: 'По Wi-Fi без интернета',
        btn_network: 'Сетевая игра',
        btn_basedefense: 'Защита базы',
        btn_controls: 'Управление',
        btn_settings: 'Настройки',
        btn_achievements: '🏆 Достижения',
        btn_credits: 'Авторы и лицензии',
        settings_title: 'НАСТРОЙКИ',
        crosshair_title: 'Прицел',
        crosshair_shape: 'Форма',
        crosshair_cross: 'Крест',
        crosshair_dot: 'Точка',
        crosshair_circle: 'Кольцо',
        crosshair_color: 'Цвет',
        crosshair_size: 'Размер',
        crosshair_reset: 'Сбросить прицел',
        music_volume_label: 'Громкость музыки',
        sound_effects_label: 'Звуковые эффекты',
        sound_on: 'ВКЛ',
        sound_off: 'ВЫКЛ',
        network_title: 'СЕТЕВАЯ ИГРА',
        net_match_mode: 'Режим комнаты',
        net_mode_duel: 'Дуэль (1×1)',
        net_mode_defense: 'Вдвоём · Защита базы',
        net_mode_campaign: 'Вдвоём · Кампания',
        net_mode_waves: 'Вдвоём · Бесконечные волны',
        net_room_map: name => `Карта: ${name}`,
        net_rounds: 'Раундов',
        net_round_custom: 'Своё число',
        net_round_invalid: 'Укажи целое число раундов от 1 до 99.',
        net_round_score: (round, total, own, other) => `Раунд ${round}/${total} · Вы ${own} : ${other} Соперник`,
        net_round_won: 'Раунд выигран',
        net_round_lost: 'Раунд проигран',
        net_round_draw: 'Ничья в раунде · Переигровка',
        net_match_won: 'Дуэль выиграна!',
        net_match_lost: 'Дуэль проиграна',
        net_match_draw: 'Дуэль завершилась вничью',
        net_team_lost: 'Команда выбыла',
        net_defense_won: 'База защищена!',
        net_mission_progress: (stage, total, map) => `Миссия ${stage}/${total} · ${map}`,
        net_wave_progress: (wave, limit, enemies) => `Волна ${wave}${limit ? '/' + limit : ''} · Врагов осталось: ${enemies}`,
        net_wait_revive: 'Возвращение в следующей волне, если напарник выживет',
        net_completed_waves: n => `Пройдено волн: ${n}`,
        net_wait_for_player: 'Ждём второго игрока…',
        net_joined_player: 'Второй игрок подключился.',
        btn_net_host: 'Создать комнату',
        btn_net_join: 'Подключиться',
        net_room_code_label: 'Код комнаты (отправь другу):',
        net_waiting: 'Ждём второго игрока…',
        net_no_module: 'Не удалось загрузить сетевой модуль. Проверь подключение к интернету.',
        net_enter_code: 'Введи код комнаты',
        net_creating_room: 'Создаём комнату...',
        net_room_created: 'Комната создана. Жди подключения соперника...',
        net_connecting: 'Подключаемся...',
        net_error: (e) => `Ошибка сети: ${e}`,
        net_conn_error: (e) => `Ошибка соединения: ${e}`,
        net_opponent_connected: 'Соперник подключён! Запускаем игру...',
        net_code_copied: 'Код скопирован!',
        net_opponent_left: 'Второй игрок отключился',
        net_you_died_respawn: 'Вы погибли! Возрождение через 2 сек...',
        net_you_destroyed_opponent: 'Вы уничтожили соперника!',
        net_you_win_duel: 'Победа! Вы выиграли дуэль!',
        map_select_title: 'ВЫБОР КАРТЫ',
        map_forest: 'Лес',
        map_shifting_maze: 'Живой лабиринт',
        maze_layer_names: ['Нижний ярус','Средний ярус','Верхний ярус'],
        maze_rope: direction => 'E · Канат ' + direction,
        maze_shift: seconds => 'Смена стен через ' + seconds + ' с',
        map_ruins: 'Руины',
        map_castle: 'Замок',
        map_city: 'Город',
        map_roofs: 'Крыши города',
        map_powerplant: 'Электростанция',
        map_factory: 'Завод',
        map_canyon: 'Каньон',
        map_arctic: 'Арктическая база',
        map_harbor: 'Портовый терминал',
        map_skyscraper: 'Небоскрёб', map_reactor_core: 'Ядро', map_dark_bay: 'Тёмный отсек',
        map_relay: 'Подземный узел связи', map_crossing: 'Переправа', map_greenhouse: 'Изумрудная оранжерея', map_aurora_9: 'Орбитальный док «Аврора-9»', map_sky_islands: 'Небесные острова', map_sky_hazard_deck: 'Техническая палуба',
        map_announce: (name) => `Карта: ${name}`,
        map_backstage: 'Закулисье',
        backstage_explore: 'Закулисье · найди источник шума',
        backstage_form: (index, total, name) => `Двойник · ${index}/${total} · ${name}`,
        backstage_regular: ['Пришелец', 'Снайпер', 'Камикадзе', 'Мимик-аптечка', 'Мимик-ящик', 'Невидимка', 'Щитоносец', 'Дрон-медик'],
        backstage_victory: 'Двойник побеждён · пережито 99 волн',
        fall_death_title: 'ВЫ СОРВАЛИСЬ В ПРОПАСТЬ',
        pause_title: 'ПАУЗА',
        btn_resume: 'Продолжить',
        btn_quit: 'Главное меню',
        controls_title: 'УПРАВЛЕНИЕ',
        panel_title: 'Панель кнопок',
        panel_auto: 'Автоматически',
        panel_on: 'Показывать',
        panel_off: 'Скрывать',
        layout_edit: 'Настроить кнопки',
        layout_move: 'Движение',
        layout_hint: 'Перетащи кнопку на удобное место',
        layout_control: 'Кнопка',
        layout_size: 'Размер',
        layout_opacity: 'Видимость',
        layout_reset: 'Сбросить',
        layout_cancel: 'Отмена',
        layout_save: 'Сохранить',
        touch_guide: 'Памятка',
        touch: {
            tutorial_step_move: 'Двигай стик слева. Проведи пальцем по арене для обзора.',
            tutorial_step_sprint: 'Отклони стик до края, чтобы побежать.',
            tutorial_step_jump: 'Коснись «Прыжок».',
            tutorial_step_shoot: 'Коснись «Огонь».',
            tutorial_step_reload: 'Коснись «Зарядить».',
            tutorial_step_switch: 'Коснись «Оружие».',
            tutorial_step_grenade: 'Коснись «Граната».',
            tutorial_step_pickup: 'Подойди к аптечке и коснись «Действие».',
            tutorial_step_done: 'Обучение пройдено! Открой паузу, чтобы выйти в меню.',
            pickup_hint1: 'Коснись «Действие», чтобы подобрать',
        },
        touch_help: 'Двигай стик слева. У края стика персонаж бежит. Веди пальцем по экрану для обзора. Можно целиться, удерживая «Огонь».',
        touch_weapon: 'Оружие',
        touch_KeyR: 'Зарядить',
        touch_KeyG: 'Граната',
        touch_scope: 'Прицел',
        touch_KeyE: 'Действие',
        touch_KeyX: 'Авиаудар',
        touch_Space: 'Прыжок',
        touch_fire: 'Огонь',
        controls_p1_title: 'Игрок 1 (WASD + мышь)',
        controls_p1_body: 'WASD – движение<br>Shift – бег<br>Мышь – обзор<br>ЛКМ – стрельба<br>ПКМ (удерживать) – оптика снайперской винтовки<br>R – перезарядка<br>G – граната<br>X – авиаудар<br>1–7 – оружие<br>E – подобрать<br>Пробел – прыжок<br>Ctrl – присед<br>Esc – пауза',
        controls_p2_title: 'Игрок 2 (клавиатура)',
        controls_p2_body: 'Стрелки – движение<br>NumPad 0 – стрельба<br>NumPad Enter – перезарядка<br>NumPad + – граната<br>NumPad / – авиаудар<br>NumPad 1–7 – оружие<br>NumPad - – подобрать<br>NumPad . – прыжок<br>Правый Ctrl – присед<br>NumPad 4/6 – поворот<br>NumPad 8/5 – вверх/вниз',
        btn_back: 'Назад',
        btn_restart: 'Начать заново',
        btn_new_map: 'Выбрать новую карту',
        btn_death_menu: 'Выйти в главное меню',
        label_health: '❤️ Здоровье',
        label_wave: '🌊 Волна',
        label_enemies: '👾 Врагов на карте:',
        label_base: '🏰 База',
        label_weapon: '🔫 Оружие',
        label_ammo: '🔫 Патроны',
        label_grenades: '💣 Гранаты',
        label_strikes: '🎯 Авиаудары',
        label_kills: '💀 Убийств',
        label_detector: '🔍 Детектор',
        hud2_player: 'ИГРОК 2 ❤️',
        pickup_hint1: 'Нажми E, чтобы подобрать',
        pickup_hint2: 'Нажми NumPad-, чтобы подобрать',
        canyon_layers:['Русло и грот','Подвесной мост','Дозорные площадки'],arctic_layers:['Ледяные тоннели','База','Метеопост'],relay_layers:['Архив','Узел связи','Посты операторов'],
        crossing_layers: ['Пристань','Дорога и КПП','Мостовая ферма'],
        greenhouse_layers: ['Корневые камеры','Теплицы','Подвесная тропа'],
        aurora_9_layers: ['Рубка корабля','Стыковочный зал','Грузовой трюм'],
        sky_islands_layers: ['Маяк','Поселение','Гроты'],
        sky_hazard_deck_layers: ['Антенная надстройка','Открытая палуба','Машинное отделение'],
        reactor_core_layers: ['Пост управления','Мостики реактора','Камера охлаждения'],
        dark_bay_layers: ['Караульные мостки','Контейнерный склад','Тайник'],
        harbor_layers: ['Кабина крана','Таможня и набережная','Трюм судна'],
        roof_layer_names: ['Технический этаж','Открытые крыши','Чердачные башни'],
        factory_layer_names: ['Ремонтные ямы','Сборочный цех','Мостовой кран'],
        plant_layer_names: ['Кабельный коллектор','Турбинный зал','Диспетчерская'],
        city_layer_names: ['Город · Канализация','Город · Улицы','Город · Квартиры'],
        ruins_layer_names: ['Руины · Раскопки','Руины · Двор','Руины · Храм'],
        forest_layer_names: ['Лес · Земля','Лес · Кроны','Лес · Шахта'],
        tower_floor_names: ['1 этаж · Офис','2 этаж · Переговорная','3 этаж · Дирекция'],
        minimap_label: 'Мини-карта с расположением врагов',
        detector_active: 'Активен',
        death_title_player: 'ВЫ ПОГИБЛИ',
        death_title_base: 'БАЗА УНИЧТОЖЕНА',
        death_kills: (n) => `Убийств: ${n}`,
        ghost_title: "Призрак забега",
        ghost_own: "Мой рекорд",
        ghost_friend: "Друг",
        ghost_off: "Скрыть",
        ghost_export: "Скачать рекорды",
        ghost_import: "Загрузить рекорды друга",
        ghost_empty: "Сначала заверши волну или миссию.",
        ghost_storage: "Хранилище браузера недоступно или заполнено.",
        ghost_loaded: "Рекорды друга загружены.",
        ghost_failed: "Не удалось загрузить файл рекордов.",
        boss_burrower: 'Землерой', boss_commander: 'Командир', boss_impostor: 'Самозванец', boss_aegis: 'Эгида · голубые ядра', boss_rift: 'Искривитель', boss_warden: 'Смотритель · поднимись на золотую платформу', warden_open: 'Смотритель · щит снят',
        wave_cleared: (n) => `Волна ${n} пройдена!`,
        next_wave_in: (s) => `Следующая волна через ${s}...`,
        player_killed: (k, v) => `Игрок ${k} убил Игрока ${v}!`,
        player_won: (k) => `Победил Игрок ${k}!`,
        campaign_complete: 'Кампания пройдена!',
        campaign_survive_done: 'Выживание завершено!',
        campaign_mission_line: (num, name) => `Миссия ${num}: ${name}`,
        campaign_unavailable: 'Кампания недоступна: файл level.json отсутствует или повреждён',
        tutorial_welcome: 'Добро пожаловать в обучение!',
        tutorial_progress: (cur, total) => `Шаг ${cur}/${total}. `,
        tutorial_step_move: 'Двигайтесь с помощью WASD. Посмотрите вокруг мышью.',
        tutorial_step_sprint: 'Зажмите Shift во время движения, чтобы побежать.',
        tutorial_step_jump: 'Нажмите Пробел, чтобы прыгнуть.',
        tutorial_step_shoot: 'Нажмите ЛКМ, чтобы выстрелить из пистолета.',
        tutorial_step_reload: 'Нажмите R, чтобы перезарядить оружие.',
        tutorial_step_switch: 'Нажмите 2, чтобы переключиться на другое оружие.',
        tutorial_step_grenade: 'Нажмите G, чтобы бросить гранату.',
        tutorial_step_pickup: 'Нажмите E, чтобы подобрать аптечку (она перед вами).',
        tutorial_step_done: 'Отлично! Теперь вы готовы к бою. Нажмите Esc, чтобы выйти в меню.',
        ammo_charges: (n) => `Заряды: ${n}`,
        weapons: {
            pistol: 'Пистолет', shotgun: 'Дробовик', rifle: 'Автомат', lmg: 'Пулемёт',
            sniper: 'Снайперская', plasma: 'Плазма', rocket: 'Ракетница', designator: 'Целеуказатель',
            flamethrower: 'Огнемёт', plasmagun: 'Плазмаган', minigun: 'Миниган', railgun: 'Рельсотрон'
        },
        missions: [
            { name: 'Миссия 1: Зачистка города', description: 'Убей 10 врагов в городских трущобах' },
            { name: 'Миссия 2: Лесная застава', description: 'Продержись 45 секунд в лесу' },
            { name: 'Миссия 3: Охота на снайперов', description: 'Уничтожь 3 снайперов среди руин' },
            { name: 'Миссия 4: Штурм замка', description: 'Убей 15 врагов, штурмуя осаждённый замок' },
            { name: 'Миссия 5: Диверсия на электростанции', description: 'Продержись 60 секунд на электростанции' },
            { name: 'Миссия 6: Снайперы завода', description: 'Уничтожь 5 снайперов на заводе' },
            { name: 'Миссия 7: Погоня по каньону', description: 'Убей 20 врагов в каньоне' },
            { name: 'Миссия 8: Схватка на крышах', description: 'Убей босса на крышах города' },
            { name: 'Миссия 9: Ледяной рубеж', description: 'Продержись 75 секунд на арктической базе' },
            { name: 'Миссия 10: Финальный бой', description: 'Убей босса в портовом терминале' },
            { name: 'Миссия 11: Радиомолчание', description: 'Зачисти узел связи и отряд Командира' }
        ],
        err_json_root: 'корень JSON должен быть объектом',
        err_player_spawn: 'не задана точка playerSpawn',
        err_enemy_spawns: 'нужна хотя бы одна точка enemySpawns',
        err_walls_array: 'поле walls должно быть массивом',
        err_enemy_coords: 'координаты enemySpawns должны быть числами',
        err_wall_fields: 'у каждой стены нужны числовые x, z, width, depth и height',
        err_http_notfound: (status) => `HTTP ${status}: файл не найден`
    },
    en: {
        page_title: '3D FPS – Arena',
        menu_title: 'ARENA',
        lang_label: 'Language',
        diff_label: 'Difficulty',
        diff_easy: 'Easy',
        diff_medium: 'Medium',
        diff_hard: 'Hard',
        headshot_mode_label: 'Special mode',
        headshot_mode_btn: '🎯 Headshots Only',
        headshot_mode_hint: 'Hardcore: pistol only, no bosses, only headshots count',
        headshot_mode_locked_hint: 'Locked: finish the campaign or survive 10 waves in Solo Game',
        headshot_mode_best_wave: 'best wave',
        headshot_mode_unlocked: '🎯 "Headshots Only" mode unlocked!',
        btn_solo: 'Solo Game',
        btn_invasion: 'Invasion', invasion_floor: n => `Floor ${n}`, invasion_total: 'Invasion', invasion_target: (n,m) => `Node ${n} · ${m} m`, invasion_boss_target: m => `Boss · ${m} m`, invasion_node: 'E — purge energy node', invasion_respawn: n => `Respawning in ${n}s`, invasion_boss: 'Boss!', invasion_points: n => `Nodes: ${n}`, invasion_win: 'Invasion repelled!', invasion_loss: 'Map overrun',
        btn_campaign: 'Campaign',
        btn_tutorial: 'Tutorial',
        btn_pvp: 'Duel (1x1)',
        net_server: 'Via server',
        net_lan: 'Local Wi-Fi (offline)',
        btn_network: 'Network Game',
        btn_basedefense: 'Base Defense',
        btn_controls: 'Controls',
        btn_settings: 'Settings',
        btn_achievements: '🏆 Achievements',
        btn_credits: 'Credits and licenses',
        settings_title: 'SETTINGS',
        crosshair_title: 'Crosshair',
        crosshair_shape: 'Shape',
        crosshair_cross: 'Cross',
        crosshair_dot: 'Dot',
        crosshair_circle: 'Ring',
        crosshair_color: 'Color',
        crosshair_size: 'Size',
        crosshair_reset: 'Reset crosshair',
        music_volume_label: 'Music volume',
        sound_effects_label: 'Sound effects',
        sound_on: 'ON',
        sound_off: 'OFF',
        network_title: 'NETWORK GAME',
        net_match_mode: 'Room mode',
        net_mode_duel: 'Duel (1v1)',
        net_mode_defense: 'Co-op · Base Defense',
        net_mode_campaign: 'Co-op · Campaign',
        net_mode_waves: 'Co-op · Endless Waves',
        net_room_map: name => `Map: ${name}`,
        net_rounds: 'Rounds',
        net_round_custom: 'Custom count',
        net_round_invalid: 'Enter a whole number of rounds from 1 to 99.',
        net_round_score: (round, total, own, other) => `Round ${round}/${total} · You ${own} : ${other} Opponent`,
        net_round_won: 'Round won',
        net_round_lost: 'Round lost',
        net_round_draw: 'Round drawn · Replay',
        net_match_won: 'Duel won!',
        net_match_lost: 'Duel lost',
        net_match_draw: 'Duel drawn',
        net_team_lost: 'Your team was eliminated',
        net_defense_won: 'Base defended!',
        net_mission_progress: (stage, total, map) => `Mission ${stage}/${total} · ${map}`,
        net_wave_progress: (wave, limit, enemies) => `Wave ${wave}${limit ? '/' + limit : ''} · Enemies left: ${enemies}`,
        net_wait_revive: 'Return next wave if your teammate survives',
        net_completed_waves: n => `Waves cleared: ${n}`,
        net_wait_for_player: 'Waiting for the second player…',
        net_joined_player: 'The second player joined.',
        btn_net_host: 'Create Room',
        btn_net_join: 'Join',
        net_room_code_label: 'Room code (send to your friend):',
        net_waiting: 'Waiting for the second player…',
        net_no_module: 'Could not load the network module. Check your internet connection.',
        net_enter_code: 'Enter room code',
        net_creating_room: 'Creating room...',
        net_room_created: 'Room created. Waiting for the second player…',
        net_connecting: 'Connecting...',
        net_error: (e) => `Network error: ${e}`,
        net_conn_error: (e) => `Connection error: ${e}`,
        net_opponent_connected: 'Opponent connected! Starting game...',
        net_code_copied: 'Code copied!',
        net_opponent_left: 'The other player disconnected',
        net_you_died_respawn: 'You died! Respawning in 2 sec...',
        net_you_destroyed_opponent: 'You destroyed your opponent!',
        net_you_win_duel: 'Victory! You won the duel!',
        map_select_title: 'SELECT MAP',
        map_forest: 'Forest',
        map_shifting_maze: 'Shifting Maze',
        maze_layer_names: ['Lower tier','Middle tier','Upper tier'],
        maze_rope: direction => 'E · Rope ' + direction,
        maze_shift: seconds => 'Walls shift in ' + seconds + ' s',
        map_ruins: 'Ruins',
        map_castle: 'Castle',
        map_city: 'City',
        map_roofs: 'City Rooftops',
        map_powerplant: 'Power Plant',
        map_factory: 'Factory',
        map_canyon: 'Canyon',
        map_arctic: 'Arctic Base',
        map_harbor: 'Harbor Terminal',
        map_skyscraper: 'Skyscraper', map_reactor_core: 'The Core', map_dark_bay: 'Dark Bay',
        map_relay: 'Underground Relay', map_crossing: 'The Crossing', map_greenhouse: 'Emerald Conservatory', map_aurora_9: 'Aurora-9 Orbital Dock', map_sky_islands: 'Sky Islands', map_sky_hazard_deck: 'Hazard Deck',
        map_announce: (name) => `Map: ${name}`,
        map_backstage: 'Backstage',
        backstage_explore: 'Backstage · find the source of the noise',
        backstage_form: (index, total, name) => `Doppelganger · ${index}/${total} · ${name}`,
        backstage_regular: ['Alien', 'Sniper', 'Kamikaze', 'Medkit Mimic', 'Crate Mimic', 'Invisible', 'Shieldbearer', 'Medic Drone'],
        backstage_victory: 'Doppelganger defeated · 99 waves survived',
        fall_death_title: 'YOU FELL INTO THE ABYSS',
        pause_title: 'PAUSED',
        btn_resume: 'Resume',
        btn_quit: 'Main Menu',
        controls_title: 'CONTROLS',
        panel_title: 'On-screen controls',
        panel_auto: 'Automatic',
        panel_on: 'Show',
        panel_off: 'Hide',
        layout_edit: 'Customize controls',
        layout_move: 'Move',
        layout_hint: 'Drag a control into position',
        layout_control: 'Control',
        layout_size: 'Size',
        layout_opacity: 'Opacity',
        layout_reset: 'Reset',
        layout_cancel: 'Cancel',
        layout_save: 'Save',
        touch_guide: 'Guide',
        touch: {
            tutorial_step_move: 'Move with the left stick. Drag across the arena to look around.',
            tutorial_step_sprint: 'Push the stick to its edge to sprint.',
            tutorial_step_jump: 'Tap Jump.',
            tutorial_step_shoot: 'Tap Fire.',
            tutorial_step_reload: 'Tap Reload.',
            tutorial_step_switch: 'Tap Weapon.',
            tutorial_step_grenade: 'Tap Grenade.',
            tutorial_step_pickup: 'Approach the medkit and tap Use.',
            tutorial_step_done: 'Training complete! Tap Pause to return to the menu.',
            pickup_hint1: 'Tap Use to pick up',
        },
        touch_help: 'Move with the left stick. Push to its edge to sprint. Drag to look around, or hold Fire and drag to aim.',
        touch_weapon: 'Weapon',
        touch_KeyR: 'Reload',
        touch_KeyG: 'Grenade',
        touch_scope: 'Scope',
        touch_KeyE: 'Use',
        touch_KeyX: 'Airstrike',
        touch_Space: 'Jump',
        touch_fire: 'Fire',
        controls_p1_title: 'Player 1 (WASD + mouse)',
        controls_p1_body: 'WASD – move<br>Shift – sprint<br>Mouse – look<br>LMB – shoot<br>Hold RMB – sniper scope<br>R – reload<br>G – grenade<br>X – airstrike<br>1–7 – weapons<br>E – pick up<br>Space – jump<br>Ctrl – crouch<br>Esc – pause',
        controls_p2_title: 'Player 2 (keyboard)',
        controls_p2_body: 'Arrows – move<br>NumPad 0 – shoot<br>NumPad Enter – reload<br>NumPad + – grenade<br>NumPad / – airstrike<br>NumPad 1–7 – weapons<br>NumPad - – pick up<br>NumPad . – jump<br>Right Ctrl – crouch<br>NumPad 4/6 – turn<br>NumPad 8/5 – up/down',
        btn_back: 'Back',
        btn_restart: 'Restart',
        btn_new_map: 'Choose a new map',
        btn_death_menu: 'Exit to main menu',
        label_health: '❤️ Health',
        label_wave: '🌊 Wave',
        label_enemies: '👾 Enemies on map:',
        label_base: '🏰 Base',
        label_weapon: '🔫 Weapon',
        label_ammo: '🔫 Ammo',
        label_grenades: '💣 Grenades',
        label_strikes: '🎯 Airstrikes',
        label_kills: '💀 Kills',
        label_detector: '🔍 Detector',
        hud2_player: 'PLAYER 2 ❤️',
        pickup_hint1: 'Press E to pick up',
        pickup_hint2: 'Press NumPad- to pick up',
        canyon_layers:['Riverbed','Suspension bridge','Lookouts'],arctic_layers:['Ice tunnels','Base','Weather station'],relay_layers:['Archive','Relay hall','Operator posts'],
        crossing_layers: ['Boat landing','Road and checkpoint','Bridge truss'],
        greenhouse_layers: ['Root chambers','Greenhouses','Canopy walk'],
        aurora_9_layers: ['Ship bridge','Docking hall','Cargo hold'],
        sky_islands_layers: ['Lighthouse','Settlement','Grottoes'],
        sky_hazard_deck_layers: ['Antenna structure','Open deck','Engine room'],
        reactor_core_layers: ['Control station','Reactor gangways','Cooling chamber'],
        dark_bay_layers: ['Guard catwalks','Container warehouse','Smugglers’ cache'],
        harbor_layers: ['Crane cab','Customs and quay','Cargo hold'],
        roof_layer_names: ['Service floor','Open rooftops','Attic towers'],
        factory_layer_names: ['Service pits','Assembly hall','Bridge crane'],
        plant_layer_names: ['Cable tunnel','Turbine hall','Control gallery'],
        city_layer_names: ['City · Sewers','City · Streets','City · Apartments'],
        ruins_layer_names: ['Ruins · Excavation','Ruins · Courtyard','Ruins · Temple'],
        forest_layer_names: ['Forest · Ground','Forest · Canopy','Forest · Mine'],
        tower_floor_names: ['Floor 1 · Offices','Floor 2 · Meeting room','Floor 3 · Executive suite'],
        minimap_label: 'Minimap showing enemy positions',
        detector_active: 'Active',
        death_title_player: 'YOU DIED',
        death_title_base: 'BASE DESTROYED',
        death_kills: (n) => `Kills: ${n}`,
        ghost_title: "Run ghost",
        ghost_own: "Personal best",
        ghost_friend: "Friend",
        ghost_off: "Hide",
        ghost_export: "Download records",
        ghost_import: "Load friend’s records",
        ghost_empty: "Finish a wave or mission first.",
        ghost_storage: "Browser storage is full or unavailable.",
        ghost_loaded: "Friend’s records loaded.",
        ghost_failed: "Could not import records.",
        boss_burrower: 'Burrower', boss_commander: 'Commander', boss_impostor: 'Impostor', boss_aegis: 'Aegis · cyan cores', boss_rift: 'Rift Weaver', boss_warden: 'Warden · reach the gold platform', warden_open: 'Warden · shield down',
        wave_cleared: (n) => `Wave ${n} cleared!`,
        next_wave_in: (s) => `Next wave in ${s}...`,
        player_killed: (k, v) => `Player ${k} killed Player ${v}!`,
        player_won: (k) => `Player ${k} wins!`,
        campaign_complete: 'Campaign complete!',
        campaign_survive_done: 'Survival complete!',
        campaign_mission_line: (num, name) => `Mission ${num}: ${name}`,
        campaign_unavailable: 'Campaign unavailable: level.json file is missing or corrupted',
        tutorial_welcome: 'Welcome to the tutorial!',
        tutorial_progress: (cur, total) => `Step ${cur}/${total}. `,
        tutorial_step_move: 'Move with WASD. Look around with the mouse.',
        tutorial_step_sprint: 'Hold Shift while moving to sprint.',
        tutorial_step_jump: 'Press Space to jump.',
        tutorial_step_shoot: 'Press LMB to fire the pistol.',
        tutorial_step_reload: 'Press R to reload your weapon.',
        tutorial_step_switch: 'Press 2 to switch to another weapon.',
        tutorial_step_grenade: 'Press G to throw a grenade.',
        tutorial_step_pickup: 'Press E to pick up the medkit (it\'s in front of you).',
        tutorial_step_done: 'Great! You\'re ready for combat now. Press Esc to return to the menu.',
        ammo_charges: (n) => `Charges: ${n}`,
        weapons: {
            pistol: 'Pistol', shotgun: 'Shotgun', rifle: 'Rifle', lmg: 'LMG',
            sniper: 'Sniper Rifle', plasma: 'Plasma', rocket: 'Rocket Launcher', designator: 'Designator',
            flamethrower: 'Flamethrower', plasmagun: 'Plasma Gun', minigun: 'Minigun', railgun: 'Railgun'
        },
        missions: [
            { name: 'Mission 1: City Cleanup', description: 'Kill 10 enemies in the city slums' },
            { name: 'Mission 2: Forest Outpost', description: 'Survive 45 seconds in the forest' },
            { name: 'Mission 3: Sniper Hunt', description: 'Destroy 3 snipers among the ruins' },
            { name: 'Mission 4: Castle Assault', description: 'Kill 15 enemies storming the besieged castle' },
            { name: 'Mission 5: Power Plant Sabotage', description: 'Survive 60 seconds at the power plant' },
            { name: 'Mission 6: Factory Snipers', description: 'Destroy 5 snipers at the factory' },
            { name: 'Mission 7: Canyon Chase', description: 'Kill 20 enemies in the canyon' },
            { name: 'Mission 8: Rooftop Showdown', description: 'Kill the boss on the city rooftops' },
            { name: 'Mission 9: Icy Frontier', description: 'Survive 75 seconds at the arctic base' },
            { name: 'Mission 10: Final Battle', description: 'Kill the boss at the harbor terminal' },
            { name: 'Mission 11: Radio Silence', description: 'Clear the relay station and the Commander’s squad' }
        ],
        err_json_root: 'the JSON root must be an object',
        err_player_spawn: 'playerSpawn point is missing',
        err_enemy_spawns: 'at least one enemySpawns point is required',
        err_walls_array: 'the walls field must be an array',
        err_enemy_coords: 'enemySpawns coordinates must be numbers',
        err_wall_fields: 'each wall needs numeric x, z, width, depth and height',
        err_http_notfound: (status) => `HTTP ${status}: file not found`
    }
};
const panelMode = document.getElementById('panel-mode');
try {
    const preference = localStorage.getItem('arena.panelMode');
    if (['on', 'off'].includes(preference)) panelMode.value = preference;
} catch {}
const coarsePointer = matchMedia('(any-pointer: coarse)');
let usedTouch = false;
function wantsTouchPanel() {
    return panelMode.value === 'on' || (panelMode.value === 'auto' &&
        (usedTouch || navigator.maxTouchPoints > 0 || coarsePointer.matches));
}
let touchMode = wantsTouchPanel();
let currentLang = 'en';
// Возвращает переведённую строку по ключу (поддерживает вложенные ключи через точку,
// например "weapons.pistol"), и вызывает значение как функцию, если оно является функцией.
function t(key, ...args) {
    if (touchMode && Object.prototype.hasOwnProperty.call(I18N[currentLang].touch, key)) return I18N[currentLang].touch[key];
    const parts = key.split('.');
    let node = I18N[currentLang];
    for (const p of parts) { if (node == null) break; node = node[p]; }
    if (node === undefined) { node = I18N.ru; for (const p of parts) { if (node == null) break; node = node[p]; } }
    return typeof node === 'function' ? node(...args) : node;
}
// Применяет текущий язык ко всей статичной разметке (меню, HUD-подписи, экраны) и,
// если игра уже идёт, обновляет зависящие от языка элементы HUD.
function applyLanguage() {
    document.title = t('page_title');
    document.documentElement.lang = currentLang;
    window.setSplashLanguage?.(currentLang);
    updateViewButton();
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const val = t(el.getAttribute('data-i18n'));
        if (typeof val === 'string' && val.indexOf('<') !== -1) el.innerHTML = val;
        else el.textContent = val;
    });
    document.querySelectorAll('[data-i18n-aria]').forEach(el => {
        el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
    });
    document.querySelectorAll('.diff-btn[data-lang]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.lang === currentLang);
    });
    if (typeof player1 !== 'undefined' && player1) player1.updateHUD();
    if (typeof player2 !== 'undefined' && player2) player2.updateHUD();
    if (typeof updateInvasionHUD === 'function') updateInvasionHUD();
    if (typeof refreshHeadshotModeLockUI === 'function') refreshHeadshotModeLockUI();
    if (typeof updateSoundSettingsUI === 'function') updateSoundSettingsUI();
    if (typeof operationCopy !== 'undefined') refreshCampaignMenu();
}

// ==================== DOM ====================
const getEl = (id) => document.getElementById(id);
const creditsDialog = getEl('credits-dialog');
getEl('btn-credits').addEventListener('click', () => creditsDialog.showModal());
const mainMenu = getEl('main-menu');
const pauseMenu = getEl('pause-menu');
const btnSolo = getEl('btn-solo');
const btnInvasion = getEl('btn-invasion');
const invasionHUD = getEl('invasion-hud');
const btnCampaign = getEl('btn-campaign');
const btnTutorial = getEl('btn-tutorial');

const btnBaseDefense = getEl('btn-basedefense');
const btnNetwork = getEl('btn-network');
const networkScreen = getEl('network-screen');
const networkStatus = getEl('network-status');
const btnNetHost = getEl('btn-net-host');
const netHostInfo = getEl('net-host-info');
const netRoomCode = getEl('net-room-code');
const netJoinInput = getEl('net-join-input');
const btnNetJoin = getEl('btn-net-join');
const btnNetworkBack = getEl('btn-network-back');
const mapSelectScreen = getEl('map-select-screen');
const btnMapBack = getEl('btn-map-back');
const mapButtons = document.querySelectorAll('.map-btn');
const btnControls = getEl('btn-controls');
const controlsScreen = getEl('controls-screen');
const btnControlsBack = getEl('btn-controls-back');
const btnSettingsMain = getEl('btn-settings-main');
const btnSettingsPause = getEl('btn-settings-pause');
const settingsScreen = getEl('settings-screen');
const btnSettingsBack = getEl('btn-settings-back');
const musicVolumeInput = getEl('music-volume');
const musicVolumeValue = getEl('music-volume-value');
const soundEffectsToggle = getEl('sound-effects-toggle');
const btnResume = getEl('btn-resume');
const btnQuit = getEl('btn-quit');
const announceEl = getEl('announce');
const deathScreen = getEl('death-screen');
const deathTitleEl = getEl('death-title');
const deathKills = getEl('death-kills');
const baseLabelEl = getEl('base-label');
const baseHealthEl = getEl('base-health');
const restartBtn = getEl('restart-btn');
const tutorialText = getEl('tutorial-text');
const bgMusic = getEl('bg-music');
const backstageMusic = getEl('backstage-music');
const doppelgangerMusic = getEl('doppelganger-music');
let gameMusic = bgMusic;
const menuMusic = getEl('menu-music');

// level.json, если он присутствует рядом с игрой, может переопределить геометрию
// арены и точки спавна для режима "Кампания". Но он необязателен: если файла нет
// или он повреждён, используется встроенный запасной уровень ниже, и все режимы
// (включая "Кампанию") работают без каких-либо внешних файлов.
const DEFAULT_LEVEL_DATA = {
    playerSpawn: { x: 0, z: 24, rotation: Math.PI },
    enemySpawns: [
        { x: 0, z: -30 }, { x: 28, z: -18 }, { x: -28, z: -18 },
        { x: 34, z: 10 }, { x: -34, z: 10 }, { x: 20, z: 32 },
        { x: -20, z: 32 }, { x: 0, z: -42 }, { x: 40, z: -34 }, { x: -40, z: -34 }
    ],
    walls: [
        { x: 10, z: -6, width: 3, height: 2.6, depth: 0.4, rotation: 0 },
        { x: -10, z: -6, width: 3, height: 2.6, depth: 0.4, rotation: 0 },
        { x: 0, z: -18, width: 6, height: 2.6, depth: 0.4, rotation: Math.PI / 2 },
        { x: 18, z: 4, width: 4, height: 2.6, depth: 0.4, rotation: 0.5 },
        { x: -18, z: 4, width: 4, height: 2.6, depth: 0.4, rotation: -0.5 },
        { x: 24, z: -24, width: 3.5, height: 2.6, depth: 0.4, rotation: 0.9 },
        { x: -24, z: -24, width: 3.5, height: 2.6, depth: 0.4, rotation: -0.9 },
        { x: 0, z: 14, width: 5, height: 2.6, depth: 0.4, rotation: 0 }
    ]
};
let levelData = null;
let levelLoadError = null;
// HUD 1
const health1 = getEl('health1');
const wave1 = getEl('wave1');
const enemyCountEl = getEl('enemy-count');
const weapon1 = getEl('weapon1');
const ammo1 = getEl('ammo1');
const grenades1 = getEl('grenades1');
const strikes1 = getEl('strikes1');
const kills1 = getEl('kills1');
const detector1 = getEl('detector1');
const sniperScope = getEl('sniper-scope');
let scopeActive = false;
let unscopedFov = 75;
const scopeZoom = 3;

function setSniperScope(active) {
    if (active === scopeActive) return;
    if (active && (gameState !== 'playing' || !(isPointerLocked || touchMode) || !player1.alive ||
        weapons[player1.weaponIndex]?.key !== 'sniper')) return;
    scopeActive = active;
    if (active) unscopedFov = camera1.fov;
    camera1.fov = active
        ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(unscopedFov) / 2) / scopeZoom))
        : unscopedFov;
    camera1.updateProjectionMatrix();
    sniperScope.hidden = !active;
    gunGroup1.visible = !active;
}

const crosshair1 = getEl('crosshair1');
const pickupHint1 = getEl('pickup-hint1');
const reloadBar1 = getEl('reload-bar1');
const reloadFill1 = getEl('reload-fill1');

// HUD 2
const hud2 = getEl('hud2');
const health2 = getEl('health2');
const weapon2 = getEl('weapon2');
const ammo2 = getEl('ammo2');
const grenades2 = getEl('grenades2');
const strikes2 = getEl('strikes2');
const kills2 = getEl('kills2');
const detector2 = getEl('detector2');
const crosshair2 = getEl('crosshair2');
const pickupHint2 = getEl('pickup-hint2');
const reloadBar2 = getEl('reload-bar2');
const reloadFill2 = getEl('reload-fill2');
const minimapCanvas = getEl('minimap');
const minimapContext = minimapCanvas ? minimapCanvas.getContext('2d') : null;

// ==================== Прицел ====================
const CROSSHAIR_SETTINGS_KEY = 'arenaCrosshairSettings';
const defaultCrosshairSettings = { shape: 'cross', color: '#00ff00', size: 14 };
const crosshairShapeInput = getEl('crosshair-shape');
const crosshairColorInput = getEl('crosshair-color');
const crosshairSizeInput = getEl('crosshair-size');
const crosshairSizeValue = getEl('crosshair-size-value');
const crosshairMarks = [
    crosshair1.querySelector('.crosshair-mark'),
    crosshair2.querySelector('.crosshair-mark'),
    getEl('crosshair-preview')
];

function applyCrosshairSettings() {
    for (const mark of crosshairMarks) {
        mark.dataset.shape = crosshairShapeInput.value;
        mark.style.setProperty('--crosshair-color', crosshairColorInput.value);
        mark.style.setProperty('--crosshair-size', `${crosshairSizeInput.value}px`);
    }
    crosshairSizeValue.value = crosshairSizeInput.value;
}

function setCrosshairSettings(settings) {
    const shapes = Array.from(crosshairShapeInput.options, option => option.value);
    crosshairShapeInput.value = shapes.includes(settings.shape) ? settings.shape : defaultCrosshairSettings.shape;
    crosshairColorInput.value = typeof settings.color === 'string' && /^#[0-9a-f]{6}$/i.test(settings.color)
        ? settings.color : defaultCrosshairSettings.color;
    crosshairSizeInput.value = Number.isFinite(settings.size) ? settings.size : defaultCrosshairSettings.size;
}

function saveCrosshairSettings() {
    applyCrosshairSettings();
    try {
        localStorage.setItem(CROSSHAIR_SETTINGS_KEY, JSON.stringify({
            shape: crosshairShapeInput.value,
            color: crosshairColorInput.value,
            size: Number(crosshairSizeInput.value)
        }));
    } catch { /* Прицел обновится и без доступа к хранилищу. */ }
}

let savedCrosshairSettings;
try { savedCrosshairSettings = JSON.parse(localStorage.getItem(CROSSHAIR_SETTINGS_KEY)); }
catch { /* Используем настройки по умолчанию. */ }
setCrosshairSettings(savedCrosshairSettings ?? defaultCrosshairSettings);
applyCrosshairSettings();
crosshairShapeInput.addEventListener('change', saveCrosshairSettings);
crosshairColorInput.addEventListener('input', saveCrosshairSettings);
crosshairSizeInput.addEventListener('input', saveCrosshairSettings);
getEl('crosshair-reset').addEventListener('click', () => {
    setCrosshairSettings(defaultCrosshairSettings);
    saveCrosshairSettings();
});

// ==================== Звук ====================
const AUDIO_SETTINGS_KEY = 'arenaAudioSettings';
let musicVolume = 0.5;
let soundEffectsEnabled = true;
let audioCtx = null;
let effectsGain = null;
const shotEffects = {
    pistol: .33, shotgun: .43, rifle: .26, lmg: .22, sniper: .43,
    plasma: .24, rocket: .37, flamethrower: .30, plasmagun: .17,
    minigun: .19, railgun: .40, designator: .28
};
const stepSurfaces = {
    forest: 'grass', greenhouse: 'grass', arctic: 'snow',
    castle: 'wood'
};
const soundFiles = [
    ...Object.keys(shotEffects),
    'jump', 'land', 'shield', 'hurt', 'headshot', 'crate', 'pickup', 'menu',
    'explosion-1', 'explosion-2', 'grenade-throw', 'reload-pistol', 'reload-rifle',
    'reload-shotgun', 'alien', 'boss', 'mimic', 'kamikaze', 'enemy-hurt', 'enemy-death',
    ...['concrete', 'grass', 'snow', 'wood'].flatMap(surface =>
        [1, 2, 3].map(variant => `step-${surface}-${variant}`))
];
const soundBuffers = new Map();
const soundVoices = new Set();
const soundPlayers = new Map();
let audioInitialized = false;

function loadAudioSettings() {
    try {
        const saved = JSON.parse(localStorage.getItem(AUDIO_SETTINGS_KEY) || '{}');
        if (Number.isFinite(saved.musicVolume)) musicVolume = Math.max(0, Math.min(1, saved.musicVolume));
        if (typeof saved.soundEffectsEnabled === 'boolean') soundEffectsEnabled = saved.soundEffectsEnabled;
    } catch (e) { /* Если localStorage недоступен, остаются безопасные значения по умолчанию. */ }
}
function saveAudioSettings() {
    try { localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify({ musicVolume, soundEffectsEnabled })); }
    catch (e) { /* Настройки продолжат работать до перезагрузки страницы. */ }
}
function updateSoundSettingsUI() {
    if (musicVolumeInput) musicVolumeInput.value = String(Math.round(musicVolume * 100));
    if (musicVolumeValue) musicVolumeValue.textContent = `${Math.round(musicVolume * 100)}%`;
    if (soundEffectsToggle) {
        soundEffectsToggle.textContent = t(soundEffectsEnabled ? 'sound_on' : 'sound_off');
        soundEffectsToggle.classList.toggle('off', !soundEffectsEnabled);
        soundEffectsToggle.setAttribute('aria-pressed', String(soundEffectsEnabled));
    }
}
function applyAudioSettings() {
    if (bgMusic) bgMusic.volume = musicVolume;
    if (backstageMusic) backstageMusic.volume = musicVolume;
    if (doppelgangerMusic) doppelgangerMusic.volume = musicVolume;
    if (menuMusic) menuMusic.volume = musicVolume;
    updateSoundSettingsUI();
}
function initAudio() {
    if (audioInitialized) return;
    audioInitialized = true;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    // У file:// браузер блокирует fetch, но разрешает местные файлы в <audio>.
    if (location.protocol === 'file:' || !AudioContext) {
        for (const name of soundFiles) getSoundPlayer(name);
        return;
    }
    audioCtx = new AudioContext();
    effectsGain = audioCtx.createGain();
    effectsGain.gain.value = Number(soundEffectsEnabled);
    effectsGain.connect(audioCtx.destination);
    for (const name of soundFiles) {
        fetch(`sfx/${name}.mp3`).then(response => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return response.arrayBuffer();
        }).then(data => audioCtx.decodeAudioData(data))
            .then(buffer => soundBuffers.set(name, buffer))
            .catch(() => getSoundPlayer(name));
    }
}
function getSoundPlayer(name) {
    if (!soundPlayers.has(name)) {
        const player = new Audio(`sfx/${name}.mp3`);
        player.preload = 'auto';
        soundPlayers.set(name, player);
    }
    return soundPlayers.get(name);
}
// Фоновая музыка: играет во время любого игрового режима, останавливается при смерти/выходе в меню.
function playGameMusic() {
    stopMenuMusic();
    stopGameMusic();
    resumeGameMusic();
}
function stopGameMusic() {
    pauseGameMusic();
    if (gameMusic) gameMusic.currentTime = 0;
    gameMusic = bgMusic;
}
function switchGameMusic(track) {
    if (track === gameMusic) return;
    pauseGameMusic();
    gameMusic = track;
    if (gameMusic) gameMusic.currentTime = 0;
    resumeGameMusic();
}
let menuMusicWanted = false;
const splashScreen = getEl('splash-screen');
function resumeMenuMusic() {
    if (!menuMusicWanted || !menuMusic?.paused || document.hidden || yandexPlatformPaused) return;
    if (splashScreen && !splashScreen.classList.contains('splash-hide')) return;
    menuMusic.volume = musicVolume;
    menuMusic.play().catch(() => {}); // Повторим при следующем действии игрока.
}
document.addEventListener('click', resumeMenuMusic);
function unlockGameAudio() {
    if (document.hidden || yandexPlatformPaused) return;
    initAudio();
    resumeAudioContext();
    if (gameState === 'playing' && gameMusic?.paused) resumeGameMusic();
}
document.addEventListener('pointerdown', unlockGameAudio, true);
document.addEventListener('keydown', unlockGameAudio, true);
document.addEventListener('keydown', resumeMenuMusic);
document.addEventListener('game-splash-hidden', resumeMenuMusic);
document.addEventListener('visibilitychange', resumeMenuMusic);
window.addEventListener('focus', resumeMenuMusic);

function stopMenuMusic() {
    menuMusicWanted = false;
    if (!menuMusic) return;
    menuMusic.pause();
    menuMusic.currentTime = 0;
}
function stopAllMusic() {
    stopGameMusic();
    stopMenuMusic();
    suspendAudioContext();
}
// В отличие от stopGameMusic() эти две функции не сбрасывают позицию трека —
// они используются для паузы (Esc, потеря фокуса вкладки), после которой
// музыка должна продолжиться с того же места, а не начаться заново.
function pauseGameMusic() {
    gameMusic?.pause();
}
function pauseAllMusic() {
    pauseGameMusic();
    if (menuMusic) menuMusic.pause();
    suspendAudioContext();
}
function resumeGameMusic() {
    if (document.hidden || yandexPlatformPaused) return;
    resumeAudioContext();
    if (gameMusic) {
        gameMusic.volume = musicVolume;
        gameMusic.play().catch(() => {});
    }
}
function stopEffects() {
    for (const stop of soundVoices) stop();
    soundVoices.clear();
}
function suspendAudioContext() {
    stopEffects();
    if (audioCtx?.state === 'running') audioCtx.suspend().catch(() => {});
}
function resumeAudioContext() {
    if (audioCtx && audioCtx.state !== 'running' && audioCtx.state !== 'closed') {
        audioCtx.resume().catch(() => {});
    }
}
function playEffect(name, volume, position = null, rate = 1) {
    if (!audioInitialized || !soundEffectsEnabled || document.hidden || yandexPlatformPaused) return;
    if (position) {
        const distance = position.distanceTo(player1.camera.position);
        if (distance > 60) return;
        volume /= 1 + (distance / 12) ** 2;
    }
    if (soundVoices.size >= 24) {
        const oldest = soundVoices.values().next().value;
        oldest();
        soundVoices.delete(oldest);
    }
    const buffer = soundBuffers.get(name);
    if (!buffer || audioCtx?.state !== 'running') {
        const template = getSoundPlayer(name);
        const player = template.paused ? template : template.cloneNode();
        player.currentTime = 0;
        player.volume = volume;
        player.playbackRate = rate;
        const stop = () => {
            player.pause();
            cleanup();
        };
        const cleanup = () => {
            player.removeEventListener('ended', cleanup);
            player.removeEventListener('error', cleanup);
            soundVoices.delete(stop);
        };
        soundVoices.add(stop);
        player.addEventListener('ended', cleanup);
        player.addEventListener('error', cleanup);
        player.play().catch(cleanup);
        return;
    }
    const source = audioCtx.createBufferSource();
    const gain = audioCtx.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    gain.gain.value = volume;
    source.connect(gain);
    gain.connect(effectsGain);
    const stop = () => source.stop();
    soundVoices.add(stop);
    source.onended = () => {
        soundVoices.delete(stop);
        source.disconnect();
        gain.disconnect();
    };
    source.start();
}
function crateAlarm() { playEffect('crate', .24); }
function explosionSound(position) { playEffect(Math.random() < .5 ? 'explosion-1' : 'explosion-2', .67, position); }
function shieldClangSound() { playEffect('shield', .35); }
function weaponSound(key, position = null) {
    if (Object.hasOwn(shotEffects, key)) {
        playEffect(key, shotEffects[key] * (position ? .65 : 1), position, .95 + Math.random() * .1);
    }
}

loadAudioSettings();
applyAudioSettings();
if (musicVolumeInput) musicVolumeInput.addEventListener('input', () => {
    musicVolume = Number(musicVolumeInput.value) / 100;
    applyAudioSettings();
    saveAudioSettings();
});
if (soundEffectsToggle) soundEffectsToggle.addEventListener('click', () => {
    soundEffectsEnabled = !soundEffectsEnabled;
    if (effectsGain) effectsGain.gain.value = Number(soundEffectsEnabled);
    if (soundEffectsEnabled) {
        initAudio();
        resumeAudioContext();
        playEffect('menu', .3);
    } else stopEffects();
    updateSoundSettingsUI();
    saveAudioSettings();
});
document.addEventListener('click', event => {
    if (event.target instanceof Element && event.target.closest('.menu-btn, .map-btn') &&
        !event.target.closest('#sound-effects-toggle')) {
        playEffect('menu', .15);
    }
}, true);

// ==================== Сцена ====================
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1a2e);
scene.fog = new THREE.Fog(0x1a1a2e, 30, 120);

const gameView = getEl('game-view');
const camera1 = new THREE.PerspectiveCamera(75, gameView.clientWidth/gameView.clientHeight, 0.1, 200);
camera1.position.set(0, 1.7, 5);
const camera2 = new THREE.PerspectiveCamera(75, 1, 0.1, 200);
camera2.position.set(2, 1.7, 5);
scene.add(camera1, camera2);
camera1.layers.enable(1);
camera2.layers.enable(2);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(gameView.clientWidth, gameView.clientHeight, false);
document.body.classList.toggle('touch-mode', touchMode);
function captureGamePointer() {
    if (!touchMode) renderer.domElement.requestPointerLock?.();
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, touchMode ? 1 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
gameView.prepend(renderer.domElement);

// Освещение
const ambientLight = new THREE.AmbientLight(0x404060, 0.6);
scene.add(ambientLight);
const sun = new THREE.DirectionalLight(0xfff5e8, 1.8);
sun.position.set(30, 40, 20);
sun.castShadow = true;
sun.shadow.mapSize.width = 2048; sun.shadow.mapSize.height = 2048;
sun.shadow.camera.near = 0.5; sun.shadow.camera.far = 150;
sun.shadow.camera.left = -50; sun.shadow.camera.right = 50;
sun.shadow.camera.top = 50; sun.shadow.camera.bottom = -50;
sun.shadow.bias = -0.0003;
scene.add(sun);
const hemiLight = new THREE.HemisphereLight(0x87ceeb, 0x3d2b1f, 0.4);
scene.add(hemiLight);

// Пол
const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: 0x3a3a4a, roughness: 0.7, metalness: 0.2 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
const polarGrid = new THREE.PolarGridHelper(58, 64, 48, 256, 0x444455, 0x444455);
scene.add(polarGrid);

// Границы
const boundaryWalls = [];
function createBoundary(x, z, w, d, h = 8) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: 0x556677, roughness: 0.6, metalness: 0.3 }));
    wall.position.set(x, h / 2, z);
    wall.castShadow = true; wall.receiveShadow = true;
    wall.userData.collisionKind = 'wall';
    scene.add(wall);
    boundaryWalls.push(wall);
}
createBoundary(0, -55, 110, 2);
createBoundary(0, 55, 110, 2);
createBoundary(-55, 0, 2, 110);
createBoundary(55, 0, 2, 110);

// ==================== Текстуры ====================
function createHealthTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0,0,128,128);
    ctx.fillStyle = '#ff0000'; ctx.fillRect(44,16,40,96); ctx.fillRect(16,44,96,40);
    return new THREE.CanvasTexture(canvas);
}
function createCrateTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#2d5a1e'; ctx.fillRect(0,0,128,128);
    ctx.fillStyle = '#4c8c2a'; ctx.fillRect(10,10,108,108);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 24px monospace'; ctx.fillText('SUP', 24, 75);
    return new THREE.CanvasTexture(canvas);
}
function createDetectorTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0000ff'; ctx.fillRect(0,0,128,128);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 20px monospace'; ctx.fillText('DET', 20, 75);
    return new THREE.CanvasTexture(canvas);
}
const healthTexture = createHealthTexture();
const crateTexture = createCrateTexture();
const detectorTexture = createDetectorTexture();

// ==================== Карты / локации ====================
// Каждая карта — это набор текстур пола, цветов освещения/тумана и процедурно
// расставленного декора. Все объёмные твёрдые объекты участвуют в коллизиях;
// исключаются только явно помеченные визуальные элементы и поверхности пола.
function createGrassTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#2f5b22'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 700; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? '#3a6b2a' : '#254a19';
        const x = Math.random() * 256, y = Math.random() * 256;
        ctx.fillRect(x, y, 2, 5 + Math.random() * 3);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(14, 14);
    return tex;
}
function createRubbleTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#8a7a63'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 320; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? '#6f6250' : '#a4927a';
        const x = Math.random() * 256, y = Math.random() * 256, s = 4 + Math.random() * 10;
        ctx.beginPath(); ctx.arc(x, y, s, 0, Math.PI * 2); ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(11, 11);
    return tex;
}
function createStoneFloorTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#55565c'; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#3a3b40'; ctx.lineWidth = 3;
    for (let i = 0; i <= 256; i += 32) {
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(11, 11);
    return tex;
}
function createAsphaltTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#2b2b2e'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 500; i++) {
        ctx.fillStyle = 'rgba(255,255,255,0.04)';
        const x = Math.random() * 256, y = Math.random() * 256;
        ctx.fillRect(x, y, 2, 2);
    }
    ctx.strokeStyle = '#e0c341'; ctx.lineWidth = 4; ctx.setLineDash([20, 16]);
    ctx.beginPath(); ctx.moveTo(128, 0); ctx.lineTo(128, 256); ctx.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(9, 9);
    return tex;
}
function createRoofTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#4a4d4f'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? '#424547' : '#57595c';
        ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    // швы рубероида
    ctx.strokeStyle = '#333537'; ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 26) {
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(11, 11);
    return tex;
}
function createMetalGrateTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#2e3234'; ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#54595c'; ctx.lineWidth = 4;
    for (let i = 0; i <= 256; i += 18) {
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
    }
    ctx.strokeStyle = '#1c1f21'; ctx.lineWidth = 2; ctx.setLineDash([10, 6]);
    ctx.beginPath(); ctx.moveTo(0, 128); ctx.lineTo(256, 128); ctx.stroke();
    ctx.setLineDash([]);
    // жёлто-чёрная разметка опасной зоны
    ctx.strokeStyle = '#ddb400'; ctx.lineWidth = 6; ctx.setLineDash([16, 12]);
    ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(256, 12); ctx.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(11, 11);
    return tex;
}
function createFactoryFloorTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#3c3b38'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 260; i++) {
        ctx.fillStyle = 'rgba(0,0,0,0.15)';
        ctx.fillRect(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 4, 3 + Math.random() * 4);
    }
    ctx.fillStyle = '#c99a2e';
    for (let i = 0; i < 6; i++) {
        const y = 20 + i * 40;
        ctx.fillRect(0, y, 256, 6);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(10, 10);
    return tex;
}
function createCanyonTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#a5613a'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 600; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? '#8f4f2c' : '#c47a49';
        const x = Math.random() * 256, y = Math.random() * 256, s = 3 + Math.random() * 8;
        ctx.beginPath(); ctx.arc(x, y, s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(70,35,15,0.35)'; ctx.lineWidth = 2;
    for (let i = 0; i < 10; i++) {
        ctx.beginPath();
        ctx.moveTo(Math.random() * 256, 0);
        ctx.lineTo(Math.random() * 256, 256);
        ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(12, 12);
    return tex;
}
function createArcticTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#e8f4fb'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 260; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? '#d3e9f7' : '#ffffff';
        const x = Math.random() * 256, y = Math.random() * 256, s = 4 + Math.random() * 10;
        ctx.beginPath(); ctx.arc(x, y, s, 0, Math.PI * 2); ctx.fill();
    }
    // трещины льда
    ctx.strokeStyle = 'rgba(120,170,200,0.4)'; ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
        ctx.beginPath();
        ctx.moveTo(Math.random() * 256, 0);
        ctx.lineTo(Math.random() * 256, 256);
        ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(11, 11);
    return tex;
}
function createHarborTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#3a4448'; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 400; i++) {
        ctx.fillStyle = 'rgba(255,255,255,0.03)';
        ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    ctx.strokeStyle = '#e0b400'; ctx.lineWidth = 4;
    for (let i = 0; i <= 256; i += 64) {
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(224,180,0,0.6)';
    ctx.fillRect(20, 20, 30, 8);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(10, 10);
    return tex;
}
const mapFloorTextures = {
    forest: createGrassTexture(),
    ruins: createRubbleTexture(),
    castle: createStoneFloorTexture(),
    city: createAsphaltTexture(),
    roofs: createRoofTexture(),
    powerplant: createMetalGrateTexture(),
    factory: createFactoryFloorTexture(),
    canyon: createCanyonTexture(),
    arctic: createArcticTexture(),
    harbor: createHarborTexture()
};

let mapDecorations = [];
let currentMapId = 'default';
let lastDeathWasFall = false; // отмечает, что последняя смерть произошла из-за падения с крыши

function clearMapDecorations() {
    mapClimbers=new WeakMap();
    forestClimbers=new WeakMap();
    forestRopeReadyAt=new WeakMap();
    mazeFloors = [];
    towerRadarPlans.length = 0;
    indoorPulse = null;
    mapDecorations.forEach(obj => {
        scene.remove(obj);
        if (obj.traverse) obj.traverse(o => { if (o.geometry && o.material) { o.geometry.dispose(); o.material.dispose(); if (o.isInstancedMesh) o.dispose(); } });
    });
    mapDecorations = [];
}

function decorateHarbor() {
    return decorateFacility('harbor');
}

const crossingLevels = [-6, 0, 6];
const crossingWater = -8.5;
const crossingDecks = [
    [[0,-15,46,8],[0,15,46,8],[13,0,5,22],[22,0,13,5]],
    [[0,-35,38,26],[0,35,38,26],[0,0,11,44],[22,-21.5,6,9],[22,21.5,6,9]],
    [[-3.5,0,3.2,40],[3.5,0,3.2,40],[0,-23,20,6],[0,23,20,6],[0,0,3.8,3]]
];
const crossingLadders = [-1,1].flatMap(side => [
    {x:22,z:side*16.8,ends:[{y:-6,z:side*15.4},{y:0,z:side*18.6}]},
    {x:8,z:side*26.35,ends:[{y:0,z:side*28},{y:6,z:side*24.6}]}
]);
let mapClimbers = new WeakMap();
const crossingSolids = [];

function crossingHeight(x,z,feet=0) {
    let support = -100;
    for (const [level, decks] of crossingDecks.entries()) {
        const y = crossingLevels[level];
        if (y <= feet+.32 && decks.some(([cx,cz,w,d]) => Math.abs(x-cx)<=w/2 && Math.abs(z-cz)<=d/2))
            support = y;
    }
    return support;
}

function crossingLayer(position,offset=0) {
    const feet = position.y-offset;
    const support = crossingHeight(position.x,position.z,feet);
    const y = support>-100 ? support : feet;
    return y<-3 ? 0 : y>3 ? 2 : 1;
}

function mapClimbAccess(position,height,destinationLevel,useCable=false) {
    const {levels,connections,layer} = climbMaps[currentMapId];
    const level = layer(position,height);
    if (level===destinationLevel && !useCable) return null;
    const next = destinationLevel===undefined ? null : levels[level+Math.sign(destinationLevel-level)];
    let closest = null;
    for (const {x,z,ends,vine,gravityLift,cableway,cargoHatch} of connections) {
        if (useCable ? !cableway : cableway && destinationLevel!==undefined) continue;
        const from = cableway ? ends.find(end=>Math.sign(end.x)===Math.sign(position.x) && end.y===levels[level])
            : ends.find(end => end.y===levels[level]);
        if (!from) continue;
        const to = ends.find(end => end!==from);
        if (next!==null && to.y!==next) continue;
        const distance = Math.hypot(position.x-(from.x ?? x),position.z-from.z);
        if (!closest || distance<closest.distance) closest = {x,z,from,to,distance,vine,gravityLift,cableway,cargoHatch};
    }
    return closest;
}

function needsSkyCable(position,target,fromLevel,toLevel) {
    return currentMapId==='sky_islands' && fromLevel===2 && toLevel===2 && position.x*target.x<0;
}

function atMapClimb(position,height,access) {
    return access && access.distance<=1.65 && Math.abs(position.y-height-access.from.y)<.45;
}

function startMapClimb(player) {
    if (!climbMaps[currentMapId] || !player.alive) return false;
    if (mapClimbers.has(player)) return true;
    const position = player.camera.position;
    const access = mapClimbAccess(position,player.height);
    if (!atMapClimb(position,player.height,access)) return false;
    mapClimbers.set(player,access);
    if (access.cableway) {
        const cabin=skyCabins[player.isSecond ? 1 : 0];
        cabin.position.set(access.from.x,access.from.y,access.from.z);
        cabin.visible=true;
        access.cabin=cabin;
    }
    player.velocity.set(0,0,0);
    player.knockback.set(0,0,0);
    player.onGround = false;
    return true;
}

// Approach, climb and step off are separate phases; never snap to a rope/ladder.
function advanceClimbPath(actor, position, height, delta, access, anchor, destination, kind) {
    if (!access.motion) {
        const side = Math.sign(position.z-anchor.z) || Math.sign(destination.z-anchor.z) || 1;
        const hold = new THREE.Vector3(anchor.x, position.y, anchor.z + side*.48);
        access.motion = {phase:0, time:0, start:position.clone(), hold,
            top:new THREE.Vector3(hold.x,destination.y+height,hold.z),
            end:new THREE.Vector3(destination.x,destination.y+height,destination.z),
            yaw:side>0 ? 0 : Math.PI};
    }
    const m=access.motion;
    actor.traversalKind=kind; actor.traversalYaw=m.yaw;
    actor.onGround=false;
    if (actor.velocity) actor.velocity.set(0,0,0);
    const distance=Math.abs(m.top.y-m.hold.y);
    const duration=m.phase===0 ? .4 : m.phase===1 ? Math.max(.45,distance/(kind==='rope'?1.65:2.1)) : .65;
    m.time=Math.min(duration,m.time+delta);
    const t=m.time/duration;
    const eased=t*t*(3-2*t);
    if(m.phase===0) position.lerpVectors(m.start,m.hold,eased);
    else if(m.phase===1) {
        // A small periodic change in speed follows alternating hand/foot holds.
        const cycles=Math.max(1,Math.round(distance/.55));
        const progress=t-Math.sin(t*Math.PI*2*cycles)*.16/(Math.PI*2*cycles);
        position.lerpVectors(m.hold,m.top,progress);
    } else position.lerpVectors(m.top,m.end,eased);
    if(t===1) {
        m.phase++;m.time=0;
        if(m.phase===3) { actor.traversalKind=null;actor.traversalYaw=null;actor.onGround=true;return true; }
    }
    return false;
}

function advanceMapClimb(actor,position,height,delta) {
    const access = mapClimbers.get(actor);
    if (!access) return false;
    const {x,z,from,to} = access;
    const goal = to.y+height;
    if (access.gravityLift || access.cableway) {
        actor.traversalKind=access.cableway?'ride':'lift';
        actor.onGround=false;
        if (!access.boardingStart) access.boardingStart=position.clone();
        access.boarding=Math.min(1,(access.boarding || 0)+delta/.45);
        if (access.boarding<1) {
            position.lerpVectors(access.boardingStart,new THREE.Vector3(from.x ?? x,from.y+height,from.z),THREE.MathUtils.smoothstep(access.boarding,0,1));
            return true;
        }
        const duration=access.cableway ? Math.max(3,Math.hypot(to.x-from.x,to.z-from.z)/6) : 2.4;
        access.progress = Math.min(1,(access.progress || 0)+delta/duration);
        const eased = THREE.MathUtils.smoothstep(access.progress,0,1);
        position.set(access.cableway ? THREE.MathUtils.lerp(from.x,to.x,eased) : x,
            THREE.MathUtils.lerp(from.y,to.y,eased)+height,THREE.MathUtils.lerp(from.z,to.z,eased));
        if (access.cabin) access.cabin.position.set(position.x,position.y-height,position.z);
        if (access.progress===1) {
            if (access.cabin) access.cabin.visible=false;
            actor.traversalKind=null; actor.onGround=true;
            mapClimbers.delete(actor);
        }
        return true;
    }
    if (advanceClimbPath(actor,position,height,delta,access,{x,z},
        {x:to.x ?? x,y:to.y,z:to.z},access.vine?'rope':'ladder')) mapClimbers.delete(actor);
    return true;
}

function drawCrossingPlan(ctx,size,level) {
    function rect(x,z,w,d,color) {
        const a = worldToMinimap({x:x-w/2,z:z+d/2},size);
        const b = worldToMinimap({x:x+w/2,z:z-d/2},size);
        ctx.fillStyle = color;
        ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);
    }
    for (const deck of crossingDecks[level]) rect(...deck,['#a18663','#7c858b','#ad774e'][level]);
    for (const {x,ends} of crossingLadders) {
        const end = ends.find(end => end.y===crossingLevels[level]);
        if (end) rect(x,end.z,2.4,2.4,'#e5b553');
    }
}

function decorateCrossing() {
    const parts = [];
    crossingSolids.length = 0;
    const materials = new Map(), markings = new Map();
    const steel = 0x384652, concrete = 0x817d76, rust = 0xa66443;
    const asphalt = 0x42474d, timber = 0x946747, grating = 0x62747d;
    function box(x,y,z,w,h,d,color,solid=false) {
        if (!materials.has(color)) materials.set(color,new THREE.MeshStandardMaterial({color,roughness:.78}));
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),materials.get(color));
        mesh.position.set(x,y,z);
        mesh.userData.noCollision = !solid;
        mesh.castShadow = mesh.receiveShadow = true;
        scene.add(mesh);
        parts.push(mesh);
        return mesh;
    }
    function mark(x,y,z,w,h,d,color) {
        if (!markings.has(color)) markings.set(color,[]);
        markings.get(color).push(new THREE.Matrix4().makeScale(w,h,d).setPosition(x,y,z));
    }
    for (const [level,decks] of crossingDecks.entries()) {
        const y = crossingLevels[level], thickness = [.48,.65,.26][level];
        for (const [x,z,w,d] of decks) {
            box(x,y-thickness/2,z,w,thickness,d,[timber,asphalt,grating][level],true);
            if (level===1) continue;
            for (let line=z-d/2+.24; line<z+d/2-.15; line+=level===0?.55:.7)
                mark(x,y+.008,line,w-.12,.016,.045,level===0 ? 0x61462f : steel);
        }
    }
    for (const {x,z,ends:[bottom,top]} of crossingLadders) {
        const height = top.y-bottom.y;
        for (const side of [-1,1])
            box(x+side*.66,bottom.y+(height+.95)/2,z,.17,height+.95,.19,steel).userData.deckSurface = true;
        for (let y=bottom.y+.28; y<top.y+.1; y+=.44)
            box(x,y,z,1.32,.11,.21,0xc79942).userData.deckSurface = true;
    }
    for (const side of [-1,1]) {
        const bank = side*35;
        box(0,-3.9,bank,37.8,6.45,25.8,concrete,true);
        for (const x of [-18,-11,11,18]) box(x,-7.4,side*15,.8,1.9,.8,steel);
        for (const x of [-4.7,4.7]) box(x,-4.55,side*20,1.2,7.8,1.5,concrete,true);
        for (const x of [-11,11]) {
            box(x,1.25,side*29,3.2,2.5,3.8,concrete,true);
            box(x,2.58,side*29,3.55,.16,4.15,steel);
            box(x,1.68,side*29-side*1.91,2.5,.67,.06,0x293f4b);
            box(x,1.1,side*26,1.2,2.2,.65,0xaa683f,true);
        }
        for (const x of [-4.8,4.8]) {
            const barrier = box(x,.78,side*29,1.15,1.55,1.2,concrete,true);
            box(barrier.position.x,1.61,barrier.position.z,1.15,.12,1.2,0xe7a857);
        }
        for (const x of [18.5,25,28]) box(x,-7.38,side*2,.48,1.8,.48,steel);
    }
    for (const x of [-5.45,5.45]) {
        box(x,5.72,0,.42,.46,44,steel);
        box(x,.34,0,.3,.28,44,steel,true);
        for (let i=0; i<=8; i++) {
            const z = -22+i*5.5;
            box(x,3,z,.32,6,.32,steel,true);
            if (i===8) continue;
            const brace = box(x,3,z+2.75,.26,.26,Math.hypot(5.5,5.3),rust);
            brace.rotation.x = (i%2 ? 1 : -1)*Math.atan2(5.3,5.5);
            brace.userData.deckSurface = true;
        }
    }
    for (let z=-45; z<=45; z+=3) mark(0,.012,z,.16,.024,1.55,0xeec47b);
    for (const x of [-4.3,4.3]) mark(x,.012,0,.1,.024,44,0xd4cdc0);
    for (const z of [-18,-9,9,18]) box(0,5.54,z,11,.28,.32,steel);
    for (const z of [-9,9]) box(13,-7.4,z,.7,1.9,.7,steel);
    for (const x of [17,22,27]) box(x,-5.75,2,.22,.5,.22,steel,true);
    // Moor a small skiff alongside the timber landing.
    box(23,-8.19,4.3,5.2,.62,1.9,0x456867);
    box(23,-7.84,3.4,4.9,.18,.13,0xd4b68b);
    box(23,-7.84,5.2,4.9,.18,.13,0xd4b68b);
    box(23,-7.77,4.3,.33,.15,1.65,timber);
    const river = box(0,crossingWater-.08,0,190,.16,190,0x3e6576);
    river.castShadow = false;
    for (let i=0; i<44; i++)
        mark((i*37%99)-49,crossingWater+.006,(i*19%94)-47,2+i%8,.012,.06,0x577a88);
    for (const [color,matrices] of markings) {
        const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),
            new THREE.MeshStandardMaterial({color,roughness:.78}),matrices.length);
        matrices.forEach((matrix,index) => mesh.setMatrixAt(index,matrix));
        mesh.userData.noCollision = true;
        mesh.receiveShadow = true;
        scene.add(mesh);
        parts.push(mesh);
    }
    for (const mesh of parts) {
        if (!mesh.userData.noCollision) crossingSolids.push(new THREE.Box3().setFromObject(mesh));
    }
    return parts;
}

// Rectangles describe both the visible deck and its walkable surface.
const skyLayouts = {
    crossing: crossingDecks[1],
    sky_islands: [[0,0,26,26], [-33,0,14,16], [33,0,14,16], [0,-33,16,14],
        [-19.5,0,13,3.4], [19.5,0,13,3.4], [0,-19.5,3.4,13]],
    sky_hazard_deck: [[0,-23,64,14], [0,23,64,14], [-26,0,12,32],
        [26,0,12,32], [0,0,14,32], [-13.5,0,13,5], [13.5,0,13,5],
        [-9,-7,4,5],[9,7,4,5]]
};

const skyLevels = [-9,0,12];
const skyExtraDecks = {
    sky_islands: [[[0,-34,18,22]],[[-33,0,16,16],[33,0,16,16]]],
    sky_hazard_deck: [[[0,0,28,30]],[[0,0,28,32]]]
};
const skyConnections = {
    sky_islands: [
        {x:4,z:-41,ends:[{y:-9,z:-42},{y:0,z:-38}]},
        {x:-4,z:-41,ends:[{y:-9,z:-42},{y:0,z:-38}]},
        ...[-33,33].map(x=>({x,z:9,ends:[{y:0,z:7},{y:12,z:6}]})),
        {z:0,cableway:true,ends:[{x:-27,y:12,z:0},{x:27,y:12,z:0}]}
    ],
    sky_hazard_deck: [
        {x:-9,z:-10,ends:[{y:-9,z:-11},{y:0,z:-7}]},
        {x:9,z:10,ends:[{y:-9,z:11},{y:0,z:7}]},
        ...[-1,1].map(side=>({x:0,z:side*17,ends:[{y:0,z:side*19},{y:12,z:side*14}]}))
    ]
};
const skySolids = {sky_islands:[],sky_hazard_deck:[]};
const skyCabins = [];

function skyHeight(id,x,z,feet=0) {
    const [below,above]=skyExtraDecks[id];
    const contains=([cx,cz,w,d])=>Math.abs(cx-x)<=w/2 && Math.abs(cz-z)<=d/2;
    if (feet>=skyLevels[2]-.25 && above.some(contains)) return skyLevels[2];
    if (feet>=-.25 && skyLayouts[id].some(contains)) return 0;
    return below.some(contains) ? skyLevels[0] : -100;
}

function skyLayer(position,offset=0) {
    const feet=position.y-offset;
    return feet<-3 ? 0 : feet>7 ? 2 : 1;
}

function drawSkyPlan(ctx,size,level) {
    const [below,above]=skyExtraDecks[currentMapId];
    function rect(x,z,w,d,color) {
        const a=worldToMinimap({x:x-w/2,z:z+d/2},size);
        const b=worldToMinimap({x:x+w/2,z:z-d/2},size);
        ctx.fillStyle=color;
        ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);
    }
    if (currentMapId==='sky_islands' && level===2) rect(0,0,54,.85,'#d7dcbb');
    for (const deck of [below,skyLayouts[currentMapId],above][level]) rect(...deck,'#607e89');
    for (const {x,ends,cableway} of skyConnections[currentMapId]) {
        for (const end of ends) if (end.y===skyLevels[level])
            rect(end.x ?? x,end.z,2.7,2.7,cableway ? '#83f1fa' : '#ffc079');
    }
}

const relayRooms = [[0,0,80,68],[-59,0,38,8],[59,0,38,8],[-95,0,34,40],[95,0,34,34]];
function arenaLimit(standardLimit) {
    if(currentMapId==='canyon' || currentMapId==='arctic' || currentMapId==='roofs' || currentMapId==='factory' || currentMapId==='powerplant') return standardLimit*industrialScale;
    return currentMapId === 'relay' ? 112 : standardLimit;
}
function insideRelay(x,z) {
    return relayRooms.some(([cx,cz,w,d])=>Math.abs(x-cx)<=w/2 && Math.abs(z-cz)<=d/2);
}
let relayDish = null;
function decorateRelay() {
    const parts=[];
    function mesh(geo,color,x,y,z,solid=true) {
        const obj=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color,roughness:.65}));
        obj.position.set(x,y,z); obj.castShadow=obj.receiveShadow=true;
        obj.userData.noCollision=!solid;scene.add(obj);parts.push(obj);return obj;
    }
    const steel=0x465662, wall=0x51545e, mint=0x77edcc;
    function box(x,y,z,w,h,d,color,solid=true) {
        return mesh(new THREE.BoxGeometry(w,h,d),color,x,y,z,solid);
    }
    function lamp(x,y,z,w,h,d,color) {
        const strip=box(x,y,z,w,h,d,color,false);
        strip.material.emissive.setHex(color);
    }
    for(const [x,z,w,d] of relayRooms) {
        box(x,10.4,z,w+1,.6,d+1,0x303743);
        for(const side of [-1,1]) {
            box(x,5,z+side*d/2,w,10,.65,wall);
            lamp(x,8.6,z+side*(d/2-.4),w*.76,.14,.12,mint);
        }
        // Open ends connect the two cable passages to the hall and control rooms.
        if(d===8) {
            for(const side of [-1,1]) box(x,.08,side*2.2,w,.15,.28,0xc17c47,false);
            continue;
        }
        for(const side of [-1,1]) {
            const edge=x+side*w/2;
            if(x && Math.sign(x)===side) { box(edge,5,z,.65,10,d,wall); continue; }
            const wing=(d-8)/2;
            for(const end of [-1,1]) {
                const wz=end*(4+wing/2);
                if(x===0 && side===-1 && end===1) {
                    box(edge,1,wz,.65,2,wing,wall);
                    const pane=box(edge,3.8,wz,.18,3.6,wing,0x52bad1);
                    pane.material.transparent=true; pane.material.opacity=.32;
                    box(edge,7.8,wz,.65,4.4,wing,wall);
                    box(edge-3,3.8,wz,.3,4,wing,0x263e50);
                    for(let n=-2;n<=2;n++) lamp(edge-2.7,3.8,wz+n, .08,1.25,.25,mint);
                } else box(edge,5,wz,.65,10,wing,wall);
            }
            box(edge,7.5,0,.8,5,8,steel);
        }
    }
    for(const [x,z] of [[-99,-12],[-91,12],[99,-9],[91,9],[-32,-19],[32,19],[-14,22],[14,-22]]) {
        box(x,1,z,4,2,1.6,steel);
        const screen=box(x,2.1,z,3.6,.18,1.4,0x22585a);
        screen.rotation.x=.22;
        for(let n=-1;n<=1;n++) lamp(x+n,2.24,z,.55,.09,.42,mint);
    }
    for(const side of [-1,1]) {
        box(side*9,.08,0,.45,.16,62,0xc48653,false);
        for(const z of [-28,-18,-9,9,18,28]) box(side*38,5,z,1.1,10,.7,steel);
    }
    mesh(new THREE.CylinderGeometry(3.2,4,1.5,20),steel,0,.75,-3);
    mesh(new THREE.CylinderGeometry(.7,1.1,4,12),0x6b8390,0,3,-3);
    relayDish=new THREE.Group();
    relayDish.position.set(0,5,-3);
    relayDish.userData.noCollision=true;
    const dish=new THREE.Mesh(new THREE.SphereGeometry(3.8,28,12,0,Math.PI*2,Math.PI*.68,Math.PI*.32),
        new THREE.MeshStandardMaterial({color:0xb6ccd0,side:THREE.DoubleSide,metalness:.4,roughness:.47}));
    dish.rotation.z=.55;dish.position.y=2.7;relayDish.add(dish);
    const feed=new THREE.Mesh(new THREE.CylinderGeometry(.07,.12,3,8),new THREE.MeshStandardMaterial({color:0xd9be84}));
    feed.position.set(-.6,.9,0);feed.rotation.z=.55;relayDish.add(feed);
    parts.push(relayDish);scene.add(relayDish);
    return parts;
}

function decorateSky() {
    const industrial = currentMapId === 'sky_hazard_deck';
    const parts = [];
    function block(x,y,z,w,h,d,color,solid=false) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color, roughness:.65}));
        mesh.position.set(x,y,z);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.userData.noCollision = !solid;
        parts.push(mesh);
        scene.add(mesh);
        return mesh;
    }
    function detail(geometry,material,x,y,z) {
        const mesh=new THREE.Mesh(geometry,material);
        mesh.position.set(x,y,z);
        mesh.userData.noCollision=true;
        scene.add(mesh); parts.push(mesh);
        return mesh;
    }
    const steel=0x455664, slate=0x344555, lamp=0x9fe5ef;
    const glow=new THREE.MeshBasicMaterial({color:lamp});
    const glass=new THREE.MeshStandardMaterial({color:0x61b8dc,transparent:true,opacity:.27,depthWrite:false,roughness:.2});
    const [below,above]=skyExtraDecks[currentMapId];
    for (const [decks,y] of [[below,skyLevels[0]],[above,skyLevels[2]]]) {
        for(const [x,z,w,d] of decks) {
            const deck=block(x,y-.45,z,w,.9,d,industrial ? steel : 0x7d7770,true);
            deck.material.map=industrial ? mapFloorTextures.factory : mapFloorTextures.ruins;
            for(const side of [-1,1]) {
                detail(new THREE.BoxGeometry(w-.5,.05,.14),glow,x,y+.015,z+side*(d/2-.35));
            }
        }
    }
    for (const [x,z,w,d] of skyLayouts[currentMapId]) {
        const deck = block(x,-.65,z,w,1.3,d,industrial ? 0x506171 : 0x568593);
        deck.userData.deckSurface = true;
        deck.material.map = industrial ? mapFloorTextures.factory : mapFloorTextures.roofs;
        const alongX = w > d;
        const length = Math.max(w,d);
        for (const side of [-1,1]) {
            const sx = alongX ? x : x+side*(w/2-.22);
            const sz = alongX ? z+side*(d/2-.22) : z;
            const strip = block(sx,.018,sz,alongX ? length-.4 : .13,.028,alongX ? .13 : length-.4,industrial ? 0xffc85a : 0x80e7f1);
            strip.material.emissive.setHex(industrial ? 0x61400e : 0x20616d);
        }
        if (Math.min(w,d)>7) {
            block(x,-3,z,w*.74,3.2,d*.74,industrial ? 0x303744 : 0x384858);
            block(x,-5.4,z,w*.48,2.1,d*.48,0x283444);
        }
        block(x,-1.4,z,w*.92,.25,d*.92,industrial ? 0xe49a2b : 0x43e4dd);
    }
    if (industrial) {
        for (const [x,z] of [[-22,-23],[16,22],[25,-6],[-25,9]]) {
            block(x,1.45,z,6,2.9,3.4,0xae6136,true);
            for (let n=-2;n<=2;n++) block(x+n,1.45,z, .11,2.85,3.48,0x70452f);
        }
        for (const z of [-21,21]) {
            block(6,1.05,z,3.8,2.1,3.1,0x273648,true);
            for (let n=0;n<3;n++) block(6,1+n*.3,z+1.56,2.6,.09,.06,0x8eeaff);
        }
        for (const x of [-20,20,-7,7]) for (const z of [-10,10]) {
            block(x, .025,z,.28,.05,10,0xffb737);
        }
        const [antennaY,,engineY]=skyLevels;
        block(0,engineY+6.5,0,28,.7,32,slate,true);
        for(const side of [-1,1]) {
            // Window frames and glass border the engine room above the open sky.
            block(side*13.85,engineY+.55,0,.4,1.1,32,slate,true);
            block(side*13.85,engineY+5.3,0,.4,2.4,32,slate,true);
            for(const z of [-16,-8,0,8,16]) block(side*13.85,engineY+3,z,.65,6,.45,steel,true);
            for(const z of [-12,-4,4,12]) {
                const pane=block(side*13.86,engineY+2.6,z,.16,3,7.55,0x569abb,true);
                pane.material=glass;
                detail(new THREE.BoxGeometry(.4,.1,5),glow,side*10,engineY+5.95,z);
            }
            for(const z of [-16,16]) {
                block(side*8.15,engineY+3.1,z,11.7,6.2,.6,slate,true);
                block(0,engineY+5.5,z,4.6,1.4,.6,steel,true);
            }
            block(side*7,engineY+.45,0,5,.9,11,slate,true);
            const turbine=detail(new THREE.CylinderGeometry(2,2,8,24),new THREE.MeshStandardMaterial({color:steel,metalness:.55}),
                side*7,engineY+2.6,0);
            turbine.rotation.x=Math.PI/2;
            for(const z of [-3.6,0,3.6]) {
                detail(new THREE.TorusGeometry(2,.13,12,32),glow,side*7,engineY+2.6,z);
            }
            block(side*7,engineY+2.1,0,3.8,4.2,8,slate,true).material =
                new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,colorWrite:false});
            const antennaX=side*12.4, antennaZ=-side*9.5;
            block(antennaX,antennaY+.4,antennaZ,2.5,.8,2.5,slate,true);
            block(antennaX,antennaY+5,antennaZ,.66,10,.66,steel,true);
            block(antennaX,antennaY+7,antennaZ,4,.28,.37,steel);
            block(antennaX,antennaY+8.5,antennaZ,2.6,.24,.31,steel);
            detail(new THREE.SphereGeometry(.24,12,8),glow,antennaX,antennaY+10.2,antennaZ);
        }
    } else {
        for (const [x,z] of [[-36,3],[36,-3],[-3,-36]]) {
            block(x,1.1,z,3,2.2,2.1,0x356071,true);
            placeSupplyCrate(new THREE.Vector3(x+2.7,0,z));
        }
        const [beaconY,,caveY]=skyLevels;
        const wood=0x8e6650, rock=0x605a5b, moss=0x587a63;
        const stone=new THREE.MeshStandardMaterial({color:rock,roughness:.95,flatShading:true});
        for(const [x,z] of [[-8,-7],[8,-7],[-8,8],[8,8],[4,-33]]) {
            block(x,1.28,z,4,2.56,3.8,wood,true);
            const roof=detail(new THREE.ConeGeometry(3.35,1.6,4,1,false,Math.PI/4),
                new THREE.MeshStandardMaterial({color:0x477687}),x,3.25,z);
            roof.castShadow=true;
            detail(new THREE.BoxGeometry(1.04,.73,.07),glow,x,1.68,z+1.92);
        }
        // The playable lighthouse base opens onto the island's lowest ledge.
        block(0,beaconY+1.1,-32,5,2.2,4,rock,true);
        for (const side of [-1,1]) block(side*6,beaconY+1.4,-35,.65,2.8,11,rock,true);
        for(const [y,r,h,color] of [[2.3,3.65,4.6,0xd1c9a8],[6.5,3.2,4,0xa55342],
            [10.5,2.8,4,0xd1c9a8],[15,2.3,5,0xa55342],[19,2.15,3,0xf5d58b]]) {
            const shell=detail(new THREE.CylinderGeometry(r*.87,r,h,18),new THREE.MeshStandardMaterial({color,roughness:.78}),0,y,-36);
            shell.castShadow=true;
            if(y===19) shell.material.emissive.setHex(0xc68a29);
        }
        detail(new THREE.ConeGeometry(2.65,2,18),stone,0,21.5,-36);
        for(const x of [-33,33]) {
            const inner=Math.sign(x);
            block(x,caveY+6,0,15,1.1,15,rock,true);
            block(x+inner*7.55,caveY+2.75,0,.7,5.5,15,rock,true);
            block(x,caveY+2.75,-7.55,15,5.5,.7,rock,true);
            for(const z of [-5,5]) block(x-inner*7.6,caveY+2.75,z,.8,5.5,4.1,rock,true);
            for(let i=0;i<9;i++) {
                const boulder=detail(new THREE.DodecahedronGeometry(1,0),stone,
                    x+(i%3-1)*4,caveY+7.5+Math.sin(i*2.7)*.8,(Math.floor(i/3)-1)*4);
                boulder.scale.set(4,2.1+(i%3)*.65,4.25);
                boulder.rotation.y=i*1.1;
            }
            block(x,caveY+8.5,-1,8,.35,7,moss);
            for(const z of [-5,3]) {
                detail(new THREE.ConeGeometry(.52,1.9,7),stone,x+inner*4,caveY+4.6,z).rotation.x=Math.PI;
                detail(new THREE.OctahedronGeometry(.42),glow,x+inner*4.2,caveY+.5,z);
            }
        }
        for(const z of [-.78,.78]) block(0,caveY+3.3,z,56,.08,.08,steel);
        skyCabins.length=0;
        for(let i=0;i<2;i++) {
            const cabin=new THREE.Group();
            const pieces=[[0,-.08,0,2.6,.16,2.15],[0,2.7,0,2.6,.18,2.15],
                [0,3.01,0,.28,.62,1.76],[-1.2,1.35,-.96,.14,2.7,.14],[1.2,1.35,.96,.14,2.7,.14]];
            const mat=new THREE.MeshStandardMaterial({color:0x517f89,roughness:.55,metalness:.45});
            for(const [x,y,z,w,h,d] of pieces) {
                const piece=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
                piece.position.set(x,y,z);
                cabin.add(piece);
            }
            cabin.visible=false; scene.add(cabin); parts.push(cabin); skyCabins.push(cabin);
        }
    }
    for(const {x,z,ends,cableway} of skyConnections[currentMapId]) {
        if (!cableway) {
            const [low,high]=ends;
            for(const side of [-1,1]) block(x+side*.68,(low.y+high.y)/2,z,.17,high.y-low.y+.7,.19,steel);
            for(let y=low.y+.24;y<high.y+.38;y+=.42) block(x,y,z,1.34,.095,.16,industrial ? 0xb7824c : 0xa58461);
        }
        for(const end of ends) {
            detail(new THREE.BoxGeometry(1.8,.046,.25),glow,end.x ?? x,end.y+.023,end.z);
            if(cableway) {
                detail(new THREE.TorusGeometry(1.25,.072,7,30),glow,end.x,end.y+.07,end.z).rotation.x=Math.PI/2;
            }
        }
    }
    // Towers rise from the haze below the arena; the approach lanes stay clear.
    for (let i=0;i<28;i++) {
        const angle = i * Math.PI * 2 / 28;
        const radius = 66 + 9 * Math.sin(i*2.7);
        const x = radius*Math.cos(angle), z = radius*Math.sin(angle);
        const top = -10 + 17*Math.sin(i*1.73);
        const width = 5 + i%6;
        block(x,top-19,z,width,38,7,industrial ? 0x293347 : 0x455269);
        block(x,top+.55,z,width*.64,1.1,4,0x394457);
        for (let row=0;row<3;row++) {
            const band = block(x,top-2-row*3,z,width+.06,.32,7.06,industrial ? 0xe1a867 : 0x92c7dc);
            band.material.emissive.setHex(industrial ? 0x774313 : 0x36576b);
        }
    }
    skySolids[currentMapId].length=0;
    for(const part of parts) {
        if(part.isMesh && !part.userData.noCollision) skySolids[currentMapId].push(new THREE.Box3().setFromObject(part));
    }
    return parts;
}

const greenhouseBeds = [[-18,-18],[18,-18],[-18,18],[18,18],[-35,0],[35,0]];
const greenhouseLevels = [-7,0,9];
const greenhouseWalkways = [[-16,0,5,19],[16,0,5,19],[0,-12,37,5],[0,12,37,5]];
const greenhouseAccess = [-1,1].flatMap(side=>[
    {x:0,z:side*16,ends:[{y:0,z:side*17},{y:9,z:side*13}],vine:true},
    {x:0,z:side*39,ends:[{y:-7,z:side*39},{y:0,z:side*42}],vine:false}
]);
const greenhouseSolids = [];

function greenhouseHeight(x,z,feet=0) {
    const onDeck = greenhouseWalkways.some(([cx,cz,w,d])=>Math.abs(x-cx)<=w/2 && Math.abs(z-cz)<=d/2);
    if (feet>=greenhouseLevels[2]-.25 && onDeck) return greenhouseLevels[2];
    if (Math.abs(x)<=19 && Math.abs(z)<=45 &&
        (feet<-.28 || (Math.abs(x)<2.5 && Math.abs(Math.abs(z)-39)<2))) return greenhouseLevels[0];
    return Math.abs(x)<=14.35 && Math.abs(Math.abs(z)-29)<=1.6 ? .34 : 0;
}

function greenhouseLayer(position,offset=0) {
    const feet = position.y-offset;
    return feet<-2 ? 0 : feet>5 ? 2 : 1;
}

function drawGreenhousePlan(ctx,size,level) {
    function rect(x,z,w,d,color) {
        const a = worldToMinimap({x:x-w/2,z:z+d/2},size);
        const b = worldToMinimap({x:x+w/2,z:z-d/2},size);
        ctx.fillStyle = color;
        ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);
    }
    if (level===0) {
        rect(0,0,38,90,'#385451');
        for (const z of [-16,16]) for (const x of [-11,11]) rect(x,z,16,.6,'#162a27');
        for (const x of [-8,8]) rect(x,0,3.8,4.2,'#44aaa7');
    } else if (level===1) {
        rect(0,0,106,106,'#2f4633');
        for (const [x,z] of greenhouseBeds) rect(x,z,12,9,'#73a464');
        for (const z of [-29,29]) rect(0,z,26,6,'#307f7f');
    } else {
        for (const deck of greenhouseWalkways) rect(...deck,'#bc9961');
    }
    for (const {x,ends,vine} of greenhouseAccess) {
        const end = ends.find(end=>end.y===greenhouseLevels[level]);
        if (end) rect(x,end.z,2.7,2.7,vine ? '#b7ea70' : '#ffc87d');
    }
}

function decorateGreenhouse() {
    const parts = [];
    function mesh(geometry,material,x,y,z,solid=false) {
        const m = new THREE.Mesh(geometry,material);
        m.position.set(x,y,z); m.userData.noCollision=!solid;
        m.castShadow=solid; m.receiveShadow=true;
        scene.add(m); parts.push(m); return m;
    }
    const matte = color => new THREE.MeshStandardMaterial({color,roughness:.72});
    const stone=matte(0x779383), metal=matte(0x375850), soil=matte(0x334236);
    const wood=matte(0xb59061), stem=matte(0xcfbf99);
    const bark=gameSurfaceTextures.applyObject(matte(0xa27d62), 'bark', 1.5);
    const cap=new THREE.MeshStandardMaterial({color:0x9e5eab,emissive:0x461e48});
    const box=(x,y,z,w,h,d,mat,solid=false)=>mesh(new THREE.BoxGeometry(w,h,d),mat,x,y,z,solid);
    const dome=new THREE.SphereGeometry(81,28,12,0,Math.PI*2,0,Math.PI/2);
    const glass=new THREE.MeshBasicMaterial({color:0xa7efe4,transparent:true,opacity:.09,depthWrite:false,side:THREE.BackSide});
    mesh(dome,glass,0,0,0).scale.y=.58;
    const frame=new THREE.LineSegments(new THREE.EdgesGeometry(dome,1),new THREE.LineBasicMaterial({color:0x81b2a1,transparent:true,opacity:.42}));
    frame.scale.y=.58; scene.add(frame); parts.push(frame);
    for(const z of [-29,29]) {
        const water=mesh(new THREE.CylinderGeometry(8,8,.12,48),new THREE.MeshStandardMaterial({color:0x168c81,roughness:.18,metalness:.4}),0,.05,z);
        water.scale.x=1.65;
        for(let i=-16;i<=16;i++) box(i*.87,.24,z,.84,.20,3.2,wood);
    }
    const leaves=[],spores=[];
    for(const [bed,[x,z]] of greenhouseBeds.entries()) {
        box(x,.14,z,12,.28,9,soil);
        for(const side of [-1,1]) {
            box(x+side*6,.33,z,.5,.66,9.5,stone,true);
            box(x,.33,z+side*4.5,12,.66,.5,stone,true);
        }
        for(let plant=0;plant<2 && bed<4;plant++) {
            const cx=x-2+plant*4,cz=z+plant*1.6-1;
            for(let f=0;f<8;f++) {
                const angle=f*Math.PI/4+plant*.47+x;
                for(let n=1;n<=6;n++) for(const side of [-1,1]) {
                    const u=n/7, r=4*u, wing=.7*Math.sin(Math.PI*u);
                    const leaf=new THREE.Object3D();
                    leaf.position.set(cx+r*Math.cos(angle)-side*wing*Math.sin(angle),.5+3.4*Math.sin(u*2.15),cz+r*Math.sin(angle)+side*wing*Math.cos(angle));
                    leaf.rotation.set(0,-angle+side*.65,.22);
                    leaf.scale.set(.4+wing,.12,.32); leaf.updateMatrix(); leaves.push(leaf.matrix);
                }
            }
        }
        for(let i=0;i<4 && bed%3===0;i++) {
            const cx=x+Math.sin(i*2.3)*4, cz=z+Math.cos(i*2.3)*2.8,h=1.6+i*.53;
            mesh(new THREE.CylinderGeometry(.18,.34,h,9),stem,cx,h/2,cz,true);
            mesh(new THREE.SphereGeometry(1,16,8,0,Math.PI*2,0,Math.PI/2),cap,cx,h,cz).scale.set(1+i*.24,.7+i*.11,1+i*.24);
            for(let j=0;j<10;j++) spores.push(cx+1.6*Math.sin(j*4+i),h+.22*j,cz+1.7*Math.cos(j*2.8));
        }
        if (bed%3!==0) {
            const flower=matte(bed%2 ? 0xf3b24d : 0xda658d), petal=matte(0xffe6a2);
            for(let i=0;i<7;i++) {
                const cx=x+(i%4-1.5)*2.5, cz=z+(i<4 ? -1.65 : 1.65), h=1.1+(i%3)*.4;
                mesh(new THREE.CylinderGeometry(.07,.12,h,6),metal,cx,h/2,cz);
                mesh(new THREE.SphereGeometry(.26,8,6),petal,cx,h+.07,cz);
                for(let n=0;n<5;n++) {
                    const angle=n*Math.PI*2/5;
                    mesh(new THREE.SphereGeometry(.26,8,5),flower,cx+.35*Math.cos(angle),h,cz+.35*Math.sin(angle)).scale.y=.55;
                }
            }
        }
    }
    const leafMaterial=gameSurfaceTextures.apply(matte(0xe4f0db), 'leaves', 1.5);
    const foliage=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),leafMaterial,leaves.length);
    leaves.forEach((m,i)=>{foliage.setMatrixAt(i,m);foliage.setColorAt(i,new THREE.Color(i%5===0?0x9bc953:i%3===0?0x35a66b:0x187949));});
    foliage.userData.noCollision=true;scene.add(foliage);parts.push(foliage);
    const dots=new THREE.BufferGeometry(); dots.setAttribute('position',new THREE.Float32BufferAttribute(spores,3));
    const cloud=new THREE.Points(dots,new THREE.PointsMaterial({color:0xccffa1,size:.15,transparent:true,opacity:.86,depthWrite:false}));
    scene.add(cloud);parts.push(cloud);
    for(const x of [-5,5]) for(const z of [-5,5]) box(x,2.7,z,.48,5.4,.48,metal,true);
    mesh(new THREE.ConeGeometry(8.7,2.3,4,1,false,Math.PI/4),matte(0x38866a),0,6.45,0,true);
    for(const x of [-24,8,28]) {
        const beam=mesh(new THREE.CylinderGeometry(.65,3,37,12,1,true),new THREE.MeshBasicMaterial({color:0xfff0a4,transparent:true,opacity:.045,depthWrite:false,blending:THREE.AdditiveBlending}),x,16,x*.45);
        beam.rotation.z=-.42;
    }
    // Surface panels leave two open shafts and form the ceiling of the root chambers.
    const grass = new THREE.MeshStandardMaterial({color:0x9cb583,map:mapFloorTextures.forest,roughness:.8});
    for (const [left,right,near,far] of [
        [-60,-2.5,-60,60],[2.5,60,-60,60],[-2.5,2.5,-60,-41],[-2.5,2.5,-37,37],[-2.5,2.5,41,60]
    ]) {
        const tile=box((left+right)/2,-.25,(near+far)/2,right-left,.5,far-near,grass,true);
        const uv=tile.geometry.attributes.uv, p=tile.geometry.attributes.position;
        for(let i=0;i<uv.count;i++) uv.setXY(i,(p.getX(i)+tile.position.x+60)/120,(p.getZ(i)+tile.position.z+60)/120);
        tile.castShadow=false;
    }
    const rock=matte(0x4f4b40), concrete=matte(0x626e64), copper=matte(0xae7650);
    const glassWater=new THREE.MeshStandardMaterial({color:0x35b9b1,emissive:0x176c69,emissiveIntensity:.75,roughness:.22});
    const amber=new THREE.MeshBasicMaterial({color:0xffcc88});
    const green=new THREE.MeshBasicMaterial({color:0xc2ec78});
    function tube(points,radius,material) {
        const path=new THREE.CatmullRomCurve3(points.map(([x,y,z])=>new THREE.Vector3(x,y,z)));
        mesh(new THREE.TubeGeometry(path,20,radius,7,false),material,0,0,0);
    }
    box(0,-7.3,0,38,.6,90,concrete,true);
    for(const side of [-1,1]) {
        box(side*19.25,-3.7,0,.5,6.6,91,rock,true);
        box(0,-3.7,side*45.25,39,6.6,.5,rock,true);
        for(const x of [-11,11]) box(x,-3.7,side*16,16,6.6,.6,rock,true);
        box(0,-1.06,side*16,6,1.1,.6,rock,true);
        box(side*15.3,-1.4,0,.44,.44,86,copper);
        for(const z of [-34,-24,24,34]) {
            const x=side*17.9;
            tube([[x,-.5,z],[x-side*1.6,-2,z+.5],[x-side*2.7,-4,z-1],[x-side*4,-6.8,z+1]],.33,bark);
            tube([[x-side*1.6,-2,z+.5],[x-side*3.4,-3.1,z+2],[x-side*4.5,-5.7,z+3]],.14,bark);
        }
        const pumpX=side*8;
        box(pumpX,-6.75,0,4.8,.5,5.2,metal,true);
        mesh(new THREE.CylinderGeometry(1.7,1.7,4.2,20),metal,pumpX,-4.4,0,true);
        mesh(new THREE.CylinderGeometry(1.74,1.74,1.55,20),glassWater,pumpX,-4.1,0);
        tube([[pumpX,-2.4,0],[pumpX,-1.4,0],[side*15.3,-1.4,0]],.23,copper);
        for(const z of [-36,-26,-13,0,13,26,36]) {
            box(side*6,-.64,z,2.7,.16,.28,amber);
            if (z===0 || Math.abs(z)===26) {
                const lamp=new THREE.PointLight(0xffdca1,2.3,24,1.4);
                lamp.position.set(side*6,-.9,z);
                scene.add(lamp); parts.push(lamp);
            }
        }
        for(const z of [-39,39]) {
            box(side*2.55,.37,z,.19,.74,4.2,metal,true);
            if (side===1) for(let y=-6.7;y<.5;y+=.42) box(0,y,z,1.35,.105,.13,copper);
            box(side*.69,-3.22,z,.13,7.56,.14,metal);
        }
    }
    // Slatted decks loop through the crowns. The rails open at each vine landing.
    const trailY=greenhouseLevels[2], rope=matte(0x827252);
    const vine=gameSurfaceTextures.apply(matte(0x4c883e), 'leaves', 1.6);
    const canopy=gameSurfaceTextures.apply(matte(0x375850), 'leaves', 2.8);
    for(const [x,z,w,d] of greenhouseWalkways) {
        box(x,trailY-.19,z,w,.38,d,wood,true);
        const count=Math.floor((w-.39)/.57)+1;
        const seams=new THREE.InstancedMesh(new THREE.BoxGeometry(.035,.016,d-.08),bark,count);
        const transform=new THREE.Matrix4();
        for(let i=0;i<count;i++) seams.setMatrixAt(i,transform.makeTranslation(x-w/2+.24+i*.57,trailY+.008,z));
        seams.userData.noCollision=true;
        scene.add(seams); parts.push(seams);
    }
    const railCollisionMaterial=new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,colorWrite:false});
    function rail(x,z,w,d) {
        box(x,trailY+.5,z,w,1,d,railCollisionMaterial,true).castShadow=false;
        for (const y of [.42,.95]) box(x,trailY+y,z,w,.08,d,rope);
        const length=Math.max(w,d), posts=Math.ceil(length/3);
        for(let i=0;i<=posts;i++) {
            const offset=(i/posts-.5)*(length-.18);
            box(x+(w>d ? offset : 0),trailY+.49,z+(d>w ? offset : 0),.14,1.05,.14,bark);
        }
    }
    for(const side of [-1,1]) {
        rail(side*18.42,0,.16,28.8);
        rail(side*13.58,0,.16,19);
        rail(0,side*9.58,27,.16);
        for(const x of [-10.2,10.2]) rail(x,side*14.42,16.3,.16);
        const z=side*16;
        tube([[0,.3,z],[.19,2.8,z-.08],[-.26,5.5,z+.12],[0,8.8,z],[0,9.3,side*14]],.16,vine);
        for(let i=0;i<15;i++) {
            const leaf=mesh(new THREE.SphereGeometry(1,8,5),i%4===0 ? green : vine,Math.sin(i*2.2)*.38,.75+i*.54,z);
            leaf.scale.set(.53,.13,.29);
            leaf.rotation.z=Math.sin(i*2)*.8;
        }
        box(0,.08,side*17,1.25,.16,.24,green);
        box(0,trailY+.035,side*13,1.25,.07,.24,green);
        box(0,.08,side*42,1.7,.16,.22,amber);
        for(const cz of [-12,12]) {
            const x=side*22.2;
            mesh(new THREE.CylinderGeometry(.56,1.12,12,9),bark,x,6,cz,true);
            tube([[x,7,cz],[x-side*1.7,10.8,cz],[x-side*5.2,12.9,cz+2]],.33,bark);
            for(let i=0;i<7;i++) {
                const crown=mesh(new THREE.IcosahedronGeometry(1,1),i%3===0 ? vine : canopy,
                    x+Math.sin(i*2.4)*3.2,13.7+(i%3)*1.25,cz+Math.cos(i*2.4)*3.7);
                crown.scale.set(4.5,2.35,4.2);
            }
            tube([[x,13,cz],[side*18.45,10.8,cz],[side*18.45,9,cz]],.055,rope);
        }
    }
    greenhouseSolids.length=0;
    for (const part of parts) {
        if (part.isMesh && !part.userData.noCollision) greenhouseSolids.push(new THREE.Box3().setFromObject(part));
    }
    return parts;
}

const dockGallery = { x: 27, halfWidth: 9, halfLength: 30, topRatio: .55, height: 4.5 };
const dockLevels = [-8,0,10];
const dockShip = {halfWidth:14,halfLength:24};
const dockAccess = [-1,1].flatMap(side=>[
    {x:0,z:side*18,ends:[{y:dockLevels[0],z:side*18},{y:0,z:side*21}]},
    {x:0,z:side*25,ends:[{y:0,z:side*25},{y:dockLevels[2],z:side*25}],gravityLift:true}
]);
const dockSolids = [];

function insideDockShip(x,z) {
    return Math.abs(x)<=dockShip.halfWidth && Math.abs(z)<=dockShip.halfLength;
}

function dockLayer(position,offset=0) {
    const feet = position.y-offset;
    return feet<-2 ? 0 : feet>7 ? 2 : 1;
}

function dockHeight(x,z,feet=0) {
    if (feet>=dockLevels[2]-.25 && Math.abs(x)<=3 && Math.abs(Math.abs(z)-25.8)<=1.8) return dockLevels[2];
    if (insideDockShip(x,z)) {
        if (feet>=dockLevels[2]-.25) return dockLevels[2];
        if (feet<-.28 || (Math.abs(x)<2.5 && Math.abs(Math.abs(z)-18)<2)) return dockLevels[0];
    }
    const d = dockGallery;
    const edge = Math.max(Math.abs(Math.abs(x)-d.x)/d.halfWidth, Math.abs(z)/d.halfLength);
    return d.height * THREE.MathUtils.clamp((1-edge)/(1-d.topRatio),0,1);
}

const climbMaps = {
    crossing: {levels:crossingLevels,connections:crossingLadders,layer:crossingLayer,height:crossingHeight,solids:crossingSolids},
    greenhouse: {levels:greenhouseLevels,connections:greenhouseAccess,layer:greenhouseLayer,height:greenhouseHeight,solids:greenhouseSolids},
    aurora_9: {levels:dockLevels,connections:dockAccess,layer:dockLayer,height:dockHeight,solids:dockSolids},
    ...Object.fromEntries(Object.keys(skyExtraDecks).map(id=>[id,{
        levels:skyLevels,connections:skyConnections[id],layer:skyLayer,
        height:(x,z,feet)=>skyHeight(id,x,z,feet),solids:skySolids[id]
    }])),
    ...Object.fromEntries(Object.entries(facilityLayouts).map(([id,{connections,solids}])=>[id,{
        levels:facilityLevels,connections,layer:facilityLayer,
        height:(x,z,feet)=>facilityHeight(id,x,z,feet),solids
    }]))
};

function drawDockPlan(ctx,size,level) {
    function rect(x,z,w,d,color) {
        const a = worldToMinimap({x:x-w/2,z:z+d/2},size);
        const b = worldToMinimap({x:x+w/2,z:z-d/2},size);
        ctx.fillStyle = color;
        ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);
    }
    if (level===1) {
        rect(0,0,106,106,'#293744');
        for (const x of [-27,27]) rect(x,0,18,60,'#4e677a');
        rect(0,0,28,48,'#586e7e');
    } else {
        rect(0,0,28,48,level===0 ? '#345869' : '#556472');
        if (level===0) rect(0,-21,23,1.5,'#71eee8');
        else {
            for (const z of [-15,15]) for (const x of [-8.75,8.75]) rect(x,z,10.5,1.1,'#24323d');
            for (const z of [-25.8,25.8]) rect(0,z,6,3.6,'#556472');
        }
    }
    for (const {x,ends,gravityLift} of dockAccess) {
        const end=ends.find(({y})=>y===dockLevels[level]);
        if(end) rect(x,end.z,2.8,2.8,gravityLift ? '#63eaff' : '#ffc079');
    }
}

function decorateAurora() {
    const parts = [];
    const materials = new Map();
    function mesh(geometry, color, x,y,z, solid=true, glow=false) {
        const key = glow ? -color : color;
        if (!materials.has(key)) materials.set(key,glow ? new THREE.MeshBasicMaterial({color})
            : new THREE.MeshStandardMaterial({color,roughness:.65,metalness:.28}));
        const mat = materials.get(key);
        const m = new THREE.Mesh(geometry,mat);
        m.position.set(x,y,z);
        m.castShadow = m.receiveShadow = !glow;
        m.userData.noCollision = !solid;
        parts.push(m);
        scene.add(m);
        return m;
    }
    function box(x,y,z,w,h,d,color,solid=true,glow=false) {
        return mesh(new THREE.BoxGeometry(w,h,d),color,x,y,z,solid,glow);
    }
    const steel = 0x455b70, light = 0x79f5e1, amber = 0xffaa4d;
    const hull=0x304656, panel=0x7890a0, dark=0x1e3040, cargo=0x907051;
    const [bridgeY,,holdY]=dockLevels;
    const {halfWidth,halfLength}=dockShip;
    const deckTexture=mapFloorTextures.factory;
    // The docking deck contains two shafts down to the ship's bridge.
    for (const [left,right,near,far] of [
        [-60,-2.5,-60,60],[2.5,60,-60,60],[-2.5,2.5,-60,-20],[-2.5,2.5,-16,16],[-2.5,2.5,20,60]
    ]) {
        const tile=box((left+right)/2,-.25,(near+far)/2,right-left,.5,far-near,0x738399);
        tile.material.map=deckTexture;
        tile.castShadow=false;
        const uv=tile.geometry.attributes.uv, p=tile.geometry.attributes.position;
        for(let i=0;i<uv.count;i++) uv.setXY(i,(p.getX(i)+tile.position.x+60)/120,(p.getZ(i)+tile.position.z+60)/120);
    }
    box(0,bridgeY-.3,0,2*halfWidth,.6,2*halfLength,steel);
    box(0,holdY-.35,0,2*halfWidth,.7,2*halfLength,panel);
    box(0,holdY+6.6,0,2*halfWidth+1,.6,2*halfLength,dark);
    const liftField=new THREE.MeshBasicMaterial({color:0x50cfff,transparent:true,opacity:.13,
        depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending});
    for (const {x,z,ends,gravityLift} of dockAccess) {
        const [{y:low},{y:high}] = ends;
        if (gravityLift) {
            const landingZ=Math.sign(z)*25.8;
            box(x,high-.35,landingZ,6,.7,3.6,panel);
            for (const side of [-1,1]) box(x+side*2.9,high+.43,landingZ,.2,.86,3.6,steel);
            box(x,high+.43,Math.sign(z)*27.5,6,.86,.2,steel);
            for (const y of [low,high]) {
                mesh(new THREE.CylinderGeometry(1.76,1.76,.12,32),dark,x,y+.06,z,false);
                mesh(new THREE.TorusGeometry(1.58,.075,8,36),light,x,y+.14,z,false,true).rotation.x=Math.PI/2;
            }
            const column = new THREE.Mesh(new THREE.CylinderGeometry(1.56,1.56,high-low,32,1,true),liftField);
            column.position.set(x,(low+high)/2,z);
            column.userData.noCollision=true;
            scene.add(column); parts.push(column);
            for(let i=0;i<20;i++) {
                const angle=i*2.39996, radius=1.1+(i%3)*.14;
                mesh(new THREE.OctahedronGeometry(.07+(i%3)*.025),light,
                    x+Math.cos(angle)*radius,low+.4+i*.48,z+Math.sin(angle)*radius,false,true).scale.y=2.1;
            }
            continue;
        }
        for(const side of [-1,1]) box(x+side*.77,(low+high)/2,z,.17,high-low+.65,.21,steel,false);
        for(let y=low+.27;y<high+.4;y+=.42) box(x,y,z,1.6,.105,.17,panel,false);
        for(const end of ends) box(x,end.y+.025,end.z,1.9,.05,.35,amber,false,true);
    }
    box(0,bridgeY+2.35,-23.65,23,2.2,.17,0x236b86,false,true);
    box(0,bridgeY+2.35,-23.50,20,.06,.08,light,false,true);
    for (const x of [-9,-3,3,9]) {
        box(x,bridgeY+.62,-21.5,3.4,1.24,1.1,dark);
        box(x,bridgeY+1.3,-21.5,2.8,.12,.75,light,false,true);
    }
    for (const side of [-1,1]) {
        box(side*(halfWidth+.25),bridgeY/2,0,.5,-bridgeY,49,hull);
        box(0,bridgeY/2,side*(halfLength+.25),29,-bridgeY,.5,hull);
        box(side*(halfWidth+.28),holdY+3.15,0,.56,6.3,48,hull);
        for(const z of [-24,-15,15,24]) {
            // Doorways join the gangways to the cargo bay within the hull.
            box(side*8.75,holdY+3.15,z,10.5,6.3,.55,hull);
            box(side*3.48,holdY+2.35,z,.12,4.7,.62,amber,false,true);
        }
        box(0,holdY+5.55,side*15,7,1.5,.55,hull);
        box(0,holdY+5.55,side*24,7,1.5,.55,hull);
        for(const z of [-10,2,10]) {
            const x=side*9.5;
            box(x,holdY+1.1,z,4.5,2.2,3.75,cargo);
            for(const edge of [-1,1]) box(x+edge*1.48,holdY+1.12,z,.13,2.25,3.8,steel,false);
            box(x,holdY+1.16,z-1.89,1.7,.25,.06,amber,false,true);
        }
        for(const z of [-18,18]) box(side*2.55,.36,z,.16,.72,4.1,panel);
        for(const z of [-10,10]) {
            box(side*14,3.8,z,.8,7.6,.9,steel);
            box(side*14,6.6,z,.9,.42,1.05,light,false,true);
            box(side*14,.025,z,5,.05,.22,amber,false,true);
        }
        for(const z of [-12,0,12]) {
            box(side*10,-.61,z,5,.16,.34,light,false,true);
            box(side*8,holdY+6.2,z,7,.16,.34,light,false,true);
            box(side*10,bridgeY+1.0,z,2.4,2,3.2,dark);
            box(side*10,bridgeY+2.05,z,1.8,.12,2.1,0x4ab4c2,false,true);
        }
        for (const z of [-20,20]) {
            const x=side*10;
            box(x,4.2,z,1.05,8.4,1.05,steel);
            box(x,7.85,z,1.11,.75,1.11,light,false,true);
            box(x-side*1.3,7.2,z,3.4,.48,.68,steel);
        }
        for(const y of [bridgeY+4,holdY+4.8]) {
            const lamp=new THREE.PointLight(0x9fe5ff,3.5,29,1.25);
            lamp.position.set(side*7,y,side*7);
            scene.add(lamp); parts.push(lamp);
        }
        const d=dockGallery;
        const ramp=mesh(new THREE.CylinderGeometry(d.topRatio*Math.SQRT2,Math.SQRT2,d.height,4,1,false,Math.PI/4),
            0x536d80,side*d.x,d.height/2,0,false);
        ramp.scale.set(d.halfWidth,1,d.halfLength);
        ramp.userData.deckSurface=true;
        for (const z of [-12,0,12]) box(side*31.6,4.53,z,.18,.05,6,light,false,true);
        // Generator alcoves and a ground-level airlock between them.
        for (const z of [-16,16]) {
            box(side*43,1.8,z,4.5,3.6,5.4,steel);
            for (const offset of [-1,0,1]) box(side*40.7,2,z+offset,.12,1.6,.38,amber,false,true);
        }
        for(const z of [-4,4]) box(side*45,2.8,z,2,5.6,1.2,steel);
        box(side*45,5.5,0,2,.8,9,steel);
        box(side*46,2.4,0,.4,4.8,7.2,0x273c51);
        for (const z of [-34,34]) {
            const field = box(side*46,2.25,z,.22,4.5,12,0x39dcef);
            field.material=field.material.clone();
            field.material.transparent=true; field.material.opacity=.32;
            for(const end of [-6,6]) box(side*46,2.4,z+end,.75,4.8,.75,steel);
        }
    }
    // A repeatable star field and silhouetted wreckage outside the navigable deck.
    let seed=9109;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const stars=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),new THREE.MeshBasicMaterial({color:0xc9e7ff}),420);
    const star=new THREE.Object3D();
    for(let i=0;i<stars.count;i++) {
        const angle=random()*Math.PI*2, elevation=random()*1.45-.18;
        star.position.set(105*Math.cos(elevation)*Math.cos(angle),105*Math.sin(elevation),105*Math.cos(elevation)*Math.sin(angle));
        star.scale.setScalar(.055+random()*.18); star.updateMatrix(); stars.setMatrixAt(i,star.matrix);
    }
    stars.userData.noCollision=true; scene.add(stars); parts.push(stars);
    for(let i=0;i<24;i++) {
        const angle=random()*Math.PI*2;
        const scrap=box(78*Math.cos(angle),random()*30-6,78*Math.sin(angle),1+random()*5,.5+random(),2+random()*6,steel,false);
        scrap.rotation.set(random(),random()*3,random());
    }
    dockSolids.length=0;
    for(const part of parts) {
        if(part.isMesh && !part.userData.noCollision) dockSolids.push(new THREE.Box3().setFromObject(part));
    }
    return parts;
}

const MAPS = {
    backstage: {
        bgColor: 0x181609, fogColor: 0x4f4528, fogNear: 9, fogFar: 42,
        floorColor: 0x6b5b39, floorTexture: 'factory',
        boundaryColor: 0x655131, hideBoundary: true,
        ambientColor: 0xffe6a3, ambientIntensity: 1.15,
        sunColor: 0xffe5a0, sunIntensity: .35,
        hemiSky: 0xffecba, hemiGround: 0x86734e, hemiIntensity: .6,
        decorate: decorateBackstage
    },
    default: {
        bgColor: 0x1a1a2e, fogColor: 0x1a1a2e, fogNear: 30, fogFar: 120,
        floorColor: 0x3a3a4a, floorTexture: null,
        boundaryColor: 0x556677,
        ambientColor: 0x404060, ambientIntensity: 0.6,
        sunColor: 0xfff5e8, sunIntensity: 1.8,
        hemiSky: 0x87ceeb, hemiGround: 0x3d2b1f, hemiIntensity: 0.4,
        showGrid: true, decorate: null
    },
    forest: {
        bgColor: 0x16210f, fogColor: 0x1c2c14, fogNear: 20, fogFar: 90,
        floorColor: 0xffffff, floorTexture: 'forest',
        boundaryColor: 0x3a5a28,
        ambientColor: 0x445c34, ambientIntensity: 0.65,
        sunColor: 0xfff2d0, sunIntensity: 1.6,
        hemiSky: 0x8fbf6e, hemiGround: 0x2d3a1e, hemiIntensity: 0.45,
        showGrid: false, decorate: decorateForest
    },
    ruins: {
        bgColor: 0x2a2418, fogColor: 0x3a3122, fogNear: 22, fogFar: 100,
        floorColor: 0xffffff, floorTexture: 'ruins',
        boundaryColor: 0x8a7a63,
        ambientColor: 0x6b5f47, ambientIntensity: 0.6,
        sunColor: 0xffe4b0, sunIntensity: 1.7,
        hemiSky: 0xcbb98f, hemiGround: 0x4a3f2c, hemiIntensity: 0.4,
        showGrid: false, decorate: decorateRuins
    },
    castle: {
        bgColor: 0x14151a, fogColor: 0x1f2128, fogNear: 20, fogFar: 95,
        floorColor: 0xffffff, floorTexture: 'castle',
        boundaryColor: 0x5b5e63,
        ambientColor: 0x40434a, ambientIntensity: 0.55,
        sunColor: 0xd8dfff, sunIntensity: 1.4,
        hemiSky: 0x6b7280, hemiGround: 0x24262b, hemiIntensity: 0.4,
        showGrid: false, decorate: decorateCastle
    },
    city: {
        bgColor: 0x10131c, fogColor: 0x181c26, fogNear: 22, fogFar: 100,
        floorColor: 0xffffff, floorTexture: 'city',
        boundaryColor: 0x2f3d54,
        ambientColor: 0x8394ae, ambientIntensity: 0.9,
        sunColor: 0xcfe0ff, sunIntensity: 1.3,
        hemiSky: 0xa2b9d1, hemiGround: 0x4c5055, hemiIntensity: 0.65,
        showGrid: false, decorate: decorateCity
    },
    roofs: {
        bgColor: 0x0a0d16, fogColor: 0x11141f, fogNear: 55, fogFar: 180,
        floorColor: 0xffffff, floorTexture: 'roofs',
        boundaryColor: 0x5a5d60,
        ambientColor: 0x38405c, ambientIntensity: 0.55,
        sunColor: 0xcfe0ff, sunIntensity: 1.5,
        hemiSky: 0x27314a, hemiGround: 0x0c0e14, hemiIntensity: 0.4,
        showGrid: false, decorate: decorateRoofs,
        hideBoundary: true, fallDeath: true
    },
    powerplant: {
        hideBoundary:true, bgColor: 0x93aeb4, fogColor: 0x92a6a6, fogNear: 75, fogFar: 205,
        floorColor: 0xffffff, floorTexture: 'powerplant',
        boundaryColor: 0x33383c,
        ambientColor: 0x3c4a2e, ambientIntensity: 0.6,
        sunColor: 0xdfffcf, sunIntensity: 1.4,
        hemiSky: 0x9fd66a, hemiGround: 0x24261c, hemiIntensity: 0.4,
        showGrid: false, decorate: decoratePowerplant
    },
    factory: {
        hideBoundary:true, bgColor: 0xc2a58b, fogColor: 0xb49e8c, fogNear: 75, fogFar: 205,
        floorColor: 0xffffff, floorTexture: 'factory',
        boundaryColor: 0x5c554a,
        ambientColor: 0x5c5142, ambientIntensity: 0.6,
        sunColor: 0xffd9a0, sunIntensity: 1.5,
        hemiSky: 0xa88f6a, hemiGround: 0x2a241c, hemiIntensity: 0.4,
        showGrid: false, decorate: decorateFactory
    },
    canyon: {
        hideBoundary:true,        bgColor: 0x3a2415, fogColor: 0x6b4526, fogNear: 26, fogFar: 110,
        floorColor: 0xffffff, floorTexture: 'canyon',
        boundaryColor: 0x7c4526,
        ambientColor: 0x8a5a34, ambientIntensity: 0.65,
        sunColor: 0xffdca0, sunIntensity: 1.9,
        hemiSky: 0xffb877, hemiGround: 0x5a3419, hemiIntensity: 0.45,
        showGrid: false, decorate:()=>buildTerrainSite('canyon')
    },
    arctic: {
        hideBoundary:true,        bgColor: 0x9fc8dc, fogColor: 0xaed4e6, fogNear: 20, fogFar: 90,
        floorColor: 0xffffff, floorTexture: 'arctic',
        boundaryColor: 0x7fa8c2,
        ambientColor: 0xb8d8ea, ambientIntensity: 0.75,
        sunColor: 0xf0faff, sunIntensity: 2.0,
        hemiSky: 0xcdeaff, hemiGround: 0x5f7f95, hemiIntensity: 0.5,
        showGrid: false, decorate:()=>buildTerrainSite('arctic')
    },
    harbor: {
        bgColor: 0x0f1a1e, fogColor: 0x16262b, fogNear: 22, fogFar: 100,
        floorColor: 0xffffff, floorTexture: 'harbor',
        boundaryColor: 0x2e4a52,
        ambientColor: 0x2e4650, ambientIntensity: 0.6,
        sunColor: 0xffe8c0, sunIntensity: 1.5,
        hemiSky: 0x4a7a8a, hemiGround: 0x141e20, hemiIntensity: 0.4,
        showGrid: false, decorate: decorateHarbor
    }
};

MAPS.shifting_maze = {...MAPS.default, bgColor:0x101725, fogColor:0x101725, fogNear:30, fogFar:94,
    ambientColor:0xc2d6ee, ambientIntensity:1.55, hemiSky:0xb6d5ff, hemiGround:0x566d87,
    hemiIntensity:1.1, sunColor:0xe6f4ff, sunIntensity:1.35, showGrid:false,
    hideBoundary:true, decorate:decorateMaze};
MAPS.greenhouse = {...MAPS.forest,bgColor:0x54796d,fogColor:0x87b8a0,fogNear:40,fogFar:126,
    floorColor:0x9cb583,sunColor:0xffedb5,sunIntensity:2,hemiSky:0xb5ffd9,decorate:decorateGreenhouse};
MAPS.aurora_9 = {...MAPS.default,bgColor:0x030711,fogColor:0x111a2a,fogNear:65,fogFar:185,
    floorColor:0x738399,floorTexture:'factory',sunColor:0xe9efff,sunIntensity:2,hemiSky:0xb8deff,
    hemiGround:0x3c4658,showGrid:false,hideBoundary:true,decorate:decorateAurora};
MAPS.relay = {...MAPS.factory,bgColor:0x111921,fogColor:0x253238,fogNear:35,fogFar:145,hideBoundary:true,
    floorColor:0x82898e,ambientIntensity:.8,hemiIntensity:.65,sunIntensity:1.2,decorate:()=>buildTerrainSite('relay')};
MAPS.crossing = {...MAPS.roofs,bgColor:0x9e7988,fogColor:0xd9a698,fogNear:38,fogFar:120,
    sunColor:0xffcb93,sunIntensity:2,hemiSky:0xf5c4ba,hemiGround:0x554965,decorate:decorateCrossing};
MAPS.sky_islands = {...MAPS.default, bgColor:0x758fab,fogColor:0xa6bdd0,fogNear:55,fogFar:150,
    sunColor:0xffebc6, hemiSky:0xd6fcff, hideBoundary:true,fallDeath:true,showGrid:false,decorate:decorateSky};
MAPS.sky_hazard_deck = {...MAPS.harbor, bgColor:0x212b40,fogColor:0x374758,fogNear:44,fogFar:120,
    sunColor:0xffe5a9,sunIntensity:2.6, hideBoundary:true,fallDeath:true,decorate:decorateSky};

for (const [id, arena] of Object.entries(indoorArenas)) {
    MAPS[id] = {...MAPS.factory, hideBoundary:true, showGrid:false, floorColor:arena.floor,
        bgColor:arena.shell, fogColor:arena.shell, fogNear:32, fogFar:105,
        hemiSky:arena.lamp, sunColor:arena.lamp, sunIntensity:1.15,
        ambientIntensity:id === 'dark_bay' ? .48 : .8, decorate:() => decorateIndoor(id)};
}

MAPS.skyscraper = {...MAPS.default,decorate:decorateSkyscraper,bgColor:0xaac6d5,fogColor:0xb3c6d1,
    fogNear:66,fogFar:176,floorTexture:null,ambientColor:0xc2d7ea,ambientIntensity:1.15,
    hemiSky:0xffe6c6,hemiIntensity:1.1,sunColor:0xffddaa};

// Применяет выбранную карту: тему освещения/тумана/пола и процедурный декор.
// Боевые стены (walls) остаются общей игровой механикой для всех карт, а
// коллизии декора перестраиваются вместе с выбранной картой.
const parkourPlatforms = [];
const arenaHills = [
    { x: -13, z: 9, base: 7, top: 2.5, height: 2.4 },
    { x: 21, z: 11, base: 9, top: 3.5, height: 3.6 },
    { x: -34, z: -10, base: 6, top: 2, height: 2 },
    { x: -7, z: -26, base: 7, top: 3, height: 2.8 },
    { x: 12, z: -36, base: 5, top: 1.8, height: 1.5 },
    { x: 35, z: -16, base: 6.5, top: 2.4, height: 2.5 },
    { x: 9, z: 33, base: 6, top: 2, height: 2.2 },
    { x: -32, z: 29, base: 8, top: 3.5, height: 3.1 }
];
const hillMeshes = [];
const bridgeDecks = [];

function arenaHillHeight(x,z) {
    let height = 0;
    for (const hill of arenaHills) {
        const distance = Math.max(Math.abs(x - hill.x), Math.abs(z - hill.z));
        const slope = THREE.MathUtils.clamp((hill.base - distance) / (hill.base - hill.top), 0, 1);
        height = Math.max(height, hill.height * slope);
    }
    return height;
}

function terrainHeight(x, z, feet=0) {
    if (currentMapId === 'backstage') return 0;
    if (currentMapId==='shifting_maze') return mazeHeight(feet);
    if (currentMapId==='crossing') return crossingHeight(x,z,feet);
    if(terrainSites[currentMapId]) return siteHeight(x,z,feet);
    if (currentMapId==='castle') return castleHeight(x,z,feet);
    if (currentMapId==='roofs') return roofHeight(x,z,feet);
    if (currentMapId==='factory') return factoryHeight(x,z,feet);
    if (currentMapId==='powerplant') return plantHeight(x,z,feet);
    if (currentMapId==='city') return cityHeight(x,z,feet);
    if (currentMapId==='ruins') return ruinsHeight(x,z);
    if (currentMapId==='forest') {
        const mine=mineHeight(x,z,feet);
        if(mine!==null) return mine;
    }
    if (currentMapId === 'skyscraper') {
        // Hills occupy the ground floor; upper storeys keep their own support.
        return Math.max(towerGround(x,z,feet), arenaHillHeight(x,z));
    }
    if (facilityLayouts[currentMapId]) return facilityHeight(currentMapId,x,z,feet);
    if (currentMapId === 'relay') return 0;
    if (currentMapId === 'greenhouse') return greenhouseHeight(x,z,feet);
    if (currentMapId === 'aurora_9') return dockHeight(x,z,feet);
    if (skyExtraDecks[currentMapId]) return skyHeight(currentMapId,x,z,feet);
    let height = currentMapId==='forest' ? forestSupport(x,z,feet) : 0;
    height = Math.max(height, arenaHillHeight(x,z));
    for (const plank of bridgeDecks) {
        const size = plank.geometry.parameters;
        if (Math.abs(x - plank.position.x) <= size.width / 2 + .16 &&
            Math.abs(z - plank.position.z) <= size.depth / 2 + .16) {
            height = Math.max(height, plank.position.y + size.height / 2);
        }
    }
    return height;
}

function addArenaHills(cfg) {
    hillMeshes.length = 0;
    for (const hill of arenaHills) {
        const geometry = new THREE.CylinderGeometry(hill.top * Math.SQRT2, hill.base * Math.SQRT2,
            hill.height, 4, 1, false, Math.PI / 4);
        const material = new THREE.MeshStandardMaterial({
            color: new THREE.Color(cfg.floorColor).lerp(new THREE.Color(0x929b90), .35),
            map: floor.material.map, roughness: .9, flatShading: true
        });
        gameSurfaceTextures.apply(material, gameSurfaceTextures.floorSurface(currentMapId));
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(hill.x, hill.height / 2, hill.z);
        mesh.receiveShadow = true;
        mesh.castShadow = true;
        mesh.userData.noCollision = true; // Slopes use their surface height instead of a solid bounding box.
        scene.add(mesh);
        mapDecorations.push(mesh);
        hillMeshes.push(mesh);
    }
}

function applyMap(mapId) {
    const map = MAPS[mapId] ? mapId : 'default';
    currentMapId = map;
    const cfg = MAPS[map];
    clearMapDecorations();
    bridgeDecks.length = 0;

    scene.background = new THREE.Color(cfg.bgColor);
    scene.fog = new THREE.Fog(cfg.fogColor, cfg.fogNear, cfg.fogFar);

    floor.scale.setScalar(map === 'skyscraper' ? 104/120 : map === 'relay' ? 2 : 1);
    floor.material.map = cfg.floorTexture ? mapFloorTextures[cfg.floorTexture] : null;
    floor.material.userData.generatedSurface = null;
    floor.material.color.set(cfg.floorColor);
    gameSurfaceTextures.apply(floor.material, gameSurfaceTextures.floorSurface(map), map === 'city' ? 9 : 4);
    floor.material.needsUpdate = true;

    boundaryWalls.forEach(w => { w.material.color.set(cfg.boundaryColor); w.visible = !cfg.hideBoundary; });

    ambientLight.color.set(cfg.ambientColor);
    ambientLight.intensity = cfg.ambientIntensity;
    sun.color.set(cfg.sunColor);
    sun.intensity = cfg.sunIntensity;
    hemiLight.color.set(cfg.hemiSky);
    hemiLight.groundColor.set(cfg.hemiGround);
    hemiLight.intensity = cfg.hemiIntensity;

    polarGrid.visible = !!cfg.showGrid;

    if (cfg.decorate) mapDecorations = cfg.decorate();
    carveTransitOpening(map,mapDecorations);
    mapDecorations.push(...buildUndergroundStop(map));
    prepareRouteGraph(map);
    floor.visible = map!=='shifting_maze' && !terrainSites[map] && !skyLayouts[map] && map!=='ruins' && map!=='castle' && map!=='city' && map!=='powerplant' && map!=='factory' && map!=='roofs';
    for (const portal of portals) portal.visible = gameMode !== 'netplay' && floor.visible && !indoorArenas[map] && map !== 'backstage';
    portals[2].position.z = map==='aurora_9' ? 35 : 20;
    hillMeshes.length = 0;
    if (map !== 'backstage' && floor.visible && !facilityLayouts[map] && map !== 'aurora_9' && map !== 'greenhouse' && map !== 'relay') addArenaHills(cfg);
    if(map==='forest' || map==='greenhouse' || map==='aurora_9' || facilityLayouts[map]) floor.visible=false;
    // Include slopes, underground rooms and boundary walls created after the main scenery.
    gameSurfaceTextures.decorate(mapDecorations, map);
    for (const wall of boundaryWalls) {
        wall.material.userData.generatedSurface = null;
        gameSurfaceTextures.apply(wall.material, (gameSurfaceTextures.profiles[map] || gameSurfaceTextures.profiles.default)[1]);
    }
}

function mapDisplayName(mapId) {
    return t('map_' + (MAPS[mapId] ? mapId : 'forest'));
}

// ==================== Оружие ====================
// Поле "key" используется для получения локализованного названия через t('weapons.<key>');
// поле "name" оставлено как запасной вариант (по умолчанию — русское название).
const weapons = [
    { key: 'pistol',     name: 'Пистолет',   damage: 1, fireRate: 0.30, magSize: 12, color: 0x888888, model: 'pistol', tracerColor: 0xffffaa, tracerThickness: 0.015, bulletSpeed: 110, range: 32 },
    { key: 'shotgun',    name: 'Дробовик',   damage: 1, fireRate: 0.70, magSize: 6,  color: 0x8B4513, model: 'shotgun', pellets:5, tracerColor: 0xffaa33, tracerThickness: 0.012, bulletSpeed: 95, range: 18 },
    { key: 'rifle',      name: 'Автомат',    damage: 1, fireRate: 0.10, magSize: 30, color: 0x333333, model: 'rifle', automatic: true, tracerColor: 0xffee66, tracerThickness: 0.02, bulletSpeed: 150, range: 65 },
    { key: 'lmg',        name: 'Пулемёт',    damage: 1, fireRate: 0.07, magSize: 100,color: 0x555555, model: 'lmg', automatic: true, tracerColor: 0xffcc00, tracerThickness: 0.025, bulletSpeed: 150, range: 55 },
    { key: 'sniper',     name: 'Снайперская',damage: 12, fireRate: 1.20, magSize: 5,  color: 0x004400, model: 'sniper', tracerColor: 0x77ff77, tracerThickness: 0.03, bulletSpeed: 260, range: 125 },
    { key: 'plasma',     name: 'Плазма',     damage: 2, fireRate: 0.15, magSize: 20, color: 0x00ffff, model: 'plasma', automatic: true, tracerColor: 0x00ffff, tracerThickness: 0.05, bulletSpeed: 45, range: 40 },
    { key: 'rocket',     name: 'Ракетница',  damage: 10,fireRate: 1.50, magSize: 3,  color: 0xff4400, model: 'rocket', explosive:true, tracerColor: 0xff5500, tracerThickness: 0.07, bulletSpeed: 24, range: 58 },
    { key: 'designator', name: 'Целеуказатель', damage:0, fireRate:2.0, magSize:1, color:0xff0000, model:'designator', isDesignator:true, tracerColor: 0xff2222, tracerThickness: 0.01, bulletSpeed: 200 }
];
const powerWeapons = [
    { key: 'flamethrower', name: 'Огнемёт',    damage:1, fireRate:0.05, magSize:999, color:0xff6600, model:'flamethrower', automatic: true, duration:10, tracerColor: 0xff8800, tracerThickness: 0.06, bulletSpeed: 60, range: 12 },
    { key: 'plasmagun',    name: 'Плазмаган',  damage:3, fireRate:0.08, magSize:999, color:0xaa00ff, model:'plasma', automatic: true, duration:10, tracerColor: 0xcc55ff, tracerThickness: 0.05, bulletSpeed: 45, range: 48 },
    { key: 'minigun',      name: 'Миниган',    damage:1, fireRate:0.04, magSize:999, color:0xcccccc, model:'lmg', automatic: true, duration:10, tracerColor: 0xffdd44, tracerThickness: 0.025, bulletSpeed: 150, range: 52 },
    { key: 'railgun',      name: 'Рельсотрон', damage:15,fireRate:1.5, magSize:999, color:0x0088ff, model:'sniper', duration:10, tracerColor: 0x55aaff, tracerThickness: 0.035, bulletSpeed: 260, range: 100 }
];

// ==================== Класс игрока ====================
const equipmentGeometry = new Map();
const equipmentFiles = {
    pistol: 'Pistol_1.fbx', shotgun: 'Shotgun_2.fbx', rifle: 'AssaultRifle2_1.fbx',
    lmg: 'MachineGun_MDR.fbx', plasma: 'Plasma_SciFi_Rifle.fbx', rocket: 'RocketLauncher_RPG.fbx',
    flamethrower: 'Flamethrower_TF2.fbx', minigun: 'Minigun_Gatling.fbx',
    enemyRifle: 'SubmachineGun_2.fbx', sniper: 'SniperRifle_3.fbx',
    plasmagun: 'plasma_power_gun.fbx', railgun: 'railgun_coilgun.fbx', grenade: 'grenade_frag_west.fbx'
};

function loadEquipmentModels() {
    for (const [key, file] of Object.entries(equipmentFiles)) {
        const bytes = Uint8Array.from(atob(equipmentModelData[file]), c => c.charCodeAt(0));
        const coordinates = Float32Array.from(new Int16Array(bytes.buffer), value => value / 32767);
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(coordinates, 3));
        geometry.computeVertexNormals();
        equipmentGeometry.set(key, geometry);
    }
}
loadEquipmentModels();

function assembleWeapon(group, weapon, enemy = false) {
    const key = enemy && weapon.key === 'rifle' && equipmentGeometry.has('enemyRifle') ? 'enemyRifle' : weapon.key;
    const geometry = equipmentGeometry.get(key);
    if (geometry) {
        const tip = { pistol: -.29, shotgun: -.65, rifle: -.645, enemyRifle: -.645, sniper: -.89, plasmagun: -.56, railgun: -.835,
            lmg: -.72, plasma: -.485, rocket: -.59, flamethrower: -.67, minigun: -.715 }[key];
        const length = .12 - tip;
        const material = new THREE.MeshStandardMaterial({ color: weapon.color, roughness: .48, metalness: .32 });
        const mesh = new THREE.Mesh(geometry.clone(), gameSurfaceTextures.applyObject(material, 'alloy', .55));
        mesh.scale.setScalar(length);
        if (key === 'lmg' || key === 'plasma') mesh.rotation.y = Math.PI;
        mesh.position.set(0, .01, tip + length / 2);
        group.add(mesh);
        return new THREE.Vector3(0, .035, tip - .015);
    }
    const shell = new THREE.MeshStandardMaterial({ color: weapon.color, roughness: .48, metalness: .32 });
    const trim = new THREE.MeshStandardMaterial({ color: 0x36414a, roughness: .65 });
    gameSurfaceTextures.applyObject(shell, 'alloy', .25);
    gameSurfaceTextures.applyObject(trim, 'polymer', .18);
    const accent = new THREE.MeshBasicMaterial({ color: weapon.tracerColor });
    const box = (x, y, z, width, height, length, material = shell) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, length), material);
        mesh.position.set(x, y, z);
        group.add(mesh);
        return mesh;
    };
    const tube = (x, y, z, radius, length, material = trim) => {
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 12), material);
        mesh.rotation.x = Math.PI / 2;
        mesh.position.set(x, y, z);
        group.add(mesh);
        return mesh;
    };

    box(0, -.12, .04, .075, .17, .10, trim).rotation.x = .22;
    let tip = -.6;
    switch (weapon.key) {
        case 'pistol':
            box(0, .01, -.09, .09, .11, .32);
            tube(0, .035, -.23, .032, .12);
            box(0, .078, -.23, .015, .025, .025, trim);
            tip = -.29;
            break;
        case 'shotgun':
            box(0, -.015, -.08, .14, .12, .34);
            for (const x of [-.042, .042]) tube(x, .045, -.39, .04, .52);
            box(0, -.025, -.38, .15, .075, .21);
            tip = -.65;
            break;
        case 'rifle':
            box(0, .015, -.19, .11, .13, .51);
            box(0, -.105, -.17, .075, .19, .105, trim).rotation.x = -.2;
            tube(0, .035, -.5, .03, .29);
            box(0, .11, -.12, .05, .05, .12, trim);
            tip = -.645;
            break;
        case 'lmg':
            box(0, .015, -.16, .17, .16, .48);
            box(-.10, -.055, -.16, .18, .17, .22, trim);
            tube(0, .035, -.48, .052, .48);
            for (let i = 0; i < 4; i++) box(-.1, .045, -.11 - i * .035, .10, .026, .019, accent);
            tip = -.72;
            break;
        case 'sniper':
            box(0, -.015, -.19, .105, .12, .5);
            tube(0, .035, -.64, .026, .5);
            tube(0, .126, -.17, .049, .27);
            tube(0, .126, -.032, .043, .012, accent);
            tip = -.89;
            break;
        case 'plasma':
            tube(0, .035, -.23, .082, .51);
            for (let i = 0; i < 4; i++) tube(0, .035, -.18 - i * .088, .093, .026, accent);
            tip = -.485;
            break;
        case 'rocket':
            tube(0, .035, -.25, .133, .65, shell);
            for (const z of [.045, -.545]) tube(0, .035, z, .148, .075);
            box(-.12, .11, -.12, .07, .09, .12, trim);
            tip = -.59;
            break;
        case 'designator':
            box(0, .015, -.12, .16, .13, .27, trim);
            box(0, .086, -.09, .125, .015, .14, accent);
            box(.066, .15, -.21, .012, .18, .012);
            tip = -.26;
            break;
        case 'flamethrower':
            box(0, -.018, -.18, .12, .12, .38, trim);
            for (const x of [-.088, .088]) tube(x, .035, -.12, .057, .27, shell);
            tube(0, .035, -.46, .046, .40);
            tube(0, .035, -.63, .078, .07, shell);
            tube(0, -.025, -.66, .019, .06, accent);
            tip = -.67;
            break;
        case 'plasmagun':
            box(0, .018, -.11, .18, .14, .32, trim);
            for (const x of [-.09, .09]) {
                box(x, .035, -.36, .055, .09, .42);
                box(x, .087, -.36, .032, .016, .35, accent);
            }
            tube(0, .035, -.29, .056, .24, accent);
            tip = -.56;
            break;
        case 'minigun':
            tube(0, .035, -.12, .14, .29, shell);
            for (let i = 0; i < 6; i++) {
                const angle = i * Math.PI / 3;
                tube(.074 * Math.cos(angle), .035 + .074 * Math.sin(angle), -.46, .032, .51);
            }
            tube(0, .035, -.57, .11, .056, shell);
            tip = -.715;
            break;
        case 'railgun':
            box(0, .01, -.12, .15, .14, .3, trim);
            for (const x of [-.057, .057]) {
                box(x, .035, -.50, .045, .081, .67);
                box(x, .08, -.50, .024, .012, .59, accent);
            }
            tip = -.835;
            break;
    }
    return new THREE.Vector3(0, .035, tip - .015);
}

class Player {
    constructor(camera, gunGroup, hud, isSecond = false) {
        this.camera = camera;
        this.gunGroup = gunGroup;
        this.hud = hud;
        this.health = 100; this.maxHealth = 100; this.alive = true;
        this.weaponIndex = 0; this.mag = weapons[0].magSize; this.reserve = 200;
        this.mags = weapons.map(w => w.magSize); // боезапас в магазине для каждого оружия отдельно
        this.grenades = 3; this.designatorCharges = 1; this.kills = 0;
        this.reloading = false; this.reloadStart = 0; this.lastShot = 0; this.recoil = 0;
        this.yaw = 0; this.pitch = 0; this.velocity = new THREE.Vector3();
        this.knockback = new THREE.Vector3();
        this.speed = 8.0; this.jumpPower = 10; this.gravity = 18;
        this.onGround = true; this.height = 1.7; this.radius = 0.4;
        this.stepDistance = 0;
        this.powerWeaponIndex = -1; this.powerWeaponTimer = 0;
        this.prevWeaponIndex = 0; this.prevMag = 12; this.prevReserve = 200;
        this.lastPortalTime = 0;
        this.isSecond = isSecond;
        this.model = null;
        this.detectorActive = false;
        this.detectorTimer = 0;
        this.snareTimer = 0;
        this.tutorialStep = 0;
    }
    shoot() {
        return shoot(this);
    }
    updateHUD() {
        if (!this.hud.health) return;
        this.hud.health.textContent = Math.ceil(this.health);
        const wp = weapons[this.weaponIndex];
        if (!wp) return;
        if (this.hud.weapon) this.hud.weapon.textContent = wp.key ? t(`weapons.${wp.key}`) : wp.name;
        if (this.hud.ammo) {
            if (wp.isDesignator) this.hud.ammo.textContent = t('ammo_charges', this.designatorCharges);
            else this.hud.ammo.textContent = `${this.mag} / ${this.reserve}`;
        }
        if (this.hud.grenades) this.hud.grenades.textContent = this.grenades;
        if (this.hud.strikes) this.hud.strikes.textContent = this.designatorCharges;
        if (this.hud.kills) this.hud.kills.textContent = this.kills;
        if (this.hud.detector) this.hud.detector.textContent = this.detectorActive ? t('detector_active') : '0';
    }

    switchWeapon(index) {
        if (typeof headshotOnlyMode !== 'undefined' && headshotOnlyMode && gameMode !== 'tutorial' && this === player1) return; // только пистолет в этом режиме
        if (this.powerWeaponIndex >= 0) return;
        if (index === this.weaponIndex || index < 0 || index >= weapons.length) return;
        this.mags[this.weaponIndex] = this.mag; // запоминаем оставшиеся патроны текущего оружия
        this.weaponIndex = index;
        heroEvent(this, "draw");
        this.mag = this.mags[index]; // восстанавливаем патроны, оставшиеся у выбранного оружия
        this.buildGunModel(weapons[index]);
        if (typeof FirstPersonAnim !== 'undefined') FirstPersonAnim.triggerEvent(this, 'draw');
        this.reloading = false;
        if (this.hud.reloadBar) this.hud.reloadBar.style.opacity = 0;
        this.updateHUD();
    }

    buildGunModel(weapon) {
        if (!this.isSecond) setSniperScope(false);
        const oldMaterials = new Set();
        this.gunGroup.traverse(part => {
            if (part.isMesh) {
                part.geometry.dispose();
                oldMaterials.add(part.material);
            }
        });
        oldMaterials.forEach(material => material.dispose());
        this.gunGroup.clear();

        this.muzzleOffset = typeof FirstPersonAnim !== 'undefined'
            ? FirstPersonAnim.buildRig(this, weapon, assembleWeapon)
            : (() => {
                const offset = assembleWeapon(this.gunGroup, weapon);
                const flashMat = new THREE.MeshBasicMaterial({ color:0xffaa00, transparent:true, opacity:0 });
                const flash = new THREE.Mesh(new THREE.SphereGeometry(0.06,8,8), flashMat);
                flash.name = "muzzleFlash"; flash.position.copy(offset); this.gunGroup.add(flash);
                const flashPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.12,0.12), new THREE.MeshBasicMaterial({ color:0xffff88, transparent:true, opacity:0, side:THREE.DoubleSide }));
                flashPlane.name = "muzzlePlane"; flashPlane.position.copy(offset); flashPlane.position.z -= .02; this.gunGroup.add(flashPlane);
                this.addHands(weapon);
                this.gunGroup.traverse(part => part.layers.set(this.isSecond ? 2 : 1));
                return offset;
            })();
    }

    addHands(weapon) {
        const skinMat = new THREE.MeshStandardMaterial({ color:0xd9a066, roughness:0.75, metalness:0.05 });
        const sleeveMat = new THREE.MeshStandardMaterial({ color:0x2e3b2e, roughness:0.85, metalness:0.05 });
        gameSurfaceTextures.applyObject(sleeveMat, 'fabric', .12);

        // Задняя (стреляющая) рука — обхватывает рукоятку и спусковую скобу
        const backHand = new THREE.Group();
        const backPalm = new THREE.Mesh(new THREE.BoxGeometry(0.07,0.09,0.065), skinMat);
        backPalm.position.set(0,-0.01,0.015); backHand.add(backPalm);
        const backFingers = new THREE.Mesh(new THREE.BoxGeometry(0.065,0.05,0.05), skinMat);
        backFingers.position.set(0,0.025,-0.03); backHand.add(backFingers);
        const backThumb = new THREE.Mesh(new THREE.BoxGeometry(0.02,0.02,0.05), skinMat);
        backThumb.position.set(0.045,0.03,-0.01); backHand.add(backThumb);
        const backSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.095,0.11,0.17), sleeveMat);
        backSleeve.position.set(0,-0.07,0.14); backSleeve.rotation.x = 0.2; backHand.add(backSleeve);
        backHand.position.set(0,-0.14,0.05); backHand.rotation.x = 0.25;
        this.gunGroup.add(backHand);

        // Передняя (поддерживающая) рука — под стволом/цевьём
        const isDesignator = weapon.model === 'designator';
        const frontZ = isDesignator || weapon.key === 'pistol' ? -0.10 : -0.27;
        const frontHand = new THREE.Group();
        const frontPalm = new THREE.Mesh(new THREE.BoxGeometry(0.065,0.055,0.09), skinMat);
        frontPalm.position.set(0,-0.025,0); frontHand.add(frontPalm);
        const frontFingers = new THREE.Mesh(new THREE.BoxGeometry(0.06,0.05,0.05), skinMat);
        frontFingers.position.set(0,0.01,-0.045); frontFingers.rotation.x = -0.3; frontHand.add(frontFingers);
        const frontSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.1,0.1,0.19), sleeveMat);
        frontSleeve.position.set(0.02,-0.05,0.15); frontSleeve.rotation.x = 0.15; frontSleeve.rotation.y = -0.1; frontHand.add(frontSleeve);
        frontHand.position.set(0,-0.03,frontZ);
        this.gunGroup.add(frontHand);
    }

    reload() {
        if (this.reloading || !this.alive) return;
        const wp = weapons[this.weaponIndex];
        if (wp.isDesignator || this.mag === wp.magSize || this.reserve <= 0) return;
        this.reloading = true;
        this.reloadStart = performance.now()/1000;
        this.reloadElapsed = 0;
        if (this.hud.reloadBar) this.hud.reloadBar.style.opacity = 1;
        this.setReloadProgress(0);
        const reload = wp.key === 'pistol' || wp.key === 'shotgun' ? wp.key : 'rifle';
        playEffect(`reload-${reload}`, .32);
    }

    setReloadProgress(progress) {
        const normalized = THREE.MathUtils.clamp(progress, 0, 1);
        if (this.hud.reloadFill) this.hud.reloadFill.style.width = `${normalized * 100}%`;
        if (this.hud.crosshair) {
            const indicator = this.hud.crosshair.querySelector('.reload-indicator');
            if (indicator) indicator.style.setProperty('--reload-progress', `${normalized * 360}deg`);
            this.hud.crosshair.classList.toggle('reloading', this.reloading);
        }
    }

    finishReload() {
        this.completedReloads=(this.completedReloads || 0)+1;
        const wp = weapons[this.weaponIndex];
        const needed = wp.magSize - this.mag;
        const add = Math.min(needed, this.reserve);
        this.mag += add; this.reserve -= add;
        this.reloading = false;
        if (this.hud.reloadBar) this.hud.reloadBar.style.opacity = 0;
        this.setReloadProgress(1);
        this.updateHUD();
    }

    respawn() {
        this.heroEvent = null; this.aimHeld = false;
        if (this.model) { this.model.userData.falling = false; this.model.userData.landUntil = 0; }
        this.reloading = false; this.reloadElapsed = 0; this.setReloadProgress(0);
        this.detectorActive = false; this.detectorTimer = 0;
        this.snareTimer = 0;
        this.damageFeedback = 0;
        this.hitFeedbackUntil = 0;
        this.nextShotEffect = 0;
        if(undergroundRide?.occupant===this){
            transitRides.delete(this);
            undergroundRide.occupant=null;
            undergroundRide.moving.rotation.x=0;
            undergroundRide.moving.position.y=0;
        }
        const cabin=mapClimbers.get(this)?.cabin;
        if (cabin) cabin.visible=false;
        mapClimbers.delete(this);
        forestClimbers.delete(this);
        forestRopeReadyAt.delete(this);
        this.health = this.maxHealth; this.alive = true;
        this.weaponIndex = 0; this.mag = weapons[0].magSize; this.reserve = 200;
        this.mags = weapons.map(w => w.magSize);
        this.grenades = 3; this.designatorCharges = 1;
        this.powerWeaponIndex = -1; this.powerWeaponTimer = 0;
        this.buildGunModel(weapons[0]); this.updateHUD();
        if (typeof FirstPersonAnim !== 'undefined') FirstPersonAnim.resetState(this);
        const spawn = getPlayerSpawn(this.isSecond);
        this.camera.position.set(spawn.x, this.height, spawn.z);
        this.knockback.set(0,0,0);
        this.velocity.set(0,0,0); this.yaw = spawn.rotation || 0; this.pitch = 0;
        if (this.model) {
            this.model.position.copy(this.camera.position);
            this.model.visible = true;
        }
    }

    damage(amount) {
        if (!this.alive || hasBackstageTestProtection(this)) return;
        if (gameMode === 'campaign' && this === player1 && missionProtectionUntil > 0) return;
        if (amount > 0) {
            heroEvent(this, 'hit');
            if (typeof FirstPersonAnim !== 'undefined') FirstPersonAnim.triggerEvent(this, 'damage', Math.min(1, 0.35 + amount / 50));
            playEffect('hurt', .28);
            this.damageFeedback = Math.min(1, (this.damageFeedback || 0) + .4 + amount / 100);
        }
        if (gameMode === 'tutorial' && this === player1) {
            this.health = Math.max(1, this.health - amount);
            this.updateHUD();
            return;
        }
        if (operation?.perks.has('armor') && this === player1) amount *= .85;
        this.health -= amount;
        if (this === player1 && this.health > 0 && this.health < this.maxHealth * .1) awards.critical();
        if (this.health <= 0) {
            this.health = 0;             // ⬅️ не даём здоровью уйти в минус
            if (!this.isSecond) setSniperScope(false);
            this.alive = false;
            this.updateHUD();            // обновляем HUD уже с зажатым до 0 значением
            this.camera.position.set(0,-999,0);
            if (this.model?.userData.hero?.group.visible) {
                heroEvent(this,'death');
                this.model.visible = true;
            } else if (this.model) this.model.visible = false;
            if (gameMode !== 'pvp' && gameMode !== 'netplay' && this === player1) {
                // ⬅️ раньше проверялось только gameMode === 'solo', из-за чего
                // в "Кампании" и "Обучении" здоровье могло дойти до 0, но
                // игрок формально не "умирал" (экран смерти не появлялся,
                // gameState оставался 'playing'). В PvP смерть обрабатывается
                // отдельно через handleKill(), поэтому здесь она не нужна.
                onPlayerDeath();
            } else if (gameMode === 'netplay' && this === player1) {
                sendNetPlayerState();
                updateNetMatchHUD();
                if (netIsHost) checkNetDeaths();
            }
        } else {
            this.updateHUD();
        }
    }
    heal(amount) { this.health = Math.min(this.health+amount, this.maxHealth); this.updateHUD(); }
}

// ==================== Группы оружия ====================
const gunGroup1 = new THREE.Group(); camera1.add(gunGroup1); gunGroup1.position.set(0.23,-0.22,-0.55);
const gunGroup2 = new THREE.Group(); camera2.add(gunGroup2); gunGroup2.position.set(0.23,-0.22,-0.55);

const player1 = new Player(camera1, gunGroup1, {
    health: health1, weapon: weapon1, ammo: ammo1, grenades: grenades1,
    strikes: strikes1, kills: kills1, detector: detector1, crosshair: crosshair1,
    pickupHint: pickupHint1, reloadBar: reloadBar1, reloadFill: reloadFill1
});
const player2 = new Player(camera2, gunGroup2, {
    health: health2, weapon: weapon2, ammo: ammo2, grenades: grenades2,
    strikes: strikes2, kills: kills2, detector: detector2, crosshair: crosshair2,
    pickupHint: pickupHint2, reloadBar: reloadBar2, reloadFill: reloadFill2
}, true);

player1.buildGunModel(weapons[0]); player1.updateHUD();
player2.buildGunModel(weapons[0]); player2.updateHUD();

// Screen feedback belongs to the local view, including split-screen viewports.
function showHitMarker(player, headshot = false) {
    player.hitFeedbackUntil = performance.now() + (headshot ? 320 : 190);
    player.hitFeedbackHeadshot = headshot;
}

function updateCombatFeedback(timestamp) {
    for (const player of [player1, player2]) {
        if (!player.feedbackLayer) {
            const layer = document.createElement('div');
            layer.className = 'combat-feedback' + (player === player2 ? ' combat-feedback-second' : '');
            layer.setAttribute('aria-hidden', 'true');
            const marker = document.createElement('div');
            marker.className = 'combat-hit-marker';
            layer.append(marker);
            gameView.append(layer);
            player.feedbackLayer = layer;
            player.feedbackMarker = marker;
        }
        const visible = gameState === 'playing' && (player === player1 || gameMode === 'pvp');
        player.feedbackLayer.hidden = !visible;
        const elapsed = Math.max(0, Math.min(.15, (timestamp - (player.feedbackTimestamp || timestamp)) / 1000));
        player.feedbackTimestamp = timestamp;
        player.damageFeedback = visible ? Math.max(0, (player.damageFeedback || 0) - elapsed * 1.8) : 0;
        const lowHealth = visible && player.alive && player.health <= player.maxHealth * .25
            ? .12 + .04 * Math.sin(timestamp * .004) : 0;
        player.feedbackLayer.style.setProperty('--damage-opacity', String(Math.max(lowHealth, player.damageFeedback * .8)));
        player.feedbackMarker.style.opacity = visible && timestamp < (player.hitFeedbackUntil || 0) ? '1' : '0';
        player.feedbackMarker.style.color = player.hitFeedbackHeadshot ? '#ffd46b' : '#fff';
        if (!visible) player.hitFeedbackUntil = 0;
    }
}

// ... (остальной код без камикадзе, с высотой пуль 1.2)

function belongsToPlayerModel(object, model) {
    for (let part = object; part; part = part.parent) if (part === model) return true;
    return false;
}

function createPlayerModel(color) {
    return createAnimatedScout(color);
}


// Logical cameras remain at eye height for movement, networking and shooting.
// A separate camera is used only to draw the over-the-shoulder view.
function renderPlayerView(player) {
    const logical = player.camera;
    if (!player.alive && player.heroEvent?.name === 'death' && player.model && thirdPersonEnabled) {
        const event = player.heroEvent;
        const now = performance.now()/1000;
        if (now < event.until) {
            if (gameState !== 'playing') animateScout(player, Math.min(.1,now-(event.last || now)));
            event.last = now;
            const view = player.thirdPersonCamera || (player.thirdPersonCamera = new THREE.PerspectiveCamera());
            view.copy(logical,false);
            view.position.set(1.7,1,-2.8).applyQuaternion(player.model.quaternion).add(player.model.position);
            view.lookAt(player.model.position);
            renderer.render(scene,view);
            return;
        }
        player.model.visible = false;
    }
    if (!['playing', 'paused'].includes(gameState) || !player.alive) {
        renderer.render(scene, logical);
        return;
    }
    if (!player.model) {
        player.model = createPlayerModel(player === player1 ? 0x25919b : 0xca733d);
        scene.add(player.model);
    }
    updatePlayerModels();
    syncScoutWeapon(player);
    if (player === player1) syncPlayerAppearance(player);
    const scoped = !thirdPersonEnabled || (player === player1 && scopeActive);
    const view = player.thirdPersonCamera || (player.thirdPersonCamera = new THREE.PerspectiveCamera());
    view.copy(logical, false);
    logical.updateMatrixWorld(true);
    const forward = logical.getWorldDirection(new THREE.Vector3());
    const aimRay = new THREE.Raycaster(logical.position, forward, 0, 250);
    const targets = [...getShotObstacles(), ...enemies];
    const other = player === player1 ? player2 : player1;
    if (other.alive && other.model) targets.push(other.model);
    const hit = aimRay.intersectObjects(targets, true)[0];
    const aim = hit ? hit.point : logical.position.clone().addScaledVector(forward, 250);
    if (!scoped) {
        const offset = new THREE.Vector3(.65, .35, 3.2).applyQuaternion(logical.quaternion);
        const distance = offset.length();
        const obstruction = new THREE.Raycaster(logical.position, offset.normalize(), 0, distance + .2)
            .intersectObjects(getShotObstacles(), true)[0];
        view.position.copy(logical.position).addScaledVector(offset,
            obstruction ? Math.max(0, Math.min(distance, obstruction.distance - .25)) : distance);
        view.lookAt(aim);
    }
    const wasVisible = player.model.visible;
    const gunVisible = player.gunGroup.visible;
    player.model.visible = !scoped && view.position.distanceTo(logical.position) > .6;
    player.gunGroup.visible = scoped && gunVisible && !player.traversalKind;
    try {
        renderer.render(scene, view);
    } finally {
        player.model.visible = wasVisible;
        player.gunGroup.visible = gunVisible;
    }
}

function setupNetModels() {
    if (!player1.model) { player1.model = createPlayerModel(netIsHost ? 0x25919b : 0xca733d); scene.add(player1.model); }
    if (!player2.model) { player2.model = createPlayerModel(netIsHost ? 0xca733d : 0x25919b); scene.add(player2.model); }
    player1.model.position.copy(player1.camera.position);
    player2.model.position.copy(player2.camera.position);
    hud2.style.display = 'block';
    pickupHint2.style.display = 'none';
    reloadBar2.style.display = 'none';
}

function removePvPModels() {
    if (player1.model) { scene.remove(player1.model); player1.model = null; }
    if (player2.model) { scene.remove(player2.model); player2.model = null; }
    hud2.style.display = 'none';
    pickupHint2.style.display = 'none';
    reloadBar2.style.display = 'none';
}

function updatePlayerModels() {
    if (player1.model && player1.alive) {
        player1.model.position.copy(player1.camera.position);
        player1.model.position.y -= 0.9;
        const dir = new THREE.Vector3(-Math.sin(player1.traversalYaw ?? player1.yaw), 0, -Math.cos(player1.traversalYaw ?? player1.yaw));
        player1.model.lookAt(player1.model.position.clone().add(dir));
    }
    if (player2.model && player2.alive) {
        player2.model.position.copy(player2.camera.position);
        player2.model.position.y -= 0.9;
        const dir = new THREE.Vector3(-Math.sin(player2.traversalYaw ?? player2.yaw), 0, -Math.cos(player2.traversalYaw ?? player2.yaw));
        player2.model.lookAt(player2.model.position.clone().add(dir));
    }
}

// ==================== Общие объекты ====================
const walls = [];
const enemies = []; const enemyBullets = []; const thrownGrenades = [];
const _shieldLookHelper = new THREE.Object3D(); // вспомогательный объект для плавного поворота Щитоносца
const MAX_ENEMY_BULLETS = 30; // <-- ГЛОБАЛЬНОЕ ОГРАНИЧЕНИЕ
const MINIMAP_WORLD_HALF_SIZE = 55;

// Все твёрдые объекты мира, независимо от того, созданы они уровнем,
// выбранной картой или во время матча. Игроки, враги, предметы-подборы и
// эффекты в этот список намеренно не входят.
function getCollisionMeshes() {
    const mapObstacles = mapDecorations.filter(obj =>
        obj.isMesh && obj.visible && obj.userData.noCollision !== true
    );
    const visibleBoundaries = boundaryWalls.filter(wall => wall.visible);
    const solidSupplyCrates = supplyCrates.filter(crate => crate.visible && crate.parent === scene);
    const transitMeshes=undergroundRide?.colliders || [];
    return [...walls, ...visibleBoundaries, ...mapObstacles,...transitMeshes, ...parkourPlatforms, ...solidSupplyCrates];
}

function getShotObstacles() {
    return [...getCollisionMeshes(), ...hillMeshes, ...bridgeDecks, ...mapDecorations.filter(m => m.userData.deckSurface)];
}

const collisionCache = new WeakMap();
function getCollisionBoxes() {
    const boxes = getCollisionMeshes().map(object => {
        if (object.userData.mazeBounds) return object.userData.mazeBounds;
        object.updateWorldMatrix(true,false);
        // Only rigid leaf meshes have bounds determined by one world matrix.
        const geometry = object.geometry;
        const cacheable = object.isMesh && !object.children.length && !object.isSkinnedMesh &&
            !object.isInstancedMesh && !object.morphTargetInfluences && geometry?.attributes?.position;
        const cached = cacheable && collisionCache.get(object);
        if (cached && cached.geometry === geometry && cached.position === geometry.attributes.position &&
            cached.version === cached.position.version && cached.matrix.equals(object.matrixWorld) &&
            geometry.boundingBox?.equals(cached.local)) return cached.box;
        const box = new THREE.Box3().setFromObject(object);
        if (cacheable && geometry.boundingBox) {
            collisionCache.set(object, { geometry, position: geometry.attributes.position,
                version: geometry.attributes.position.version, matrix: object.matrixWorld.clone(),
                local: geometry.boundingBox.clone(), box });
        } else collisionCache.delete(object);
        const m=object.matrixWorld.elements;
        if(object.geometry?.type!=='BoxGeometry' || [1,2,4,6,8,9].some(i=>Math.abs(m[i])>1e-6))
            box.surfaceMesh = object;
        return box;
    });
    for (const enemy of enemies) {
        const data = enemy.userData;
        if (data.isMimic && data.fakeType === 'crate' && !data.revealed) {
            boxes.push(new THREE.Box3().setFromObject(enemy));
        }
    }
    return boxes;
}
const ROCKET_BLAST_DAMAGE = 14;
const ROCKET_BLAST_RADIUS = 6;
const GRENADE_DAMAGE = 35;
const GRENADE_BLAST_RADIUS = 16;
const KAMIKAZE_TRIGGER_RADIUS = 2.2;
const KAMIKAZE_BLAST_RADIUS = 14;
const KAMIKAZE_DAMAGE = 35;
let waveActive = false, waveTimer = 0, enemiesToSpawn = 0;
let waveSpawnInterval = null; // ссылка на активный setInterval спавна волны (Solo/Защита базы), чтобы можно было его гарантированно остановить
const WAVE_DELAY = 5;

function worldToMinimap(position, size = 180) {
    const halfSize = currentMapId === 'relay' ? 116 : arenaLimit(MINIMAP_WORLD_HALF_SIZE);
    if (currentMapId==='ruins' || currentMapId === 'skyscraper' || currentMapId === 'forest') {
        const scale=size*.84/(2*halfSize);
        return {x:size*.5+position.x*scale,y:size*.55-position.z*scale};
    }
    const worldSize = halfSize * 2;
    return {
        x: ((position.x + halfSize) / worldSize) * size,
        y: ((halfSize - position.z) / worldSize) * size
    };
}

function scanReveals(enemy) {
    return player1.detectorActive;
}

function visibleOnRadar(enemy) {
    const data = enemy.userData;
    if (data.buried) return false;
    return scanReveals(enemy) || (!data.isInvisible && (!data.isMimic || data.revealed));
}

const searchHint=getEl('search-hint');
function updateSearchHint(delta) {
    let candidate=null;
    for(const enemy of enemies) {
        const d=enemy.userData;
        const concealed=(d.isInvisible && !(d.hitRevealTimer>0)) || (d.isMimic && !d.revealed);
        if(!player1.alive || !concealed || d.buried || player1.detectorActive) {
            d.searchSeconds=0;
            continue;
        }
        d.searchSeconds=(d.searchSeconds||0)+delta;
        if(d.searchSeconds>=45 && (d.searchSeconds-45)%20<6 &&
            (!candidate || d.searchSeconds>candidate.userData.searchSeconds)) candidate=enemy;
    }
    searchHint.hidden=!candidate;
    if(!candidate) return;
    const p=player1.camera.position,e=candidate.position,ru=currentLang==='ru';
    const angle=Math.atan2(e.x-p.x,p.z-e.z)+player1.yaw;
    const sector=(Math.round(angle/(Math.PI/4))+16)%8;
    const dirs=ru?['впереди','впереди справа','справа','сзади справа','сзади','сзади слева','слева','впереди слева']:
        ['ahead','ahead right','on the right','behind right','behind','behind left','on the left','ahead left'];
    const name=candidate.userData.isMimic?(ru?'Мимик':'Mimic'):(ru?'Невидимка':'Invisible enemy');
    const vertical=e.y-p.y>3?(ru?' · выше':' · above'):p.y-e.y>3?(ru?' · ниже':' · below'):'';
    const message=name+' · '+dirs[(sector+8)%8]+vertical;
    if(searchHint.textContent!==message) searchHint.textContent=message;
}

function updateMinimap() {
    if (!minimapCanvas || !minimapContext) return;
    const shouldShow = ['playing','paused'].includes(gameState);
    minimapCanvas.style.display = shouldShow ? 'block' : 'none';
    if (!shouldShow) return;

    const ctx = minimapContext;
    const size = minimapCanvas.width;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(4, 10, 16, 0.9)';
    ctx.fillRect(0, 0, size, size);

    const climbMap=climbMaps[currentMapId];
    const radarFloor=climbMap?.layer || (currentMapId==='shifting_maze' ? mazeLayer : terrainSites[currentMapId] ? siteLayer : currentMapId==='roofs' ? roofLayer : currentMapId==='factory' ? factoryLayer : currentMapId==='powerplant' ? plantLayer : currentMapId==='city' ? cityLayer : currentMapId==='ruins' ? ruinsRadarFloor : currentMapId==='skyscraper' ? towerRadarFloor : currentMapId==='forest' ? forestRadarFloor : null);
    const level=radarFloor ? radarFloor(player1.camera.position,player1.height) : null;
    if (level!==null) {
        if(terrainSites[currentMapId]) drawSitePlan(ctx,size,level);
        else if(currentMapId==='shifting_maze') drawMazePlan(ctx,size,level);
        else if(currentMapId==='crossing') drawCrossingPlan(ctx,size,level);
        else if(currentMapId==='greenhouse') drawGreenhousePlan(ctx,size,level);
        else if(currentMapId==='aurora_9') drawDockPlan(ctx,size,level);
        else if(skyExtraDecks[currentMapId]) drawSkyPlan(ctx,size,level);
        else if(facilityLayouts[currentMapId]) drawFacilityPlan(ctx,size,currentMapId,level);
        else if(currentMapId==='roofs') drawRoofPlan(ctx,size,level);
        else if(currentMapId==='factory') drawFactoryPlan(ctx,size,level);
        else if(currentMapId==='powerplant') drawPlantPlan(ctx,size,level);
        else if(currentMapId==='city') drawCityPlan(ctx,size,level);
        else if(currentMapId==='ruins') drawRuinsPlan(ctx,size,level);
        else if (currentMapId==='forest') drawForestPlan(ctx,size,level);
        else ctx.drawImage(towerRadarPlan(level,size),0,0);
        if(level===(currentMapId==='forest'?2:0)) drawLowerRooms(ctx,size,currentMapId);
        ctx.fillStyle='#e2edea';
        ctx.font='bold 13px sans-serif';
        ctx.fillText(t(currentMapId==='shifting_maze'?'maze_layer_names':climbMap || terrainSites[currentMapId]?currentMapId+'_layers':currentMapId==='roofs'?'roof_layer_names':currentMapId==='factory'?'factory_layer_names':currentMapId==='powerplant'?'plant_layer_names':currentMapId==='city'?'city_layer_names':currentMapId==='ruins'?'ruins_layer_names':currentMapId==='forest'?'forest_layer_names':'tower_floor_names')[level],8,15);
        if (climbMap && !mapClimbers.has(player1)) {
            const position = player1.camera.position;
            const access = mapClimbAccess(position,player1.height);
            if (atMapClimb(position,player1.height,access)) {
                ctx.fillStyle='#ffcb78';
                const hint = access.cargoHatch ? (currentLang==='ru'?'E · Грузовой люк':'E · Cargo hatch') :
                    access.cableway ? (currentLang==='ru'?'E · Канатная дорога':'E · Cable car') :
                    access.gravityLift ? (currentLang==='ru'?'E · Гравиподъёмник':'E · Gravity lift') :
                    access.vine ? (currentLang==='ru'?'E · Лиана':'E · Vine') :
                    (currentLang==='ru'?'E · Лестница':'E · Ladder');
                ctx.fillText(hint,8,size-5);
            }
        }
        if(currentMapId==='forest' && forestRopeEnd(player1.camera.position,player1.height)) {
            ctx.fillStyle='#ffcb78';
            const wait=forestRopeWait(player1);
            const hint=currentLang==='ru'?'E · Верёвка':'E · Climb rope';
            ctx.fillText(wait ? hint+' · '+wait+(currentLang==='ru'?' с':' s') : hint,8,size-5);
        }
    } else {
        ctx.strokeStyle = 'rgba(110, 150, 170, 0.22)';
        ctx.lineWidth = 1;
        for (let i = 1; i < 4; i++) {
            const line = (size / 4) * i;
            ctx.beginPath(); ctx.moveTo(line, 0); ctx.lineTo(line, size); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, line); ctx.lineTo(size, line); ctx.stroke();
        }

        ctx.strokeStyle = 'rgba(0, 255, 0, 0.55)';
        ctx.strokeRect(1, 1, size - 2, size - 2);

    }

    if(currentMapId==='castle' && castleHeight(player1.camera.position.x,player1.camera.position.z,player1.camera.position.y-player1.height)<-3)
        drawLowerRooms(ctx,size,'castle');
    if(currentMapId==='castle' && gameMode==='basedefense') {
        for(const device of castleDevices) {
            const p=worldToMinimap(device.light.position,size);
            ctx.fillStyle=device.active?'#51e9b5':'#ffd183';
            ctx.fillRect(p.x-3,p.y-3,6,6);
        }
        ctx.fillStyle='#ffdc97';ctx.font='bold 12px sans-serif';
        const ru=currentLang==='ru';
        const status=castleRechargeLeft>0
            ? (ru?'Перезарядка: ':'Recharging: ')+Math.ceil(castleRechargeLeft)+(ru?' с':' s')
            : (ru?'Приборы ':'Devices ')+castleCharge+'/4';
        ctx.fillText(status,7,14);
        const hint=castleNearbyDevice()?(ru?'E · Активировать':'E · Activate'):
            castleCharge===3?(ru?'Враги ищут укрытие':'Enemies seeking cover'):
            castleCharge===4?(ru?'Импульс выпущен':'Pulse fired'):'';
        ctx.fillText(hint,7,size-6);
    }
    if(undergroundRide){
        const s=undergroundRide,marker=worldToMinimap(s,size);
        ctx.fillStyle='#ffcb74';ctx.fillRect(marker.x-2,marker.y-2,4,4);
        if(nearbyTransit(player1)){
            const names=currentLang==='ru'?{lift:'Лифт',hatch:'Люк',hoist:'Лебёдка'}:{lift:'Lift',hatch:'Hatch',hoist:'Hoist'};
            ctx.font='bold 12px sans-serif';ctx.fillText('E · '+names[s.type],7,size-20);
        }
    }
    ctx.fillStyle = '#ff3333';
    ctx.shadowColor = '#ff0000';
    ctx.shadowBlur = 6;
    const hostilePositions = enemies.filter(enemy => visibleOnRadar(enemy) &&
        (level===null || radarFloor(enemy.position)===level)).map(enemy => enemy.position);
    if ((gameMode === 'pvp' || (level!==null && gameMode==='netplay')) && player2.alive &&
        (level===null || radarFloor(player2.camera.position,player2.height)===level)) {
        hostilePositions.push(player2.camera.position);
    }
    for (const position of hostilePositions) {
        const point = worldToMinimap(position, size);
        if (point.x < 0 || point.x > size || point.y < 0 || point.y > size) continue;
        ctx.beginPath();
        ctx.arc(point.x, point.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
    }
    if (gameMode === 'invasion' && invasion) {
        ctx.shadowBlur = 0;
        ctx.font = 'bold 12px sans-serif';
        for (const f of invasion.floors) {
            if (f.liberated) continue;
            const point = worldToMinimap(f.node.position,size);
            ctx.fillStyle = f.layer === level || level === null ? '#ffe674' : '#f5adff';
            ctx.fillRect(point.x-7,point.y-7,14,14);
            ctx.fillStyle = '#14131c';
            ctx.fillText(String(invasion.floors.indexOf(f)+1),point.x-4,point.y+4);
        }
        if (invasion.boss) {
            const point = worldToMinimap(invasion.boss.position,size);
            ctx.fillStyle = '#ffae32';
            ctx.beginPath(); ctx.arc(point.x,point.y,8,0,Math.PI*2); ctx.fill();
            ctx.fillStyle = '#18131a'; ctx.fillText('B',point.x-4,point.y+4);
        }
    }

    // Игрок 1 и направление его взгляда.
    ctx.shadowColor = '#00ff88';
    const playerPoint = worldToMinimap(player1.camera.position, size);
    ctx.fillStyle = '#55ff99';
    ctx.beginPath();
    ctx.arc(playerPoint.x, playerPoint.y, 4, 0, Math.PI * 2);
    ctx.fill();
    const facing = new THREE.Vector3(-Math.sin(player1.traversalYaw ?? player1.yaw), 0, -Math.cos(player1.traversalYaw ?? player1.yaw))
        .multiplyScalar(5)
        .add(player1.camera.position);
    const facingPoint = worldToMinimap(facing, size);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(playerPoint.x, playerPoint.y);
    ctx.lineTo(facingPoint.x, facingPoint.y);
    ctx.stroke();
    ctx.shadowBlur = 0;
}

// ==================== Режим "Защита базы" ====================
const BASE_POSITION = new THREE.Vector3(0, 0, 0);
// Радиус коллизии базы (по самой широкой части фундамента) — игрок и враги
// не могут пройти сквозь бункер, только обойти его по кругу.
const BASE_COLLISION_RADIUS = 3.8;
let baseObject = null;
let baseHealth = 100, baseMaxHealth = 100;

function createBaseObject() {
    const group = new THREE.Group();
    // Фундамент бункера
    const foundationMat = new THREE.MeshStandardMaterial({ color: 0x445566, roughness: 0.55, metalness: 0.35 });
    const foundation = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 1.2, 16), foundationMat);
    foundation.position.y = 0.6;
    foundation.castShadow = foundation.receiveShadow = true;
    group.add(foundation);
    // Башня
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x667788, roughness: 0.45, metalness: 0.5 });
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.1, 4.5, 12), towerMat);
    tower.position.y = 1.2 + 2.25;
    tower.castShadow = tower.receiveShadow = true;
    group.add(tower);
    // Смотровая площадка
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x556677, roughness: 0.5, metalness: 0.4 });
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.4, 12), deckMat);
    deck.position.y = 1.2 + 4.5 + 0.2;
    deck.castShadow = deck.receiveShadow = true;
    group.add(deck);
    // Энергетическое ядро — визуальный индикатор здоровья базы
    const coreMat = new THREE.MeshStandardMaterial({ color: 0x00ffcc, emissive: new THREE.Color(0x00ffcc), emissiveIntensity: 1.3, roughness: 0.2, metalness: 0.7 });
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 16), coreMat);
    core.position.y = 1.2 + 4.5 + 0.4 + 0.9;
    group.add(core);
    // Антенны по периметру
    const antMat = new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.5, metalness: 0.7 });
    for (const ang of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
        const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.6, 6), antMat);
        ant.position.set(Math.cos(ang) * 1.8, 1.2 + 4.5, Math.sin(ang) * 1.8);
        group.add(ant);
    }
    group.position.copy(BASE_POSITION);
    group.userData = { core, coreMat };
    scene.add(group);
    return group;
}

function updateBaseHUD() {
    if (baseHealthEl) baseHealthEl.textContent = Math.max(0, Math.ceil(baseHealth));
    if (baseObject && baseObject.userData.coreMat) {
        const ratio = baseHealth / baseMaxHealth;
        const color = ratio > 0.5 ? 0x00ffcc : (ratio > 0.25 ? 0xffaa00 : 0xff3333);
        baseObject.userData.coreMat.color.set(color);
        baseObject.userData.coreMat.emissive.set(color);
    }
}

function damageBase(amount) {
    if (!isBaseDefense() || (isNetCoop() && !netIsHost) || baseHealth <= 0 || gameState !== 'playing') return;
    baseHealth -= amount;
    if (baseHealth <= 0) {
        baseHealth = 0;
        updateBaseHUD();
        if (isNetCoop()) finishNetMatch('base');
        else onBaseDestroyed();
    } else {
        updateBaseHUD();
    }
}

function healBase(amount) {
    if (!isBaseDefense() || (isNetCoop() && !netIsHost) || gameState !== 'playing' || baseHealth <= 0) return;
    baseHealth = Math.min(baseMaxHealth, baseHealth + amount);
    updateBaseHUD();
}

function onBaseDestroyed() {
    setGameState('menu');
    document.exitPointerLock?.();
    stopAllMusic();
    if (waveSpawnInterval) { clearInterval(waveSpawnInterval); waveSpawnInterval = null; }
    waveActive = false;
    if (deathScreen) {
        deathScreen.style.display = 'flex';
        if (deathTitleEl) deathTitleEl.textContent = t('death_title_base');
        if (deathKills) deathKills.textContent = t('death_kills', operation?.kills ?? player1.kills);
        getEl('death-advice').textContent = lastDeathWasFall ? opText('fallTip') : opText('combatTip');
    }
}

// Полный сброс арены при переключении в любой режим — останавливает таймеры/интервалы
// предыдущего режима (в частности волну Solo) и чистит все временные объекты сцены,
// чтобы старые враги/тела не "утекали" в новый режим.
function resetArenaForModeSwitch() {
    campaignStory.clear();
    sessionEpoch++;
    for (const id of sessionTimers) clearTimeout(id);
    sessionTimers.clear(); gameTasks.length=0; lastDeathWasFall=false;
    weapons.splice(8);
    for (const p of [player1,player2]) {
        p.powerWeaponIndex=-1; p.powerWeaponTimer=0;
        if(p.weaponIndex>=8) p.weaponIndex=0;
    }
    clearOperation();
    clearTrainingRoute();
    clearInvasion();
    searchHint.hidden=true;
    awards.reset();
    ghostRunner.stop();
    resetBackstage();
    clearArenaCombat();
}

const airstrikeMarkers = new Set();

function clearArenaCombat() {
    riftBlackout.style.opacity = '0';
    clearParkourPlatforms();
    if (typeof EnemyAI !== 'undefined') EnemyAI.clearTraps();
    bossLabel.textContent = '';
    walls.forEach(w => { scene.remove(w); w.geometry.dispose(); w.material.dispose(); }); walls.length = 0;
    enemies.forEach(e => scene.remove(e)); enemies.length = 0; updateEnemyCount();
    enemyBullets.forEach(b => scene.remove(b)); enemyBullets.length = 0;
    tracers.forEach(t => { scene.remove(t); t.geometry.dispose(); t.material.dispose(); }); tracers.length = 0;
    droppedItems.forEach(it => { scene.remove(it); it.geometry.dispose(); it.material.dispose(); }); droppedItems.length = 0;
    supplyCrates.forEach(c => scene.remove(c)); supplyCrates.length = 0;
    thrownGrenades.forEach(nade => scene.remove(nade)); thrownGrenades.length = 0;
    for (const marker of airstrikeMarkers) marker.removeFromParent();
    airstrikeMarkers.clear();
    particles.forEach(p => { scene.remove(p); p.geometry.dispose(); p.material.dispose(); }); particles.length = 0;
    explosionEffects.forEach(e => { scene.remove(e); e.geometry.dispose(); e.material.dispose(); }); explosionEffects.length = 0;
    // Убираем базу из предыдущей сессии "Защиты базы" и прячем её HUD-индикатор
    if (baseObject) {
        baseObject.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
        scene.remove(baseObject);
        baseObject = null;
    }
    baseHealth = baseMaxHealth;
    if (baseLabelEl) baseLabelEl.style.display = 'none';
    if (baseHealthEl) baseHealthEl.style.display = 'none';
    // Останавливаем волну Solo, если она была активна — иначе её setInterval
    // продолжит спавнить врагов уже в новом режиме.
    waveActive = false; waveTimer = 0; enemiesToSpawn = 0;
    if (waveSpawnInterval) { clearInterval(waveSpawnInterval); waveSpawnInterval = null; }
}

function getPlayerSpawn(isSecond = false) {
    if (currentMapId === 'backstage') return {x: 0, z: 43, rotation: 0};
    if (currentMapId==='shifting_maze') {
        const {x,z} = mazeCells[isSecond ? 3 : 45];
        return {x,z,rotation:isSecond ? Math.PI : 0};
    }
    if(currentMapId==='ruins') return {x:-8,z:isSecond?38:29,rotation:0};
    if(currentMapId==='canyon' || currentMapId==='arctic') return {x:isSecond?-48:48,z:isSecond?-56:56,rotation:isSecond?Math.PI:0};
    if(currentMapId==='roofs') return {x:isSecond?-24:24,z:isSecond?-16:16,rotation:0};
    if (currentMapId==='city') return {x:9,z:isSecond?-24:24,rotation:isSecond?Math.PI:0};
    if (currentMapId === 'skyscraper' && isSecond) return {x:0,z:-35,rotation:Math.PI};
    if (indoorArenas[currentMapId]) return {x:0,z:isSecond ? -42 : 42,rotation:isSecond ? Math.PI : 0};
    if (currentMapId === 'relay') return {x:0,z:isSecond?-24:24,rotation:0};
    if (currentMapId === 'crossing') return {x:0,z:isSecond ? -37 : 37,rotation:isSecond ? Math.PI : 0};
    if (currentMapId === 'aurora_9') return {x:6,z:isSecond ? -33 : 33,rotation:isSecond ? Math.PI : 0};
    if (skyLayouts[currentMapId]) return {x:0,z:isSecond ? -7 : 7,rotation:0};
    const spawn = levelData && levelData.playerSpawn;
    if (!spawn) return { x: 0, z: 0, rotation: 0 };
    // In local PvP keep the second player close, but do not place both cameras
    // at exactly the same coordinates.
    if (isSecond) return { x: spawn.x + 2, z: spawn.z, rotation: spawn.rotation || 0 };
    return spawn;
}

function createLevelWall(definition) {
    const width = Math.max(0.25, Number(definition.width));
    const height = Math.max(0.25, Number(definition.height));
    const depth = Math.max(0.25, Number(definition.depth));
    const wall = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, depth),
        new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.55, metalness: 0.15 })
    );
    wall.position.set(Number(definition.x), height / 2, Number(definition.z));
    wall.rotation.y = Number(definition.rotation) || 0;
    wall.castShadow = wall.receiveShadow = true;
    wall.userData = { health: 3, maxHealth: 3, levelWall: true };
    scene.add(wall);
    walls.push(wall);
}

function applyLevelWalls() {
    if (currentMapId === 'backstage' || currentMapId==='shifting_maze') return;
    if (terrainSites[currentMapId] || currentMapId==='roofs' || currentMapId==='factory' || currentMapId==='powerplant' || currentMapId==='city' || currentMapId==='castle' || currentMapId==='ruins' || indoorArenas[currentMapId] || currentMapId === 'aurora_9' || currentMapId === 'greenhouse' || currentMapId === 'relay') return;
    if (skyLayouts[currentMapId]) return;
    if (!levelData) return;
    levelData.walls.forEach(createLevelWall);
}

function spawnAreaIsClear(x, z, radius, height, obstacles, feet=0) {
    if (currentMapId === 'relay' && !insideRelay(x,z)) return false;
    if (!Number.isFinite(x) || !Number.isFinite(z) || Math.max(Math.abs(x), Math.abs(z)) + radius > arenaLimit(52)) return false;
    if (skyExtraDecks[currentMapId] && ![-radius,radius].every(dx => [-radius,radius].every(dz =>
        terrainHeight(x+dx,z+dz,feet)===feet))) return false;
    if (facilityLayouts[currentMapId] && ![-radius,radius].every(dx => [-radius,radius].every(dz =>
        terrainHeight(x+dx,z+dz,feet)===feet))) return false;
    if(currentMapId==='forest' && feet<-2 && !minePassage(x,z,radius)) return false;
    if (currentMapId==='shifting_maze' && Math.max(Math.abs(x),Math.abs(z)) + radius >= mazeHalf) return false;
    const ground = terrainHeight(x, z, feet);
    if(currentMapId==='roofs' && ground<-20) return false;
    if(currentMapId==='crossing' && (ground<=-100 ||
        ![-radius,radius].every(dx => [-radius,radius].every(dz => Math.abs(crossingHeight(x+dx,z+dz,feet)-ground)<1)))) return false;
    const bounds = new THREE.Box3(
        new THREE.Vector3(x - radius, ground + .01, z - radius),
        new THREE.Vector3(x + radius, ground + height, z + radius)
    );
    return !obstacles.some(box => bounds.intersectsBox(box));
}

function chooseEnemySpawn(isBoss, specialType, targetOverride = null) {
    const target = targetOverride || (baseObject && isBaseDefense() ? baseObject.position :
        isNetCoop() && !player1.alive ? player2.camera.position : player1.camera.position);
    const radius = isBoss ? 2.6 : specialType === 'shield' ? 1.3 : 1;
    const obstacles = getCollisionBoxes();
    if (baseObject) obstacles.push(new THREE.Box3().setFromObject(baseObject));
    const layered = currentMapId==='shifting_maze' || climbMaps[currentMapId] || terrainSites[currentMapId] || currentMapId==='roofs' || currentMapId==='factory' || currentMapId==='powerplant' || currentMapId==='city' || currentMapId==='castle' || currentMapId==='ruins' || currentMapId==='skyscraper' || currentMapId==='forest';
    const climbMap = climbMaps[currentMapId];
    const spawnFloor = climbMap
        ? climbMap.levels[climbMap.layer(target,target===player1.camera.position || targetOverride ? player1.height : 0)]
        : layered ? terrainHeight(target.x,target.z,target.y) : 0;
    const spawnPosition = (x,z) => new THREE.Vector3(x,
        layered ? terrainHeight(x,z,spawnFloor) : 0,z);
    const canSpawn = (x, z) => (currentMapId!=='crossing' || Math.abs(crossingHeight(x,z,spawnFloor)-spawnFloor)<.5) &&
        (currentMapId!=='greenhouse' || [-radius,radius].every(dx => [-radius,radius].every(dz =>
            Math.abs(greenhouseHeight(x+dx,z+dz,spawnFloor)-spawnFloor)<.5))) &&
        (currentMapId!=='aurora_9' || (spawnFloor===0 ? dockHeight(x,z)!==dockLevels[0] :
            insideDockShip(Math.abs(x)+radius,Math.abs(z)+radius))) &&
        Math.hypot(x - target.x, z - target.z) > 8 &&
        spawnAreaIsClear(x, z, radius, isBoss ? 4 : 2.6, obstacles, spawnFloor);
    const skySpawns = currentMapId === 'crossing'
        ? (spawnFloor<0 ? [[-16,-15],[16,-15],[-16,15],[16,15],[22,0]]
            : spawnFloor>0 ? [[-6,-23],[5,-23],[-6,23],[5,23],[-3.5,0],[3.5,0]]
            : specialType === 'sniper' ? [[-10,-39],[12,-39],[-10,39],[12,39]] : [[0,-32],[12,-35],[-8,-35],[0,32]])
        : currentMapId === 'sky_islands' ? [[-32,-3],[32,4],[3,-33]]
        : [[-14,-23],[14,-22],[-26,12],[26,10],[-10,23],[24,24]];
    const candidates = skyLayouts[currentMapId] ? skySpawns.map(([x,z]) => ({x,z})) : levelData?.enemySpawns || [];
    const dockSpawns = spawnFloor!==0 ? [[-5,-12],[5,-12],[-5,12],[5,12],[0,0],[0,20],[0,-19]]
        : specialType === 'sniper' ? [[-27,-9],[27,9],[-27,12],[27,-12]]
        : specialType === 'kamikaze' ? [[-42,0],[42,0]] : [[-15,-22],[18,30],[-14,23],[16,-32]];
    const relaySpawns = specialType === 'kamikaze' ? [[-59,0],[59,0],[-75,0],[75,0]]
        : isBoss ? [[-20,-17],[20,-17],[-24,12],[24,12]]
        : [[-28,-24],[28,-24],[-20,18],[20,18],[-94,-6],[94,6]];
    const indoor = indoorArenas[currentMapId];
    const indoorSpawns = indoor && (specialType === 'sniper' ? indoor.posts :
        specialType && !isBoss ? indoor.flanks : [...indoor.posts,...indoor.flanks]);
    const canopySpawns=currentMapId==='forest' && spawnFloor>=forestDeckHeight-.55;
    if(currentMapId==='castle' && specialType==='sniper') {
        const posts=castleTowers.map(([x,z])=>({x,z})).filter(p=>canSpawn(p.x,p.z) &&
            enemies.every(e=>Math.hypot(e.position.x-p.x,e.position.z-p.z)>2));
        if(posts.length){ const p=posts[Math.floor(Math.random()*posts.length)]; return spawnPosition(p.x,p.z); }
    }
    const spawnPool = currentMapId==='shifting_maze' ? mazeCells : terrainSites[currentMapId] && (currentMapId!=='relay' || siteLayer(target)!==1) ? sitePosts(target) : currentMapId==='roofs' ? roofPosts[roofLayer(target)].map(([x,z])=>industrialPoint(x,z)) : currentMapId==='factory' ? factoryPosts[factoryLayer(target)].map(([x,z])=>industrialPoint(x,z)) : currentMapId==='powerplant' ? plantPosts[plantLayer(target)].map(([x,z])=>industrialPoint(x,z)) : currentMapId==='city' ? citySpawnPoints(target) : currentMapId==='ruins' ? ruinsSpawns[ruinsRadarFloor(target)].map(([x,z])=>({x,z})) : currentMapId==='forest' && spawnFloor<-2 ? mineSpawns : canopySpawns ? forestCircuit.map(([x,z])=>({x,z})) : indoorSpawns ? indoorSpawns.map(([x,z])=>({x,z})) : currentMapId === 'relay' ? relaySpawns.map(([x,z])=>({x,z})) : currentMapId === 'aurora_9' ? dockSpawns.map(([x,z])=>({x,z})) : candidates;
    const points = spawnPool.filter(p => canSpawn(p.x, p.z));
    if (points.length) {
        const point = points[Math.floor(Math.random() * points.length)];
        return spawnPosition(point.x,point.z);
    }
    for (let i = 0; i < 32; i++) {
        const angle = Math.random() * Math.PI * 2;
        const distance = 12 + Math.random() * 22;
        const x = target.x + Math.cos(angle) * distance;
        const z = target.z + Math.sin(angle) * distance;
        if (canSpawn(x, z)) return spawnPosition(x,z);
    }
    for (let z = -49; z <= 49; z += 2) {
        for (let x = -arenaLimit(49); x <= arenaLimit(49); x += 2) {
            if (canSpawn(x, z)) return spawnPosition(x,z);
        }
    }
    if (currentMapId==='crossing' && spawnFloor!==0) {
        const bank = [[0,-38],[0,38],[-10,-39],[-10,39]].find(([x,z]) =>
            spawnAreaIsClear(x,z,radius,isBoss ? 4 : 2.6,obstacles,0));
        if (bank) return new THREE.Vector3(bank[0],0,bank[1]);
    }
    if (currentMapId==='greenhouse' && spawnFloor!==0) {
        const clearing = [[0,-24],[0,24],[-10,0],[10,0]].find(([x,z]) =>
            Math.hypot(x-target.x,z-target.z)>8 && spawnAreaIsClear(x,z,radius,isBoss ? 4 : 2.6,obstacles));
        if (clearing) return new THREE.Vector3(clearing[0],0,clearing[1]);
    }
    if (skyExtraDecks[currentMapId] && spawnFloor!==0) {
        const deck = skySpawns.find(([x,z])=>Math.hypot(x-target.x,z-target.z)>8 &&
            spawnAreaIsClear(x,z,radius,isBoss ? 4 : 2.6,obstacles));
        if (deck) return new THREE.Vector3(deck[0],0,deck[1]);
    }
    return null;
}

// Телепорты
const portals = [];
function createPortal(x,z) {
    const group = new THREE.Group();
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.2, 0.1), new THREE.MeshStandardMaterial({ color: 0x00aaff, emissive: new THREE.Color(0x004466) }));
    panel.position.set(0, 0.6, 0);
    group.add(panel);
    const torus = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.1, 16, 32), new THREE.MeshStandardMaterial({ color:0x00aaff, emissive:new THREE.Color(0x004466), roughness:0.3, metalness:0.7 }));
    torus.rotation.x = Math.PI/2;
    torus.position.y = 0.6;
    group.add(torus);
    group.position.set(x, 0, z);
    group.userData = { isPortal: true };
    scene.add(group);
    portals.push(group);
}
createPortal(-20,-20); createPortal(20,-20); createPortal(0,20); createPortal(-20,20); createPortal(20,20);

function activatePortal(portal, player) {
    const pairs = new Map([
        [portals[0], portals[1]], // (-20,-20) -> (20,-20)
        [portals[1], portals[0]], // (20,-20) -> (-20,-20)
        [portals[2], portals[3]], // (0,20) -> (-20,20)
        [portals[3], portals[2]], // (-20,20) -> (0,20)
        [portals[4], portals[0]]  // (20,20) -> (-20,-20)
    ]);

    const target = pairs.get(portal);
    if (!target) return;

    player.camera.position.set(
        target.position.x,
        player.height,
        target.position.z
    );

    player.lastPortalTime = performance.now() / 1000;
    spawnParticles(target.position, 0x00aaff, 20);
}

// Детектор врагов
function activateDetector(player) {
    player.detectorActive = true;
    player.detectorTimer = 10.0;
    player.updateHUD();
}

// ==================== FBX-модели врагов ====================
function createEnemyModel(name) {
    if (!specialEnemyModels[name]) return null;
    const model = createSpecialEnemy(name);
    const bodyMaterials = [];
    model.traverse(part => {
        if (!part.isMesh) return;
        bodyMaterials.push(...[].concat(part.material));
    });
    const feetOffset = -new THREE.Box3().setFromObject(model).min.y;
    return { model, bodyMaterials, feetOffset };
}

// Подкрашивает врага (учитывает как старые примитивные модели, так и FBX-модели)
function tintEnemy(enemy, h, s, l) {
    const materials = new Set(enemy.userData.bodyMaterials || []);

    // Берём материалы непосредственно из отображаемых мешей. Это важно для
    // составных/FBX-моделей: сохранённый при создании список может не содержать
    // материал, который в данный момент действительно рисуется.
    enemy.traverse(child => {
        if (!child.isMesh || !child.material || child.userData.isShield || child.userData.enemyWeapon || child.userData.mimicDisguise || child.userData.isHitProxy) return;
        const meshMaterials = Array.isArray(child.material) ? child.material : [child.material];
        meshMaterials.forEach(material => materials.add(material));
    });

    materials.forEach(material => {
        if (!material || !material.color) return;
        material.color.setHSL(h, s, THREE.MathUtils.clamp(l, 0, 1));
        material.needsUpdate = true;
    });
}

function applyEnemyDamageColor(enemy) {
    const maxHealth = Math.max(1, enemy.userData.maxHealth || enemy.userData.health || 1);
    const healthRatio = THREE.MathUtils.clamp(enemy.userData.health / maxHealth, 0, 1);
    // Любое успешное попадание делает врага явно красным; по мере потери
    // здоровья оттенок становится темнее. Формула работает и для боссов.
    tintEnemy(enemy, 0, 1, 0.25 + healthRatio * 0.35);
    const rig = enemy.userData.enemyRig;
    if (rig?.material?.emissive) {
        rig.material.emissive.setHSL(0, 1, 0.28 + (1 - healthRatio) * 0.14);
        rig.material.emissiveIntensity = 0.85;
    }
}

// ===== Невидимка: прозрачность =====
const INVISIBLE_BASE_OPACITY = 0.1;    // едва заметен в обычных условиях
const INVISIBLE_HIT_OPACITY = 0.75;    // видимость сразу после попадания
const INVISIBLE_HIT_REVEAL_TIME = 1.5; // сколько секунд остаётся частично видимым после попадания

// Проставляет прозрачность всем мешам врага (работает и с FBX-группами, и с примитивами)
function setEnemyOpacity(enemy, opacity) {
    enemy.traverse(child => {
        if (child.isMesh && child.material && !child.userData.isHitProxy) {
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            mats.forEach(m => { m.transparent = true; m.opacity = opacity; });
        }
    });
}

// Вызывается при попадании по врагу (пуля, дробь, взрыв, удар) — временно раскрывает Невидимку
function revealInvisible(enemy) {
    if (enemy.userData && enemy.userData.isInvisible) {
        enemy.userData.hitRevealTimer = INVISIBLE_HIT_REVEAL_TIME;
    }
}

// Новые типы врагов (исправленные)
function makeArmorTexture(plated) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = plated ? '#686d72' : '#77706c';
    ctx.fillRect(0, 0, 128, 128);
    for (let row = -1; row < 8; row++) {
        for (let col = -1; col < 4; col++) {
            const x = col * 32 + (row & 1) * 16;
            const y = row * 16;
            const shade = ctx.createLinearGradient(x, y, x, y + 16);
            shade.addColorStop(0, '#faf4ec');
            shade.addColorStop(1, plated ? '#969da3' : '#958582');
            ctx.fillStyle = shade;
            if (plated) {
                ctx.fillRect(x + 1, y + 1, 30, 14);
                ctx.fillStyle = '#52565c';
                ctx.fillRect(x + 4, y + 4, 2, 2);
            } else {
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.quadraticCurveTo(x + 16, y + 28, x + 32, y);
                ctx.quadraticCurveTo(x + 16, y + 6, x, y);
                ctx.fill();
            }
        }
    }
    return new THREE.CanvasTexture(canvas);
}

const scaleTexture = makeArmorTexture(false);
const plateTexture = makeArmorTexture(true);
const skinLoader = new THREE.TextureLoader();
const grenadeSkin = skinLoader.load('textures/grenade.png');

function createGrenadeModel(radius, launched = false) {
    const casing = new THREE.MeshStandardMaterial({
        map: grenadeSkin, metalness: .28, roughness: .48,
        emissive: 0x463623, emissiveMap: grenadeSkin, emissiveIntensity: .55
    });
    const model = equipmentGeometry.get('grenade');
    if (model) {
        casing.map = null;
        casing.emissiveMap = null;
        casing.color.setHex(0x596047);
        const mesh = new THREE.Mesh(model.clone().scale(radius * 2, radius * 2, radius * 2), casing);
        return mesh;
    }
    const grenade = new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 14), casing);
    grenade.scale.y = launched ? 1.8 : 1.15;
    return grenade;
}
const scanTint = new THREE.Color(0x154446);

function settleEnemyOnTerrain(enemy) {
    const data = enemy.userData;
    if (data.buried || data.summit || forestClimbers.has(enemy)) return;
    const offset = data.bossType === 'impostor' && data.revealed ? 1 : data.standingHeight;
    enemy.position.y = terrainHeight(enemy.position.x, enemy.position.z, enemy.position.y-offset) + offset;
}

const enemyWeaponTemplates = new Map();
const enemyLoadouts = {
    sniper: ['sniper', 'railgun', 'rocket'],
    shield: ['pistol', 'shotgun', 'flamethrower'],
    invisible: ['pistol', 'rifle', 'lmg', 'plasma'],
    normal: ['pistol', 'rifle', 'lmg', 'plasma', 'plasmagun', 'minigun']
};

// Центры правых кистей относительно корня босса.
const bossGunHands = {
    burrower: [1.20, -.36, .59],
    commander: [.81, -.17, .25],
    aegis: [.98, -.31, .30],
    rift: [.60, -.20, .19]
};
// Точки хвата в локальных координатах моделей оружия.
const bossGunGrips = {
    pistol: [0, -.07, .05],
    rifle: [0, -.045, -.2],
    lmg: [0, -.10, -.12],
    plasma: [0, -.06, -.05],
    plasmagun: [0, -.10, .04],
    minigun: [0, -.17, -.02]
};

function equipEnemy(enemy) {
    const data = enemy.userData;
    const pool = data.isSniper ? enemyLoadouts.sniper : data.isShielded ? enemyLoadouts.shield :
        data.isInvisible ? enemyLoadouts.invisible : enemyLoadouts.normal;
    const key = pool[Math.floor(Math.random() * pool.length)];
    const weapon = powerWeapons.find(w => w.key === key) || weapons.find(w => w.key === key);
    if (!enemyWeaponTemplates.has(key)) {
        const template = new THREE.Group();
        const muzzle = assembleWeapon(template, weapon, true);
        enemyWeaponTemplates.set(key, { template, muzzle });
    }
    const { template, muzzle } = enemyWeaponTemplates.get(key);
    const gun = template.clone();
    gun.traverse(part => {
        part.userData.enemyWeapon = true;
        if (!part.isMesh) return;
        part.raycast = () => {};
        if (data.isInvisible) {
            const original = part.material;
            part.material = original.clone();
            part.material.onBeforeCompile = original.onBeforeCompile;
            part.material.customProgramCacheKey = original.customProgramCacheKey;
        }
    });
    gun.rotation.y = Math.PI;
    gun.scale.setScalar(data.isBoss ? 2 : 1.5);
    if (data.isSniper) gun.position.set(.085, .19, .12);
    else if (data.isShielded) gun.position.set(.55, .13, .045);
    else if (data.commander) gun.position.set(0, -.34, .27);
    else if (bossGunHands[data.bossType]) {
        const grip = new THREE.Vector3().fromArray(bossGunGrips[key])
            .multiply(gun.scale).applyQuaternion(gun.quaternion);
        gun.position.fromArray(bossGunHands[data.bossType]).sub(grip);
    } else gun.position.set(0, .10, .33);
    data.gun = gun;
    data.weapon = weapon;
    data.muzzle = muzzle;
    enemy.add(gun);
}

function registerEnemy(enemy, spawnY=0) {
    enemy.userData.standingHeight = enemy.position.y;
    if ((currentMapId==='shifting_maze' || climbMaps[currentMapId] || terrainSites[currentMapId] || currentMapId==='roofs' || currentMapId==='factory' || currentMapId==='powerplant' || currentMapId==='city' || currentMapId==='castle' || currentMapId==='ruins' || currentMapId === 'skyscraper' || currentMapId==='forest') && !enemy.userData.summit) enemy.position.y += spawnY;
    settleEnemyOnTerrain(enemy);
    const data = enemy.userData;
    const skin = data.isSniper || data.isShielded ? plateTexture : scaleTexture;
    const surfaces = new Map();
    enemy.traverse(mesh => {
        if (!mesh.isMesh || mesh.userData.isShield || mesh.userData.mimicDisguise || mesh.userData.isHitProxy) return;
        for (const material of [].concat(mesh.material)) {
            if (!material.emissive || /eye|glow/i.test(mesh.name + ' ' + material.name)) continue;
            if (!data.isKamikaze && !data.isMimic && !material.map && mesh.geometry.attributes.uv) {
                material.map = skin;
                material.needsUpdate = true;
            }
            surfaces.set(material, material.emissive.clone());
        }
    });
    data.scanSurfaces = surfaces;
    data.scanActive = false;
    if (!data.isKamikaze && !data.isMimic && !data.summit) equipEnemy(enemy);
    if (typeof EnemyModels !== 'undefined') EnemyModels.syncWeapon(enemy);
    if (typeof EnemyAI !== 'undefined') EnemyAI.initialize(enemy);
    if (data.isInvisible) setEnemyOpacity(enemy, INVISIBLE_BASE_OPACITY);
    if (isNetCoop() && netIsHost) data.networkId = ++netMatch.enemyId;
    enemies.push(enemy);
    updateEnemyCount();
    if(currentMapId==='castle' && gameMode==='basedefense') castleRollEscape(enemy);
}

const specialEnemyTemplates = new Map();

function createSpecialEnemy(name) {
    if (!specialEnemyTemplates.has(name)) {
        specialEnemyTemplates.set(name, new THREE.ObjectLoader().parse(specialEnemyModels[name]));
    }
    const model = specialEnemyTemplates.get(name).clone();
    model.traverse(part => {
        if (!part.isMesh) return;
        const originals = [].concat(part.material);
        const textured = originals.map(original => {
            const material = original.clone();
            if (!material.map && (!material.transparent || name === 'Enemy_Invisible_Hidden') &&
                !material.emissive?.getHex() &&
                !/markings|dust cloud/i.test(material.name)) {
                let surface = 'alloy';
                if (/skin|InvBase/i.test(material.name)) surface = 'chitin';
                else if (/dark|graphite|deep purple/i.test(material.name)) surface = 'polymer';
                else if (/crate panel/i.test(material.name)) surface = 'wood';
                else if (/dirt/i.test(material.name)) surface = 'canyon';
                gameSurfaceTextures.applyObject(material, surface, surface === 'wood' ? .85 : .5);
            }
            return material;
        });
        part.material = Array.isArray(part.material) ? textured : textured[0];
    });
    return model;
}

function spawnSniper(pos) {
    const enemy = typeof EnemyModels !== 'undefined'
        ? EnemyModels.createInstance('sniper')
        : createSpecialEnemy('Enemy_Sniper');
    enemy.position.set(pos.x, 1.1, pos.z);
    const laserGeo = new THREE.CylinderGeometry(0.02, 0.02, 20, 4);
    const laserMat = new THREE.MeshBasicMaterial({ color: 0xff0000, transparent: true, opacity: 0.4 });
    const laser = new THREE.Mesh(laserGeo, laserMat);
    laser.position.set(.085, .24, 10);
    laser.rotation.x = Math.PI / 2;
    enemy.add(laser);
    Object.assign(enemy.userData, {
        health: 8, maxHealth: 8, speed: 1.5, lastShot: 0, shootCooldown: 4.0,
        targetDir: new THREE.Vector3(), isSniper: true, laser: laser
    });
    enemy.castShadow = true; enemy.receiveShadow = true;
    scene.add(enemy);
    registerEnemy(enemy,pos.y || 0);
}

const kamikazeTemplate = new THREE.ObjectLoader().parse(kamikazeModelData);

function spawnKamikaze(pos) {
    let enemy;
    let bodyMaterials = [];
    if (typeof EnemyModels !== 'undefined') {
        enemy = EnemyModels.createInstance('kamikaze');
        bodyMaterials = enemy.userData.bodyMaterials || [];
        enemy.position.set(pos.x, enemy.userData.enemyRigOptions?.standingOffset ?? 1.025, pos.z);
    } else {
        enemy = kamikazeTemplate.clone();
        enemy.traverse(part => {
            if (!part.isMesh) return;
            part.material = part.material.map(material => material.clone());
            bodyMaterials.push(...part.material);
        });
        enemy.position.set(pos.x, .7, pos.z);
    }
    Object.assign(enemy.userData, {
        health: 2, maxHealth: 2, speed: 5, lastShot: 0, shootCooldown: Infinity,
        targetDir: new THREE.Vector3(), isKamikaze: true, exploded: false, bodyMaterials
    });
    scene.add(enemy);
    registerEnemy(enemy,pos.y || 0);
}

const mimicGeometry = new Map();

function attachSupplyAppearance(root, type, open = false) {
    const medkit = type === 'health';
    const key = (medkit ? 'Medkit_' : 'Crate_') + (open ? 'Open' : 'Closed');
    const [part] = mimicModels[key];
    if (!mimicGeometry.has(key)) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(part.positions, 3));
        geometry.computeVertexNormals();
        for (const group of part.groups) geometry.addGroup(group.start, group.count, group.materialIndex);
        mimicGeometry.set(key, geometry);
    }
    const materials = part.colors.map(color => {
        const material = new THREE.MeshStandardMaterial({ color, roughness: .72 });
        if (color === 0xbf1a1a) return material; // Keep the medkit cross legible.
        const surface = color === 0x4d3821 ? 'wood' : color === 0xf2ebcc ? 'chitin' : 'polymer';
        return gameSurfaceTextures.applyObject(material, surface, .55);
    });
    const model = new THREE.Mesh(mimicGeometry.get(key), materials);
    model.scale.setScalar(medkit ? .4 / .62 : .8 / .72);
    model.position.y = medkit ? -.2 : -.4;
    model.castShadow = model.receiveShadow = true;
    root.material.visible = false;
    root.add(model);
    return model;
}

function attachImpostorCrate(root) {
    const model = createSpecialEnemy('Boss_Impostor_Closed');
    const box = new THREE.Box3().setFromObject(model);
    const scale = .8 / (box.max.y - box.min.y);
    model.scale.multiplyScalar(scale);
    model.position.y = -.4 - box.min.y * scale;
    model.traverse(part => { part.userData.mimicDisguise = true; });
    root.material.visible = false;
    root.add(model);
    return model;
}

function spawnMimic(pos, fakeType, impostor = false) {
    let geo, mat;
    if (fakeType === 'health') {
        geo = new THREE.BoxGeometry(0.4, 0.4, 0.4);
        mat = new THREE.MeshStandardMaterial({ map: healthTexture, roughness: 0.4 });
    } else {
        geo = new THREE.BoxGeometry(0.8, 0.8, 0.8);
        mat = new THREE.MeshStandardMaterial({ map: crateTexture, roughness: 0.6 });
    }
    const enemy = new THREE.Mesh(geo, mat);
    enemy.position.set(pos.x, fakeType === 'health' ? 0.2 : 0.4, pos.z);
    enemy.userData = {
        health: 6, maxHealth: 6, speed: 2.0, lastShot: 0, shootCooldown: 3.0,
        targetDir: new THREE.Vector3(), isMimic: true, fakeType: fakeType,
        revealed: false
    };
    enemy.castShadow = true; enemy.receiveShadow = true;
    scene.add(enemy);
    enemy.userData.weapon = weapons[0];
    if (impostor) {
        enemy.raycast = () => {};
        enemy.userData.closedModel = attachImpostorCrate(enemy);
        const open = createSpecialEnemy('Boss_Impostor');
        open.position.y = -1 - new THREE.Box3().setFromObject(open).min.y;
        enemy.userData.openModel = open;
        enemy.userData.muzzle = new THREE.Vector3(.48, -.13, .87);
    } else {
        enemy.userData.closedModel = attachSupplyAppearance(enemy, fakeType);
        enemy.userData.openModel = attachSupplyAppearance(enemy, fakeType, true);
        enemy.userData.openModel.visible = false;
        enemy.userData.muzzle = new THREE.Vector3(0, .15, .3);
    }
    registerEnemy(enemy,pos.y || 0);
    return enemy;
}

function spawnInvisible(pos) {
    if (typeof EnemyModels !== 'undefined') {
        const enemy = EnemyModels.createInstance('invisible', { opacity: INVISIBLE_BASE_OPACITY });
        enemy.position.set(pos.x, 1.1, pos.z);
        Object.assign(enemy.userData, {
            health: 6, maxHealth: 6, speed: 3.0, lastShot: 0, shootCooldown: 3.0,
            targetDir: new THREE.Vector3(), isInvisible: true, hitRevealTimer: 0
        });
        setEnemyOpacity(enemy, INVISIBLE_BASE_OPACITY);
        enemy.castShadow = true; enemy.receiveShadow = true;
        scene.add(enemy);
        registerEnemy(enemy,pos.y || 0);
        return;
    }
    const invisible = createEnemyModel('Enemy_Invisible_Hidden');
    let enemy;
    if (invisible) {
        enemy = new THREE.Group();
        invisible.model.position.y = invisible.feetOffset - 1.1;
        enemy.add(invisible.model);
        enemy.position.set(pos.x, 1.1, pos.z);
        enemy.userData = {
            health: 6, maxHealth: 6, speed: 3.0, lastShot: 0, shootCooldown: 3.0,
            targetDir: new THREE.Vector3(), isInvisible: true, hitRevealTimer: 0,
            bodyMaterials: invisible.bodyMaterials
        };
    } else {
        const geo = new THREE.CylinderGeometry(0.5, 0.5, 2.2, 8);
        const mat = new THREE.MeshStandardMaterial({
            color: 0x6677aa, roughness: 0.4, metalness: 0.6,
            transparent: true, opacity: INVISIBLE_BASE_OPACITY
        });
        enemy = new THREE.Mesh(geo, mat);
        enemy.position.set(pos.x, 1.1, pos.z);
        const eyeGeo = new THREE.SphereGeometry(0.15, 4, 4);
        const eyeMat = new THREE.MeshBasicMaterial({ color: 0x00ffff, transparent: true, opacity: INVISIBLE_BASE_OPACITY });
        const le = new THREE.Mesh(eyeGeo, eyeMat); le.position.set(-0.2, 0.7, 0.45); enemy.add(le);
        const re = new THREE.Mesh(eyeGeo, eyeMat.clone()); re.position.set(0.2, 0.7, 0.45); enemy.add(re);
        enemy.userData = {
            health: 6, maxHealth: 6, speed: 3.0, lastShot: 0, shootCooldown: 3.0,
            targetDir: new THREE.Vector3(), isInvisible: true, hitRevealTimer: 0
        };
    }
    setEnemyOpacity(enemy, INVISIBLE_BASE_OPACITY);
    enemy.castShadow = true; enemy.receiveShadow = true;
    scene.add(enemy);
    registerEnemy(enemy,pos.y || 0);
}

// ==================== Щитоносец ====================
// Враг с неразрушимым щитом спереди: попадания в щит урона не наносят,
// урон проходит только если стрелять/бить со спины (щит не закрывает заднюю полусферу).
// Поворачивается к игроку медленно, поэтому его можно обойти сбоку/сзади.
function createShieldMesh() {
    const group = new THREE.Group();
    const plate = new THREE.Mesh(new THREE.BoxGeometry(.95, 1.6, .14),
        new THREE.MeshStandardMaterial({ color: 0xffaa22, roughness: .35, metalness: .15, emissive: 0xff8800, emissiveIntensity: 1.1 }));
    plate.castShadow = plate.receiveShadow = true;
    group.add(plate);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(1.03, .09, .18),
        new THREE.MeshStandardMaterial({ color: 0xffe699, roughness: .3, metalness: .15, emissive: 0xffcc44, emissiveIntensity: 1.1 }));
    for (const y of [-.78, .78]) {
        const edge = rim.clone();
        edge.position.y = y;
        group.add(edge);
    }
    group.traverse(part => { part.userData.isShield = true; });
    group.position.z = .8;
    return group;
}

function spawnShieldBearer(pos) {
    let enemy;
    if (typeof EnemyModels !== 'undefined') {
        enemy = EnemyModels.createInstance('shield');
        enemy.position.set(pos.x, enemy.userData.enemyRigOptions?.standingOffset ?? 1.125, pos.z);
        const shield = createShieldMesh();
        shield.position.set(0, -0.05, 0.8);
        enemy.add(shield);
    } else {
        enemy = createSpecialEnemy('Enemy_Shieldbearer');
        enemy.position.set(pos.x, 1.1, pos.z);
    }
    Object.assign(enemy.userData, {
        health: 12, maxHealth: 12, speed: 1.6, lastShot: 0, shootCooldown: 2.8,
        targetDir: new THREE.Vector3(), isShielded: true, turnSpeed: 1.4
    });
    scene.add(enemy);
    registerEnemy(enemy,pos.y || 0);
}

// ==================== Функция спавна врагов (исправленная) ====================
const bossModels = {
    burrower: 'Boss_Burrower',
    commander: 'Boss_Commander',
    impostor: 'Boss_Impostor',
    aegis: 'Boss_Aegis',
    rift: 'Boss_Warper',
    warden: 'Boss_Warden'
};
const bossTypes = Object.keys(bossModels);
let previousBoss = null;
function randomBossType() {
    const choices = bossTypes.filter(type => type !== previousBoss);
    previousBoss = choices[Math.floor(Math.random() * choices.length)];
    return previousBoss;
}

function clearParkourPlatforms() {
    for (const pad of parkourPlatforms) {
        pad.userData.trim?.removeFromParent();
        scene.remove(pad);
        pad.geometry.dispose();
        pad.material.dispose();
    }
    parkourPlatforms.length = 0;
}

function buildParkourCourse(preferred) {
    if (currentMapId === 'skyscraper') {
        // The executive floor is reached via the building's two stair flights.
        const pad = new THREE.Mesh(new THREE.BoxGeometry(4,.45,4),
            new THREE.MeshStandardMaterial({color:0xffba35}));
        pad.position.set(0,24.225,-12);
        scene.add(pad);
        parkourPlatforms.push(pad);
        return pad;
    }
    const obstacles = getCollisionBoxes();
    if (baseObject) obstacles.push(new THREE.Box3().setFromObject(baseObject));
    for (const enemy of enemies) obstacles.push(new THREE.Box3().setFromObject(enemy));
    const playerBox = new THREE.Box3().setFromCenterAndSize(player1.camera.position, new THREE.Vector3(2, 4, 2));
    obstacles.push(playerBox);
    // Forward, sideways, height and width relative to the start.
    const tallCourse = [
        [0, 0, 1.3, 2.7], [4.4, 1.9, 2.85, 2.25],
        [8.9, -.8, 4.55, 2.05], [13.3, 1.9, 6.1, 1.9],
        [13.8, 7, 7.85, 1.85], [9.3, 9.7, 9.45, 1.8],
        [4.6, 7.3, 11.05, 1.85], [.4, 10.4, 12.8, 4.4]
    ];
    const lowCourse = [[0, 0, .7, 2.6], [3, 0, 1.25, 2.2], [6.5, 0, 1.8, 4.4]];
    const enclosed = facilityLayouts[currentMapId] || indoorArenas[currentMapId] ||
        currentMapId === 'backstage' || currentMapId === 'shifting_maze';
    const backstage = currentMapId === 'backstage';
    const limitX = backstage ? 34 : currentMapId === 'shifting_maze' ? mazeHalf : 50;
    const limitZ = backstage ? 48 : limitX;
    function tryCourse(x, z, dx, dz, steps) {
        const ground = terrainHeight(x, z);
        if (ground < -1) return null;
        const locations = steps.map(([forward, side, height, width]) => ({
            x: x + dx * forward - dz * side, z: z + dz * forward + dx * side, y: ground + height, width
        }));
        for (let i = 0; i < locations.length; i++) {
            const p = locations[i], prev = locations[Math.max(0, i - 1)];
            const halfWidth = p.width / 2;
            if (Math.abs(p.x) + halfWidth > limitX || Math.abs(p.z) + halfWidth > limitZ) return null;
            if (backstage && p.y + 4 > 5.9) return null;
            for (const ox of [-halfWidth, 0, halfWidth]) {
                for (const oz of [-halfWidth, 0, halfWidth]) {
                    const surface = terrainHeight(p.x + ox, p.z + oz, p.y);
                    if (surface < -99 || surface > p.y - .45) return null;
                    if (i === 0 && Math.abs(surface - ground) > .6) return null;
                }
            }
            const margin = Math.max(prev.width, p.width) / 2 + .45;
            const area = new THREE.Box3(
                new THREE.Vector3(Math.min(prev.x,p.x)-margin, i ? prev.y-.5 : ground+.05, Math.min(prev.z,p.z)-margin),
                new THREE.Vector3(Math.max(prev.x,p.x)+margin, p.y+4, Math.max(prev.z,p.z)+margin)
            );
            if (obstacles.some(box => area.intersectsBox(box))) return null;
        }
        for (const [i, p] of locations.entries()) {
            const last = i === locations.length - 1;
            const pad = new THREE.Mesh(new THREE.BoxGeometry(p.width, .45, p.width),
                new THREE.MeshStandardMaterial({color:last ? 0xffba35 : 0x47bbbd, emissive:last ? 0x674210 : 0x124349}));
            pad.position.set(p.x,p.y-.225,p.z);
            pad.receiveShadow = true;
            scene.add(pad);
            parkourPlatforms.push(pad);
        }
        return parkourPlatforms[parkourPlatforms.length - 1];
    }
    const starts = currentMapId === 'crossing'
        ? [{x:-7,z:player1.camera.position.z >= 0 ? -40 : 29},preferred] : [preferred];
    for (let x = -45; x <= 45; x += 5) {
        for (let z = -45; z <= 45; z += 5) starts.push({x,z});
    }
    for (const course of enclosed ? [lowCourse] : [tallCourse, lowCourse]) {
        for (const p of starts) {
            for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
                const summit = tryCourse(p.x, p.z, dx, dz, course);
                if (summit) return summit;
            }
        }
    }
    return null;
}

function attachCoreShields(boss, model) {
    const cores = ['Target_Core_01', 'Target_Core_02', 'Target_Core_03'].map(name => {
        const core = model.getObjectByName(name);
        core.updateWorldMatrix(true, false);
        core.geometry = core.geometry.clone().applyMatrix4(core.matrixWorld).center();
        core.removeFromParent();
        core.quaternion.identity();
        core.scale.setScalar(1);
        return core;
    });
    const orbit = new THREE.Group();
    const shieldCount = 6;
    for (let i = 0; i < shieldCount; i++) {
        const mount = new THREE.Group();
        mount.rotation.y = i * Math.PI * 2 / shieldCount;
        mount.position.y = i % 2 ? .4 : -.4;
        const plate = createShieldMesh();
        plate.position.z = 1.85;
        mount.add(plate);
        const core = cores[i % cores.length].clone();
        core.position.set(0, .65, 2.07);
        core.userData.shieldCore = true;
        mount.add(core);
        orbit.add(mount);
    }
    boss.add(orbit);
    boss.userData.orbit = orbit;
}

const RIFT_RADIUS = 16;
const riftBlackout = getEl('rift-blackout');

function riftBlackoutOpacity(boss, position) {
    if (!boss || gameState !== 'playing') return 0;
    const data = boss.userData;
    if (Math.hypot(position.x - boss.position.x, position.z - boss.position.z) >= RIFT_RADIUS * data.field.scale.x) return 0;
    // Fade down, hold full black for half a second, then restore visibility.
    return THREE.MathUtils.clamp(Math.min((data.phase - .95) / .4, (2.3 - data.phase) / .45), 0, 1);
}

function applyRiftGravity(player, delta) {
    const boss = enemies.find(e => e.userData.bossType === 'rift' && e.userData.pulseStrength > 0);
    if (!boss || player !== player1) return;
    const dx = boss.position.x - player.camera.position.x;
    const dz = boss.position.z - player.camera.position.z;
    const distance = Math.hypot(dx, dz);
    const radius = RIFT_RADIUS * boss.userData.field.scale.x;
    if (distance >= radius) return;
    boss.userData.playerInPulse = true;
    const divisor = Math.max(.01, distance);
    const force = boss.userData.pulseStrength * Math.min(1, (radius - distance) / 2);
    // Pull inward and sideways while keeping movement subject to normal wall collisions.
    player.velocity.x += force * (4 * dx - 5 * dz) / divisor;
    player.velocity.z += force * (4 * dz + 5 * dx) / divisor;
    player.velocity.y -= player.gravity * force * delta;
    const data = boss.userData;
    if (data.phase > .35 && data.phase < 1.65) {
        player.velocity.y = Math.min(8, player.velocity.y + 68 * force * delta);
        if (player.velocity.y > 0) player.onGround = false;
    } else if (data.heavyDrop && data.phase >= 1.65 && data.phase < 2.8) {
        player.velocity.y = Math.max(-18, player.velocity.y - 24 * force * delta);
    }
}

function renderRiftPulse(strength) {
    const originalLight = ambientLight.intensity;
    const originalFov = camera1.fov;
    const originalRoll = camera1.rotation.z;
    ambientLight.intensity *= 1 - .65 * strength;
    camera1.fov += 7 * strength;
    camera1.rotation.z += .04 * strength;
    camera1.updateProjectionMatrix();
    renderPlayerView(player1);
    ambientLight.intensity = originalLight;
    camera1.fov = originalFov;
    camera1.rotation.z = originalRoll;
    camera1.updateProjectionMatrix();
    camera1.updateMatrixWorld();
}
const bossLabel = getEl('boss-name');

function spawnMedic(pos, boss = null, angle = 0) {
    const medic = typeof EnemyModels !== 'undefined'
        ? EnemyModels.createInstance('medic')
        : createSpecialEnemy('Medic_Drone');
    medic.position.set(pos.x, boss?.userData.standingHeight ?? (typeof EnemyModels !== 'undefined' ? 1.0 : 1.4), pos.z);
    Object.assign(medic.userData, { health: 5, maxHealth: 5, speed: 3, shootCooldown: 3,
        lastShot: 0, targetDir: new THREE.Vector3(), isMedic: true });
    if (boss) {
        const formationOffset = new THREE.Vector3(2.6 * Math.cos(angle), 0, 2.6 * Math.sin(angle));
        if (spawnAreaIsClear(pos.x + formationOffset.x, pos.z + formationOffset.z, .75, 2.6, getCollisionBoxes())) {
            medic.position.add(formationOffset);
        }
        Object.assign(medic.userData, { commander: boss, formationOffset, healTimer: 3 });
    }
    scene.add(medic);
    registerEnemy(medic, boss ? pos.y - boss.userData.standingHeight : pos.y);
}

function scatterImpostorCrates(enemy) {
    const spots = [enemy.position.clone()];
    const boxes = getCollisionBoxes();
    for (let attempt = 0; attempt < 60 && spots.length < 7; attempt++) {
        const angle = Math.random() * Math.PI * 2;
        const distance = 3 + Math.random() * 6;
        const spot = enemy.position.clone();
        spot.x += Math.cos(angle) * distance;
        spot.z += Math.sin(angle) * distance;
        if (Math.max(Math.abs(spot.x), Math.abs(spot.z)) > 50) continue;
        if (spots.some(p => p.distanceTo(spot) < 3.7) || supplyCrates.some(c => c.position.distanceTo(spot) < 3.7)) continue;
        if (spawnAreaIsClear(spot.x, spot.z, 1.2, 2.2, boxes)) spots.push(spot);
    }
    const [hidingSpot] = spots.splice(Math.floor(Math.random() * spots.length), 1);
    enemy.position.copy(hidingSpot);
    for (const spot of spots) placeSupplyCrate(spot, true);
}

function updateBossAbility(enemy, target, delta, walls) {
    const data = enemy.userData;
    if (data.summit) {
        const pad = data.summit.position;
        const p = player1.camera.position;
        if (data.warded && player1.onGround && Math.abs(p.x-pad.x)<2.2 && Math.abs(p.z-pad.z)<2.2 &&
            Math.abs(p.y-player1.height-pad.y-.225)<.15) {
            data.warded = false;
            for (const part of data.wardShield) part.visible = false;
            data.summit.material.color.setHex(0x62e58d);
            bossLabel.textContent = t('warden_open');
            spawnParticles(enemy.position, 0x62e58d, 24);
        }
        data.summonTimer -= delta;
        if (data.summonTimer <= 0 && enemies.filter(e => e.userData.summoner === enemy).length < 3) {
            data.summonTimer = 6;
            const before = enemies.length;
            spawnEnemy(false, 'sniper');
            if (enemies.length > before) enemies[before].userData.summoner = enemy;
        }
        enemy.lookAt(p.x,enemy.position.y,p.z);
        return true;
    }
    if (data.commander) {
        const boss = data.commander;
        if (!enemies.includes(boss)) {
            delete data.commander;
            return false;
        }
        const offset = boss.position.clone().add(data.formationOffset).sub(enemy.position);
        offset.y = 0;
        const step = Math.min(offset.length(), delta * data.speed);
        offset.normalize();
        if (!movementIsBlocked(enemy, offset, step, walls)) enemy.position.addScaledVector(offset, step);
        data.healTimer -= delta;
        if (data.healTimer <= 0 && boss.position.distanceTo(enemy.position) < 6 && boss.userData.health < boss.userData.maxHealth) {
            boss.userData.health = Math.min(boss.userData.maxHealth, boss.userData.health + 2);
            spawnParticles(enemy.position, 0x55ffaa, 6);
            spawnParticles(boss.position, 0x55ffaa, 8);
            data.healTimer = 3;
        }
        return true;
    }
    if (data.orbit) data.orbit.rotation.y += delta * .85;
    if (data.bossType === 'rift') {
        const nextPhase = data.phase + delta;
        if (nextPhase >= 8) data.heavyDrop = Math.random() < .5;
        data.phase = nextPhase % 8;
        const strength = data.phase < 3 ? Math.sin(Math.PI * data.phase / 3) : 0;
        data.field.scale.setScalar(.65 + .35 * strength);
        for (const [material, opacity] of data.fieldMaterials) {
            material.opacity = opacity * (.2 + .65 * strength);
        }
        if (nextPhase >= 8) data.playerInPulse = false;
        data.pulseStrength = strength;
    }
    if (!data.bossType) return false;
    if (data.bossType === 'impostor') {
        if (data.revealed && !data.escaped && data.health <= data.maxHealth / 2) {
            data.escaped = true;
            for (let i = 0; i < 12; i++) {
                const angle = Math.random() * Math.PI * 2;
                const direction = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
                if (movementIsBlocked(enemy, direction, 12, walls)) continue;
                spawnParticles(enemy.position, 0xcd73ff, 16);
                enemy.position.addScaledVector(direction, 12);
                data.revealed = false;
                data.pulse = 4;
                scatterImpostorCrates(enemy);
                break;
            }
        }

        if (!data.revealed) {
            enemy.rotation.y += delta;
            data.pulse -= delta;
            enemy.rotation.z = data.pulse < .45 ? .1 * Math.sin(data.pulse * 22) : 0;
            if (data.pulse <= 0) data.pulse = 4;
        } else {
            enemy.rotation.z = 0;
        }
        const model = data.revealed ? data.openModel : data.closedModel;
        if (!model.parent) {
            const heightChange = 1 - data.standingHeight;
            enemy.position.y += data.revealed ? heightChange : -heightChange;
            enemy.remove(data.revealed ? data.closedModel : data.openModel);
            enemy.add(model);
        }
        return false;
    }
    if (data.bossType !== 'burrower') return false;
    data.abilityTimer -= delta;
    data.emergenceDust.visible = !data.buried && data.justEmerged && data.abilityTimer > 6.25;
    if (data.abilityTimer > 0) {
        if (data.buried) {
            data.dustTimer -= delta;
            if (data.dustTimer <= 0) {
                spawnParticles(data.exitPoint, 0xffad39, 6);
                data.dustTimer = .24;
            }
        }
        return data.buried;
    }
    if (data.buried) {
        enemy.position.copy(data.exitPoint);
        enemy.position.y = terrainHeight(enemy.position.x, enemy.position.z, enemy.position.y) + 1.75;
        spawnParticles(enemy.position, 0xffad39, 24);
        if (player1.camera.position.distanceTo(enemy.position) < 4) player1.damage(16);
        if (gameMode === 'basedefense' && baseObject.position.distanceTo(enemy.position) < 4) damageBase(16);
        data.justEmerged = true;
        data.buried = false;
        data.abilityTimer = 7;
        data.emergenceDust.visible = true;
        return true;
    }
    const direction = target.clone().sub(enemy.position).setY(0);
    const distance = Math.max(0, direction.length() - 1.5);
    direction.normalize();
    data.exitPoint = enemy.position.clone();
    if (!movementIsBlocked(enemy, direction, distance, walls)) data.exitPoint.addScaledVector(direction, distance);
    data.exitPoint.y = terrainHeight(data.exitPoint.x, data.exitPoint.z, enemy.position.y) + .12;
    spawnParticles(enemy.position, 0xb77734, 12);
    enemy.position.y = -100;
    data.buried = true;
    data.dustTimer = 0;
    data.abilityTimer = 1.6;
    return true;
}

function spawnEnemy(isBoss = false, specialType = null, bossOverride = null, encounter = null) {
    if (isBoss && headshotOnlyMode && gameMode !== 'tutorial' && gameMode !== 'invasion' && !encounter) isBoss = false;
    const pos = encounter?.position ?? chooseEnemySpawn(isBoss, specialType, encounter?.spawnTarget);
    if (!pos) return false;

    // Специальные типы
    if (specialType === 'sniper') { spawnSniper(pos); return; }
    if (specialType === 'kamikaze') { spawnKamikaze(pos); return; }
    if (specialType === 'medic') { spawnMedic(pos); return; }
    if (specialType === 'mimic') {
        const fakeType = encounter?.disguise ?? (Math.random() < 0.5 ? 'health' : 'crate');
        spawnMimic(pos, fakeType);
        return;
    }
    if (specialType === 'invisible') { spawnInvisible(pos); return; }
    if (specialType === 'shield') { spawnShieldBearer(pos); return; }

    // --- БОСС ---
    if (isBoss) {
        const type = bossOverride || randomBossType();
        const summit = type === 'warden' ? buildParkourCourse(pos) : null;
        if (type === 'warden' && !summit) return false;
        bossLabel.textContent = t('boss_' + type);
        if (type === 'impostor') {
            const mimic = spawnMimic(pos, 'crate', true);
            Object.assign(mimic.userData, { bossType: type, isBoss: true, health: 40, maxHealth: 40, pulse: 4, speed: 3.4, shootCooldown: .9 });
            scatterImpostorCrates(mimic);
            return;
        }
        const useNewBossRig = typeof EnemyModels !== 'undefined';
        const enemy = useNewBossRig
            ? EnemyModels.createInstance(EnemyModels.getPresetForBoss(type))
            : new THREE.Group();
        enemy.position.set(pos.x, 1.75, pos.z);
        const model = createSpecialEnemy(bossModels[type]);
        model.updateMatrixWorld(true);

        Object.assign(enemy.userData, {
            health: 40,
            maxHealth: 40,
            speed: 2.0,
            lastShot: 0,
            shootCooldown: 1.2,
            targetDir: new THREE.Vector3(),
            isBoss: true
        });
        if (type === 'aegis') attachCoreShields(enemy, model);
        if (type === 'burrower') {
            const dust = model.getObjectByName('Emergence_Dust');
            if (dust) {
                dust.visible = false;
                dust.raycast = () => {};
                if (useNewBossRig) {
                    dust.removeFromParent();
                    dust.position.y -= 1.75;
                    enemy.add(dust);
                }
                enemy.userData.emergenceDust = dust;
            }
        }
        if (type === 'rift') {
            const boundary = model.getObjectByName('Field_Boundary');
            boundary.updateWorldMatrix(true, false);
            const bounds = new THREE.Box3().setFromObject(boundary);
            const radius = (bounds.max.x - bounds.min.x) / 2;
            const field = new THREE.Group();
            boundary.removeFromParent();
            boundary.scale.multiplyScalar(RIFT_RADIUS / radius);
            boundary.raycast = () => {};
            field.add(boundary);
            field.position.y = .15 - enemy.position.y;
            enemy.add(field);
            enemy.userData.field = field;
            enemy.userData.fieldMaterials = [].concat(boundary.material).map(material => {
                material.transparent = true;
                material.depthWrite = false;
                const opacity = material.opacity;
                material.opacity *= .2;
                return [material, opacity];
            });
            enemy.userData.phase = 5;
        }
        if (summit) {
            const trim = model.getObjectByName('Golden_Platform');
            const trimTop = new THREE.Box3().setFromObject(trim).max.y;
            // Сохраняем ориентацию FBX и оставляем коллизию только у площадки.
            scene.attach(trim);
            trim.position.add(summit.position);
            trim.position.y += .23 - trimTop;
            trim.raycast = () => {};
            summit.userData.trim = trim;
            const wardShield = ['Shield_Surface', 'Shield_Accents'].map(name => model.getObjectByName(name)).filter(Boolean);
            for (const part of wardShield) {
                if (useNewBossRig) {
                    part.removeFromParent();
                    enemy.add(part);
                }
                part.raycast = () => {};
                part.userData.isShield = true;
            }
            enemy.userData.wardShield = wardShield;
            enemy.userData.summit = summit;
            enemy.userData.warded = true;
            enemy.userData.summonTimer = 3;
            enemy.position.copy(summit.position);
            enemy.position.y += .225 + 1.75;
        }
        if (!useNewBossRig) {
            const feet = new THREE.Box3().setFromObject(model.getObjectByName('Leg_L')).min.y;
            model.position.y = -1.75 - feet;
            enemy.add(model);
        }
        scene.add(enemy);
        enemy.userData.bossType = type;
        enemy.userData.abilityTimer = 4;
        registerEnemy(enemy,pos.y || 0);
        if (type === 'commander') {
            const medicCount = 5;
            for (let i = 0; i < medicCount; i++) spawnMedic(enemy.position, enemy, i * 2 * Math.PI / medicCount);
        }
        return;
    }

    // --- ОБЫЧНЫЙ ВРАГ ---
    if (typeof EnemyModels !== 'undefined') {
        const enemy = EnemyModels.createInstance('normal');
        enemy.position.set(pos.x, 1.1, pos.z);
        Object.assign(enemy.userData, {
            health: 5,
            maxHealth: 5,
            speed: 2.5 + Math.random() * 2,
            lastShot: 0,
            shootCooldown: 2.5 + Math.random() * 2.5,
            targetDir: new THREE.Vector3(),
            isBoss: false
        });
        enemy.castShadow = true;
        enemy.receiveShadow = true;
        scene.add(enemy);
        registerEnemy(enemy,pos.y || 0);
        return;
    }
    const alien = createEnemyModel('Enemy_Alien');
    if (alien) {
        const enemy = new THREE.Group();
        alien.model.position.y = alien.feetOffset - 1.1;
        enemy.add(alien.model);
        enemy.position.set(pos.x, 1.1, pos.z);
        enemy.userData = {
            health: 5,
            maxHealth: 5,
            speed: 2.5 + Math.random() * 2,
            lastShot: 0,
            shootCooldown: 2.5 + Math.random() * 2.5,
            targetDir: new THREE.Vector3(),
            isBoss: false,
            bodyMaterials: alien.bodyMaterials
        };
        enemy.castShadow = true;
        enemy.receiveShadow = true;
        scene.add(enemy);
        registerEnemy(enemy,pos.y || 0);
        return;
    }

    // Запасная модель обычного врага.
    const geo = new THREE.CylinderGeometry(0.5, 0.5, 2.2, 8);
    const mat = new THREE.MeshStandardMaterial({
        color: 0xcc3333,
        roughness: 0.4,
        metalness: 0.6,
        emissive: new THREE.Color(0x330000)
    });
    const enemy = new THREE.Mesh(geo, mat);
    enemy.position.set(pos.x, 1.1, pos.z);
    const eyeGeo = new THREE.SphereGeometry(0.15, 4, 4);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffff00 });
    const le = new THREE.Mesh(eyeGeo, eyeMat);
    le.position.set(-0.2, 0.7, 0.45);
    enemy.add(le);
    const re = new THREE.Mesh(eyeGeo, eyeMat);
    re.position.set(0.2, 0.7, 0.45);
    enemy.add(re);
    enemy.userData = {
        health: 5,
        maxHealth: 5,
        speed: 2.5 + Math.random() * 2,
        lastShot: 0,
        shootCooldown: 2.5 + Math.random() * 2.5,
        targetDir: new THREE.Vector3(),
        isBoss: false
    };
    enemy.castShadow = true;
    enemy.receiveShadow = true;
    scene.add(enemy);
    registerEnemy(enemy,pos.y || 0);
}

function findEnemy(obj) {
    while (obj) {
        if (enemies.includes(obj)) return obj;
        obj = obj.parent;
    }
    return null;
}

// ==================== Хедшот ====================
// Голова считается верхними ~18% габаритного бокса цели. Работает как с
// примитивными мешами (цилиндры), так и с составными FBX-моделями врагов,
// потому что THREE.Box3 строится по всей иерархии объекта.
const HEADSHOT_TOP_RATIO = 0.82;
function isHeadshotHit(object, point) {
    if (!object || !point) return false;
    const box = new THREE.Box3().setFromObject(object);
    if (!isFinite(box.min.y) || !isFinite(box.max.y)) return false;
    const height = box.max.y - box.min.y;
    if (height <= 0) return false;
    const headThreshold = box.min.y + height * HEADSHOT_TOP_RATIO;
    return point.y >= headThreshold;
}
function headshotSound() { playEffect('headshot', .28); }

function killEnemy(enemy, castlePulse=false, killerEnemy=null) {
    // Защита от повторного вызова: explode() у камикадзе ниже может рекурсивно
    // вызвать killEnemy() для этого же врага ещё раз (он попадает в радиус
    // собственного взрыва раньше, чем успевает быть удалён из enemies).
    // Без этой проверки функция выполнялась дважды: второй, "внешний" вызов
    // доходил до enemies.splice(enemies.indexOf(enemy),1) уже ПОСЛЕ того,
    // как враг был удалён — indexOf возвращал -1, и splice(-1,1) удалял из
    // массива enemies СЛУЧАЙНОГО последнего врага в списке (не убирая его со
    // сцены). Такой враг переставал получать обновления ИИ/урона, но его
    // модель оставалась висеть в мире — то самое "мёртвое тело".
    if (!enemies.includes(enemy)) return;
    if (operation) operation.kills++;
    if (trainingRoute?.target === enemy) trainingRoute.targetHit = true;
    if (!enemy.userData.isKamikaze) playEffect('enemy-death', .33, enemy.position, enemy.userData.isBoss ? .72 : 1);
    if (!enemy.userData.exploded && !killerEnemy && player1.alive) awards.kill(enemy.userData);

    spawnParticles(enemy.position, enemy.userData.isBoss ? 0xff0000 : 0xff4444, enemy.userData.isBoss ? 35 : 20);

    // Убираем врага из мира и из списка СРАЗУ, до любых побочных эффектов —
    // именно так исключается повторная обработка через вложенный explode().
    if (enemy.userData.summit) clearParkourPlatforms();
    scene.remove(enemy);
    enemies.splice(enemies.indexOf(enemy), 1);
    if (gameMode === 'invasion' && invasion && enemy === invasion.boss) {
        invasion.boss = null;
        awards.unlock('invasion_win');
        if (invasion.difficulty === 'hard') awards.unlock('invasion_hard');
        advanceInvasionWave(true);
    }
    if (enemy.userData.isBoss) bossLabel.textContent = '';

    if (enemy.userData.isKamikaze && !enemy.userData.exploded && !castlePulse) {
        enemy.userData.exploded = true;
        explode(enemy.position, 10, 3);
    }
    dropAmmo(enemy.position.clone());
    if (enemy.userData.isBoss || Math.random()<0.2) dropGrenade(enemy.position.clone());
    if (Math.random()<0.25) dropHealth(enemy.position.clone());
    if (Math.random()<0.1) dropDetector(enemy.position.clone());
    player1.kills++; player1.updateHUD();
    if (enemyCountEl) enemyCountEl.textContent = enemies.length;

}
function updateEnemyCount() { if (enemyCountEl) enemyCountEl.textContent = enemies.length; }

const droppedItems = [];
function dropAmmo(pos) {
    const geo = new THREE.CylinderGeometry(0.15,0.15,0.2,8);
    const mat = new THREE.MeshStandardMaterial({
        color: 0x22cc22,
        emissive: new THREE.Color(0x004400),
        roughness: 0.3
    });
    gameSurfaceTextures.applyObject(mat, 'alloy', .22);

    const box = new THREE.Mesh(geo, mat);
    box.position.set(pos.x, terrainHeight(pos.x, pos.z, pos.y) + .1, pos.z);

    box.userData = { type:'ammo', life:15, age:0 };
    scene.add(box);
    droppedItems.push(box);
}
function dropGrenade(pos) {
    const nade = createGrenadeModel(.2);
    nade.position.set(pos.x,terrainHeight(pos.x, pos.z, pos.y) + .2,pos.z);
    nade.userData = { type:'grenade', life:15, age:0 };
    scene.add(nade); droppedItems.push(nade);
}
function dropHealth(pos) {
    if (currentMapId==='shifting_maze') {
        const {x,z} = mazeCells[mazeCellAt(pos.x,pos.z)];
        pos = new THREE.Vector3(x,pos.y,z);
    }
    if (currentMapId==='roofs' && roofHeight(pos.x,pos.z,pos.y)<-20) return;
    if (skyLayouts[currentMapId] && terrainHeight(pos.x,pos.z,pos.y)<=-100) return;
    const geo = new THREE.BoxGeometry(0.4,0.4,0.4);
    const mat = new THREE.MeshStandardMaterial({ map: healthTexture, roughness:0.4 });
    const kit = new THREE.Mesh(geo, mat); kit.position.set(pos.x,terrainHeight(pos.x, pos.z, pos.y) + .2,pos.z);
    kit.userData = { type:'health', life:15, age:0 };
    attachSupplyAppearance(kit, 'health');
    scene.add(kit); droppedItems.push(kit);
}
function dropDetector(pos) {
    const geo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
    const mat = new THREE.MeshStandardMaterial({ map: detectorTexture, roughness:0.4 });
    const det = new THREE.Mesh(geo, mat); det.position.set(pos.x,terrainHeight(pos.x, pos.z, pos.y) + .2,pos.z);
    det.userData = { type:'detector', life:15, age:0 };
    scene.add(det); droppedItems.push(det);
}

const supplyCrates = [];
function spawnSupplyCrate() {
    const ppos = player1.camera.position;
    let pos = new THREE.Vector3(
        (Math.random() - 0.5) * 80,
        0,
        (Math.random() - 0.5) * 80
    );
    for (let i=0;i<20;i++) {
        const ang = Math.random()*Math.PI*2, dist = 10+Math.random()*20;
        const x = Math.max(-arenaLimit(48),Math.min(arenaLimit(48), ppos.x+Math.cos(ang)*dist));
        const z = Math.max(-arenaLimit(48),Math.min(arenaLimit(48), ppos.z+Math.sin(ang)*dist));
        if (currentMapId === 'relay' && !insideRelay(x,z)) continue;
        pos.set(x, currentMapId==='shifting_maze' || climbMaps[currentMapId] || terrainSites[currentMapId] || currentMapId==='roofs' || currentMapId==='factory' || currentMapId==='powerplant' || currentMapId==='city' || currentMapId==='castle' || currentMapId==='ruins' || currentMapId === 'skyscraper' || currentMapId==='forest' ? ppos.y : 0, z);
        if (pos.distanceTo(ppos) > 8) break;
    }
    if (currentMapId !== 'relay' || insideRelay(pos.x,pos.z)) placeSupplyCrate(pos);
}

function placeSupplyCrate(pos, impostorDecoy = false) {
    if (currentMapId==='shifting_maze') {
        const {x,z} = mazeCells[mazeCellAt(pos.x,pos.z)];
        pos = new THREE.Vector3(x,pos.y,z);
    }
    if (currentMapId==='roofs' && roofHeight(pos.x,pos.z,pos.y)<-20) return;
    if (skyLayouts[currentMapId] && terrainHeight(pos.x,pos.z,pos.y)<=-100) return;
    const geo = new THREE.BoxGeometry(0.8,0.8,0.8);
    const mat = new THREE.MeshStandardMaterial({ map: crateTexture, roughness:0.6 });
    const crate = new THREE.Mesh(geo, mat); crate.position.set(pos.x,terrainHeight(pos.x, pos.z, pos.y) + .4,pos.z);
    crate.userData = { life:60, age:0 };
    if (impostorDecoy) attachImpostorCrate(crate);
    else attachSupplyAppearance(crate, 'crate');
    scene.add(crate); supplyCrates.push(crate);
}

function spawnWall() {
    if (currentMapId==='shifting_maze') return;
    if (terrainSites[currentMapId] || currentMapId==='roofs' || currentMapId==='factory' || currentMapId==='powerplant' || currentMapId==='city' || currentMapId==='castle' || currentMapId==='ruins' || indoorArenas[currentMapId] || currentMapId === 'aurora_9' || currentMapId === 'greenhouse' || currentMapId === 'relay') return;
    if (skyLayouts[currentMapId]) return;
    if (walls.length >= 25) return;
    const ppos = player1.camera.position;
    let pos = new THREE.Vector3(
        (Math.random() - 0.5) * 80,
        0,
        (Math.random() - 0.5) * 80
    );
    for (let i=0;i<20;i++) {
        const ang = Math.random()*Math.PI*2, dist = 8+Math.random()*35;
        const x = Math.max(-50,Math.min(50, ppos.x+Math.cos(ang)*dist));
        const z = Math.max(-50,Math.min(50, ppos.z+Math.sin(ang)*dist));
        pos.set(x, 0, z);
        if (pos.distanceTo(ppos) > 6) break;
    }
    const w=1.5+Math.random()*3, h=2+Math.random()*3.5, d=0.2+Math.random()*0.6;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), new THREE.MeshStandardMaterial({ color: 0x888888, roughness:0.55, metalness:0.15 }));
    wall.position.set(pos.x, h/2, pos.z); wall.rotation.y = Math.random()*Math.PI*2;
    wall.castShadow = wall.receiveShadow = true;
    const bounds = new THREE.Box3().setFromObject(wall);
    if (parkourPlatforms.some(pad => bounds.clone().expandByScalar(1.6).intersectsBox(new THREE.Box3().setFromObject(pad))) || enemies.some(enemy => {
        const radius = enemy.userData.isBoss ? 2.6 : 1.3;
        const p = enemy.userData.buried ? enemy.userData.exitPoint : enemy.position;
        return p.x + radius >= bounds.min.x && p.x - radius <= bounds.max.x &&
            p.z + radius >= bounds.min.z && p.z - radius <= bounds.max.z;
    })) {
        wall.geometry.dispose();
        wall.material.dispose();
        return;
    }
    wall.userData = { health:3, maxHealth:3 };
    scene.add(wall); walls.push(wall);
}
function destroyWall(wall) {
    spawnParticles(wall.position, 0xff6600, 25);
    scene.remove(wall); walls.splice(walls.indexOf(wall),1);
    wall.geometry.dispose(); wall.material.dispose();
    if (gameMode === 'netplay' && wall.userData && wall.userData.netId !== undefined) {
        netSend({ type: 'wallDestroyed', id: wall.userData.netId });
    }
}

// Сетевые стены: в netplay только хост генерирует расположение стен и
// рассылает их гостю, чтобы у обоих игроков было идентичное поле боя
// (иначе пули и стены не совпадали бы между экранами).
let netWallIdCounter = 0;
function createNetWall(id, x, z, w, h, d, rotY) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), new THREE.MeshStandardMaterial({ color: 0x888888, roughness:0.55, metalness:0.15 }));
    wall.position.set(x, h/2, z); wall.rotation.y = rotY;
    wall.castShadow = wall.receiveShadow = true;
    wall.userData = { health:3, maxHealth:3, netId:id };
    scene.add(wall); walls.push(wall);
}
function netSpawnWall() {
    if (currentMapId==='shifting_maze') return;
    if (terrainSites[currentMapId] || currentMapId==='roofs' || currentMapId==='factory' || currentMapId==='powerplant' || currentMapId==='city' || currentMapId==='castle' || currentMapId==='ruins' || indoorArenas[currentMapId] || currentMapId === 'aurora_9' || currentMapId === 'greenhouse' || currentMapId === 'relay') return;
    if (skyLayouts[currentMapId]) return;
    if (walls.length >= 25) return;
    const ppos = player1.camera.position;
    let pos = new THREE.Vector3((Math.random()-0.5)*80, 0, (Math.random()-0.5)*80);
    for (let i=0;i<20;i++) {
        const ang = Math.random()*Math.PI*2, dist = 8+Math.random()*35;
        const x = Math.max(-50,Math.min(50, ppos.x+Math.cos(ang)*dist));
        const z = Math.max(-50,Math.min(50, ppos.z+Math.sin(ang)*dist));
        pos.set(x, 0, z);
        if (pos.distanceTo(ppos) > 6) break;
    }
    const w=1.5+Math.random()*3, h=2+Math.random()*3.5, d=0.2+Math.random()*0.6;
    const rotY = Math.random()*Math.PI*2;
    const id = ++netWallIdCounter;
    createNetWall(id, pos.x, pos.z, w, h, d, rotY);
    netSend({ type:'wall', id, x:pos.x, z:pos.z, w, h, d, rotY });
}

// Частицы и взрывы
const particles = [];
function spawnParticles(pos, col, count=12) {
    for (let i=0;i<count;i++) {
        const mat = new THREE.MeshStandardMaterial({ color:col, roughness:0.5, emissive:col, emissiveIntensity:0.6 });
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.04,0.04,0.04), mat);
        p.position.copy(pos);
        p.userData = { velocity: new THREE.Vector3((Math.random()-0.5)*2, Math.random()*1.5, (Math.random()-0.5)*2).normalize().multiplyScalar(3+Math.random()*5), life:0.5+Math.random()*0.8, age:0 };
        scene.add(p); particles.push(p);
    }
}
// ===== Видимые пули игроков: настоящие летящие снаряды, а не мгновенная черта =====
const tracers = []; // содержит как летящие пули (isBullet), так и искры попадания
const _tracerUp = new THREE.Vector3(0, 1, 0);

function spawnTracer(start, end, color = 0xffffaa, thickness = 0.02, speed = 120, launchedGrenade = false) {
    const delta = new THREE.Vector3().subVectors(end, start);
    const totalDist = delta.length();
    if (totalDist < 0.05) return;
    const dir = delta.clone().normalize();

    // Более "тяжёлые"/энергетические снаряды (плазма, ракета) выглядят как светящийся шар,
    // обычные пули — как вытянутая светящаяся чёрточка вдоль направления полёта.
    const isOrb = thickness >= 0.04;
    const bulletLen = isOrb ? thickness * 3 : Math.min(totalDist, 0.4 + thickness * 8);
    let bullet;
    if (launchedGrenade) {
        bullet = createGrenadeModel(.17, true);
    } else {
        const geo = isOrb
            ? new THREE.SphereGeometry(thickness * 1.6, 8, 8)
            : new THREE.CylinderGeometry(thickness, thickness * 1.4, bulletLen, 6, 1, true);
        const mat = new THREE.MeshBasicMaterial({
            color, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending
        });
        bullet = new THREE.Mesh(geo, mat);
    }
    bullet.position.copy(start);
    if (launchedGrenade || !isOrb) bullet.quaternion.setFromUnitVectors(_tracerUp, dir);

    bullet.userData = {
        isBullet: true, launchedGrenade, start: start.clone(), end: end.clone(),
        velocity: dir.clone().multiplyScalar(speed), totalDist,
        color, thickness, isOrb, trailTimer: 0, age: 0
    };
    scene.add(bullet);
    tracers.push(bullet);
}

// Небольшая яркая вспышка-искра в точке попадания/взрыва снаряда
function spawnImpactSpark(pos, color, thickness) {
    const tipMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending });
    const tip = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.05, thickness * 2.2), 6, 6), tipMat);
    tip.position.copy(pos);
    tip.userData = { life: 0.12, age: 0 };
    scene.add(tip);
    tracers.push(tip);
}

// Определяет конечную точку выстрела (для полёта пули), используя тот же луч,
// что уже применялся для расчёта урона — попадание в стену/врага/игрока, либо точка вдоль
// направления взгляда на максимальной дальности, если ничего не задето.
function computeTracerEnd(player, raycaster) {
    let targets;
    if (gameMode === 'pvp') {
        targets = getShotObstacles();
        if (player === player1 && player2.alive && player2.model) targets.push(player2.model);
        if (player === player2 && player1.alive && player1.model) targets.push(player1.model);
    } else if (gameMode === 'netplay' && !isNetCoop()) {
        targets = getShotObstacles();
        if (player2.alive && player2.model) targets.push(player2.model);
    } else {
        targets = [...getShotObstacles(), ...enemies];
    }
    const hits = raycaster.intersectObjects(targets, true);
    if (hits.length) return hits[0].point;
    return raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, raycaster.far);
}


const explosionEffects = [];
// Вместо function spawnExplosionEffect(...) { ... }
window.spawnExplosionEffect = function(pos, col, maxRadius) {
    if (!pos || !(pos instanceof THREE.Vector3)) pos = new THREE.Vector3(0, 0, 0);
    if (col === undefined || col === null) col = 0xff6600;
    if (maxRadius === undefined || maxRadius === null || maxRadius < 0.1) maxRadius = 1;

    const geo = new THREE.SphereGeometry(0.2, 32, 32);
    const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending
    });
    const sphere = new THREE.Mesh(geo, mat);
    sphere.position.copy(pos);
    sphere.userData = {
        maxScale: maxRadius,
        life: 0.6,
        age: 0
    };
    scene.add(sphere);
    explosionEffects.push(sphere);
};

function addGrenadeFireLayer(position, color, maxScale, life, options = {}) {
    const material = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: options.opacity || 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending
    });
    const flame = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), material);
    flame.position.copy(position);
    if (options.offset) flame.position.add(options.offset);
    flame.userData = {
        maxScale,
        startScale: options.startScale || 0.05,
        startOpacity: options.opacity || 0.9,
        verticalStretch: options.verticalStretch || 1,
        velocity: options.velocity || null,
        life,
        age: -(options.delay || 0),
        isGrenadeFlame: true
    };
    scene.add(flame);
    explosionEffects.push(flame);
    return flame;
}

function spawnGrenadeFireEffect(position, radius = GRENADE_BLAST_RADIUS) {
    // Три вложенных слоя создают яркое бело-жёлто-оранжевое ядро.
    addGrenadeFireLayer(position, 0xffffdd, radius * 0.16, 0.28, { opacity: 1 });
    addGrenadeFireLayer(position, 0xffbb22, radius * 0.32, 0.55, { opacity: 0.85 });
    addGrenadeFireLayer(position, 0xff4400, radius * 0.48, 0.8, { opacity: 0.55 });

    // Разлетающиеся и поднимающиеся языки пламени.
    for (let i = 0; i < 28; i++) {
        const angle = Math.random() * Math.PI * 2;
        const horizontalSpeed = 3 + Math.random() * 8;
        const offsetDistance = Math.random() * 1.5;
        addGrenadeFireLayer(position, i % 3 === 0 ? 0xffff66 : (i % 2 === 0 ? 0xff9900 : 0xff3300),
            0.45 + Math.random() * 1.15,
            0.65 + Math.random() * 0.75, {
                opacity: 0.8,
                delay: Math.random() * 0.12,
                verticalStretch: 1.5 + Math.random() * 2.5,
                offset: new THREE.Vector3(Math.cos(angle) * offsetDistance, Math.random(), Math.sin(angle) * offsetDistance),
                velocity: new THREE.Vector3(
                    Math.cos(angle) * horizontalSpeed,
                    4 + Math.random() * 8,
                    Math.sin(angle) * horizontalSpeed
                )
            });
    }
}

function grenadeBlast(position) {
    spawnGrenadeFireEffect(position, GRENADE_BLAST_RADIUS);
    explode(position, GRENADE_DAMAGE, GRENADE_BLAST_RADIUS);
}

function rocketTargets() {
    const targets = getShotObstacles();
    if (floor.visible) targets.push(floor);
    if (gameMode === 'netplay' && !isNetCoop()) {
        if (player2.alive && player2.model) targets.push(player2.model);
    } else {
        targets.push(...enemies);
        if (typeof EnemyAI !== 'undefined') targets.push(...EnemyAI.getTrapTargets());
    }
    return targets;
}

function rocketImpact(projectile, delta) {
    const data = projectile.userData;
    const step = Math.min(projectile.position.distanceTo(data.end), data.velocity.length() * delta);
    const ray = new THREE.Raycaster(projectile.position, data.velocity.clone().normalize(), 0, step);
    return ray.intersectObjects(rocketTargets(), true)[0];
}

function explode(position, damage, radius, attackerEnemy = null) {
    explosionSound(position);
    window.spawnExplosionEffect(position, 0xff6600, radius);
    if (typeof EnemyAI !== 'undefined') {
        EnemyAI.notifySound(position, Math.max(32, radius * 2.5), 'explosion');
        EnemyAI.explodeTraps(position, radius);
    }
    if (isNetCoop()) {
        for (const enemy of [...enemies]) {
            if (position.distanceTo(enemy.position) < radius) damageNetEnemy(enemy, damage);
        }
        netSend({ type: 'explosion', x: position.x, y: position.y, z: position.z, radius });
    } else if (gameMode === 'solo' || gameMode === 'campaign' || gameMode === 'tutorial' || gameMode === 'basedefense' || gameMode === 'invasion') {
        // Перебираем СНИМОК массива enemies, а не сам массив: killEnemy() внутри
        // цикла делает enemies.splice(...), и обычный for...of по живому массиву
        // из-за сдвига индексов пропускает следующего врага — из-за этого при
        // взрыве по группе один враг иногда "выживал" целым, хотя должен был погибнуть.
        for (const enemy of [...enemies]) {
            if (!enemies.includes(enemy)) continue; // уже убит в этом же цикле (например, другим взрывом)
            if (enemy.userData.warded || enemy.userData.orbit?.children.length) continue;
            if (attackerEnemy && enemy.userData.trainingDummy) continue;
            if (position.distanceTo(enemy.position) < radius) {
                if (attackerEnemy && headshotOnlyMode) continue;
                enemy.userData.health -= damage;
                if (enemy.userData.bossType === 'impostor') enemy.userData.revealed = true;
                applyEnemyDamageColor(enemy);
                spawnParticles(enemy.position, 0xff4400, 10);
                revealInvisible(enemy);
                if (typeof EnemyAI !== 'undefined') {
                    if (attackerEnemy) EnemyAI.onEnemyHitByEnemy(enemy, attackerEnemy, damage, true);
                    else EnemyAI.onPlayerDamagedEnemy(enemy);
                }
                if (enemy.userData.health <= 0) killEnemy(enemy, false, attackerEnemy);
            }
        }
        if (gameMode === 'basedefense' && baseObject && position.distanceTo(baseObject.position) < radius) {
            damageBase(damage);
        }
    } else if (gameMode === 'pvp') {
        if (player1.alive && player1.model && position.distanceTo(player1.model.position) < radius) player1.damage(damage);
        if (player2.alive && player2.model && position.distanceTo(player2.model.position) < radius) player2.damage(damage);
    } else if (gameMode === 'netplay') {
        if (player1.alive && position.distanceTo(player1.camera.position) < radius) player1.damage(damage);
        if (player2.alive && player2.model && position.distanceTo(player2.model.position) < radius) netSend({ type: 'hit', damage });
        netSend({ type: 'explosion', x: position.x, y: position.y, z: position.z, radius });
    }
    spawnParticles(position, 0xff8800, 20);
}

function detonateKamikaze(enemy, playerDistance, rivalEnemy = null) {
    const data = enemy.userData;
    if (!data.isKamikaze || data.exploded || !enemies.includes(enemy)) return false;

    const blastPosition = enemy.position.clone();
    if (data.backstageForm) {
        // Эта форма продолжает преследовать игрока после взрыва.
        const now = performance.now();
        if (now < (data.nextBlast ?? 0)) return false;
        data.nextBlast = now + 2500;
        spawnParticles(blastPosition, 0xff8800, 20);
        playEffect('explosion-1', .4, blastPosition);
    } else {
        data.exploded = true;
        killEnemy(enemy, false, rivalEnemy ? enemy : null);
        explode(blastPosition, 10, KAMIKAZE_BLAST_RADIUS, rivalEnemy ? enemy : null);
    }

    if (player1.alive && playerDistance < KAMIKAZE_BLAST_RADIUS) {
        const settings = DIFFICULTY_SETTINGS[difficulty] || DIFFICULTY_SETTINGS.medium;
        const falloff = 1 - (playerDistance / KAMIKAZE_BLAST_RADIUS) * 0.5;
        player1.damage(Math.max(1, Math.round(KAMIKAZE_DAMAGE * settings.damageMult * falloff)));
    }
    return true;
}

// ==================== Режимы ====================
let gameMode = null;

// ===== Уровни сложности =====
// speedMult влияет на скорость пуль врагов, damageMult — на урон от них игроку/базе
const DIFFICULTY_SETTINGS = {
    easy:   { speedMult: 0.55, damageMult: 0.4 },  // медленные пули, маленький урон
    medium: { speedMult: 0.8,  damageMult: 0.7 },  // средняя скорость, средний урон
    hard:   { speedMult: 1.15, damageMult: 1.0 }   // быстрые пули, нормальный урон
};
let difficulty = 'medium';

const diffButtons = document.querySelectorAll('.diff-btn[data-difficulty]');
diffButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        if (headshotOnlyMode) return; // сложность заблокирована на Hard, пока включён режим "Только хэдшоты"
        difficulty = btn.dataset.difficulty;
        diffButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
    });
});

// ===== Режим "Только хэдшоты" =====
// Хардкорный спец-режим: принудительно Hard-сложность, только пистолет,
// боссы не спавнятся, засчитываются только попадания в голову — любой
// другой урон игрока по врагам/игрокам полностью игнорируется.
// Открывается после прохождения кампании ИЛИ 10 волн в режиме выживания;
// прогресс/разблокировка сохраняются в localStorage между сессиями.
const HEADSHOT_UNLOCK_KEY = 'arena_headshotModeUnlocked';
const SURVIVAL_BEST_WAVE_KEY = 'arena_survivalBestWave';
const YANDEX_PLAYER_DATA_KEY = 'arenaProgress';
let yandexPlayerProgressReady = false;
let yandexPlayerSaveTimer = null;
let headshotOnlyMode = false;
const headshotModeBtn = document.getElementById('headshot-mode-toggle');
const headshotModeHint = document.getElementById('headshot-mode-hint');
const hardDiffBtn = document.getElementById('diff-hard');

function isHeadshotModeUnlocked() {
    try { return localStorage.getItem(HEADSHOT_UNLOCK_KEY) === '1'; }
    catch (e) { return false; }
}

function getSurvivalBestWave() {
    try { return parseInt(localStorage.getItem(SURVIVAL_BEST_WAVE_KEY) || '0', 10) || 0; }
    catch (e) { return 0; }
}

function normalizePlayerProgress(progress) {
    const bestWave = Number(progress?.survivalBestWave);
    const mission = n => Number.isInteger(n) ? Math.max(0,Math.min(10,n)) : 0;
    return {
        headshotModeUnlocked: progress?.headshotModeUnlocked === true || progress?.headshotModeUnlocked === 1 || progress?.headshotModeUnlocked === '1',
        survivalBestWave: Number.isFinite(bestWave) ? Math.max(0, Math.floor(bestWave)) : 0,
        campaign:{current:mission(progress?.campaign?.current),unlocked:Math.max(mission(progress?.campaign?.unlocked),mission(progress?.campaign?.current)),complete:progress?.campaign?.complete===true}
    };
}

function getLocalPlayerProgress() {
    return {
        headshotModeUnlocked: isHeadshotModeUnlocked(),
        survivalBestWave: getSurvivalBestWave(),
        campaign:readCampaignProgress()
    };
}

function setLocalPlayerProgress(progress) {
    const normalized = normalizePlayerProgress(progress);
    try {
        if (normalized.headshotModeUnlocked) localStorage.setItem(HEADSHOT_UNLOCK_KEY, '1');
        localStorage.setItem(SURVIVAL_BEST_WAVE_KEY, String(normalized.survivalBestWave));
        localStorage.setItem(campaignProgressKey, JSON.stringify(normalized.campaign));
    } catch (error) {
        console.warn('Unable to update local player progress', error);
    }
}

async function loadYandexPlayerProgress() {
    if (!yandexPlayer) return;
    try {
        const localProgress = getLocalPlayerProgress();
        const cloudData = await yandexPlayer.getData([YANDEX_PLAYER_DATA_KEY]);
        const cloudProgress = normalizePlayerProgress(cloudData?.[YANDEX_PLAYER_DATA_KEY]);
        const mergedProgress = {
            headshotModeUnlocked: localProgress.headshotModeUnlocked || cloudProgress.headshotModeUnlocked,
            survivalBestWave: Math.max(localProgress.survivalBestWave, cloudProgress.survivalBestWave),
            campaign:{current:cloudProgress.campaign.unlocked>localProgress.campaign.unlocked?cloudProgress.campaign.current:localProgress.campaign.current,
                unlocked:Math.max(localProgress.campaign.unlocked,cloudProgress.campaign.unlocked),complete:localProgress.campaign.complete || cloudProgress.campaign.complete}
        };

        setLocalPlayerProgress(mergedProgress);
        yandexPlayerProgressReady = true;
        refreshHeadshotModeLockUI();
        refreshCampaignMenu();

        if (JSON.stringify(mergedProgress) !== JSON.stringify(cloudProgress)) {
            await yandexPlayer.setData({ [YANDEX_PLAYER_DATA_KEY]: mergedProgress }, false);
        }
    } catch (error) {
        console.warn('Unable to load Yandex Player progress; local progress will be kept', error);
    }
}

function scheduleYandexPlayerProgressSave() {
    if (!yandexPlayer || !yandexPlayerProgressReady) return;
    clearTimeout(yandexPlayerSaveTimer);
    yandexPlayerSaveTimer = setTimeout(async () => {
        yandexPlayerSaveTimer = null;
        try {
            await yandexPlayer.setData({ [YANDEX_PLAYER_DATA_KEY]: getLocalPlayerProgress() }, false);
        } catch (error) {
            console.warn('Unable to save Yandex Player progress', error);
        }
    }, 500);
}

function saveSurvivalBestWave(wave) {
    try {
        if (wave > getSurvivalBestWave()) {
            localStorage.setItem(SURVIVAL_BEST_WAVE_KEY, String(wave));
            scheduleYandexPlayerProgressSave();
        }
    } catch (e) { /* localStorage недоступен (приватный режим и т.п.) — просто пропускаем */ }
}

function refreshHeadshotModeLockUI() {
    if (!headshotModeBtn) return;
    const unlocked = isHeadshotModeUnlocked();
    headshotModeBtn.disabled = !unlocked;
    headshotModeBtn.style.opacity = unlocked ? '' : '0.45';
    headshotModeBtn.style.cursor = unlocked ? 'pointer' : 'not-allowed';
    headshotModeBtn.title = unlocked ? '' : t('headshot_mode_locked_hint');
    const baseLabel = t('headshot_mode_btn');
    headshotModeBtn.textContent = unlocked ? baseLabel : ('🔒 ' + baseLabel);
    if (headshotModeHint) {
        if (!unlocked) {
            headshotModeHint.style.display = 'block';
            headshotModeHint.style.color = '#888';
            const best = getSurvivalBestWave();
            const progressNote = best > 0 ? ` (${t('headshot_mode_best_wave')}: ${best}/10)` : '';
            headshotModeHint.textContent = t('headshot_mode_locked_hint') + progressNote;
        } else if (headshotOnlyMode) {
            headshotModeHint.style.display = 'block';
            headshotModeHint.style.color = '#ffcc00';
            headshotModeHint.textContent = t('headshot_mode_hint');
        } else {
            headshotModeHint.style.display = 'none';
        }
    }
}

function unlockHeadshotMode(reasonKey, silent) {
    if (isHeadshotModeUnlocked()) return;
    try { localStorage.setItem(HEADSHOT_UNLOCK_KEY, '1'); } catch (e) { /* игнорируем, если хранилище недоступно */ }
    scheduleYandexPlayerProgressSave();
    refreshHeadshotModeLockUI();
    if (!silent && announceEl) {
        announceEl.style.display = 'block';
        announceEl.textContent = t('headshot_mode_unlocked');
        sessionTimeout(() => { if (announceEl) announceEl.style.display = 'none'; }, 3000);
    }
}

if (headshotModeBtn) {
    headshotModeBtn.addEventListener('click', () => {
        if (!isHeadshotModeUnlocked()) {
            refreshHeadshotModeLockUI();
            return; // режим ещё не открыт
        }
        headshotOnlyMode = !headshotOnlyMode;
        headshotModeBtn.classList.toggle('active', headshotOnlyMode);
        if (headshotModeHint) {
            headshotModeHint.style.color = '#ffcc00';
            headshotModeHint.textContent = t('headshot_mode_hint');
            headshotModeHint.style.display = headshotOnlyMode ? 'block' : 'none';
        }
        diffButtons.forEach(b => {
            b.disabled = headshotOnlyMode;
            b.style.opacity = headshotOnlyMode ? '0.4' : '';
            b.style.cursor = headshotOnlyMode ? 'not-allowed' : 'pointer';
        });
        if (headshotOnlyMode) {
            difficulty = 'hard';
            diffButtons.forEach(b => b.classList.remove('active'));
            if (hardDiffBtn) hardDiffBtn.classList.add('active');
        }
    });
}
refreshHeadshotModeLockUI();

// Переключатель языка интерфейса (RU / EN)
const langButtons = document.querySelectorAll('.diff-btn[data-lang]');
langButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        currentLang = btn.dataset.lang;
        langButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        applyLanguage();
    });
});
let gameState = 'menu';
function syncTouchPanel() {
    const playing = touchMode && gameState === 'playing';
    getEl('touch-controls').hidden = !playing;
    document.querySelector('.touch-guide').hidden = gameMode !== 'tutorial';
    if (!playing) document.dispatchEvent(new Event('reset-touch'));
}
function updatePanelMode() {
    const enabled = wantsTouchPanel();
    if (enabled === touchMode) return;
    touchMode = enabled;
    document.body.classList.toggle('touch-mode', enabled);
    if (enabled && document.pointerLockElement) document.exitPointerLock();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, enabled ? 1 : 2));
    syncTouchPanel();
    applyLanguage();
}
panelMode.addEventListener('change', () => {
    try { localStorage.setItem('arena.panelMode', panelMode.value); } catch {}
    updatePanelMode();
});
coarsePointer.addEventListener('change', updatePanelMode);
window.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch' && !usedTouch) {
        usedTouch = true;
        updatePanelMode();
    }
}, true);
function setGameState(nextState, syncYandexGameplay = true) {
    if(nextState!=='playing') searchHint.hidden=true;
    if (gameState === nextState) return;
    const wasPlaying = gameState === 'playing';
    if (nextState !== 'playing') {
        setSniperScope(false);
        riftBlackout.style.opacity = '0';
        player1.aimHeld = false;
        mouseHeld1 = false;
        for (const keys of [keyState1, keyState2]) for (const k of Object.keys(keys)) keys[k] = false;
        document.dispatchEvent(new Event('reset-touch'));
    }
    gameState = nextState;
    tutorialText.hidden=nextState!=='playing';
    syncTouchPanel();
    gameView.classList.toggle('split-screen', gameMode === 'pvp' && nextState === 'playing');
    const isPlaying = gameState === 'playing';
    if (syncYandexGameplay && wasPlaying !== isPlaying) setYandexGameplayActive(isPlaying);
}
let isPointerLocked = false;
const RELOAD_DURATION = 1.8;
let campaignMission = 0;
let tutorialHealth = null;
// name/description выводятся из I18N.missions[currentLang][index] через getMissionName()/getMissionDescription(),
// поэтому здесь эти поля не хранятся отдельно на каждом языке.
const campaignMissions = [
    { target: 'kill', count: 10, map: 'city' },
    { target: 'survive', time: 45, map: 'forest' },
    { target: 'kill_sniper', count: 3, map: 'ruins' },
    { target: 'kill', count: 15, map: 'castle' },
    { target: 'survive', time: 60, map: 'powerplant' },
    { target: 'kill_sniper', count: 5, map: 'factory' },
    { target: 'kill', count: 20, map: 'canyon' },
    { target: 'boss', map: 'roofs' },
    { target: 'survive', time: 75, map: 'arctic' },
    { target: 'boss', map: 'harbor' },
    { target: 'boss', map: 'relay' }
];
function getMissionName(index) {
    const chapter=CAMPAIGN_STORY.chapters[index];
    return chapter?t('campaign_mission_line',index+1,chapter.title[currentLang] || chapter.title.en):(t('missions')[index] || {}).name || '';
}
function getMissionDescription(index) { return (t('missions')[index] || {}).description || ''; }

const keyState1 = {}, keyState2 = {};

window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
        if (creditsDialog.open) return;
        if (settingsScreen && !settingsScreen.classList.contains('menu-hidden')) closeSettings();
        else togglePause();
        return;
    }
    if (gameState !== 'playing') return;
    if (gameMode === 'tutorial' && e.code === 'KeyH' && !e.repeat) {
        trainingPage++;
        if (trainingPage >= trainingGuide.ru.length) trainingPage = -1;
        return;
    }
    if (['KeyW','KeyA','KeyS','KeyD','KeyR','KeyF','KeyE','KeyG','KeyX','Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Space','ShiftLeft'].includes(e.code)) {
        keyState1[e.code] = true;
        if (e.code === 'KeyR') player1.reload();
        if (e.code === 'KeyE' && !e.repeat && !useMissionDevice() && !activateInvasionNode() && !activateCastleDevice() && !startTransit(player1) &&
            !grabForestRope(player1) && !startMapClimb(player1)) pickupItems(player1);
        if (e.code === 'KeyG') throwGrenade(player1);
        if (e.code === 'KeyX') useDesignator(player1);
        if (e.code.startsWith('Digit')) { const idx = parseInt(e.code.charAt(5))-1; player1.switchWeapon(idx); }
        e.preventDefault();
    }
    if (gameMode === 'pvp' && ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Numpad0','Numpad1','Numpad2','Numpad3','Numpad4','Numpad5','Numpad6','Numpad7','Numpad8','NumpadDecimal','NumpadEnter','NumpadAdd','NumpadSubtract','NumpadMultiply','NumpadDivide'].includes(e.code)) {
        keyState2[e.code] = true;
        if (e.code === 'NumpadEnter') player2.reload();
        if (e.code === 'NumpadSubtract' && !e.repeat && !startTransit(player2) &&
            !grabForestRope(player2) && !startMapClimb(player2)) pickupItems(player2);
        if (e.code === 'NumpadAdd') throwGrenade(player2);
        if (e.code === 'NumpadDivide') useDesignator(player2);
        if (e.code >= 'Numpad1' && e.code <= 'Numpad7') { const idx = parseInt(e.code.charAt(6))-1; player2.switchWeapon(idx); }
        e.preventDefault();
    }
});
window.addEventListener('keyup', (e) => { keyState1[e.code] = false; keyState2[e.code] = false; });

document.addEventListener('mousemove', (e) => {
    if (!isPointerLocked || gameState !== 'playing' || !player1.alive) return;
    const sensitivity = scopeActive ? .002 / scopeZoom : .002;
    player1.yaw -= e.movementX * sensitivity;
    player1.pitch -= e.movementY * sensitivity;
    player1.pitch = Math.max(-Math.PI/2.2, Math.min(Math.PI/2.2, player1.pitch));
});
let mouseHeld1 = false;
document.addEventListener('mousedown', (e) => {
    if (e.button === 2) {
        player1.aimHeld = gameState === 'playing' && isPointerLocked;
        setSniperScope(true);
    }
    if (e.button === 0 && isPointerLocked && gameState === 'playing' && player1.alive) {
        mouseHeld1 = true;
        shoot(player1);
    }
});
document.addEventListener('mouseup', (e) => {
    if (e.button === 2) { player1.aimHeld = false; setSniperScope(false); }
    if (e.button === 0) mouseHeld1 = false;
});
window.addEventListener('blur', () => {
    player1.aimHeld = false;
    mouseHeld1 = false;
    if (gameState === 'playing') togglePause();
    else pauseAllMusic();
});
document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement) { mouseHeld1 = false; setSniperScope(false); }
});
renderer.domElement.addEventListener('click', () => {
    if (gameState === 'playing' && !isPointerLocked) captureGamePointer();
});
document.addEventListener('pointerlockchange', () => {
    const wasLocked = isPointerLocked;
    isPointerLocked = document.pointerLockElement === renderer.domElement;
    if(wasLocked && !isPointerLocked && !touchMode && (gameState === 'playing')) togglePause();
});

// Уход с вкладки (переключение окна/вкладки, сворачивание браузера) во время игры
// автоматически ставит игру на паузу тем же способом, что и Esc — открывается
// меню паузы, отменяется pointer lock, музыка приостанавливается. Возврат на
// вкладку НЕ снимает паузу автоматически — игрок сам жмёт "Продолжить".
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    if (gameState === 'playing') togglePause();
    else pauseAllMusic();
});

function updatePlayer2Rotation(delta) {
    const rotSpeed = 2.5;
    if (keyState2['Numpad4']) player2.yaw += rotSpeed * delta;
    if (keyState2['Numpad6']) player2.yaw -= rotSpeed * delta;
    if (keyState2['Numpad8']) player2.pitch += rotSpeed * delta;
    if (keyState2['Numpad5']) player2.pitch -= rotSpeed * delta;
    player2.pitch = Math.max(-Math.PI/2.2, Math.min(Math.PI/2.2, player2.pitch));
    if (keyState2['Numpad0'] && player2.alive) shoot(player2);
}

function shoot(player) {
    player = player || this;
    if (!player) return;
    if (['ladder','rope'].includes(player.traversalKind) || !player.alive || player.reloading || (gameMode === 'netplay' && netMatch?.phase !== 'active')) return;

    const now = performance.now() / 1000;
    const wp = weapons[player.weaponIndex];

    if (!wp) return;

    const lastShot = player.lastShot || 0;
    if (now - lastShot < wp.fireRate) return;

    if (wp.isDesignator) {
        useDesignator(player);
        player.lastShot = now;
        return;
    }

    if (player.mag <= 0) {
        player.reload();
        return;
    }

    player.lastShot = now;
    if (player === player1) {
        awards.attack();
        if (typeof EnemyAI !== 'undefined') EnemyAI.notifySound(player.camera.position, 36, 'gunshot');
    }
    player.mag--;
    if (operation && player === player1) operation.shots++;
    weaponSound(wp.key);

    if (typeof FirstPersonAnim !== 'undefined') FirstPersonAnim.triggerEvent(player, 'shot', 1);
    else player.recoil = 0.09;
    const flash = player.gunGroup.getObjectByName('muzzleFlash');
    if (flash) flash.material.opacity = 1;
    const plane = player.gunGroup.getObjectByName('muzzlePlane');
    if (plane) plane.material.opacity = 1;
    setTimeout(() => { if (flash) flash.material.opacity = 0; if (plane) plane.material.opacity = 0; }, 50);

    // Мировая позиция дула оружия — трассеры летят отсюда, а не из глаз игрока
    syncScoutWeapon(player);
    const worldGun = player.model?.userData.worldWeapon;
    if (worldGun) player.model.updateWorldMatrix(true, true);
    const muzzleWorld = thirdPersonEnabled && !(player === player1 && scopeActive) && worldGun
        ? worldGun.localToWorld(player.model.userData.worldMuzzle.clone())
        : (typeof FirstPersonAnim !== 'undefined'
            ? FirstPersonAnim.getMuzzleWorld(player, new THREE.Vector3())
            : player.gunGroup.localToWorld(player.muzzleOffset.clone()));
    const tracerColor = wp.tracerColor !== undefined ? wp.tracerColor : 0xffffaa;
    const tracerThickness = wp.tracerThickness || 0.02;
    const tracerSpeed = wp.bulletSpeed || 120;
    const shotEnds = [];
    const drawShot = (end, explosive = false) => {
        spawnTracer(muzzleWorld, end, tracerColor, tracerThickness, tracerSpeed, explosive);
        shotEnds.push(netVector(end));
    };

    const raycaster = new THREE.Raycaster();
    raycaster.far = wp.range;
    raycaster.setFromCamera(new THREE.Vector2(0,0), player.camera);
    if (wp.pellets) {
        for (let i=0;i<wp.pellets;i++) {
            raycaster.setFromCamera(new THREE.Vector2((Math.random()-0.5)*0.05, (Math.random()-0.5)*0.05), player.camera);
            const end = computeTracerEnd(player, raycaster);
            processShot(player, raycaster, wp.damage);
            drawShot(end);
        }
    } else if (wp.explosive) {
        if(operation && player === player1) operation.accuracyAvailable=false;
        awards.shot();
        awards.miss();
        const aimHit = raycaster.intersectObjects(rocketTargets(), true)[0];
        const aim = aimHit ? aimHit.point : raycaster.ray.at(wp.range, new THREE.Vector3());
        const direction = aim.clone().sub(muzzleWorld).normalize();
        const end = muzzleWorld.clone().addScaledVector(direction, wp.range);
        drawShot(end, true);
    } else {
        const portalHits = skyLayouts[currentMapId] ? [] : raycaster.intersectObjects(portals, true);
        if (portalHits.length && portalHits[0].distance < (raycaster.intersectObjects(getShotObstacles(), false)[0]?.distance ?? Infinity)) {
            const portalObj = portalHits[0].object;
            const portal = portals.find(p => p === portalObj || p.children.includes(portalObj));
            if (portal) {
                activatePortal(portal, player);
                return;
            }
        }
        const end = computeTracerEnd(player, raycaster);
        processShot(player, raycaster, wp.damage);
        drawShot(end);
    }
    if (gameMode === 'netplay') netSend({ type: 'shot', weapon: wp.key, start: netVector(muzzleWorld), ends: shotEnds });
}

function processShot(shooter, raycaster, damage) {
    if (isNetCoop()) {
        const hit = raycaster.intersectObjects([...getShotObstacles(), ...enemies], true)[0];
        const enemy = hit && findEnemy(hit.object);
        if (enemy) {
            const headshot = isHeadshotHit(enemy, hit.point);
            if (headshot) headshotSound();
            spawnParticles(hit.point, headshot ? 0xffee00 : 0xff4444, 6);
            const dealt = headshot ? 100 : headshotOnlyMode ? 0 : damage;
            damageNetEnemy(enemy, dealt);
            if (netIsHost && dealt > 0) showHitMarker(shooter, headshot);
        }
        return;
    }
    if (gameMode === 'solo' || gameMode === 'campaign' || gameMode === 'tutorial' || gameMode === 'basedefense' || gameMode === 'invasion') {
        awards.shot();
        const trapTargets = typeof EnemyAI !== 'undefined' ? EnemyAI.getTrapTargets() : [];
        const intersects = raycaster.intersectObjects([...getShotObstacles(), ...enemies, ...trapTargets], true);
        const first = intersects[0]?.object;
        const firstEnemy = first && findEnemy(first);
        if (!first?.userData?.enemyTrap && (!firstEnemy || first.userData.isShield || firstEnemy.userData.warded || firstEnemy.userData.orbit?.children.length)) awards.miss();
        if (intersects.length) {
            const hit = intersects[0];
            let obj = hit.object;
            if (obj.userData?.enemyTrap && typeof EnemyAI !== 'undefined') {
                EnemyAI.hitTrapObject(obj);
                return;
            }
            if (obj.userData && obj.userData.isShield) {
                // Неразрушимый щит спереди — урон не проходит, только искры и звук удара
                spawnParticles(hit.point, 0x88ccff, 6);
                shieldClangSound();
                return;
            }
            const enemy = findEnemy(obj);
            if (enemy?.userData.warded) {
                spawnParticles(hit.point, 0x47bbbd, 6);
                return;
            }
            if (enemy?.userData.orbit?.children.length) {
                if (obj.userData.shieldCore) {
                    const mount = obj.parent;
                    enemy.userData.orbit.remove(mount);
                    spawnParticles(hit.point, 0x63fff5, 16);
                } else {
                    spawnParticles(hit.point, 0xffbf42, 5);
                    shieldClangSound();
                }
                return;
            }
            if (enemy) {
                // Хедшот: попадание в верхнюю часть модели убивает врага сразу,
                // независимо от урона оружия. Босса исключаем — иначе бой с
                // ним превращается в убийство одним выстрелом любого оружия.
                const headshot = !enemy.userData.isBoss && isHeadshotHit(enemy, hit.point);
                awards.hit(headshot);
                if (operation && shooter === player1 && operation.lastHitShot !== operation.shots) {
                    operation.hits++; operation.lastHitShot = operation.shots;
                }
                if (trainingRoute && enemy === trainingRoute.target && enemy.worldToLocal(shooter.camera.position.clone()).z <= .1) trainingRoute.flanked = true;
                if (headshot && enemy.userData.isShielded && enemy.worldToLocal(shooter.camera.position.clone()).z <= .1) awards.unlock('flank');
                if (headshot) {
                    if (enemy.userData.backstageForm && !headshotOnlyMode) enemy.userData.health -= damage * 3;
                    else enemy.userData.health = 0;
                    spawnParticles(hit.point, 0xffee00, 12);
                    headshotSound();
                } else if (headshotOnlyMode && gameMode !== 'tutorial' && !(enemy.userData.isBoss && enemy.userData.backstageForm)) {
                    // В остальных боях модификатор блокирует попадания в корпус.
                    spawnParticles(hit.point, 0x888888, 3);
                } else {
                    enemy.userData.health -= damage;
                    spawnParticles(hit.point, 0xff0000, 5);
                    const soundTime = performance.now();
                    if (enemy.userData.health > 0 && soundTime >= (enemy.userData.nextHurtSound || 0)) {
                        playEffect('enemy-hurt', .23, enemy.position);
                        enemy.userData.nextHurtSound = soundTime + 450;
                    }
                }
                applyEnemyDamageColor(enemy);
                revealInvisible(enemy);
                if (typeof EnemyAI !== 'undefined' && shooter === player1) EnemyAI.onPlayerDamagedEnemy(enemy);
                if (enemy.userData.isMimic && !enemy.userData.revealed) {
                    playEffect('mimic', .4, enemy.position);
                    enemy.userData.revealed = true;
                    enemy.material.color.set(0xcc3333);
                }
                if (enemy.userData.health <= 0) {
                    if (weapons[shooter.weaponIndex].key === 'sniper' && hit.distance >= raycaster.far * .9) awards.unlock('sniper');
                    killEnemy(enemy);
                }
            } else if (walls.includes(obj)) {
                // Стены неразрушимы — только визуальный эффект попадания
                spawnParticles(hit.point, 0xff6600, 5);
            }
        }
    } else if (gameMode === 'pvp') {
        const targets = getShotObstacles();
        if (shooter === player1 && player2.alive && player2.model) targets.push(player2.model);
        if (shooter === player2 && player1.alive && player1.model) targets.push(player1.model);
        const intersects = raycaster.intersectObjects(targets, true);
        if (intersects.length) {
            const hit = intersects[0]; const obj = hit.object;
            if (belongsToPlayerModel(obj, player2.model)) {
                const headshot = isHeadshotHit(player2.model, hit.point);
                if (headshot) { spawnParticles(hit.point, 0xffee00, 12); headshotSound(); player2.damage(player2.health); }
                else if (!headshotOnlyMode) player2.damage(damage);
                if (!player2.alive) handleKill(player1, player2);
            }
            else if (belongsToPlayerModel(obj, player1.model)) {
                const headshot = isHeadshotHit(player1.model, hit.point);
                if (headshot) { spawnParticles(hit.point, 0xffee00, 12); headshotSound(); player1.damage(player1.health); }
                else if (!headshotOnlyMode) player1.damage(damage);
                if (!player1.alive) handleKill(player2, player1);
            }
            else if (walls.includes(obj)) {
                // Стены неразрушимы
                spawnParticles(hit.point, 0xff6600, 5);
            }
        }
    } else if (gameMode === 'netplay') {
        const targets = getShotObstacles();
        if (player2.alive && player2.model) targets.push(player2.model);
        const intersects = raycaster.intersectObjects(targets, true);
        if (intersects.length) {
            const hit = intersects[0]; const obj = hit.object;
            if (belongsToPlayerModel(obj, player2.model)) {
                const headshot = isHeadshotHit(player2.model, hit.point);
                if (headshot) { spawnParticles(hit.point, 0xffee00, 12); headshotSound(); }
                else spawnParticles(hit.point, 0xff0000, 5);
                netSend({ type: 'hit', damage: headshot ? 9999 : (headshotOnlyMode ? 0 : damage), headshot });
            } else if (walls.includes(obj)) {
                obj.userData.health -= damage;
                if (obj.userData.health <= 0) destroyWall(obj);
                spawnParticles(hit.point, 0xff6600, 5);
            }
        }
    }
}

function handleKill(killer, victim) {
    killer.kills++; killer.updateHUD();
    if (announceEl) { announceEl.style.display='block'; announceEl.textContent = t('player_killed', killer===player1?'1':'2', victim===player1?'1':'2'); }
    sessionTimeout(()=> { if (announceEl) announceEl.style.display='none'; }, 2000);
    if (killer.kills >= 10) {
        setGameState('menu'); if (announceEl) { announceEl.style.display='block'; announceEl.textContent = t('player_won', killer===player1?'1':'2'); }
        stopAllMusic();
        sessionTimeout(()=> { if (announceEl) announceEl.style.display='none'; showMenu(); }, 3000);
        document.exitPointerLock?.();
    }
    scheduleGameTask(() => victim.respawn(), 1.5);
}

function onPlayerDeath() {
    if (gameMode === 'invasion' && invasion) {
        invasion.respawnIn = 5;
        if (invasion.phase === 'capture') for (const f of invasion.floors) if (!f.liberated)
            f.capture = Math.min(100, f.capture + 35);
        updateInvasionHUD();
        return;
    }
    if (gameMode === 'invasion') clearInvasion();
    ghostRunner.stop();
    setGameState('menu');
    document.exitPointerLock?.();
    stopAllMusic();
    if (waveSpawnInterval) { clearInterval(waveSpawnInterval); waveSpawnInterval = null; }
    waveActive = false;
    if (deathScreen) {
        deathScreen.style.display = 'flex';
        if (deathTitleEl) deathTitleEl.textContent = lastDeathWasFall ? t('fall_death_title') : t('death_title_player');
        if (deathKills) deathKills.textContent = t('death_kills', operation?.kills ?? player1.kills);
        getEl('death-advice').textContent = lastDeathWasFall ? opText('fallTip') : opText('combatTip');
    }
    setBackstageStatus();
    lastDeathWasFall = false;
}

function useDesignator(player) {
    if (gameMode === 'netplay' && netMatch?.phase !== 'active') return;
    if (headshotOnlyMode && gameMode !== 'tutorial' && player === player1) return; // в этом режиме доступен только пистолет — авиаудары отключены
    if (!player.alive || player.designatorCharges <= 0) return;
    if (player === player1) awards.attack();
    player.designatorCharges--; player.updateHUD();
    if (typeof FirstPersonAnim !== 'undefined') FirstPersonAnim.triggerEvent(player, 'designator');
    weaponSound('designator');
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(0,0), player.camera);
    const hits = raycaster.intersectObjects([floor], false);
    if (hits.length) {
        const point = hits[0].point;
        const marker = new THREE.Mesh(new THREE.RingGeometry(0.5,0.7,32), new THREE.MeshBasicMaterial({ color:0xff0000, side:THREE.DoubleSide, transparent:true, opacity:0.8 }));
        marker.rotation.x = -Math.PI/2; marker.position.set(point.x,0.1,point.z); scene.add(marker);
        airstrikeMarkers.add(marker);
        marker.userData.strikeLeft = 3;
        marker.userData.strikePoint = point.clone();
        spawnParticles(point, 0xff0000, 10);
    }
}

function throwGrenade(player) {
    if (gameMode === 'netplay' && netMatch?.phase !== 'active') return;
    if (headshotOnlyMode && gameMode !== 'tutorial' && player === player1) return; // в этом режиме доступен только пистолет — гранаты отключены
    if (!player.alive || player.grenades <= 0) return;
    if (player === player1) awards.attack();
    player.grenades--;
    player.lastThrow = performance.now() / 1000; player.updateHUD();
    if (typeof FirstPersonAnim !== 'undefined') FirstPersonAnim.triggerEvent(player, 'throw');
    playEffect('grenade-throw', .24);
    const nade = createGrenadeModel(.16);
    nade.position.copy(player.camera.position.clone().add(new THREE.Vector3(0,0.5,0)));
    const dir = new THREE.Vector3(-Math.sin(player.yaw), 0.25, -Math.cos(player.yaw)).normalize();
    nade.userData = { velocity: dir.clone().multiplyScalar(14), life:3, age:0, exploded:false };
    scene.add(nade);
    thrownGrenades.push(nade);
}

function pickupItems(player) {
    if (!player.alive) return;
    const pos = player.camera.position;
    const trap = enemies.find(enemy => {
        const data = enemy.userData;
        if (data.bossType === 'impostor') return !data.revealed && pos.distanceTo(enemy.position) < 1.8;
        return data.isMimic && !data.revealed && Math.hypot(pos.x - enemy.position.x, pos.z - enemy.position.z) < 1.8;
    });
    if (trap) {
        playEffect('mimic', .4, trap.position);
        trap.userData.revealed = true;
        trap.material.color.set(0xcc3333);
        spawnParticles(trap.position, 0xff0000, 10);
        player.damage(trap.userData.bossType === 'impostor' ? player.health : 10);
        return;
    }
    let picked = false;
    for (let i=supplyCrates.length-1;i>=0;i--) {
        const crate = supplyCrates[i];
        if (pos.distanceTo(crate.position) < 1.8) {
            const mimic = enemies.find(e => e.userData.isMimic && e.userData.bossType !== 'impostor' && e.userData.fakeType === 'crate' && e.position.distanceTo(crate.position) < 0.5);
            if (mimic && !mimic.userData.revealed) {
                playEffect('mimic', .4, mimic.position);
                player.damage(10);
                mimic.userData.revealed = true;
                mimic.material.color.set(0xcc3333);
                spawnParticles(mimic.position, 0xff0000, 10);
            } else if (headshotOnlyMode && gameMode !== 'tutorial' && player === player1) {
                // В режиме "Только хэдшоты" ящики с супер-оружием просто убираются с карты без выдачи оружия
                crateAlarm(); scene.remove(crate); supplyCrates.splice(i,1);
            } else {
                crateAlarm(); scene.remove(crate); supplyCrates.splice(i,1);
                const pwp = powerWeapons[Math.floor(Math.random()*powerWeapons.length)];
                if (player.powerWeaponIndex < 0) {
                    player.prevWeaponIndex = player.weaponIndex;
                    player.prevMag = player.mag;
                    player.prevReserve = player.reserve;
                }
                player.powerWeaponIndex = pwp.duration; player.powerWeaponTimer = pwp.duration;
                const tempWeapon = { ...pwp, magSize:999, color:pwp.color, model:pwp.model };
                weapons.push(tempWeapon); player.weaponIndex = weapons.length-1; player.mag = 999;
                player.buildGunModel(tempWeapon); player.updateHUD();
            }
            picked = true; break;
        }
    }
    for (let i=droppedItems.length-1; i>=0; i--) {
        const item = droppedItems[i];
    const dx = pos.x - item.position.x;
    const dz = pos.z - item.position.z;
    const distance = Math.hypot(dx, dz);

        if (distance <= 4) {
            if (item.userData.type === 'ammo') {
            player.reserve += 15;
            }
            else if (item.userData.type === 'grenade') { player.grenades++; }
            else if (item.userData.type === 'health') {
                const mimic = enemies.find(e => e.userData.isMimic && e.userData.fakeType === 'health' && e.position.distanceTo(item.position) < 0.5);
                if (mimic && !mimic.userData.revealed) {
                    playEffect('mimic', .4, mimic.position);
                    player.damage(10);
                    mimic.userData.revealed = true;
                    mimic.material.color.set(0xcc3333);
                    spawnParticles(mimic.position, 0xff0000, 10);
                } else if (isNetCoop() && isBaseDefense()) {
                    if (netIsHost) healBase(25);
                    else netSend({ type: 'baseRepair' });
                } else if (gameMode === 'basedefense') {
                    // В "Защите базы" аптечки лечат саму базу, а не игрока —
                    // именно её здоровье является условием поражения в этом режиме.
                    healBase(25);
                    if (baseObject) spawnParticles(baseObject.position.clone().add(new THREE.Vector3(0, 1, 0)), 0x00ff88, 10);
                } else {
                    player.heal(25);
                    if (gameMode === 'tutorial' && item === tutorialHealth) {
                        player.tutorialStep = 8;
                        tutorialHealth = null;
                    }
                }
            }
            else if (item.userData.type === 'detector') { activateDetector(player); }
            spawnParticles(item.position, 0x00ff00, 8);
            scene.remove(item); item.geometry.dispose(); item.material.dispose();
            droppedItems.splice(i,1); picked = true;
        }
    }
    if (picked) { heroEvent(player,'pickup'); playEffect('pickup', .22); player.updateHUD(); if (player.hud.pickupHint) player.hud.pickupHint.style.display='none'; }
    else { if (player.hud.pickupHint) { player.hud.pickupHint.style.display='block'; sessionTimeout(()=>{ if (player.hud.pickupHint) player.hud.pickupHint.style.display='none'; }, 1500); } }
}

// ==================== Игровой цикл ====================
let lastTime = performance.now()/1000;
let lastWallSpawn = 0, lastHealthSpawn = 0, lastCrateSpawn = 0, lastNetSend = 0;
const NET_SEND_INTERVAL = 1 / 20; // 20 обновлений в секунду

// ==================== Enemy combat AI ====================
function initializeEnemyAI(enemy) {
    if (typeof EnemyAI !== 'undefined') return EnemyAI.initialize(enemy);
    return enemy.userData;
}

const sightRay = new THREE.Raycaster();
const sightHit = new THREE.Vector3();
const sightBounds = new THREE.Box3();
function enemyHasLineOfSight(enemy, target, distance, wallBoxes) {
    const origin = enemy.position.clone().add(new THREE.Vector3(0, 0.9, 0));
    const direction = target.clone().sub(origin).normalize();
    distance = origin.distanceTo(target);
    sightRay.set(origin, direction);
    sightRay.far = distance;
    if (hillMeshes.length && sightRay.intersectObjects(hillMeshes, false).length) return false;
    sightBounds.makeEmpty().expandByPoint(origin).expandByPoint(target);
    const ray = sightRay.ray;
    for (const box of wallBoxes) {
        if (!sightBounds.intersectsBox(box)) continue;
        const hit = ray.intersectBox(box, sightHit);
        if (hit && hit.distanceTo(origin) < distance) return false;
    }
    return true;
}

function movementIsBlocked(enemy, direction, distance, wallBoxes) {
    if (direction.lengthSq() < 0.0001) return false;
    const move = direction.clone().multiplyScalar(distance);
    const nextX = enemy.position.x + move.x;
    const nextZ = enemy.position.z + move.z;
    if (climbMaps[currentMapId]) {
        const feet = enemy.position.y-enemy.userData.standingHeight;
        if (Math.abs(terrainHeight(nextX,nextZ,feet)-feet)>1.3) return true;
    }
    if (Math.max(Math.abs(nextX), Math.abs(nextZ)) > arenaLimit(52)) return true;
    if(terrainSites[currentMapId] && Math.abs(siteHeight(nextX,nextZ,enemy.position.y-enemy.userData.standingHeight)-siteHeight(enemy.position.x,enemy.position.z,enemy.position.y-enemy.userData.standingHeight))>1.3) return true;
    if(currentMapId==='roofs' && Math.abs(roofHeight(nextX,nextZ,enemy.position.y-enemy.userData.standingHeight)-roofHeight(enemy.position.x,enemy.position.z,enemy.position.y-enemy.userData.standingHeight))>1.3) return true;
    if(currentMapId==='factory' && Math.abs(factoryHeight(nextX,nextZ,enemy.position.y-enemy.userData.standingHeight)-factoryHeight(enemy.position.x,enemy.position.z,enemy.position.y-enemy.userData.standingHeight))>1.3) return true;
    if(currentMapId==='powerplant' && Math.abs(plantHeight(nextX,nextZ,enemy.position.y-enemy.userData.standingHeight)-plantHeight(enemy.position.x,enemy.position.z,enemy.position.y-enemy.userData.standingHeight))>1.3) return true;
    if(currentMapId==='city' && Math.abs(cityHeight(nextX,nextZ,enemy.position.y-enemy.userData.standingHeight)-cityHeight(enemy.position.x,enemy.position.z,enemy.position.y-enemy.userData.standingHeight))>1.3) return true;
    if(currentMapId==='castle' && Math.abs(castleHeight(nextX,nextZ,enemy.position.y-enemy.userData.standingHeight)-
        castleHeight(enemy.position.x,enemy.position.z,enemy.position.y-enemy.userData.standingHeight))>1.3) return true;
    if(currentMapId==='ruins' && Math.abs(ruinsHeight(nextX,nextZ)-ruinsHeight(enemy.position.x,enemy.position.z))>1) return true;
    if(currentMapId==='forest' && forestSupport(enemy.position.x,enemy.position.z,enemy.position.y-enemy.userData.standingHeight)>3 &&
        !forestDeckAt(nextX,nextZ)) return true;
    const radius = enemy.userData.isBoss ? 1.05 : (enemy.userData.isShielded ? 0.75 : 0.6);
    const bodyHeight = enemy.userData.isBoss ? 3.6 : 2.4;
    const centerY = currentMapId==='shifting_maze' || climbMaps[currentMapId] || terrainSites[currentMapId] || currentMapId==='roofs' || currentMapId==='factory' || currentMapId==='powerplant' || currentMapId==='city' || currentMapId==='castle' || currentMapId==='ruins' || currentMapId === 'skyscraper' || currentMapId==='forest' ?
        terrainHeight(nextX,nextZ,enemy.position.y-enemy.userData.standingHeight)+.03+bodyHeight/2 : enemy.position.y;
    const box = new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(nextX, centerY, nextZ),
        new THREE.Vector3(radius * 2, bodyHeight, radius * 2)
    );
    return wallBoxes.some(wallBox => box.intersectsBox(wallBox));
}

function rotateFlatDirection(direction, angle) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return new THREE.Vector3(
        direction.x * cos - direction.z * sin,
        0,
        direction.x * sin + direction.z * cos
    ).normalize();
}

function chooseEnemyMovement(enemy, target, distance, currentTime, delta, wallBoxes, decision = null) {
    if (typeof EnemyAI !== 'undefined') {
        const activeDecision = decision || { aiState: 'engage', moveGoal: target, target, canSee: true, dist: distance };
        return EnemyAI.chooseMovement(enemy, activeDecision, currentTime, delta, wallBoxes);
    }
    return new THREE.Vector3();
}

function fireEnemyBullet(enemy, target, distance, isSniper, targetEnemy = null) {
    const data = enemy.userData;
    const weapon = data.weapon;
    const speed = weapon.bulletSpeed * (DIFFICULTY_SETTINGS[difficulty]?.speedMult || 1);
    const origin = (data.gun || enemy).localToWorld(data.muzzle.clone());
    const predictedTarget = target.clone();
    if (!targetEnemy && target === player1.camera.position && player1.velocity) {
        const leadTime = Math.min(0.65, distance / speed);
        predictedTarget.x += player1.velocity.x * leadTime;
        predictedTarget.z += player1.velocity.z * leadTime;
    }

    const direction = predictedTarget.sub(origin).normalize();
    const spread = weapon.pellets ? .16 : isSniper ? .012 : .035;
    const count = Math.min(weapon.pellets || 1, MAX_ENEMY_BULLETS - enemyBullets.length);
    if (count > 0) weaponSound(weapon.key, origin);
    for (let i = 0; i < count; i++) {
        const aimedDirection = direction.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (Math.random() - 0.5) * spread * 2);
        aimedDirection.y += (Math.random() - .5) * spread;
        aimedDirection.normalize();
        const bullet = weapon.explosive ? createGrenadeModel(.17, true) : new THREE.Mesh(
            new THREE.SphereGeometry(isSniper ? 0.1 : 0.08, 4, 4),
            new THREE.MeshBasicMaterial({ color: weapon.tracerColor })
        );
        if (!weapon.explosive) bullet.scale.set(1.4, 1.4, weapon.key === 'railgun' ? 12 : 6);
        bullet.quaternion.setFromUnitVectors(weapon.explosive ? _tracerUp : new THREE.Vector3(0, 0, 1), aimedDirection);
        bullet.position.copy(origin);
        bullet.userData = {
            explosive: !!weapon.explosive,
            sniperHit: isSniper && !weapon.explosive,
            targetsPlayer: !targetEnemy && (target === player1.camera.position || (isNetCoop() && target === player2.camera.position)),
            attacker: enemy,
            attackerFaction: data.faction,
            targetEnemy,
            velocity: aimedDirection.multiplyScalar(speed),
            life: weapon.range / speed,
            damage: weapon.explosive ? GRENADE_DAMAGE : weapon.key === 'railgun' ? 15 : weapon.pellets ? 3 : weapon.automatic ? 5 : 10,
            age: 0
        };
        scene.add(bullet);
        enemyBullets.push(bullet);
    }
}

function animate(timestamp) {
    requestAnimationFrame(animate);
    campaignStory.update(timestamp);
    updateCombatFeedback(timestamp);
    updateMinimap();
    updateMissionHUD();
    if (gameState !== 'playing' && gameState !== 'paused') {
        renderPlayerView(player1);
        return;
    }
    const currentTime = timestamp/1000;
    const delta = Math.min(currentTime - lastTime, 0.15);
    lastTime = currentTime;

    if (gameState === 'paused') { renderPlayerView(player1); return; }
    if (gameMode === 'invasion') tickInvasion(delta);

    if (gameMode === 'netplay') {
        if (netMatch?.phase !== 'active') { renderNetView(); return; }
        if (netIsHost && isNetCoop()) tickNetCoop(currentTime);
        if (gameState !== 'playing' || netMatch?.phase !== 'active') return;
    }

    if (tickBackstage(delta)) {
        renderPlayerView(player1);
        return;
    }
    if(currentMapId==='shifting_maze') tickMaze(delta);
    if(currentMapId==='castle' && gameMode==='basedefense') tickCastleRecharge(delta);
    updateSearchHint(delta);
    awards.tick(delta);
    ghostRunner.tick(delta);
    if (currentMapId === 'reactor_core' && indoorPulse) indoorPulse.material.emissiveIntensity = .85 + .35*Math.sin(timestamp*.003);
    if (currentMapId === 'relay' && relayDish) relayDish.rotation.y += delta * .42;
    if (player1.detectorActive) {
        player1.detectorTimer -= delta;
        if (player1.detectorTimer <= 0) {
            player1.detectorActive = false;
            player1.detectorTimer = 0;
            player1.updateHUD();
        }
    }

    [player1, player2].forEach(p => {
        if (p.powerWeaponIndex >= 0) {
            p.powerWeaponTimer -= delta;
            if (p.powerWeaponTimer <= 0) {
                weapons.pop(); p.weaponIndex = p.prevWeaponIndex; p.mag = p.prevMag; p.reserve = p.prevReserve;
                p.buildGunModel(weapons[p.weaponIndex]); p.updateHUD(); p.powerWeaponIndex = -1;
            }
        }
    });

    tickSession(delta);
    if (gameState !== 'playing') { renderPlayerView(player1); return; }
    if (gameMode === 'campaign' && !operation) {
        const mission = campaignMissions[campaignMission];
        tickMissionSpawns(delta);
        if (mission.target === 'kill' && player1.kills >= mission.count && !mission.pendingSpawns?.length) {
            advanceCampaignMission();
        } else if (mission.target === 'survive') {
            if (mission.timeLeft === undefined) mission.timeLeft = mission.time;
            mission.timeLeft -= delta;

            // Подкрепление: если враги закончились раньше времени - присылаем новую волну,
            // чтобы игрок не стоял без дела в ожидании таймера.
            if (mission.spawnTimer === undefined) mission.spawnTimer = mission.reinforceInterval || 6;
            if (enemies.length === 0) {
                mission.spawnTimer -= delta;
                if (mission.spawnTimer <= 0) {
                    reinforceSurvivalWave();
                    mission.spawnTimer = mission.reinforceInterval || 6;
                }
            } else {
                // пока есть живые враги, не копим обратный отсчёт впустую
                mission.spawnTimer = mission.reinforceInterval || 6;
            }

            if (mission.timeLeft <= 0) {
                advanceCampaignMission(t('campaign_survive_done'));
            }
        } else if (mission.target === 'kill_sniper') {
            if (player1.kills >= mission.count && !mission.pendingSpawns?.length) {
                advanceCampaignMission();
            }
        } else if (mission.target === 'boss') {
            if (enemies.length === 0 && !mission.pendingSpawns?.length) {
                advanceCampaignMission();
            }
        }
    }

    if (gameMode === 'tutorial') {
        tickTrainingRoute(delta);
    }

    if ((gameMode === 'solo' && !backstageRun?.phase) || gameMode === 'basedefense') {
        if (waveActive && enemiesToSpawn <= 0 && enemies.length === 0) {
            waveActive = false; waveTimer = WAVE_DELAY;
            if (announceEl) { announceEl.style.display='block'; announceEl.textContent = t('wave_cleared', player1.wave); }
            sessionTimeout(()=> { if (announceEl) announceEl.style.display='none'; }, 2000);
            awards.win();
            heroEvent(player1,'victory');
            awards.reset();
            if (gameMode === 'solo') {
                ghostRunner.checkpoint(player1.wave);
                saveSurvivalBestWave(player1.wave);
                if (player1.wave >= 10) unlockHeadshotMode('survival');
            }
        }
        if (!waveActive && enemies.length === 0 && waveTimer > 0) {
            waveTimer -= delta;
            if (waveTimer <= 0) startWave();
            else { if (announceEl) { announceEl.style.display='block'; announceEl.textContent = t('next_wave_in', Math.ceil(waveTimer)); } }
        } else if (waveActive) { if (announceEl) announceEl.style.display='none'; }

        if (currentTime - lastHealthSpawn > 10) {
            lastHealthSpawn = currentTime;
            const ppos = player1.camera.position; let pos;
            for (let i=0;i<20;i++) {
                const ang = Math.random()*Math.PI*2, dist = 8+Math.random()*25;
                const x = Math.max(-arenaLimit(50),Math.min(arenaLimit(50), ppos.x+Math.cos(ang)*dist));
                const z = Math.max(-arenaLimit(50),Math.min(arenaLimit(50), ppos.z+Math.sin(ang)*dist));
                if (currentMapId === 'relay' && !insideRelay(x,z)) continue;
                pos = new THREE.Vector3(x,currentMapId==='shifting_maze' || climbMaps[currentMapId] || terrainSites[currentMapId] || currentMapId==='roofs' || currentMapId==='factory' || currentMapId==='powerplant' || currentMapId==='city' || currentMapId==='castle' || currentMapId==='ruins' || currentMapId === 'skyscraper' || currentMapId==='forest' ? ppos.y : 0,z);
                if (pos.distanceTo(ppos) > 7) break;
            }
            if (pos) dropHealth(pos);
        }
        if (currentTime - lastCrateSpawn > 30) { lastCrateSpawn = currentTime; spawnSupplyCrate(); }
        if (currentTime - lastWallSpawn > 15) { lastWallSpawn = currentTime; spawnWall(); }
    } else if (gameMode === 'pvp') {
        if (currentTime - lastHealthSpawn > 10) { lastHealthSpawn = currentTime; }
        if (currentTime - lastCrateSpawn > 30) { lastCrateSpawn = currentTime; spawnSupplyCrate(); }
        if (currentTime - lastWallSpawn > 15) { lastWallSpawn = currentTime; spawnWall(); }
    } else if (gameMode === 'netplay') {
        if (currentTime - lastNetSend > NET_SEND_INTERVAL) {
            lastNetSend = currentTime;
            sendNetPlayerState();
            if (netIsHost && isNetCoop()) sendNetWorld(currentTime);
        }
        if (!isNetCoop() && currentTime - lastCrateSpawn > 30) { lastCrateSpawn = currentTime; spawnSupplyCrate(); }
        if (!isNetCoop() && netIsHost && currentTime - lastWallSpawn > 2.5 && walls.length < 25) { lastWallSpawn = currentTime; netSpawnWall(); }
    }

    [player1, player2].forEach(p => {
        if (p.reloading) {
            p.reloadElapsed = (p.reloadElapsed || 0) + delta;
            const progress = Math.min(p.reloadElapsed / (RELOAD_DURATION * (operation?.perks.has('reload') && p === player1 ? .7 : 1)), 1);
            p.setReloadProgress(progress);
            if (progress >= 1) p.finishReload();
        }
    });

    const wasAlive1 = player1.alive, wasAlive2 = player2.alive;
    updatePlayerMovement(player1, keyState1, delta);
    if (gameMode === 'pvp') { updatePlayerMovement(player2, keyState2, delta); updatePlayer2Rotation(delta); }
    // Если игрок сорвался с крыши и погиб именно от падения (а не от выстрела),
    // доводим это до тех же обработчиков смерти, что и при обычном убийстве.
    if (gameMode === 'pvp') {
        if (wasAlive1 && !player1.alive) handleKill(player2, player1);
        if (wasAlive2 && !player2.alive) handleKill(player1, player2);
    }

    if (mouseHeld1 && (isPointerLocked || touchMode) && player1.alive) {
        const currentWp = weapons[player1.weaponIndex];
        if (currentWp && currentWp.automatic) shoot(player1);
    }

    player1.camera.rotation.order = 'YXZ'; player1.camera.rotation.y = player1.yaw; player1.camera.rotation.x = player1.pitch;
    player2.camera.rotation.order = 'YXZ'; player2.camera.rotation.y = player2.yaw; player2.camera.rotation.x = player2.pitch;

    [player1, player2].forEach(p => {
        if (typeof FirstPersonAnim !== 'undefined' && p.fpRig) {
            const keys = p === player1 ? keyState1 : keyState2;
            const moveSpeed = Math.hypot(p.velocity.x, p.velocity.z);
            const strafeIn = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
            const fwdIn = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
            const reloadDur = RELOAD_DURATION * (operation?.perks.has('reload') && p === player1 ? .7 : 1);
            FirstPersonAnim.update(p, delta, {
                movingSpeed: moveSpeed,
                maxSpeed: p.speed,
                strafeInput: strafeIn,
                forwardInput: fwdIn,
                sprinting: Boolean(keys.ShiftLeft || keys.ShiftRight),
                crouching: Boolean(keys.ControlLeft || keys.ControlRight),
                grounded: p.onGround,
                aiming: Boolean(p.aimHeld && weapons[p.weaponIndex]?.key !== 'sniper'),
                reloading: p.reloading,
                reloadProgress: p.reloading ? Math.min(1, (p.reloadElapsed || 0) / reloadDur) : 0,
                traversal: Boolean(p.traversalKind),
                scopeActive: p === player1 && scopeActive
            });
        } else {
            if (p.recoil > 0) { p.recoil *= Math.exp(-delta*18); if (p.recoil < 0.001) p.recoil = 0; p.gunGroup.rotation.x = -p.recoil; }
            else p.gunGroup.rotation.x += (0 - p.gunGroup.rotation.x) * delta * 15;
        }
    });

    updatePlayerModels();
    animateScout(player1, delta);
    if (gameMode === 'pvp' || gameMode === 'netplay') animateScout(player2, delta);

    if (player1.alive) {
        for (const portal of portals) {
            if (portal.visible && portal.position.distanceTo(player1.camera.position) < 1.5) {
                activatePortal(portal, player1);
                break;
            }
        }
    }

    // Вражеская стрельба с ограничением
    if (((gameMode === 'solo' || gameMode === 'campaign' || gameMode === 'tutorial' || gameMode === 'basedefense' || gameMode === 'invasion') && player1.alive) || (isNetCoop() && netIsHost)) {
        const defaultTarget = isBaseDefense() && baseObject ? baseObject.position : player1.camera.position;
        const wallBoxes = getCollisionBoxes();
        if (typeof EnemyAI !== 'undefined') EnemyAI.updateTraps(delta, currentTime);
        for (const enemy of [...enemies]) {
            if (!enemies.includes(enemy)) continue;
            if (enemy.userData.trainingDummy) {
                if (typeof EnemyModels !== 'undefined') EnemyModels.updateInstance(enemy, delta, currentTime, { climbing: false });
                continue;
            }
            const data = initializeEnemyAI(enemy);
            const baseTarget = isNetCoop() && (!baseObject || data.isSniper)
                ? nearestNetPlayer(enemy.position).camera.position
                : data.summoner ? player1.camera.position : defaultTarget;
            if(enemyLiftTravel(enemy,baseTarget,delta,wallBoxes)) {
                if (typeof EnemyModels !== 'undefined') EnemyModels.updateInstance(enemy, delta, currentTime, { climbing: false });
                continue;
            }
            if (climbMaps[currentMapId] && !data.buried && !data.summit && (!data.isMimic || data.revealed)) {
                if (!mapClimbers.has(enemy)) {
                    const {layer} = climbMaps[currentMapId];
                    const level = layer(baseTarget,baseTarget===player1.camera.position ? player1.height : 0);
                    const cable = needsSkyCable(enemy.position,baseTarget,layer(enemy.position,data.standingHeight),level);
                    const access = mapClimbAccess(enemy.position,data.standingHeight,level,cable);
                    if (atMapClimb(enemy.position,data.standingHeight,access)) mapClimbers.set(enemy,access);
                }
                if (advanceMapClimb(enemy,enemy.position,data.standingHeight,delta)) {
                    data.targetDir.set(0,0,0);
                    if (typeof EnemyModels !== 'undefined') EnemyModels.updateInstance(enemy, delta, currentTime, { climbing: true });
                    continue;
                }
            }
            if (currentMapId==='shifting_maze' && !data.buried && !data.summit && (!data.isMimic || data.revealed)) {
                if (!forestClimbers.has(enemy) && !forestRopeWait(enemy)) {
                    const end = mazeRopeEnd(enemy.position,data.standingHeight,mazeLayer(baseTarget));
                    if (end) forestClimbers.set(enemy,end);
                }
                if (advanceForestClimb(enemy,enemy.position,data.standingHeight,delta)) {
                    data.targetDir.set(0,0,0);
                    if (typeof EnemyModels !== 'undefined') EnemyModels.updateInstance(enemy, delta, currentTime, { climbing: true });
                    continue;
                }
            }
            if (currentMapId==='forest' && !data.buried && !data.summit && (!data.isMimic || data.revealed)) {
                if (!forestClimbers.has(enemy) && !forestRopeWait(enemy)) {
                    const end=forestRopeEnd(enemy.position,data.standingHeight);
                    if (end && end.descending !== (forestRadarFloor(baseTarget)===1))
                        forestClimbers.set(enemy,end);
                }
                if (advanceForestClimb(enemy,enemy.position,data.standingHeight,delta)) {
                    data.targetDir.set(0,0,0);
                    if (typeof EnemyModels !== 'undefined') EnemyModels.updateInstance(enemy, delta, currentTime, { climbing: true });
                    continue;
                }
            }
            if(currentMapId==='castle' && gameMode==='basedefense' && moveCastleRefugee(enemy,delta,wallBoxes)) {
                if (typeof EnemyModels !== 'undefined') EnemyModels.updateInstance(enemy, delta, currentTime, { climbing: false });
                continue;
            }
            const busy = updateBossAbility(enemy, baseTarget, delta, wallBoxes);
            settleEnemyOnTerrain(enemy);
            if (busy) {
                if (typeof EnemyModels !== 'undefined') EnemyModels.updateInstance(enemy, delta, currentTime, { climbing: false });
                continue;
            }
            if (data.isMimic && data.bossType !== 'impostor') {
                data.closedModel.visible = !data.revealed;
                data.openModel.visible = data.revealed;
            }
            if (!data.isKamikaze && !data.isMimic) {
                if (!data.gun) equipEnemy(enemy);
                else if (!data.gun.parent) enemy.add(data.gun);
            }
            const decision = typeof EnemyAI !== 'undefined'
                ? EnemyAI.decide(enemy, baseTarget, currentTime, delta, wallBoxes)
                : {
                    target: baseTarget,
                    targetEnemy: null,
                    isRival: false,
                    canSee: !(data.isMimic && !data.revealed) && enemyHasLineOfSight(enemy, baseTarget, enemy.position.distanceTo(baseTarget), wallBoxes),
                    dist: Math.hypot(baseTarget.x - enemy.position.x, baseTarget.z - enemy.position.z),
                    aiState: 'engage',
                    moveGoal: baseTarget
                };
            const target = decision.target;
            const dist = decision.dist;
            const dormantMimic = data.isMimic && !data.revealed;
            const canSee = !dormantMimic && decision.canSee;
            if (canSee && !data.isInvisible && dist < 23 && currentTime >= (data.nextVoice || 0)) {
                const voice = data.isKamikaze ? 'kamikaze' : data.isBoss ? 'boss' : data.isMimic ? 'mimic' : 'alien';
                playEffect(voice, data.isKamikaze || data.isBoss ? .36 : .16, enemy.position);
                data.nextVoice = currentTime + 4 + Math.random() * 5;
            }

            if (data.isKamikaze && (player1.alive || decision.targetEnemy)) {
                const playerDistance = currentMapId==='shifting_maze' || climbMaps[currentMapId] || terrainSites[currentMapId] || currentMapId==='roofs' || currentMapId==='factory' || currentMapId==='powerplant' || currentMapId==='city' || currentMapId==='castle' || currentMapId==='ruins' || currentMapId === 'skyscraper' || currentMapId==='forest' ? player1.camera.position.distanceTo(enemy.position) : Math.hypot(
                    player1.camera.position.x - enemy.position.x,
                    player1.camera.position.z - enemy.position.z
                );
                const rivalDist = decision.targetEnemy ? enemy.position.distanceTo(decision.targetEnemy.position) : Infinity;
                if ((playerDistance <= KAMIKAZE_TRIGGER_RADIUS && detonateKamikaze(enemy, playerDistance)) ||
                    (rivalDist <= KAMIKAZE_TRIGGER_RADIUS && detonateKamikaze(enemy, playerDistance, decision.targetEnemy))) {
                    continue;
                }
            }

            if (data.isSniper && data.laser) {
                data.laser.visible = canSee;
                data.laser.scale.y = dist / 20;
                data.laser.position.z = dist / 2;
            }

            if (data.isSniper) {
                data.aimTime = canSee ? (data.aimTime || 0) + delta : 0;
                if (data.laser) data.laser.visible = canSee;
            }
            const shootingRange = data.weapon?.range || 0;
            const blockedByAlly = typeof EnemyAI !== 'undefined' && !decision.targetEnemy && EnemyAI.hasFriendlyInLineOfFire(enemy, target, dist);
            if (!data.isKamikaze && (!data.isSniper || data.aimTime >= 1.1) && canSee && !blockedByAlly && enemy.position.distanceTo(target) <= shootingRange &&
                (!data.weapon.explosive || dist > GRENADE_BLAST_RADIUS) &&
                enemyBullets.length < MAX_ENEMY_BULLETS &&
                currentTime - data.lastShot > (data.burstLeft ? data.weapon.fireRate : data.shootCooldown)) {
                data.lastShot = currentTime;
                if (data.weapon.automatic) data.burstLeft = data.burstLeft ? data.burstLeft - 1 : 2;
                fireEnemyBullet(enemy, target, dist, data.isSniper, decision.targetEnemy);
                if (data.isSniper) data.aimTime = 0;
            }

            const desiredDirection = chooseEnemyMovement(enemy, target, dist, currentTime, delta, wallBoxes, decision);
            const speedMult = typeof EnemyAI !== 'undefined' ? EnemyAI.getSpeedMultiplier(enemy, decision) : 1;
            const effectiveSpeed = data.speed * speedMult;
            if (desiredDirection.lengthSq() > 0.0001) {
                const turnResponse = data.isKamikaze ? 7 : 3.5;
                data.targetDir.lerp(desiredDirection, Math.min(1, turnResponse * delta)).normalize();
                if (!movementIsBlocked(enemy, data.targetDir, effectiveSpeed * delta, wallBoxes)) {
                    enemy.position.addScaledVector(data.targetDir, effectiveSpeed * delta);
                    settleEnemyOnTerrain(enemy);
                }
            }

            const movedDistance = enemy.position.distanceTo(data.lastPosition);
            data.stuckTime = movedDistance < 0.01 && desiredDirection.lengthSq() > 0 ? data.stuckTime + delta : 0;
            if (data.stuckTime > 0.8) {
                data.strafeSide *= -1;
                data.wallSlideDir = -(data.wallSlideDir || 1);
                data.nextTacticChange = currentTime + 0.7;
                data.stuckTime = 0;
            }
            data.lastPosition.copy(enemy.position);

            if (typeof EnemyAI !== 'undefined') {
                EnemyAI.updateFacing(enemy, decision, desiredDirection, delta);
            } else if (data.isShielded) {
                // Щитоносец поворачивается медленно — это позволяет игроку обойти его и зайти со спины
                _shieldLookHelper.position.copy(enemy.position);
                _shieldLookHelper.lookAt(new THREE.Vector3(target.x, enemy.position.y, target.z));
                const turnSpeed = data.turnSpeed || 1.4;
                enemy.quaternion.slerp(_shieldLookHelper.quaternion, Math.min(1, turnSpeed * delta));
            } else if (!dormantMimic) {
                enemy.lookAt(new THREE.Vector3(target.x, enemy.position.y, target.z));
            }
            if (typeof EnemyModels !== 'undefined') {
                EnemyModels.updateInstance(enemy, delta, currentTime, { climbing: false });
            }
            // В "Защите базы" враги игнорируют игрока и наносят урон базе вплотную к ней
            if (isBaseDefense() && baseObject) {
                const distToBase = enemy.position.distanceTo(baseObject.position);
                if (distToBase < 2.6) {
                    damageBase((enemy.userData.isBoss ? 25 : 8) * delta);
                }
            }
        }
        if (gameState !== 'playing') return;
        // Удаление старых пуль
        let bulletObstacles, explosiveObstacles;
        const bulletRay = enemyBullets.length ? new THREE.Raycaster() : null;
        for (let i=enemyBullets.length-1;i>=0;i--) {
            const b = enemyBullets[i];
            const shot = b.userData;
            const step = Math.min(delta, Math.max(0, shot.life - shot.age));
            const distance = shot.velocity.length() * step;
            const ray = bulletRay;
            ray.ray.origin.copy(b.position);
            ray.ray.direction.copy(shot.velocity).normalize();
            ray.far = distance;
            bulletObstacles ??= getShotObstacles();
            const obstacles = shot.explosive && floor.visible
                ? (explosiveObstacles ??= [...bulletObstacles, floor]) : bulletObstacles;
            const obstacle = ray.intersectObjects(obstacles, false)[0];
            const hitRadius = shot.targetsPlayer ? 1.8 : 2.8;
            const primaryTargets = shot.targetsPlayer
                ? (isNetCoop() ? [player1, player2].filter(player => player.alive) : [player1])
                : (!shot.targetEnemy && baseObject ? [baseObject] : []);
            let victim;
            let hitEnemyVictim = null;
            let contact;
            let hitDistance = Infinity;
            for (const candidate of primaryTargets) {
                const center = shot.targetsPlayer ? candidate.camera.position : candidate.position;
                const hitbox = new THREE.Sphere(center, hitRadius);
                const point = hitbox.containsPoint(b.position) ? b.position : ray.ray.intersectSphere(hitbox, new THREE.Vector3());
                if (point && b.position.distanceToSquared(point) < hitDistance * hitDistance) {
                    hitDistance = b.position.distanceTo(point);
                    victim = candidate;
                    contact = point.clone();
                }
            }
            // Enemy-vs-enemy hit detection (rival duels & accidental crossfire)
            if (shot.attacker && typeof EnemyAI !== 'undefined') {
                for (const candidate of enemies) {
                    if (candidate === shot.attacker) continue;
                    const cd = candidate.userData;
                    if (cd.trainingDummy || cd.buried || (cd.isMimic && !cd.revealed)) continue;
                    if (cd.faction === shot.attackerFaction && candidate !== shot.targetEnemy && shot.age < 0.06) continue;
                    const eRadius = cd.isBoss ? 1.4 : (cd.faction === shot.attackerFaction && candidate !== shot.targetEnemy ? 0.65 : 0.95);
                    const center = new THREE.Vector3(candidate.position.x, candidate.position.y + 0.4, candidate.position.z);
                    const hitbox = new THREE.Sphere(center, eRadius);
                    const point = hitbox.containsPoint(b.position) ? b.position : ray.ray.intersectSphere(hitbox, new THREE.Vector3());
                    if (point && b.position.distanceToSquared(point) < hitDistance * hitDistance) {
                        hitDistance = b.position.distanceTo(point);
                        victim = null;
                        hitEnemyVictim = candidate;
                        contact = point.clone();
                    }
                }
            }
            const hitTarget = hitDistance <= distance && hitDistance < (obstacle?.distance ?? Infinity);
            const impact = hitTarget ? contact : obstacle?.point;
            shot.age += step;
            if (!impact && shot.age < shot.life) {
                b.position.addScaledVector(shot.velocity, step);
                continue;
            }
            scene.remove(b);
            b.geometry.dispose();
            b.material.dispose();
            enemyBullets.splice(i, 1);
            if (!impact) continue;
            // Damage callbacks may change the scene before the next shot.
            bulletObstacles = explosiveObstacles = undefined;
            const damage = shot.damage * (DIFFICULTY_SETTINGS[difficulty]?.damageMult || 1);
            if (shot.explosive) {
                explosionSound(impact);
                spawnGrenadeFireEffect(impact, GRENADE_BLAST_RADIUS);
                window.spawnExplosionEffect(impact, 0xff6600, GRENADE_BLAST_RADIUS);
                if (typeof EnemyAI !== 'undefined') EnemyAI.explodeTraps(impact, GRENADE_BLAST_RADIUS);
                if (player1.camera.position.distanceTo(impact) < GRENADE_BLAST_RADIUS) player1.damage(Math.round(damage));
                if (isNetCoop() && player2.alive && player2.camera.position.distanceTo(impact) < GRENADE_BLAST_RADIUS) {
                    netSend({ type: 'teamDamage', damage: Math.round(damage) });
                }
                if (isNetCoop()) netSend({ type: 'explosion', x: impact.x, y: impact.y, z: impact.z, radius: GRENADE_BLAST_RADIUS });
                if (baseObject && baseObject.position.distanceTo(impact) < GRENADE_BLAST_RADIUS) damageBase(damage * .6);
                if (!headshotOnlyMode && shot.attacker) {
                    for (const e of [...enemies]) {
                        if (!enemies.includes(e) || e === shot.attacker || e.userData.trainingDummy || e.userData.warded || e.userData.orbit?.children.length) continue;
                        if (e.position.distanceTo(impact) < GRENADE_BLAST_RADIUS * 0.7) {
                            e.userData.health -= 5;
                            applyEnemyDamageColor(e);
                            revealInvisible(e);
                            if (typeof EnemyAI !== 'undefined') EnemyAI.onEnemyHitByEnemy(e, shot.attacker, 5, true);
                            if (e.userData.health <= 0) killEnemy(e, false, shot.attacker);
                        }
                    }
                }
            } else if (hitTarget && hitEnemyVictim) {
                const hd = hitEnemyVictim.userData;
                if (hd.warded || hd.orbit?.children.length) {
                    spawnParticles(impact, 0x47bbbd, 6);
                } else if (hd.isShielded && hitEnemyVictim.worldToLocal(b.position.clone()).z > 0.1) {
                    spawnParticles(impact, 0x88ccff, 6);
                    shieldClangSound();
                } else if (!headshotOnlyMode) {
                    const infightDamage = Math.max(1, Math.round(shot.damage * 0.35));
                    hd.health -= infightDamage;
                    applyEnemyDamageColor(hitEnemyVictim);
                    revealInvisible(hitEnemyVictim);
                    spawnParticles(impact, 0xff4444, 5);
                    if (typeof EnemyAI !== 'undefined') EnemyAI.onEnemyHitByEnemy(hitEnemyVictim, shot.attacker, infightDamage, false);
                    if (hd.health <= 0) killEnemy(hitEnemyVictim, false, shot.attacker);
                }
            } else if (hitTarget && shot.targetsPlayer) {
                if (victim === player2) netSend({ type: 'teamDamage', damage: Math.round(damage) });
                else {
                    if (shot.sniperHit) applySniperPush(player1, shot.velocity);
                    player1.damage(Math.round(damage));
                }
            } else if (hitTarget) {
                damageBase(damage * .6);
            }
        }
    }

    enemies.forEach(e => {
        const revealed = Boolean(scanReveals(e));
        if (revealed !== e.userData.scanActive) {
            for (const [material, original] of e.userData.scanSurfaces) {
                material.emissive.copy(original);
                if (revealed) material.emissive.add(scanTint);
            }
            e.userData.scanActive = revealed;
        }
        // Невидимка: прозрачность зависит от детектора и недавних попаданий
        if (e.userData.isInvisible) {
            if (revealed) {
                setEnemyOpacity(e, 1); // детектор полностью раскрывает Невидимку
            } else {
                if (e.userData.hitRevealTimer > 0) {
                    e.userData.hitRevealTimer -= delta;
                    const t = Math.max(0, e.userData.hitRevealTimer) / INVISIBLE_HIT_REVEAL_TIME;
                    // плавно гаснет от видимой опасности до базовой прозрачности
                    const opacity = INVISIBLE_BASE_OPACITY + (INVISIBLE_HIT_OPACITY - INVISIBLE_BASE_OPACITY) * t;
                    setEnemyOpacity(e, opacity);
                } else {
                    setEnemyOpacity(e, INVISIBLE_BASE_OPACITY);
                }
            }
        }
    });

    for (let i=droppedItems.length-1;i>=0;i--) {
        const item = droppedItems[i];
        item.userData.age += delta; item.rotation.y += 2*delta;
        if (item.userData.age > item.userData.life) { scene.remove(item); item.geometry.dispose(); item.material.dispose(); droppedItems.splice(i,1); }
    }
    for (let i=supplyCrates.length-1;i>=0;i--) {
        const crate = supplyCrates[i];
        crate.userData.age += delta; crate.rotation.y += 1*delta;
        if (crate.userData.age > crate.userData.life) { scene.remove(crate); supplyCrates.splice(i,1); }
    }

    for (let i=thrownGrenades.length-1;i>=0;i--) {
        const nade = thrownGrenades[i];
        nade.userData.age += delta;
        nade.rotation.x += delta * Math.min(7, nade.userData.velocity.length());

        // Гравитация и полёт
        nade.userData.velocity.y -= 18 * delta;
        nade.position.x += nade.userData.velocity.x * delta;
        nade.position.y += nade.userData.velocity.y * delta;
        nade.position.z += nade.userData.velocity.z * delta;

        // Столкновение со стенами — простое гашение горизонтальной скорости при попадании
        const hitWall = new THREE.Raycaster(nade.position, nade.userData.velocity.clone().setY(0).normalize(), 0, 0.2)
            .intersectObjects(getCollisionMeshes(), false).length > 0;
        if (hitWall) {
            nade.userData.velocity.x *= -0.3;
            nade.userData.velocity.z *= -0.3;
        }

        // Приземление на пол — гасим и подпрыгиваем один раз, затем останавливаемся
        const ground = terrainHeight(nade.position.x, nade.position.z, nade.position.y+2*delta) + .15;
        if (nade.position.y <= ground) {
            nade.position.y = ground;
            if (Math.abs(nade.userData.velocity.y) > 1) {
                nade.userData.velocity.y *= -0.4; // небольшой отскок
            } else {
                nade.userData.velocity.set(0, 0, 0);
            }
        }

        const shouldExplode = nade.userData.age > nade.userData.life;
        if (shouldExplode && !nade.userData.exploded) {
            nade.userData.exploded = true;
            scene.remove(nade); nade.geometry.dispose(); nade.material.dispose();
            thrownGrenades.splice(i,1);
            grenadeBlast(nade.position);
        }
    }

    for (let i=explosionEffects.length-1;i>=0;i--) {
        const e = explosionEffects[i]; e.userData.age += delta;
        if (e.userData.age < 0) {
            e.material.opacity = 0;
            continue;
        }
        const progress = e.userData.age / e.userData.life;
        if (progress >= 1.0) { scene.remove(e); e.geometry.dispose(); e.material.dispose(); explosionEffects.splice(i,1); continue; }
        if (e.userData.velocity) e.position.addScaledVector(e.userData.velocity, delta);
        const startScale = e.userData.startScale || 0.2;
        const scale = startScale + (e.userData.maxScale - startScale) * (1 - Math.pow(1 - progress, 3));
        const verticalStretch = e.userData.verticalStretch || 1;
        e.scale.set(scale, scale * verticalStretch, scale);
        const startOpacity = e.userData.startOpacity || 0.8;
        e.material.opacity = startOpacity * Math.pow(1 - progress, 1.5);
    }
    for (let i=particles.length-1;i>=0;i--) {
        const p = particles[i]; p.userData.age += delta;
        if (p.userData.age >= p.userData.life) { scene.remove(p); p.geometry.dispose(); p.material.dispose(); particles.splice(i,1); continue; }
        p.position.x += p.userData.velocity.x*delta; p.position.y += p.userData.velocity.y*delta; p.position.z += p.userData.velocity.z*delta;
        p.userData.velocity.y -= 9.8*delta;
        const r = 1 - p.userData.age/p.userData.life; p.scale.setScalar(r); p.material.opacity = r; p.material.transparent = true;
    }
    for (let i=tracers.length-1;i>=0;i--) {
        const t = tracers[i];
        if (t.userData.isBullet) {
            const ud = t.userData;
            ud.age += delta;
            if (ud.launchedGrenade) {
                const hit = rocketImpact(t, delta);
                if (hit) {
                    scene.remove(t);
                    t.geometry.dispose();
                    t.material.dispose();
                    tracers.splice(i, 1);
                    if (enemies.some(e => !e.userData.warded && !e.userData.orbit?.children.length && e.position.distanceTo(hit.point) < ROCKET_BLAST_RADIUS)) awards.hit(false);
                    spawnGrenadeFireEffect(hit.point, ROCKET_BLAST_RADIUS);
                    explode(hit.point, ROCKET_BLAST_DAMAGE, ROCKET_BLAST_RADIUS);
                    continue;
                }
            }
            t.position.addScaledVector(ud.velocity, delta);
            const traveled = t.position.distanceTo(ud.start);

            if (traveled >= ud.totalDist) t.position.copy(ud.end);

            // Лёгкий светящийся след для крупных снарядов (плазма, ракета)
            if (ud.isOrb) {
                ud.trailTimer -= delta;
                if (ud.trailTimer <= 0) {
                    ud.trailTimer = 0.02;
                    spawnParticles(t.position, ud.color, 1);
                }
            }

            if (traveled >= ud.totalDist) {
                spawnImpactSpark(ud.end, ud.color, ud.thickness);
                scene.remove(t); t.geometry.dispose(); t.material.dispose(); tracers.splice(i,1);
            }
            continue;
        }
        t.userData.age += delta;
        if (t.userData.age >= t.userData.life) { scene.remove(t); t.geometry.dispose(); t.material.dispose(); tracers.splice(i,1); continue; }
        t.material.opacity = 0.9 * (1 - t.userData.age / t.userData.life);
    }

    if (gameMode !== 'pvp') {
        renderer.setViewport(0,0,gameView.clientWidth,gameView.clientHeight);
        renderer.setScissor(0,0,gameView.clientWidth,gameView.clientHeight);
        renderer.setScissorTest(false);
        camera1.aspect = gameView.clientWidth / gameView.clientHeight;
        camera1.updateProjectionMatrix();
        const rift = enemies.find(enemy => enemy.userData.pulseStrength > 0);
        riftBlackout.style.opacity = String(riftBlackoutOpacity(rift, player1.camera.position));
        if (rift) renderRiftPulse(rift.userData.pulseStrength);
        else if (gameMode === 'netplay') renderNetView();
        else renderPlayerView(player1);
    } else {
        renderer.setScissorTest(true);
        const w = gameView.clientWidth, h = gameView.clientHeight;
        renderer.setViewport(0,0,w/2,h); renderer.setScissor(0,0,w/2,h);
        camera1.aspect = (w/2)/h; camera1.updateProjectionMatrix();
        renderPlayerView(player1);

        renderer.setViewport(w/2,0,w/2,h); renderer.setScissor(w/2,0,w/2,h);
        camera2.aspect = (w/2)/h; camera2.updateProjectionMatrix();
        renderPlayerView(player2);
        renderer.setScissorTest(false);
    }
}

// Sample the visible top faces under the player's footprint. The box only narrows the search.
function objectSupportHeight(player, x, z, box) {
    if (!box.surfaceMesh) return box.max.y;
    const radius = player.radius * .7;
    const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
    let height = -Infinity;
    for (const [dx, dz] of [[0, 0], [radius, 0], [-radius, 0], [0, radius], [0, -radius]]) {
        ray.ray.origin.set(x + dx, box.max.y + .05, z + dz);
        const hit = ray.intersectObject(box.surfaceMesh, false)[0];
        if (hit) height = Math.max(height, hit.point.y);
    }
    return height;
}

function playerPositionIsBlocked(player, position, collisionBoxes) {
    const facility=facilityLayouts[currentMapId];
    if(facility && player.camera.position.y-player.height<-3 &&
        !onFacilityDeck(facility.lower,position.x,position.z)) return true;
    if (currentMapId==='aurora_9' && player.camera.position.y-player.height<-1 &&
        !insideDockShip(position.x,position.z)) return true;
    if (currentMapId==='greenhouse' && player.camera.position.y-player.height<-1 &&
        (Math.abs(position.x)>19 || Math.abs(position.z)>45)) return true;
    if(terrainSites[currentMapId] && siteHeight(position.x,position.z,player.camera.position.y-player.height)>player.camera.position.y-player.height+.65) return true;
    if(currentMapId==='roofs' && roofHeight(position.x,position.z,player.camera.position.y-player.height)>player.camera.position.y-player.height+.65) return true;
    if(currentMapId==='factory' && factoryHeight(position.x,position.z,player.camera.position.y-player.height)>player.camera.position.y-player.height+.65) return true;
    if(currentMapId==='powerplant' && plantHeight(position.x,position.z,player.camera.position.y-player.height)>player.camera.position.y-player.height+.65) return true;
    if(currentMapId==='city' && cityHeight(position.x,position.z,player.camera.position.y-player.height)>player.camera.position.y-player.height+.65) return true;
    if(currentMapId==='castle' && castleHeight(position.x,position.z,player.camera.position.y-player.height)>player.camera.position.y-player.height+.65) return true;
    if(currentMapId==='ruins' && ruinsHeight(position.x,position.z)>player.camera.position.y-player.height+.65) return true;
    const playerBox = new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(position.x, position.y - player.height / 2, position.z),
        new THREE.Vector3(player.radius * 2, player.height, player.radius * 2)
    );
    const feet = player.camera.position.y - player.height;
    for (const box of collisionBoxes) {
        if (!playerBox.intersectsBox(box)) continue;
        const surface = objectSupportHeight(player, position.x, position.z, box);
        if (Number.isFinite(surface) && surface <= Math.max(feet, position.y - player.height) + .12) continue;
        // At a rounded edge the broad-phase box can extend beyond the actual rock.
        if (!Number.isFinite(surface) && feet >= box.min.y) continue;
        return true;
    }

    if (currentMapId === 'sky_islands' && enemies.some(e => (e.userData.isShielded || e.userData.bossType === 'aegis') &&
        Math.abs(position.y-e.position.y)<2 && Math.hypot(position.x-e.position.x,position.z-e.position.z)<(e.userData.isBoss ? 2 : 1))) return true;
    if (isBaseDefense() && baseObject) {
        const dx = position.x - baseObject.position.x;
        const dz = position.z - baseObject.position.z;
        if (Math.hypot(dx, dz) < BASE_COLLISION_RADIUS + player.radius) return true;
    }
    return false;
}

function movePlayerWithCollisions(player, moveX, moveZ, nextY) {
    const collisionBoxes = getCollisionBoxes();
    if ((currentMapId==='shifting_maze' || climbMaps[currentMapId] || terrainSites[currentMapId] || currentMapId==='roofs' || currentMapId==='factory' || currentMapId==='powerplant' || currentMapId==='city' || currentMapId==='castle' || currentMapId==='ruins' || currentMapId === 'skyscraper' || currentMapId==='forest') && nextY>player.camera.position.y) {
        const {x,y,z}=player.camera.position;
        for (const box of collisionBoxes) {
            if (box.min.y>=y && box.min.y<=nextY && x+player.radius>box.min.x &&
                x-player.radius<box.max.x && z+player.radius>box.min.z && z-player.radius<box.max.z) {
                nextY=box.min.y-.001;
                player.velocity.y=0;
            }
        }
    }
    // Несколько коротких шагов не дают проскочить сквозь тонкую стену при
    // низком FPS или во время бега. Оси обрабатываются отдельно для скольжения.
    const maxStep = Math.max(0.1, player.radius * 0.5);
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(moveX), Math.abs(moveZ)) / maxStep));
    const stepX = moveX / steps;
    const stepZ = moveZ / steps;
    let blockedX = false;
    let blockedZ = false;

    for (let i = 0; i < steps; i++) {
        if (!blockedX && stepX !== 0) {
            const candidateX = player.camera.position.clone();
            candidateX.x += stepX;
            candidateX.y = Math.max(nextY, terrainHeight(candidateX.x, candidateX.z, player.camera.position.y-player.height) + player.height);
            if (playerPositionIsBlocked(player, candidateX, collisionBoxes)) blockedX = true;
            else player.camera.position.x = candidateX.x;
        }
        if (!blockedZ && stepZ !== 0) {
            const candidateZ = player.camera.position.clone();
            candidateZ.z += stepZ;
            candidateZ.y = Math.max(nextY, terrainHeight(candidateZ.x, candidateZ.z, player.camera.position.y-player.height) + player.height);
            if (playerPositionIsBlocked(player, candidateZ, collisionBoxes)) blockedZ = true;
            else player.camera.position.z = candidateZ.z;
        }
    }

    const { x, y, z } = player.camera.position;
    const feet = y - player.height;
    let support = terrainHeight(x, z, feet);
    if (player.velocity.y <= 0) {
        for (const box of collisionBoxes) {
            if (box.max.y < nextY - player.height - .001 || box.min.y > feet + .12 ||
                x + player.radius < box.min.x || x - player.radius > box.max.x ||
                z + player.radius < box.min.z || z - player.radius > box.max.z) continue;
            const surface = objectSupportHeight(player, x, z, box);
            if (surface <= feet + .12) support = Math.max(support, surface);
        }
    }
    player.camera.position.y = nextY;
    if (blockedX) player.velocity.x = 0;
    if (blockedZ) player.velocity.z = 0;
    return support + player.height;
}

function applySniperPush(player, direction) {
    player.knockback.set(direction.x, 0, direction.z).normalize().multiplyScalar(11);
}

function updatePlayerMovement(player, keys, delta) {
    player.traversalKind=null;
    player.traversalYaw=null;
    if (tickTransit(player,delta)) return;
    if (advanceMapClimb(player,player.camera.position,player.height,delta)) return;
    if (advanceForestClimb(player,player.camera.position,player.height,delta)) return;
    const forward = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)).normalize();
    const right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw)).normalize();
    let mx = 0, mz = 0;
    if (keys['KeyW'] || keys['ArrowUp']) { mx += forward.x; mz += forward.z; }
    if (keys['KeyS'] || keys['ArrowDown']) { mx -= forward.x; mz -= forward.z; }
    if (keys['KeyA'] || keys['ArrowLeft']) { mx -= right.x; mz -= right.z; }
    if (keys['KeyD'] || keys['ArrowRight']) { mx += right.x; mz += right.z; }
    const len = Math.sqrt(mx*mx+mz*mz);
    if (len > 1) { mx /= len; mz /= len; }
    if (player.snareTimer > 0) player.snareTimer = Math.max(0, player.snareTimer - delta);
    const snareMult = player.snareTimer > 0 ? 0.55 : 1;
    const speed = player.speed * ((keys['ShiftLeft']||keys['ShiftRight']) ? 1.6 : 1) * snareMult;
    player.velocity.x = mx * speed; player.velocity.z = mz * speed;
    const wasGrounded = player.onGround;
    if ((keys['Space'] || keys['NumpadDecimal']) && wasGrounded) {
        player.velocity.y = player.jumpPower;
        player.onGround = false;
        if (player.alive) playEffect('jump', .25);
    }
    player.velocity.y -= player.gravity * delta;
    applyRiftGravity(player, delta);

    const remainingPush = Math.exp(-5 * delta);
    const pushStep = (1 - remainingPush) / 5;
    const previousFeetY = player.camera.position.y - player.height;
    const previousX = player.camera.position.x, previousZ = player.camera.position.z;
    const verticalSpeed = player.velocity.y;
    const standingY = movePlayerWithCollisions(
        player,
        player.velocity.x * delta + player.knockback.x * pushStep,
        player.velocity.z * delta + player.knockback.z * pushStep,
        player.camera.position.y + player.velocity.y * delta
    );

    player.knockback.multiplyScalar(remainingPush);
    if (MAPS[currentMapId] && MAPS[currentMapId].fallDeath) {
        const onRoof=skyLayouts[currentMapId] ? standingY>player.height-100 : currentMapId==='roofs' ? previousFeetY>=-7.7 && standingY>player.height-20 :
            previousFeetY>=-.001 && standingY>=player.height-.001;
        const voidLimit=currentMapId==='roofs'?90:65;
        if (onRoof) {
            if (player.camera.position.y <= standingY) { player.camera.position.y = standingY; player.velocity.y = 0; player.onGround = true; }
            else player.onGround = false;
        } else {
            player.onGround = false; // сорвался с крыши — свободное падение
            if (player.camera.position.y < (currentMapId==='crossing' ? crossingWater+player.height-.45 : -32) && player.alive) {
                if (hasBackstageTestProtection(player)) {
                    resetBackstagePlayerPosition();
                    return;
                }
                lastDeathWasFall = true;
                player.damage(9999);
            }
        }
        player.camera.position.x = Math.max(-voidLimit, Math.min(voidLimit, player.camera.position.x));
        player.camera.position.z = Math.max(-voidLimit, Math.min(voidLimit, player.camera.position.z));
    } else {
        if (player.camera.position.y <= standingY) { player.camera.position.y = standingY; player.velocity.y = 0; player.onGround = true; }
        else player.onGround = false;
        player.camera.position.x = THREE.MathUtils.clamp(player.camera.position.x,-arenaLimit(53),arenaLimit(53));
        player.camera.position.z = THREE.MathUtils.clamp(player.camera.position.z,-arenaLimit(53),arenaLimit(53));
    }
    player.camera.position.y = Math.min(30, player.camera.position.y);
    if (!player.alive || !player.onGround || !wasGrounded) {
        player.stepDistance = 0;
        if (player.alive && player.onGround && verticalSpeed < -2.5) {
            playEffect('land', .31);
            if (typeof FirstPersonAnim !== 'undefined') FirstPersonAnim.triggerEvent(player, 'land', Math.min(1, Math.abs(verticalSpeed) / 14));
        }
    } else if (len > 0) {
        player.stepDistance += Math.hypot(player.camera.position.x - previousX, player.camera.position.z - previousZ);
        if (player.stepDistance >= 2.45) {
            const surface = stepSurfaces[currentMapId] || 'concrete';
            const variant = 1 + Math.floor(Math.random() * 3);
            playEffect(`step-${surface}-${variant}`, .18, null, .94 + Math.random() * .12);
            player.stepDistance %= 2.45;
        }
    }
}

// ==================== Меню и запуск ====================
function showMenu() {
    player1.heroEvent = null;
    resetArenaForModeSwitch();
    refreshCampaignMenu();
    netMatchHUD.hidden = true;
    netResult.classList.add('menu-hidden');
    announceEl.style.display = 'none';
    ghostRunner.stop();
    setGameState('menu');
    stopGameMusic();
    endBackstageRun();
    menuMusicWanted = true;
    resumeMenuMusic();
    mainMenu.classList.remove('menu-hidden');
    pauseMenu.classList.add('menu-hidden');
    settingsScreen.classList.add('menu-hidden');
    deathScreen.style.display = 'none';
    tutorialText.style.display = 'none';
    removePvPModels();
    document.exitPointerLock?.();
}
let settingsReturnScreen = 'main';
const settingsGameplaySection = getEl('settings-gameplay-section');
function openSettings(returnScreen) {
    settingsReturnScreen = returnScreen === 'pause' ? 'pause' : 'main';
    mainMenu.classList.add('menu-hidden');
    pauseMenu.classList.add('menu-hidden');
    settingsScreen.classList.remove('menu-hidden');
    // Язык/сложность/спец-режим меняют предстоящую игру, поэтому их видно только
    // из главного меню — во время паузы эта секция скрыта, чтобы не путать игрока.
    if (settingsGameplaySection) {
        settingsGameplaySection.style.display = settingsReturnScreen === 'pause' ? 'none' : '';
    }
    updateSoundSettingsUI();
}
function closeSettings() {
    settingsScreen.classList.add('menu-hidden');
    if (settingsReturnScreen === 'pause' && gameState === 'paused') pauseMenu.classList.remove('menu-hidden');
    else mainMenu.classList.remove('menu-hidden');
}
function togglePause() {
    if (operation?.afterChoice) return;
    if (gameState === 'playing') { setGameState('paused'); pauseMenu.classList.remove('menu-hidden'); document.exitPointerLock?.(); pauseAllMusic(); }
    else if (gameState === 'paused') { setGameState('playing'); pauseMenu.classList.add('menu-hidden'); captureGamePointer(); resumeGameMusic(); }
}
btnSettingsMain.addEventListener('click', () => openSettings('main'));
btnSettingsPause.addEventListener('click', () => openSettings('pause'));
btnSettingsBack.addEventListener('click', closeSettings);
btnResume.addEventListener('click', togglePause);
btnQuit.addEventListener('click', () => {
    if (gameMode === 'netplay') { netSend({ type: 'leave' }); netCleanup(); }
    showMenu();
});

const ghostRunner = (() => {
    const prefix = 'arena.ghost.v1.';
    const source = getEl('ghost-source');
    const status = getEl('ghost-status');
    const marker = createPlayerModel(0xb1eee0);
    const ghostMaterials = [];
    let run = null;
    function applyGhostStyling() {
        ghostMaterials.length = 0;
        const tintHex = source?.value === 'friend' ? 0xf6b05e : 0x62ffe0;
        marker.traverse(part => {
            if (!part.isMesh) return;
            // Ghost styling must not change materials shared with live players.
            const materials = (Array.isArray(part.material) ? part.material : [part.material])
                .map(material => {
                    const copy = material.clone();
                    copy.transparent = true;
                    copy.opacity = .34;
                    copy.depthWrite = false;
                    copy.emissive.setHex(0x22433e);
                    if (run) copy.color.setHex(tintHex);
                    ghostMaterials.push(copy);
                    return copy;
                });
            part.material = Array.isArray(part.material) ? materials : materials[0];
            part.castShadow = part.receiveShadow = false;
        });
    }
    applyGhostStyling();
    marker.userData.onModelReady = applyGhostStyling;
    scene.add(marker);
    marker.visible = false;
    function read(key) {
        try { return JSON.parse(localStorage.getItem(prefix + key)); } catch { return null; }
    }
    source.value = read('source') || 'own';
    source.onchange = () => {
        try { localStorage.setItem(prefix+'source', JSON.stringify(source.value)); }
        catch { status.textContent = t('ghost_storage'); }
    };
    function stop() {
        run = null;
        marker.visible = false;
    }
    function sample() {
        const p = player1.camera.position;
        run.points.push(Math.round(run.time*1000), Math.round(p.x*10), Math.round(p.y*10), Math.round(p.z*10));
    }
    function start() {
        stop();
        const key = [gameMode,currentMapId,gameMode==='campaign' ? campaignMission : 0,difficulty,Number(headshotOnlyMode)].join('/');
        const replay = source.value !== 'off' && read(source.value+'.'+key);
        run = {key, time:0, next:.4, cursor:0, points:[], replay:replay?.points};
        ghostMaterials.forEach(material => material.color.setHex(source.value==='friend' ? 0xf6b05e : 0x62ffe0));
        sample();
    }
    function tick(delta) {
        if (!run) return;
        run.time += delta;
        if (run.time >= run.next) {
            sample();
            run.next += .4;
        }
        const path = run.replay;
        const ms = run.time*1000;
        marker.visible = Boolean(path && ms <= path[path.length-4]);
        if (!marker.visible) return;
        while (run.cursor+4 < path.length && path[run.cursor+4] <= ms) run.cursor += 4;
        const i = run.cursor, j = Math.min(i+4,path.length-4);
        const alpha = (ms-path[i])/Math.max(1,path[j]-path[i]);
        const coord = n => (path[i+n]+(path[j+n]-path[i+n])*alpha)/10;
        marker.position.set(coord(1),coord(2)-.9,coord(3));
        const dx = path[j+1]-path[i+1], dz = path[j+3]-path[i+3];
        if (dx || dz) marker.rotation.y = Math.atan2(dx,dz);
    }
    function checkpoint(wave) {
        if (!run) return;
        const storageKey = 'own.'+run.key;
        const best = read(storageKey);
        const ms = Math.round(run.time*1000);
        if (best && (best.wave > wave || (best.wave === wave && best.ms <= ms))) return;
        if (run.points[run.points.length-4] !== ms) sample();
        try { localStorage.setItem(prefix+storageKey,JSON.stringify({wave,ms,points:run.points})); }
        catch { status.textContent = t('ghost_storage'); }
    }
    getEl('ghost-export').onclick = () => {
        try {
            const records = {};
            for (const k of Object.keys(localStorage)) {
                if (k.startsWith(prefix+'own.')) records[k.slice((prefix+'own.').length)] = JSON.parse(localStorage.getItem(k));
            }
            if (!Object.keys(records).length) { status.textContent = t('ghost_empty'); return; }
            const url = URL.createObjectURL(new Blob([JSON.stringify({version:1,records})],{type:'application/json'}));
            const link = document.createElement('a');
            link.href=url; link.download='arena-ghosts.json'; link.click();
            setTimeout(()=>URL.revokeObjectURL(url),1000);
        } catch { status.textContent = t('ghost_storage'); }
    };
    const file = getEl('ghost-file');
    getEl('ghost-import').onclick = () => file.click();
    file.onchange = async () => {
        try {
            const selected = file.files[0];
            if (!selected) return;
            if (selected.size > 8*1024*1024) throw Error();
            const {version,records} = JSON.parse(await selected.text());
            const entries = Object.entries(records);
            if (version !== 1 || !entries.length) throw Error();
            for (const [key,r] of entries) {
                const [mode,map,mission,diff,hs,...extra] = key.split('/');
                const p = r.points;
                if (extra.length || !['solo','campaign'].includes(mode) || !Object.hasOwn(MAPS,map) ||
                    !/^\d+$/.test(mission) || !campaignMissions[Number(mission)] || !['easy','medium','hard'].includes(diff) ||
                    !['0','1'].includes(hs) || !Number.isSafeInteger(r.wave) || r.wave<0 || !Array.isArray(p) ||
                    p.length<8 || p.length%4 || p[0]!==0 || p[p.length-4]!==r.ms ||
                    !p.every((v,i)=>Number.isSafeInteger(v) && (i%4 ? Math.abs(v)<=20000 : i===0 || v>p[i-4]))) throw Error();
            }
            for (const [key,r] of entries) localStorage.setItem(prefix+'friend.'+key,JSON.stringify(r));
            source.value='friend'; source.onchange();
            status.textContent=t('ghost_loaded');
        } catch { status.textContent=t('ghost_failed'); }
        finally { file.value=''; }
    };
    return {start, stop, tick, checkpoint};
})();

let invasion = null;
function invasionLayer(pos) {
    const map = climbMaps[currentMapId];
    const layer = map?.layer || (currentMapId === 'shifting_maze' ? mazeLayer : terrainSites[currentMapId] ? siteLayer :
        currentMapId === 'roofs' ? roofLayer : currentMapId === 'factory' ? factoryLayer :
        currentMapId === 'powerplant' ? plantLayer : currentMapId === 'city' ? cityLayer :
        currentMapId === 'ruins' ? ruinsRadarFloor : currentMapId === 'skyscraper' ? towerRadarFloor :
        currentMapId === 'forest' ? forestRadarFloor : null);
    return layer ? THREE.MathUtils.clamp(layer(pos, player1.height) ?? 0, 0, 2) : 0;
}
function clearInvasion() {
    if (invasion) {
        for (const floorState of invasion.floors) {
            scene.remove(floorState.node);
            floorState.node.traverse(obj => { if (obj.isMesh) { obj.geometry.dispose(); obj.material.dispose(); } });
        }
    }
    invasion = null;
    if (invasionHUD) invasionHUD.hidden = true;
    const waveLabel = wave1?.previousElementSibling;
    if (waveLabel) waveLabel.style.display = '';
    if (wave1) wave1.style.display = '';
}
function updateInvasionHUD() {
    if (!invasion) return;
    const total = Math.round(invasion.floors.reduce((sum, f) => sum + f.capture, 0) / invasion.floors.length);
    const nearby = invasion.phase === 'capture' && invasion.floors.some(f => !f.liberated &&
        player1.camera.position.distanceTo(f.node.position.clone().add(new THREE.Vector3(0,1.2,0))) < 3.5);
    const target = invasion.floors.filter(f => !f.liberated).sort((a,b) =>
        a.node.position.distanceToSquared(player1.camera.position) - b.node.position.distanceToSquared(player1.camera.position))[0];
    const guide = target && player1.alive ? `\n${t('invasion_target', invasion.floors.indexOf(target) + 1, Math.round(Math.hypot(
        target.node.position.x-player1.camera.position.x, target.node.position.z-player1.camera.position.z)))} ` +
        `(${Math.round(target.node.position.x)}, ${Math.round(target.node.position.z)}) · ${t('invasion_floor',target.layer+1)}` : '';
    const bossGuide = invasion.boss && player1.alive ? '\n' + t('invasion_boss_target', Math.round(
        invasion.boss.position.distanceTo(player1.camera.position))) : '';
    invasionHUD.textContent = `${t('invasion_total')}: ${total}% · ${t('invasion_points', invasion.floors.length)}\n` + invasion.floors.map((f, i) =>
        `${i+1} · ${t('invasion_floor', f.layer + 1)}: ${Math.round(f.capture)}%${f.liberated ? ' ✓' : ''}`).join('\n') +
        guide + bossGuide +
        (invasion.respawnIn > 0 ? '\n' + t('invasion_respawn', Math.ceil(invasion.respawnIn)) : '') +
        (nearby ? '\n' + t('invasion_node') : '');
}
function invasionNodeSite(layer, levels, existing = []) {
    let best = null, score = Infinity;
    const boxes = getCollisionBoxes();
    const samples = levels?.[layer] !== undefined ? [levels[layer] + .1] : [-15,-8,-2,0,4,8,12,18,24];
    for (const feet of samples) for (let x = -48; x <= 48; x += 2) for (let z = -48; z <= 48; z += 2) {
        const y = terrainHeight(x,z,feet);
        if (!Number.isFinite(y) || y < -50 || Math.abs(y-feet) > 1.5 && levels?.[layer] !== undefined) continue;
        if (invasionLayer(new THREE.Vector3(x,y+player1.height,z)) !== layer) continue;
        if ([[.6,0],[-.6,0],[0,.6],[0,-.6]].some(([dx,dz]) =>
            Math.abs(terrainHeight(x+dx,z+dz,y+.1)-y) > .6)) continue;
        const body = new THREE.Box3(new THREE.Vector3(x-.45,y,z-.45),new THREE.Vector3(x+.45,y+2,z+.45));
        if (boxes.some(box => box.max.y > y + .25 && box.intersectsBox(body))) continue;
        if (existing.some(f => f.node.position.distanceToSquared(new THREE.Vector3(x,y,z)) < 36)) continue;
        const value = x*x+z*z+Math.abs(y)*.01;
        if (value < score) { score = value; best = {x,y,z}; }
    }
    return best;
}
function startInvasion(mapId) {
    initAudio(); playGameMusic();
    gameMode = 'invasion'; setGameState('playing');
    mainMenu.classList.add('menu-hidden'); pauseMenu.classList.add('menu-hidden');
    deathScreen.style.display = 'none'; tutorialText.style.display = 'none';
    removePvPModels(); resetArenaForModeSwitch(); applyMap(mapId);
    player1.respawn(); player1.kills = 0;
    applyLevelWalls(); updateEnemyCount();
    const levels = climbMaps[mapId]?.levels;
    const count = levels?.length || (['shifting_maze','roofs','factory','powerplant','city','ruins','skyscraper','forest'].includes(mapId) ? 3 : 1);
    invasion = { floors: [], levels, wave: 1, spawnTimer: 5, spawnFloor: 0, respawnIn: 0, boss: null, bossNotice: 0, phase: 'capture', difficulty };
    for (let i = 0; i < count; i++) {
        addInvasionPoint(i);
    }
    invasionHUD.hidden = false;
    wave1.textContent = '1';
    updateInvasionHUD(); announceMapName(); captureGamePointer();
}
function addInvasionPoint(layer) {
    const spawn = getPlayerSpawn();
    const site = invasionNodeSite(layer, invasion.levels, invasion.floors) || (layer === 0 && !invasion.floors.length ?
        {x:spawn.x,y:terrainHeight(spawn.x,spawn.z,player1.height),z:spawn.z} : null);
    if (!site) return false;
        const node = new THREE.Group();
        const core = new THREE.Mesh(new THREE.OctahedronGeometry(.55), new THREE.MeshStandardMaterial({color:0xb91d35,emissive:0x660011,emissiveIntensity:1.5}));
        core.position.y = 1.2; node.add(core);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(.8,.09,6,16), new THREE.MeshStandardMaterial({color:0xe72748,emissive:0x880018}));
        ring.rotation.x = Math.PI/2; ring.position.y = 1.2; node.add(ring);
        for (let n = 0; n < 4; n++) {
            const growth = new THREE.Mesh(new THREE.ConeGeometry(.32,1.3,5), new THREE.MeshStandardMaterial({color:0x57212e,emissive:0x30000b}));
            growth.position.set(Math.cos(n*Math.PI/2)*1.3,.55,Math.sin(n*Math.PI/2)*1.3);
            node.add(growth);
        }
        const glow = new THREE.PointLight(0xff263c, 0, 5); glow.position.y = 1.5; node.add(glow);
        node.position.set(site.x, site.y, site.z);
        scene.add(node);
        invasion.floors.push({layer,capture:25, liberated:false, grace:0, node, core, ring, glow});
    return true;
}
function spawnInvasionBoss() {
    if (!invasion || invasion.boss) return;
    const before = new Set(enemies);
    const types = bossTypes.filter(type => type !== 'warden').sort(() => Math.random() - .5);
    for (const type of types) {
        const pos = chooseEnemySpawn(true, null) || chooseEnemySpawn(false, null) || invasion.floors[0]?.node.position.clone();
        if (pos && spawnEnemy(true, null, type, {position:pos}) !== false) {
            invasion.boss = enemies.find(e => !before.has(e) && e.userData.isBoss) || null;
            if (invasion.boss) return;
        }
    }
}
function advanceInvasionWave(afterBoss = false) {
    if (!invasion) return;
    invasion.wave++;
    wave1.textContent = String(invasion.wave);
    invasion.phase = 'capture';
    invasion.bossNotice = 0;
    announceEl.style.display = 'none';
    if (afterBoss) {
        const layers = [...new Set(invasion.floors.map(f => f.layer))];
        for (let i = 0; i < layers.length; i++)
            if (addInvasionPoint(layers[(invasion.wave - 1 + i) % layers.length])) break;
    }
    for (const f of invasion.floors) {
        f.capture = 25; f.liberated = false; f.grace = 0; f.node.visible = true;
    }
    updateInvasionHUD();
}
function activateInvasionNode() {
    if (gameMode !== 'invasion' || !invasion) return false;
    const floorIndex = invasionLayer(player1.camera.position);
    const f = invasion.floors.filter(item => item.layer === floorIndex && !item.liberated)
        .sort((a,b) => a.node.position.distanceToSquared(player1.camera.position) - b.node.position.distanceToSquared(player1.camera.position))[0];
    if (!f || player1.camera.position.distanceTo(f.node.position.clone().add(new THREE.Vector3(0,1.2,0))) > 3.5) return false;
    f.capture = 0; f.liberated = true; f.grace = 10; f.node.visible = false;
    awards.unlock('invasion_node'); updateInvasionHUD();
    if (invasion.floors.every(item => item.liberated) && invasion.phase === 'capture') {
        if (invasion.wave % 3 === 0) {
            invasion.phase = 'boss'; invasion.bossNotice = 2.5;
            announceEl.style.display = 'block'; announceEl.textContent = t('invasion_boss');
            spawnInvasionBoss();
        } else advanceInvasionWave();
    }
    return true;
}
function finishInvasion(won) {
    if (!invasion) return;
    if (won) { awards.unlock('invasion_win'); if (invasion.difficulty === 'hard') awards.unlock('invasion_hard'); }
    const title = t(won ? 'invasion_win' : 'invasion_loss');
    clearInvasion(); setGameState('menu'); document.exitPointerLock?.(); stopAllMusic();
    announceEl.style.display = 'none'; deathScreen.style.display = 'flex';
    deathTitleEl.textContent = title; deathKills.textContent = t('death_kills', player1.kills);
}
function tickInvasion(dt) {
    if (!invasion || gameState !== 'playing') return;
    if (invasion.respawnIn > 0) {
        invasion.respawnIn = Math.max(0, invasion.respawnIn - dt);
        if (invasion.respawnIn === 0 && !player1.alive) player1.respawn();
        updateInvasionHUD();
    }
    if (invasion.bossNotice > 0) {
        invasion.bossNotice = Math.max(0, invasion.bossNotice - dt);
        if (!invasion.bossNotice) announceEl.style.display = 'none';
    }
    if (invasion.phase === 'boss' && !invasion.boss) {
        spawnInvasionBoss();
    }
    const rate = {easy:.5,medium:.8,hard:1.2}[invasion.difficulty];
    invasion.spawnTimer -= dt;
    if (invasion.spawnTimer <= 0) {
        invasion.spawnTimer = {easy:9,medium:7,hard:5.5}[invasion.difficulty];
        if (enemies.length < {easy:3,medium:4,hard:6}[invasion.difficulty]) {
            const r = Math.random();
            const targetFloor = invasion.floors[invasion.spawnFloor++ % invasion.floors.length];
            const spawnTarget = targetFloor.node.position.clone().add(new THREE.Vector3(0,player1.height,0));
            spawnEnemy(false, r < .06 ? 'sniper' : r < .11 ? 'kamikaze' : r < .16 ? 'shield' : null, null, {spawnTarget});
            updateEnemyCount();
        }
    }
    for (const f of invasion.floors) {
        const occupants = enemies.filter(e => !e.userData.isBoss && invasionLayer(e.position) === f.layer).length;
        f.grace = Math.max(0, f.grace - dt);
        if (occupants && !f.grace) f.capture = Math.min(100, f.capture + dt * rate * Math.min(occupants, 2));
        if (f.liberated && f.capture >= 5) { f.liberated = false; f.node.visible = true; }
        if (f.liberated) continue;
        f.core.material.emissiveIntensity = .7 + f.capture / 70;
        f.ring.rotation.z += dt;
        f.glow.intensity = f.capture >= 60 ? .6 + f.capture / 100 : .15;
        f.node.children.slice(2,6).forEach(g => g.scale.y = .3 + f.capture / 100);
    }
    updateInvasionHUD();
    if (invasion.floors.every(f => f.capture >= 100)) finishInvasion(false);
}

function startSolo(mapId, encounter = null) {
    initAudio();
    playGameMusic();
    gameMode = 'solo';
    setGameState('playing');
    mainMenu.classList.add('menu-hidden');
    deathScreen.style.display = 'none';
    tutorialText.style.display = 'none';
    removePvPModels();
    resetArenaForModeSwitch();
    applyMap(mapId || currentMapId);
    announceMapName();
    player1.respawn(); player1.kills = 0;
    player1.wave = 0;
    updateEnemyCount();
    applyLevelWalls();
    lastWallSpawn = performance.now()/1000; lastHealthSpawn = performance.now()/1000; lastCrateSpawn = performance.now()/1000;
    if (typeof encounter === 'function') {
        encounter();
    } else if (encounter) {
        const boss = bossTypes.includes(encounter);
        spawnEnemy(boss, boss ? null : encounter, boss ? encounter : null);
        updateEnemyCount();
    } else {
        backstageRun = { origin: currentMapId, elapsed: 0, phase: null };
        ghostRunner.start();
        startWave();
    }
    captureGamePointer();
}
// Короткая надпись с названием текущей карты в начале матча (Дуэль/Выживание/Сетевая игра).
function announceMapName() {
    if (!announceEl) return;
    announceEl.style.display = 'block';
    announceEl.textContent = t('map_announce', mapDisplayName(currentMapId));
    sessionTimeout(() => { announceEl.style.display = 'none'; }, 1500);
}
function startWave() {
    player1.wave++; if (wave1) wave1.textContent = player1.wave;
    enemiesToSpawn = 2 + player1.wave * 1.5;
    waveActive = true; waveTimer = 0;
    if (waveSpawnInterval) clearInterval(waveSpawnInterval); // на всякий случай останавливаем предыдущий, если он ещё жив
    waveSpawnInterval = setInterval(() => {
        if (!waveActive || enemiesToSpawn <= 0) { clearInterval(waveSpawnInterval); waveSpawnInterval = null; return; }
        if (gameState !== 'playing') return;
        const r = Math.random();
        let specialType = null;
        if (r < .1) specialType = 'sniper';
        else if (r < .2) specialType = 'kamikaze';
        else if (r < .25) specialType = 'mimic';
        else if (r < .35) specialType = 'invisible';
        else if (r < .45) specialType = 'shield';
        if (currentMapId==='castle' && r>=.45 && r<.70) specialType='sniper';
        if (currentMapId === 'crossing' && r >= .45 && r < .75) specialType = 'sniper';
        if (currentMapId === 'sky_hazard_deck' && r < .45) specialType = r < .23 ? 'sniper' : 'kamikaze';
        if (spawnEnemy(false, specialType) === false) return;
        enemiesToSpawn--;
        updateEnemyCount();
    }, 800); // медленнее спавн
    if (player1.wave % 5 === 0 && !headshotOnlyMode) spawnEnemy(true);
}
btnSolo.addEventListener('click', () => openMapSelect('solo'));
btnInvasion.addEventListener('click', () => openMapSelect('invasion'));

function startBaseDefense() {
    initAudio();
    playGameMusic();
    gameMode = 'basedefense';
    setGameState('playing');
    mainMenu.classList.add('menu-hidden');
    deathScreen.style.display = 'none';
    tutorialText.style.display = 'none';
    removePvPModels();
    resetArenaForModeSwitch();
    applyMap('castle');
    baseHealth = baseMaxHealth;
    baseObject = createBaseObject();
    updateBaseHUD();
    if (baseLabelEl) baseLabelEl.style.display = 'block';
    if (baseHealthEl) baseHealthEl.style.display = 'block';
    player1.respawn();
    // Игрок стартует рядом с базой, лицом к ней, и волен свободно перемещаться по арене
    player1.camera.position.set(BASE_POSITION.x, player1.height, BASE_POSITION.z + 15);
    player1.velocity.set(0,0,0);
    player1.yaw = Math.PI; player1.pitch = 0;
    if (player1.model) player1.model.position.copy(player1.camera.position);
    player1.kills = 0;
    player1.wave = 0; if (wave1) wave1.textContent = 0;
    updateEnemyCount();
    lastWallSpawn = performance.now()/1000; lastHealthSpawn = performance.now()/1000; lastCrateSpawn = performance.now()/1000;
    startWave();
    captureGamePointer();
}
btnBaseDefense.addEventListener('click', startBaseDefense);
// Показать/скрыть экран управления
btnControls.addEventListener('click', () => {
    controlsScreen.style.display = 'flex';
});
btnControlsBack.addEventListener('click', () => {
    controlsScreen.style.display = 'none';
});
let missionProtectionUntil = 0; // remaining simulation milliseconds

async function startCampaign(missionIndex = 0, continuing = false, carryStory = null, skipStoryIntro = false) {
    if (!Number.isInteger(missionIndex) || !campaignMissions[missionIndex]) return;
    if (!levelData) await loadLevelData(); // всегда успешен: при отсутствии level.json подставляется встроенный уровень
    initAudio();
    playGameMusic();
    gameMode = 'campaign';
    setGameState('playing');
    mainMenu.classList.add('menu-hidden');
    pauseMenu.classList.add('menu-hidden');
    deathScreen.style.display = 'none';
    tutorialText.style.display = 'none';
    removePvPModels();
    resetArenaForModeSwitch();
    if (!continuing) awards.campaign(missionIndex);
    campaignMission = missionIndex;
    saveCampaignProgress(missionIndex);
    applyMap(campaignMissions[campaignMission].map || 'default');
    player1.respawn(); player1.kills = 0;
    campaignMissions.forEach(m => { if (m.target === 'survive') { delete m.timeLeft; delete m.spawnTimer; } });
    announceEl.style.display='block'; announceEl.textContent = getMissionName(missionIndex);
    sessionTimeout(() => { announceEl.style.display='none'; }, 2000);
    applyLevelWalls();
    ghostRunner.start();
    if (campaignMission === 0) startOperation(); else spawnEnemiesForMission();
    updateEnemyCount(); player1.updateHUD();
    missionProtectionUntil = 5000;
    campaignStory.startMission(missionIndex,carryStory);
    if(skipStoryIntro) campaignStory.dismiss();
    lastWallSpawn = performance.now()/1000;
    captureGamePointer();
}
btnCampaign.addEventListener('click', () => startCampaign(readCampaignProgress().current));

// Продвигает кампанию на следующую миссию: сбрасывает счётчики, очищает врагов
// и либо запускает следующую миссию, либо (если миссий больше нет) завершает кампанию.
function advanceCampaignMission(interimMessage) {
    const completedMission=campaignMission;
    awards.win();
    awards.reset();
    ghostRunner.checkpoint(0);
    ghostRunner.stop();
    campaignMission++;
    if (campaignMission >= campaignMissions.length) {
        saveCampaignProgress(campaignMissions.length - 1, true);
        awards.finishCampaign();
        const wasLocked = !isHeadshotModeUnlocked();
        unlockHeadshotMode('campaign', true); // тихо разблокируем — сообщение покажем сами ниже, вместе с "кампания пройдена"
        announceEl.style.display='block';
        announceEl.textContent = t('campaign_complete') + (wasLocked ? ' ' + t('headshot_mode_unlocked') : '');
        setGameState('menu');
        stopAllMusic();
        document.exitPointerLock?.();
        announceEl.style.display='none'; campaignStory.ending();
        return;
    }
    saveCampaignProgress(campaignMission);
    startCampaign(campaignMission, true, {chapter:completedMission,clip:'outro'});
}

function spawnEnemiesForMission() {
    const mission = campaignMissions[campaignMission];
    mission.pendingSpawns=[]; mission.retrySpawn=0;
    if (mission.map === 'relay') {
        spawnCampaignEnemy(!headshotOnlyMode, null, 'commander');
        for (let i=0;i<3;i++) spawnCampaignEnemy(false);
        for (let i=0;i<4;i++) spawnCampaignEnemy(false,'kamikaze');
        return;
    }
    if (mission.target === 'kill') {
        for (let i=0;i<mission.count;i++) spawnCampaignEnemy(false);
    } else if (mission.target === 'survive') {
        // Стартовая волна: обычные враги + снайперы
        for (let i=0;i<6;i++) spawnCampaignEnemy(false);
        for (let i=0;i<3;i++) spawnCampaignEnemy(false, 'sniper');
        mission.spawnTimer = mission.reinforceInterval || 6; // таймер до следующего подкрепления
    } else if (mission.target === 'kill_sniper') {
        for (let i=0;i<mission.count;i++) spawnCampaignEnemy(false, 'sniper');
    } else if (mission.target === 'boss') {
        if (headshotOnlyMode) {
            // Боссы в этом режиме не спавнятся — заменяем миссию с боссом на группу обычных врагов
            for (let i=0;i<5;i++) spawnCampaignEnemy(false);
        } else {
            spawnCampaignEnemy(true);
        }
    }
}

function spawnCampaignEnemy(...args) {
    const before=enemies.length;
    spawnEnemy(...args);
    if(enemies.length===before) campaignMissions[campaignMission].pendingSpawns.push(args);
}
function tickMissionSpawns(dt) {
    const m=campaignMissions[campaignMission];
    m.retrySpawn=(m.retrySpawn || 0)-dt;
    if(!m.pendingSpawns?.length || m.retrySpawn>0) return;
    const pending=m.pendingSpawns.splice(0); m.retrySpawn=2;
    for(const args of pending) spawnCampaignEnemy(...args);
}

// Подкрепление во время миссии "Выживание": не даём игроку простаивать в ожидании таймера,
// когда все текущие враги уже убиты.
function reinforceSurvivalWave() {
    const reinforcements = 3 + Math.floor(Math.random() * 2); // 3-4 бойца в волне
    for (let i = 0; i < reinforcements; i++) {
        // Каждый второй боец волны - снайпер, чтобы снайперов в миссии стало заметно больше
        if (i % 2 === 0) {
            spawnEnemy(false, 'sniper');
        } else {
            spawnEnemy(false);
        }
    }
}

const trainingGuide = {
    ru: [
        'Оружие · Цифры 1–7 меняют оружие. У каждого своя дальность. На снайперской винтовке удерживай ПКМ для прицела. Попадание в голову сразу снимает рядового врага.',
        'Взрывчатка · G бросает гранату, ракета взрывается при попадании. X отмечает место для авиаудара, пока есть заряд. Успей уйти из зоны боя.',
        'Снабжение · E подбирает патроны, аптечки, гранаты и детекторы. Ящик временно даёт мощное оружие. Стреляй по подозрительным предметам перед подбором.',
        'Разведка · Детектор на 10 секунд показывает скрытых врагов. Без него невидимки и замаскированные мимики скрыты на мини-карте. Выстрел в портал переносит к парному порталу.',
        'Местность · Используй укрытия, забирайся на выступы прыжком. На небесных картах за краем пропасть. Снайпер может столкнуть тебя с моста.',
        'Противники · Снайпер опасен издалека, камикадзе взрывается вблизи. Щитоносца обходи сбоку. Командиру восстанавливают здоровье медики.',
        'Боссы · У Эгиды разбей вращающиеся голубые ядра. Землерой отмечает точку выхода пылью. При рывке гравитации Искривителя держись подальше от края.',
        'Засады · Самозванец прячется среди предметов, попытка подобрать его смертельна. У Смотрителя доберись до золотой платформы, чтобы снять защиту.',
        'Режимы · В соло переживай волны, в кампании следуй цели миссии. В защите базы аптечки чинят базу. Режим «Только хедшоты» открывается после кампании или 10 волн.',
        'Прогресс · В меню можно посмотреть достижения и выбрать призрака лучшего забега. Esc открывает паузу. Нажми H ещё раз, чтобы свернуть памятку.'
    ],
    en: [
        'Weapons · Switch with 1–7. Each weapon has a range limit. Hold RMB with the sniper rifle to aim. A headshot eliminates a regular enemy.',
        'Explosives · G throws a grenade. Rockets explode on impact. Press X with a charge to mark an airstrike.',
        'Supplies · Press E for ammo, health, grenades and detectors. Crates grant temporary weapons. Shoot suspicious pickups first.',
        'Recon · A detector reveals hidden enemies for 10 seconds. Invisible enemies and disguised mimics hide on the minimap. Shoot a portal to travel to its pair.',
        'Terrain · Jump onto ledges and use cover. Sky arenas have lethal drops. Snipers can push you off a bridge.',
        'Enemies · Snipers fight at range, kamikazes explode up close. Flank shields and eliminate the Commander’s medics.',
        'Bosses · Shoot Aegis’s rotating blue cores. Dust marks the Burrower’s exit. Stay away from edges during the Rift Weaver’s gravity pulse.',
        'Ambushes · Picking up the disguised Impostor is deadly. Reach the gold platform to break the Warden’s shield.',
        'Modes · Survive waves in solo or follow campaign objectives. Health packs repair the base in base defense. Clear the campaign or 10 waves to unlock Headshots Only.',
        'Progress · View achievements or select a best-run ghost in the menus. Esc pauses. Press H again to close this guide.'
    ]
};
let trainingPage = -1;

function updateTrainingCombat() {
    const english = currentLang === 'en';
    if (player1.tutorialStep === 8) {
        for (const type of [null, 'sniper', 'shield']) spawnEnemy(false, type);
        if (enemies.length) player1.tutorialStep = 9;
    }
    if (player1.tutorialStep === 9 && !enemies.length) {
        spawnEnemy(true, null, 'aegis');
        if (enemies.length) {
            player1.tutorialStep = 10;
            player1.heal(player1.maxHealth);
        }
    }
    if (player1.reserve < 30) { player1.reserve = 60; player1.updateHUD(); }
    if (player1.tutorialStep <= 9) {
        tutorialText.textContent = t('tutorial_progress', 9, 10) + (english ?
            'Practice wave. You cannot die. Flank the shield and use cover against the sniper. Remaining: ' :
            'Учебная волна. Здесь нельзя погибнуть. Обойди щит сбоку, от снайпера прячься за укрытием. Осталось: ') + enemies.length;
    } else if (enemies.length) {
        tutorialText.textContent = t('tutorial_progress', 10, 10) + (english ?
            'Aegis: aim at the glowing blue cores on the rotating armor. When the shield breaks, shoot the body.' :
            'Эгида: целься в голубые ядра на вращающейся броне. Когда щиты исчезнут, стреляй в корпус.');
    } else {
        player1.tutorialStep = 11;
        tutorialText.textContent = t('tutorial_step_done');
    }
}

btnTutorial.addEventListener('click', () => {
    initAudio();
    playGameMusic();
    gameMode = 'tutorial';
    setGameState('playing');
    mainMenu.classList.add('menu-hidden');
    pauseMenu.classList.add('menu-hidden');
    deathScreen.style.display = 'none';
    tutorialText.style.display = 'block';
    tutorialText.textContent = t('tutorial_welcome');
    removePvPModels();
    resetArenaForModeSwitch();
    applyMap('default');
    player1.respawn();
    player1.tutorialStep = 0;
    player1.kills = 0; player1.updateHUD();
    startTrainingRoute();
    trainingPage = -1;
    tutorialHealth = null;
    applyLevelWalls();
    captureGamePointer();
});

getEl('death-menu-btn').addEventListener('click', () => btnQuit.click());
getEl('death-map-btn').addEventListener('click', () => {
    const mode = gameMode === 'invasion' ? 'invasion' : 'solo';
    btnQuit.click();
    openMapSelect(mode);
});

restartBtn.addEventListener('click', () => {
    deathScreen.style.display = 'none';
    if (gameMode === 'solo') startSolo(backstageRun?.origin ?? currentMapId);
    else if (gameMode === 'invasion') startInvasion(currentMapId);
    else if (gameMode === 'campaign') startCampaign(campaignMission);
    else if (gameMode === 'tutorial') btnTutorial.click();

    else if (gameMode === 'basedefense') startBaseDefense();
});

btnNetwork.addEventListener('click', () => {
    netSetStatus('');
    openNetworkLobby();
});
btnNetworkBack.addEventListener('click', () => {
    networkScreen.classList.add('menu-hidden');
    mainMenu.classList.remove('menu-hidden');
    netCleanup();
});

// ==================== Экран выбора карты ====================
// pendingMapMode запоминает, из какого меню был открыт выбор карты, чтобы после
// клика по одной из 4 карт (Лес/Руины/Замок/Город) продолжить нужный сценарий:
// сразу запустить Выживание/Дуэль, либо перейти к экрану сетевой игры.
let pendingMapMode = null;
function openMapSelect(mode) {
    pendingMapMode = mode;
    mainMenu.classList.add('menu-hidden');
    mapSelectScreen.classList.remove('menu-hidden');
    const selectedMap = mode === 'network' ? netSelectedMap : currentMapId;
    mapButtons.forEach(btn => btn.classList.toggle('active', btn.getAttribute('data-map') === selectedMap));
}
mapButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        const mapId = btn.getAttribute('data-map');
        mapSelectScreen.classList.add('menu-hidden');
        if (pendingMapMode === 'solo') {
            startSolo(mapId);
        } else if (pendingMapMode === 'invasion') {
            startInvasion(mapId);

        } else if (pendingMapMode === 'network') {
            netSelectedMap = mapId;
            networkScreen.classList.remove('menu-hidden');
            netSetStatus('');
            updateNetLobby();
        } else {
            mainMenu.classList.remove('menu-hidden');
        }
    });
});
btnMapBack.addEventListener('click', () => {
    mapSelectScreen.classList.add('menu-hidden');
    if (pendingMapMode === 'network') openNetworkLobby();
    else mainMenu.classList.remove('menu-hidden');
    pendingMapMode = null;
});

// ==================== Сетевая игра (PeerJS) ====================
let netPeer = null;
let netConn = null;
let netIsHost = false;
let netConnected = false;
let netMatch = null;
let netRoomSettings = null;
let netSelectedMap = 'forest';

const netMode = getEl('net-match-mode');
const netRoundSettings = getEl('net-round-settings');
const netRoundPreset = getEl('net-round-preset');
const netRoundCount = getEl('net-round-count');
const netModeHint = getEl('net-mode-hint');
const netChooseMap = getEl('net-choose-map');
const netMatchHUD = getEl('net-match-hud');
const netResult = getEl('net-result');
const NET_MODES = ['duel', 'defense', 'campaign', 'waves'];

function updateNetLobby() {
    netRoundSettings.hidden = netMode.value !== 'duel';
    netRoundCount.hidden = netRoundPreset.value !== 'custom';
    netChooseMap.hidden = !['duel', 'waves'].includes(netMode.value);
    netChooseMap.textContent = t('net_room_map', mapDisplayName(netSelectedMap));
    netModeHint.textContent = ({
        duel: lanText('Хост выбирает карту и число раундов. Побеждает игрок с большим счётом.',
            'The host chooses the map and rounds. The player with the higher score wins.'),
        defense: lanText('Вместе защитите базу в Замке. Нужно отбить 5 волн.',
            'Defend the Castle base together for 5 waves.'),
        campaign: lanText('Три миссии для двоих: Город, Замок и Руины.',
            'Three missions for two players: City, Castle and Ruins.'),
        waves: lanText('Держитесь вдвоём на выбранной карте, пока один из вас жив.',
            'Hold out on the selected map while at least one of you is alive.')
    })[netMode.value];
}

function validateNetSettings(settings) {
    if (!settings || !NET_MODES.includes(settings.mode) || !Object.hasOwn(MAPS, settings.mapId)) return null;
    if (settings.mode === 'duel' && (!Number.isInteger(settings.rounds) || settings.rounds < 1 || settings.rounds > 99)) return null;
    return { mode: settings.mode, mapId: settings.mapId, rounds: settings.rounds };
}

function readNetSettings() {
    const rounds = Number(netRoundPreset.value === 'custom' ? netRoundCount.value : netRoundPreset.value);
    const settings = validateNetSettings({ mode: netMode.value, mapId: netSelectedMap, rounds });
    if (!settings) {
        netSetStatus(t('net_round_invalid'), '#ff5555');
        netRoundCount.focus();
    }
    return settings;
}

function setNetRoomSettings(settings) {
    netRoomSettings = settings;
    for (const control of [netMode, netRoundPreset, netRoundCount, netChooseMap]) {
        control.disabled = Boolean(settings);
    }
}

function openNetworkLobby() {
    showMenu();
    mainMenu.classList.add('menu-hidden');
    networkScreen.classList.remove('menu-hidden');
    updateNetLobby();
}

netMode.onchange = netRoundPreset.onchange = updateNetLobby;
netChooseMap.onclick = () => {
    networkScreen.classList.add('menu-hidden');
    openMapSelect('network');
};
getEl('net-result-close').onclick = () => {
    netSend({ type: 'leave' });
    netCleanup();
    openNetworkLobby();
    netSetStatus('');
};

function netSetStatus(text, color) {
    if (networkStatus) { networkStatus.textContent = text; networkStatus.style.color = color || '#0f0'; }
}

const lanMode = getEl('net-lan');
let lanPeer = null;
const lanText = (ru, en) => currentLang === 'ru' ? ru : en;
lanMode.onchange = () => { netCleanup(); netSetStatus(''); netJoinInput.value = ''; };

function netCleanup() {
    const rtc = lanPeer;
    lanPeer = null;
    const connection = netConn;
    netConn = null;
    connection?.close();
    rtc?.close();
    if (netPeer) { try { netPeer.destroy(); } catch(e){} netPeer = null; }
    if (netMatch) {
        clearTimeout(netMatch.deathTimer);
        clearTimeout(netMatch.roundTimer);
        clearNetMarkers();
        clearArenaCombat();
        netMatch = null;
    }
    netConnected = false; netIsHost = false;
    setNetRoomSettings(null);
    if (netHostInfo) netHostInfo.style.display = 'none';
    if (netRoomCode) netRoomCode.value = '';
}

function bindLanChannel(channel) {
    const conn = {
        get open() { return channel.readyState === 'open'; },
        close() { channel.close(); },
        send(message) { channel.send(JSON.stringify(message)); },
        on(event, handler) {
            if (event === 'data') channel.onmessage = e => handler(JSON.parse(e.data));
            else channel.addEventListener(event, handler);
        }
    };
    netConn = conn;
    setupNetConnection();
}

async function configureLan(host, settings) {
    let rtc;
    try {
        let description;
        if (!host) {
            const [type, encoded] = netJoinInput.value.trim().split('.');
            const expected = lanPeer && netIsHost ? 'answer' : 'offer';
            if (type !== expected || !encoded) throw Error(lanText('Проверь код друга.', 'Check your friend’s code.'));
            description = { type, sdp: atob(encoded) };
            if (type === 'answer') {
                rtc = lanPeer;
                await rtc.setRemoteDescription(description);
                if (rtc === lanPeer) netSetStatus(t('net_connecting'));
                return;
            }
        }
        netCleanup();
        netIsHost = host;
        setNetRoomSettings(settings);
        rtc = new RTCPeerConnection({ iceServers: [] });
        lanPeer = rtc;
        netSetStatus(t('net_connecting'));
        rtc.onconnectionstatechange = () => {
            if (rtc === lanPeer && rtc.connectionState === 'failed') {
                netConn?.close();
                netSetStatus(lanText('Соединение потеряно. Проверь Wi-Fi и создай комнату заново.', 'Connection failed. Check Wi-Fi and create a new room.'), '#ff5555');
            }
        };
        if (host) bindLanChannel(rtc.createDataChannel('game'));
        else {
            rtc.ondatachannel = event => { if (rtc === lanPeer) bindLanChannel(event.channel); };
            await rtc.setRemoteDescription(description);
        }
        const publish = () => {
            if (rtc !== lanPeer || rtc.iceGatheringState !== 'complete') return;
            const local = rtc.localDescription;
            if (!/^a=candidate:/m.test(local.sdp)) {
                netSetStatus(lanText('Браузер не нашёл адрес Wi-Fi. Проверь настройки WebRTC.', 'No local address found. Check WebRTC settings.'), '#ff5555');
                return;
            }
            netRoomCode.value = local.type + '.' + btoa(local.sdp);
            netHostInfo.style.display = 'block';
            netSetStatus(host ? lanText('Отправь код другу. Вставь его ответ и нажми «Подключиться».', 'Send the code to your friend. Paste their reply and press Join.')
                : lanText('Отправь ответный код создателю комнаты.', 'Send this reply code to the host.'));
        };
        rtc.onicegatheringstatechange = publish;
        await rtc.setLocalDescription(host ? await rtc.createOffer() : await rtc.createAnswer());
        publish();
    } catch (error) {
        if (!rtc || rtc === lanPeer) netSetStatus(t('net_conn_error', error.message), '#ff5555');
    }
}

function connectServer(host, settings) {
    const code = netJoinInput.value.trim().toUpperCase();
    if (!host && !/^[0-9A-F]{8}$/.test(code)) {
        netSetStatus(lanText('Введи 8 символов кода комнаты.', 'Enter the 8-character room code.'), '#ff5555');
        return;
    }
    netCleanup();
    if (!['http:', 'https:'].includes(location.protocol)) {
        netSetStatus(lanText('Открой игру по адресу сервера.', 'Open the game at the server address.'), '#ff5555');
        return;
    }
    netIsHost = host;
    setNetRoomSettings(settings);
    netSetStatus(t(host ? 'net_creating_room' : 'net_connecting'));
    const url = new URL('multiplayer', document.baseURI);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    if (!host) url.searchParams.set('join', code);
    const socket = new WebSocket(url);
    const events = new Map();
    const conn = {
        open: false,
        close() { socket.close(); },
        send(msg) { socket.send(JSON.stringify(msg)); },
        on(name, callback) { events.set(name, callback); }
    };
    netConn = conn;
    setupNetConnection();
    socket.onmessage = event => {
        if (netConn !== conn) return;
        try {
            const packet = JSON.parse(event.data);
            if (packet.room && host) {
                netRoomCode.value = packet.room;
                netHostInfo.style.display = 'block';
                netSetStatus(t('net_room_created'));
            } else if (packet.paired) {
                conn.open = true;
                events.get('open')();
            } else if (conn.open && typeof packet.game === 'string') {
                events.get('data')(JSON.parse(packet.game));
            }
        } catch (error) {
            socket.close(4000, 'Invalid game message');
        }
    };
    socket.onclose = event => {
        if (netConn !== conn) return;
        const paired = conn.open;
        conn.open = false;
        events.get('close')();
        if (!paired) netSetStatus(event.reason === 'unavailable'
            ? lanText('Комната закрыта или занята. Проверь код.', 'Room closed or full. Check the code.')
            : lanText('Сервер игры недоступен. Проверь адрес и подключение.', 'Game server unavailable. Check the address and connection.'), '#ff5555');
    };
}

btnNetHost.addEventListener('click', () => {
    const settings = readNetSettings();
    if (!settings) return;
    if (lanMode.value === 'server') return connectServer(true, settings);
    if (lanMode.value === 'lan') return configureLan(true, settings);
    if (typeof Peer === 'undefined') { netSetStatus(t('net_no_module'), '#ff5555'); return; }
    netCleanup();
    netIsHost = true;
    setNetRoomSettings(settings);
    netSetStatus(t('net_creating_room'));
    netPeer = new Peer();
    netPeer.on('open', (id) => {
        netHostInfo.style.display = 'block';
        netRoomCode.value = id;
        netSetStatus(t('net_room_created'));
    });
    netPeer.on('connection', (conn) => {
        if (netConn) { conn.close(); return; }
        netConn = conn;
        setupNetConnection();
    });
    netPeer.on('error', (err) => {
        netSetStatus(t('net_error', err && err.type ? err.type : err), '#ff5555');
    });
});

btnNetJoin.addEventListener('click', () => {
    if (lanMode.value === 'server') return connectServer(false);
    if (lanMode.value === 'lan') return configureLan(false);
    const code = (netJoinInput.value || '').trim();
    if (!code) { netSetStatus(t('net_enter_code'), '#ff5555'); return; }
    if (typeof Peer === 'undefined') { netSetStatus(t('net_no_module'), '#ff5555'); return; }
    netCleanup();
    netIsHost = false;
    netSetStatus(t('net_connecting'));
    netPeer = new Peer();
    netPeer.on('open', () => {
        netConn = netPeer.connect(code, { reliable: true });
        setupNetConnection();
    });
    netPeer.on('error', (err) => {
        netSetStatus(t('net_error', err && err.type ? err.type : err), '#ff5555');
    });
});

netRoomCode.addEventListener('click', () => {
    if (!netRoomCode.value) return;
    netRoomCode.select();
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(netRoomCode.value).then(() => netSetStatus(t('net_code_copied'))).catch(()=>{});
    }
});

function setupNetConnection() {
    const conn = netConn;
    let started = false;
    let settings = null;
    function opened() {
        if (conn !== netConn || netConnected) return;
        netConnected = true;
        netSetStatus(t('net_joined_player'));
        if (!netIsHost) netSend({ type: 'ready' });
    }
    conn.on('open', opened);
    conn.on('data', msg => {
        if (conn !== netConn || !msg) return;
        if (!started && netIsHost && msg.type === 'ready') {
            settings = netRoomSettings;
            netSend({ type: 'matchSetup', settings });
        } else if (!started && !netIsHost && msg.type === 'matchSetup') {
            settings = validateNetSettings(msg.settings);
            if (!settings) { conn.close(); return; }
            started = true;
            startNetPlay(settings);
            netSend({ type: 'matchReady' });
        } else if (!started && netIsHost && msg.type === 'matchReady' && settings) {
            started = true;
            startNetPlay(settings);
        } else if (started) handleNetMessage(msg);
    });
    if (conn.open) opened();
    conn.on('close', () => {
        if (conn !== netConn) return;
        const returnToLobby = netMatch && netMatch.phase !== 'finished';
        netCleanup();
        if (returnToLobby) openNetworkLobby();
        netSetStatus(t('net_opponent_left'), '#ff5555');
    });
    conn.on('error', (err) => {
        if (conn === netConn) netSetStatus(t('net_conn_error', err?.type || err), '#ff5555');
    });
}

function netSend(msg) {
    if (netConn?.open) {
        try { netConn.send(netMatch ? { ...msg, epoch: netMatch.epoch } : msg); } catch (error) {}
    }
}

function handleNetMessage(msg) {
    if (!netMatch) return;
    if (msg.type === 'leave') {
        const finished = netMatch.phase === 'finished';
        netCleanup();
        if (!finished) openNetworkLobby();
        netSetStatus(t('net_opponent_left'), '#ff5555');
        return;
    }
    if (msg.epoch !== netMatch.epoch || netMatch.phase === 'finished') return;
    if (msg.type === 'result' && !netIsHost) {
        if (Number.isInteger(msg.cleared)) netMatch.cleared = msg.cleared;
        if (baseObject && Number.isFinite(msg.base)) { baseHealth = msg.base; updateBaseHUD(); }
        finishNetMatch(msg.result, false);
        return;
    }
    if (msg.type === 'roundEnd' && !netIsHost && !isNetCoop()) {
        applyNetRoundResult(msg.winner);
        return;
    }
    if (msg.type === 'roundStart' && !netIsHost && !isNetCoop() && netMatch.phase === 'between') {
        beginNetRound();
        return;
    }
    if (msg.type === 'stageStart' && !netIsHost && isNetCoop() && msg.stage === netMatch.stage + 1 && netMatch.stages[msg.stage]) {
        beginNetStage(msg.stage);
        return;
    }
    if (netMatch.phase !== 'active') return;
    if (msg.type === 'state') {
        if (![msg.x, msg.y, msg.z, msg.yaw, msg.pitch, msg.health].every(Number.isFinite)) return;
        const wasAlive = player2.alive;
        player2.camera.position.set(msg.x, msg.y, msg.z);
        player2.yaw = msg.yaw; player2.pitch = msg.pitch;
        if (typeof msg.animation === 'string' && (Object.hasOwn(scoutAnimationData.clips, msg.animation) || Object.hasOwn(extraHero,msg.animation))) player2.remoteAnimation = msg.animation;
        player2.weaponIndex = Number.isInteger(msg.weaponIndex) && weapons[msg.weaponIndex] ? msg.weaponIndex : 0;
        player2.health = msg.health;
        player2.alive = msg.alive === true;
        if (player2.model) player2.model.visible = player2.alive;
        player2.updateHUD();
        if (netIsHost && wasAlive && !player2.alive) checkNetDeaths();
    } else if (msg.type === 'hit' && !isNetCoop()) {
        if (player1.alive && Number.isFinite(msg.damage) && msg.damage > 0) {
            const before = player1.health;
            player1.damage(Math.min(9999, msg.damage));
            if (player1.health < before) netSend({ type: 'hitConfirm', headshot: msg.headshot === true });
        }
    } else if (msg.type === 'hitConfirm') {
        showHitMarker(player1, msg.headshot === true);
    } else if (msg.type === 'teamDamage' && isNetCoop() && !netIsHost) {
        if (Number.isFinite(msg.damage) && msg.damage > 0) player1.damage(Math.min(100, msg.damage));
    } else if (msg.type === 'enemyHit' && isNetCoop() && netIsHost && player2.alive) {
        const enemy = enemies.find(e => e.userData.networkId === msg.id);
        if (enemy && Number.isFinite(msg.damage) && msg.damage > 0) {
            damageNetEnemy(enemy, Math.min(msg.damage, 100), player2);
            netSend({ type: 'hitConfirm', headshot: msg.damage === 100 });
        }
    } else if (msg.type === 'baseRepair' && netIsHost && isNetCoop() && player2.alive) {
        healBase(25);
    } else if (msg.type === 'world' && isNetCoop() && !netIsHost) {
        receiveNetWorld(msg);
    } else if (msg.type === 'waveStart' && isNetCoop() && !netIsHost && msg.wave === netMatch.wave + 1) {
        beginNetWave(msg.wave);
    } else if (msg.type === 'shot' && gameState === 'playing') {
        receiveNetShot(msg);
    } else if (msg.type === 'shotSound' && gameState === 'playing') {
        const now = performance.now();
        if (Object.hasOwn(shotEffects, msg.weapon) && now >= (player2.nextShotSound || 0)) {
            player2.nextShotSound = now + 30;
            weaponSound(msg.weapon, player2.camera.position);
        }
    } else if (msg.type === 'explosion' && [msg.x, msg.y, msg.z, msg.radius].every(Number.isFinite) && msg.radius > 0 && msg.radius <= 30) {
        const point = new THREE.Vector3(msg.x, msg.y, msg.z);
        if (msg.radius === GRENADE_BLAST_RADIUS) spawnGrenadeFireEffect(point, msg.radius);
        window.spawnExplosionEffect(point, 0xff6600, msg.radius);
        explosionSound(point);
    } else if (msg.type === 'mazeShift' && currentMapId === 'shifting_maze' && !netIsHost) {
        receiveMazeShift(msg.shifts);
    } else if (msg.type === 'wall' && !isNetCoop() && !netIsHost) {
        createNetWall(msg.id, msg.x, msg.z, msg.w, msg.h, msg.d, msg.rotY);
    } else if (msg.type === 'wallDestroyed' && !isNetCoop()) {
        const w = walls.find(w => w.userData?.netId === msg.id);
        if (w) {
            spawnParticles(w.position, 0xff6600, 25);
            scene.remove(w);
            walls.splice(walls.indexOf(w), 1);
            w.geometry.dispose();
            w.material.dispose();
        }
    }
}

// Reproduce visuals only: remote rockets must never run local damage physics.
function receiveNetShot(msg) {
    const weapon = weapons.find(w => w.key === msg.weapon);
    const validPoint = p => Array.isArray(p) && p.length === 3 && p.every(v => Number.isFinite(v) && Math.abs(v) <= 10000);
    if (!weapon || weapon.isDesignator || !validPoint(msg.start) || !Array.isArray(msg.ends) ||
        msg.ends.length < 1 || msg.ends.length > (weapon.pellets || 1) || !msg.ends.every(validPoint)) return;
    const start = new THREE.Vector3().fromArray(msg.start);
    const ends = msg.ends.map(p => new THREE.Vector3().fromArray(p));
    if (ends.some(end => end.distanceTo(start) > weapon.range + 5)) return;
    const now = performance.now();
    if (now < (player2.nextShotEffect || 0)) return;
    player2.nextShotEffect = now + 30;
    player2.lastShot = now / 1000;
    weaponSound(weapon.key, start);
    spawnImpactSpark(start, weapon.tracerColor, .06);
    for (const end of ends) spawnTracer(start, end, weapon.tracerColor, weapon.tracerThickness, weapon.bulletSpeed);
}

function startNetPlay(settings) {
    initAudio();
    playGameMusic();
    networkScreen.classList.add('menu-hidden');
    mainMenu.classList.add('menu-hidden');
    gameMode = 'netplay';
    setGameState('playing');
    deathScreen.style.display = 'none';
    tutorialText.style.display = 'none';
    netMatch = {
        ...settings, epoch: 0, phase: 'active', scores: [0, 0], round: 1,
        stages: getNetStages(settings), stage: 0, wave: 0, cleared: 0, enemyId: 0,
        markers: []
    };
    resetArenaForModeSwitch();
    setupNetModels();
    hud2.style.display = 'none';
    if (isNetCoop()) beginNetStage(0);
    else {
        applyMap(settings.mapId);
        beginNetRound();
    }
    if (navigator.userActivation?.isActive) captureGamePointer();
}


function isNetCoop() {
    return gameMode === 'netplay' && netMatch !== null && netMatch.mode !== 'duel';
}

function isBaseDefense() {
    return gameMode === 'basedefense' || (isNetCoop() && netMatch.stages[netMatch.stage].defense);
}

function getNetStages(settings) {
    if (settings.mode === 'campaign') return [
        { map: 'city', waves: 1 },
        { map: 'castle', waves: 2, defense: true },
        { map: 'ruins', waves: 2 }
    ];
    if (settings.mode === 'defense') return [{ map: 'castle', waves: 5, defense: true }];
    return [{ map: settings.mapId, waves: 0 }];
}

function netLocalSeat() {
    return netIsHost ? 0 : 1;
}

function netScoreLine() {
    const seat = netLocalSeat();
    return t('net_round_score', netMatch.round, netMatch.rounds, netMatch.scores[seat], netMatch.scores[1 - seat]);
}

function updateNetMatchHUD() {
    if (!netMatch || netMatch.phase === 'finished') return;
    if (isNetCoop()) {
        const stage = netMatch.stages[netMatch.stage];
        const remaining = netIsHost ? enemies.length + netMatch.pending : netMatch.remaining;
        const wave = t('net_wave_progress', netMatch.wave, stage.waves, remaining);
        const mission = netMatch.mode === 'campaign'
            ? t('net_mission_progress', netMatch.stage + 1, netMatch.stages.length, mapDisplayName(stage.map)) + ' · '
            : '';
        netMatchHUD.textContent = mission + wave + (player1.alive ? '' : ' · ' + t('net_wait_revive'));
    } else {
        const waiting = netMatch.phase === 'between' ? ' · ' + t(netMatch.roundResult) : '';
        netMatchHUD.textContent = netScoreLine() + waiting;
    }
    netMatchHUD.hidden = false;
}

function sendNetPlayerState() {
    netSend({
        type: 'state', animation: player1.model?.userData.animation || 'idle', x: player1.camera.position.x, y: player1.camera.position.y, z: player1.camera.position.z,
        yaw: player1.yaw, pitch: player1.pitch, weaponIndex: player1.weaponIndex,
        health: player1.health, alive: player1.alive
    });
}

function netSpawnPoint(seat) {
    const second = seat === 1;
    if (isBaseDefense()) return { x: second ? -5 : 5, z: 15, rotation: 0 };
    if (isNetCoop() || currentMapId === 'shifting_maze' || terrainSites[currentMapId] ||
        indoorArenas[currentMapId] || currentMapId === 'city' || currentMapId === 'roofs' ||
        skyLayouts[currentMapId] || currentMapId === 'forest' || currentMapId === 'skyscraper') {
        return getPlayerSpawn(second);
    }
    return { x: 0, z: second ? -12 : 12, rotation: second ? Math.PI : 0 };
}

function respawnNetPlayer(player, seat) {
    player.respawn();
    player.reloading = false;
    player.setReloadProgress(0);
    if (player.hud.reloadBar) player.hud.reloadBar.style.opacity = 0;
    const spawn = netSpawnPoint(seat);
    const ground = terrainHeight(spawn.x, spawn.z, 0);
    player.camera.position.set(spawn.x, Math.max(0, ground) + player.height, spawn.z);
    player.yaw = spawn.rotation;
}

function beginNetRound() {
    const completed = netMatch.scores[0] + netMatch.scores[1];
    const seat = netLocalSeat();
    netMatch.epoch++;
    netMatch.phase = 'active';
    netMatch.round = completed + 1;
    clearArenaCombat();
    respawnNetPlayer(player1, seat);
    respawnNetPlayer(player2, 1 - seat);
    player1.kills = netMatch.scores[seat];
    player2.kills = netMatch.scores[1 - seat];
    player1.updateHUD();
    player2.updateHUD();
    updatePlayerModels();
    netWallIdCounter = 0;
    if (netIsHost) for (let i = 0; i < 8; i++) netSpawnWall();
    lastWallSpawn = lastCrateSpawn = performance.now() / 1000;
    lastNetSend = 0;
    updateNetMatchHUD();
}

function checkNetDeaths() {
    const match = netMatch;
    if (!match || match.phase !== 'active') return;
    if (isNetCoop()) {
        if (!player1.alive && !player2.alive) finishNetMatch('team');
        return;
    }
    if (match.deathTimer || (player1.alive && player2.alive)) return;
    match.deathTimer = setTimeout(() => {
        if (netMatch !== match || match.phase !== 'active') return;
        match.deathTimer = null;
        const winner = player1.alive ? 0 : player2.alive ? 1 : -1;
        netSend({ type: 'roundEnd', winner });
        applyNetRoundResult(winner);
        if (match.scores[0] + match.scores[1] >= match.rounds) {
            finishNetMatch('duel');
            return;
        }
        match.roundTimer = setTimeout(() => {
            if (netMatch !== match || match.phase !== 'between') return;
            netSend({ type: 'roundStart' });
            beginNetRound();
        }, 2200);
    }, 350);
}

function applyNetRoundResult(winner) {
    if (netMatch.phase !== 'active' || ![-1, 0, 1].includes(winner)) return;
    netMatch.phase = 'between';
    if (winner !== -1) netMatch.scores[winner]++;
    const seat = netLocalSeat();
    netMatch.roundResult = winner === -1 ? 'net_round_draw' : winner === seat ? 'net_round_won' : 'net_round_lost';
    player1.kills = netMatch.scores[seat];
    player2.kills = netMatch.scores[1 - seat];
    player1.updateHUD();
    player2.updateHUD();
    updateNetMatchHUD();
}

function finishNetMatch(result, notify = true) {
    if (!netMatch || netMatch.phase === 'finished') return;
    if (notify) netSend({ type: 'result', result, cleared: netMatch.cleared, base: baseHealth });
    netMatch.phase = 'finished';
    setGameState('menu');
    stopAllMusic();
    document.exitPointerLock?.();
    pauseMenu.classList.add('menu-hidden');
    settingsScreen.classList.add('menu-hidden');
    netMatchHUD.hidden = true;
    announceEl.style.display = 'none';
    let title;
    let details;
    if (result === 'duel') {
        const seat = netLocalSeat();
        const own = netMatch.scores[seat], other = netMatch.scores[1 - seat];
        title = own > other ? 'net_match_won' : own < other ? 'net_match_lost' : 'net_match_draw';
        details = netScoreLine();
    } else {
        title = ({ base: 'death_title_base', campaign: 'campaign_complete', defense: 'net_defense_won' })[result] || 'net_team_lost';
        details = t('net_completed_waves', netMatch.cleared);
    }
    getEl('net-result-title').textContent = t(title);
    getEl('net-result-details').textContent = details;
    netResult.classList.remove('menu-hidden');
}

function renderNetView() {
    if (player1.alive || !player2.alive) {
        renderPlayerView(player1);
        return;
    }
    const model = player2.model;
    if (model) model.visible = false;
    camera2.aspect = gameView.clientWidth / gameView.clientHeight;
    camera2.updateProjectionMatrix();
    camera2.rotation.set(player2.pitch, player2.yaw, 0, 'YXZ');
    renderPlayerView(player2);
    if (model) model.visible = true;
}

function nearestNetPlayer(position) {
    if (!player2.alive) return player1;
    if (!player1.alive) return player2;
    return position.distanceToSquared(player1.camera.position) <= position.distanceToSquared(player2.camera.position)
        ? player1 : player2;
}

function beginNetStage(index) {
    const stage = netMatch.stages[index];
    netMatch.stage = index;
    netMatch.wave = 0;
    clearNetMarkers();
    clearArenaCombat();
    applyMap(stage.map);
    if (stage.defense) {
        baseObject = createBaseObject();
        baseLabelEl.style.display = baseHealthEl.style.display = 'block';
        updateBaseHUD();
    }
    respawnNetPlayer(player1, netLocalSeat());
    respawnNetPlayer(player2, 1 - netLocalSeat());
    player1.kills = 0;
    player1.updateHUD();
    updatePlayerModels();
    beginNetWave(1);
}

function beginNetWave(wave) {
    netMatch.epoch++;
    netMatch.wave = wave;
    netMatch.pending = Math.min(7 + wave * 2 + netMatch.stage * 3, 32);
    netMatch.remaining = netMatch.pending;
    netMatch.nextSpawn = performance.now() / 1000 + 1;
    netMatch.nextWave = null;
    player1.wave = wave;
    if (wave1) wave1.textContent = wave;
    if (!player1.alive) respawnNetPlayer(player1, netLocalSeat());
    if (!player2.alive) respawnNetPlayer(player2, 1 - netLocalSeat());
    if (wave > 1) {
        player1.heal(25);
        player1.reserve += 45;
        player1.updateHUD();
    }
    lastNetSend = 0;
    updateEnemyCount();
    updateNetMatchHUD();
}

function tickNetCoop(now) {
    const match = netMatch;
    const stage = match.stages[match.stage];
    if (match.pending > 0) {
        if (now >= match.nextSpawn && enemies.length < 16) {
            match.nextSpawn = now + .65;
            const special = match.pending % (stage.defense ? 5 : 3) === 0 ? 'sniper' : null;
            if (spawnEnemy(false, special) !== false) match.pending--;
        }
        return;
    }
    if (enemies.length > 0) return;
    if (match.nextWave === null) {
        match.cleared++;
        match.nextWave = now + 3;
    }
    if (now < match.nextWave) return;
    if (stage.waves && match.wave >= stage.waves) {
        const next = match.stage + 1;
        if (!match.stages[next]) finishNetMatch(match.mode);
        else {
            netSend({ type: 'stageStart', stage: next });
            beginNetStage(next);
        }
    } else {
        netSend({ type: 'waveStart', wave: match.wave + 1 });
        beginNetWave(match.wave + 1);
    }
}

function damageNetEnemy(enemy, damage, attacker = player1) {
    if (netMatch.phase !== 'active' || !attacker.alive || damage <= 0) return;
    if (!netIsHost) {
        netSend({ type: 'enemyHit', id: enemy.userData.networkId, damage });
        return;
    }
    enemy.userData.health -= damage;
    if (enemy.userData.health <= 0) killEnemy(enemy);
    else applyEnemyDamageColor(enemy);
}

function netVector(position) {
    return position.toArray().map(value => Math.round(value * 100) / 100);
}

function sendNetWorld(now) {
    const match = netMatch;
    netSend({
        type: 'world', cleared: match.cleared, remaining: enemies.length + match.pending, base: baseHealth,
        countdown: match.nextWave ? Math.max(1, Math.ceil(match.nextWave - now)) : 0,
        enemies: enemies.map(e => [
            e.userData.networkId, Number(!!e.userData.isSniper), ...netVector(e.position),
            Math.round(e.rotation.y * 100) / 100, e.userData.health, e.userData.laser?.visible
                ? Math.round(e.userData.laser.scale.y * 100) / 100 : 0
        ]),
        bullets: enemyBullets.map(b => netVector(b.position))
    });
    updateEnemyCount();
    updateNetMatchHUD();
    if (match.nextWave) netMatchHUD.textContent += ' · ' + t('next_wave_in', Math.max(1, Math.ceil(match.nextWave - now)));
}

function receiveNetWorld(msg) {
    if (!Array.isArray(msg.enemies) || msg.enemies.length > 16 ||
        !Array.isArray(msg.bullets) || msg.bullets.length > MAX_ENEMY_BULLETS) return;
    const seen = new Set();
    for (const entry of msg.enemies) {
        if (!Array.isArray(entry) || entry.length !== 8 || !entry.every(Number.isFinite)) continue;
        const [id, sniper, x, y, z, yaw, health, laser] = entry;
        seen.add(id);
        let enemy = enemies.find(e => e.userData.networkId === id);
        if (!enemy) {
            spawnEnemy(false, sniper ? 'sniper' : null, null, { position: new THREE.Vector3(x, 0, z) });
            enemy = enemies[enemies.length - 1];
            enemy.userData.networkId = id;
        }
        enemy.position.set(x, y, z);
        enemy.rotation.y = yaw;
        if (enemy.userData.laser) {
            enemy.userData.laser.visible = laser > 0;
            enemy.userData.laser.scale.y = laser;
            enemy.userData.laser.position.z = laser * 10;
        }
        if (enemy.userData.health !== health) {
            enemy.userData.health = health;
            applyEnemyDamageColor(enemy);
        }
    }
    for (let i = enemies.length - 1; i >= 0; i--) {
        const enemy = enemies[i];
        if (seen.has(enemy.userData.networkId)) continue;
        playEffect('enemy-death', .33, enemy.position);
        spawnParticles(enemy.position, 0xff4444, 10);
        dropAmmo(enemy.position);
        if (enemy.userData.networkId % 4 === 0) dropHealth(enemy.position);
        scene.remove(enemy);
        enemies.splice(i, 1);
    }
    syncNetMarkers(msg.bullets);
    netMatch.cleared = msg.cleared;
    netMatch.remaining = msg.remaining;
    if (baseObject && Number.isFinite(msg.base)) {
        baseHealth = msg.base;
        updateBaseHUD();
    }
    updateEnemyCount();
    updateNetMatchHUD();
    if (msg.countdown) netMatchHUD.textContent += ' · ' + t('next_wave_in', msg.countdown);
}

const netMarkerGeometry = new THREE.SphereGeometry(.11, 4, 4);
const netMarkerMaterial = new THREE.MeshBasicMaterial({ color: 0xffb664 });

function syncNetMarkers(positions) {
    const markers = netMatch.markers;
    while (markers.length > positions.length) markers.pop().removeFromParent();
    positions.forEach((position, index) => {
        if (!Array.isArray(position) || position.length !== 3 || !position.every(Number.isFinite)) return;
        if (!markers[index]) {
            markers[index] = new THREE.Mesh(netMarkerGeometry, netMarkerMaterial);
            scene.add(markers[index]);
        }
        markers[index].position.fromArray(position);
    });
}

function clearNetMarkers() {
    netMatch.markers.forEach(marker => marker.removeFromParent());
    netMatch.markers.length = 0;
}

function validateLevel(data) {
    if (!data || typeof data !== 'object') throw new Error(t('err_json_root'));
    if (!data.playerSpawn || !Number.isFinite(data.playerSpawn.x) || !Number.isFinite(data.playerSpawn.z)) {
        throw new Error(t('err_player_spawn'));
    }
    if (!Array.isArray(data.enemySpawns) || data.enemySpawns.length === 0) {
        throw new Error(t('err_enemy_spawns'));
    }
    if (!Array.isArray(data.walls)) throw new Error(t('err_walls_array'));
    const validPoint = point => point && Number.isFinite(point.x) && Number.isFinite(point.z);
    if (!data.enemySpawns.every(validPoint)) throw new Error(t('err_enemy_coords'));
    if (!data.walls.every(wall => validPoint(wall) && Number.isFinite(wall.width) && Number.isFinite(wall.depth) && Number.isFinite(wall.height))) {
        throw new Error(t('err_wall_fields'));
    }
    return data;
}

// Пытается подгрузить level.json (необязательный внешний файл с геометрией арены).
// Если его нет, он повреждён или сервер отдал ошибку — тихо откатываемся на
// встроенный DEFAULT_LEVEL_DATA, так что "Кампания" (как и все остальные режимы)
// всегда может запуститься без каких-либо внешних файлов.
async function loadLevelData() {
    if (levelData) return levelData;
    try {
        const response = await fetch('level.json', { cache: 'no-store' });
        if (!response.ok) throw new Error(t('err_http_notfound', response.status));
        levelData = validateLevel(await response.json());
        levelLoadError = null;
    } catch (error) {
        console.warn('level.json недоступен — используется встроенный запасной уровень:', error);
        levelLoadError = error;
        levelData = JSON.parse(JSON.stringify(DEFAULT_LEVEL_DATA));
    }
    return levelData;
}

async function bootGame() {
    // Подгружаем данные уровня заранее (внешний level.json или встроенный запасной
    // вариант) — это не блокирует запуск игры и не мешает ни одному режиму.
    await Promise.all([
        loadLevelData(),
        typeof loadPlayerModelAsset === 'function' ? loadPlayerModelAsset() : Promise.resolve(),
        typeof EnemyModels !== 'undefined' ? EnemyModels.load() : Promise.resolve(),
        Promise.race([
            yandexPlayerInitialization,
            new Promise(resolve => setTimeout(resolve, 3000))
        ])
    ]);
    applyLanguage();
    showMenu();
    requestAnimationFrame(animate);
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

async function main() {
    try {
        await initYandexSDK();
    } catch (e) {
        console.error("Failed to initialize Yandex SDK", e);
    }

    await bootGame();
    await waitForSplashToBecomeInteractive();
    notifyYandexGameReady();
}

// Campaign operation and compact training share scene ownership and game-time updates.
const operationCopy = {
    ru: {
        play:'Играть · Кампания', continue:'Продолжить кампанию', missions:'Открытые миссии', modes:'Другие режимы',
        modesHint:'Выживание — волны · Вторжение — захват · Защита — удержание базы · Сеть — игра вдвоём',
        intro:'Город: восстановить питание', clear:'Зачистить подход к генератору', generator:'Включить генератор',
        route:'Добраться до передатчика', routeHint:'Прямо по бульвару — щит и снайпер. Через тоннель — стрелки и камикадзе.',
        relay:'Включить передатчик', hold:'Удерживать передатчик', evac:'Добраться до эвакуации', evacClear:'Защитить эвакуацию',
        use:'E / Действие', powered:'Питание восстановлено. Маяки включены.', transmitting:'Передатчик работает. Держитесь в радиусе 9 м.',
        outside:'Вернитесь к передатчику: прогресс сохранён', upgrade:'Выберите усиление на эту операцию',
        armor:'Бронепластины · на 15% меньше входящего урона', reload:'Быстрая перезарядка · на 30% быстрее',
        supply:'Боезапас · +120 патронов при выборе и на каждом этапе, до 360', heal:'Полевой ремонт · +35 здоровья сразу и после следующих зачисток',
        victory:'Операция завершена', next:'Следующая миссия', repeat:'Повторить операцию', menu:'Главное меню',
        time:'Время', kills:'Убийства', accuracy:'Попадания / выстрелы', optional:'Обходной маршрут', yes:'пройден', no:'не пройден', best:'Личный рекорд',
        combatTip:'Используйте укрытия. Обходите щит сбоку, при лазере снайпера смените позицию.',
        fallTip:'Следите за краем площадки и планируйте приземление.', skip:'Пропустить обучение', again:'Повторить обучение', advanced:'Тренировка с боссом',
        move:'Дойдите до голубого маяка', jump:'Перепрыгните барьер и приземлитесь у следующего маяка',
        target:'Уничтожьте неподвижную мишень', reloadStep:'Завершите перезарядку · R / Зарядить', interact:'Активируйте пульт · E / Действие',
        flank:'Обойдите щитоносца и уничтожьте его сбоку или сзади', done:'Обучение пройдено. Можно вернуться в меню или потренироваться с боссом.',
        trainingOptions:'Esc — пропуск, повтор и тренировка с боссом', trainingOptionsTouch:'Пауза — пропуск, повтор и тренировка с боссом',
        stepDone:'Выполнено', enemies:'Враги', remaining:'Осталось устранить', wave:'Волна', boss:'Устранить угрозу', survive:'Продержаться', meters:'м', seconds:'с'
    },
    en: {
        play:'Play · Campaign', continue:'Continue campaign', missions:'Unlocked missions', modes:'Other modes',
        modesHint:'Survival — waves · Invasion — capture · Defense — protect the base · Network — two players',
        intro:'City: restore power', clear:'Clear the generator approach', generator:'Activate generator',
        route:'Reach the transmitter', routeHint:'Boulevard: shield and sniper. Tunnel detour: riflemen and kamikazes.',
        relay:'Activate transmitter', hold:'Hold the transmitter', evac:'Reach evacuation', evacClear:'Secure evacuation',
        use:'E / Use', powered:'Power restored. Beacons online.', transmitting:'Transmitting. Stay within 9 m.',
        outside:'Return to transmitter: progress is saved', upgrade:'Choose an upgrade for this operation',
        armor:'Armor plates · 15% less incoming damage', reload:'Quick reload · reload 30% faster',
        supply:'Ammo kit · +120 reserve now and at each stage, up to 360', heal:'Field repairs · +35 health now and after subsequent clearances',
        victory:'Operation complete', next:'Next mission', repeat:'Replay operation', menu:'Main menu',
        time:'Time', kills:'Kills', accuracy:'Hits / shots', optional:'Tunnel detour', yes:'completed', no:'not completed', best:'Personal best',
        combatTip:'Use cover. Flank shields and change position when you see a sniper laser.',
        fallTip:'Watch platform edges and plan your landing.', skip:'Skip training', again:'Repeat training', advanced:'Boss practice',
        move:'Reach the cyan beacon', jump:'Jump over the barrier and land at the next beacon',
        target:'Destroy the stationary target', reloadStep:'Complete a reload · R / Reload', interact:'Activate the console · E / Use',
        flank:'Flank the shieldbearer and eliminate it from the side or rear', done:'Training complete. Return to the menu or try boss practice.',
        trainingOptions:'Esc — skip, replay or boss practice', trainingOptionsTouch:'Pause — skip, replay or boss practice',
        stepDone:'Completed', enemies:'Enemies', remaining:'Enemies remaining', wave:'Wave', boss:'Eliminate the threat', survive:'Survive', meters:'m', seconds:'s'
    }
};
function opText(key) { return (operationCopy[currentLang] || operationCopy.en)[key] || key; }
let operation = null, trainingRoute = null;
let sessionEpoch=0;
const sessionTimers=new Set(), gameTasks=[];
function sessionTimeout(callback, delay) {
    const epoch=sessionEpoch;
    const id=setTimeout(()=>{sessionTimers.delete(id); if(epoch===sessionEpoch) callback();},delay);
    sessionTimers.add(id); return id;
}
function scheduleGameTask(callback, seconds) {gameTasks.push({callback,left:seconds});}
const sessionObjects = new Set();
const campaignProgressKey = 'arena.campaign.v1';
function readCampaignProgress() {
    let p = {};
    try {
        p = JSON.parse(localStorage.getItem(campaignProgressKey)) || {};
        const legacy=JSON.parse(localStorage.getItem('arena.achievements.v1'));
        if(Array.isArray(legacy?.unlocked) && ['campaign','hard','protocol'].some(id=>
            legacy.unlocked.includes(achievementNames[id]) || legacy.unlocked.includes(id))) {
            p.unlocked=campaignMissions.length-1; p.complete=true;
        }
    } catch {}
    const clamp = v => Number.isInteger(v) ? Math.max(0, Math.min(10, v)) : 0;
    return { current:clamp(p.current), unlocked:Math.max(clamp(p.unlocked), clamp(p.current)), complete:p.complete === true };
}
function saveCampaignProgress(index, complete = false) {
    const old = readCampaignProgress();
    try { localStorage.setItem(campaignProgressKey, JSON.stringify({current:index, unlocked:Math.max(old.unlocked,index), complete:old.complete || complete})); } catch {}
    refreshCampaignMenu();
    scheduleYandexPlayerProgressSave();
}
function refreshCampaignMenu() {
    const p = readCampaignProgress();
    btnCampaign.textContent = opText(p.current || p.unlocked ? 'continue' : 'play');
    getEl('mode-description').textContent = opText('modesHint');
    getEl('other-modes-title').textContent = opText('modes');
    getEl('mission-label').textContent = opText('missions');
    getEl('campaign-launch').setAttribute('aria-label', opText('play'));
    const select = getEl('campaign-select');
    select.replaceChildren();
    for (let i=0;i<=p.unlocked;i++) {
        const o = document.createElement('option'); o.value=i;
        o.textContent = getMissionName(i);
        select.append(o);
    }
    select.value = p.current;
    for (const [id,key] of [['training-skip','skip'],['training-again','again'],['training-advanced','advanced']]) getEl(id).textContent=opText(key);
}
function ownedMesh(geometry, material, x,y,z) {
    const m = new THREE.Mesh(geometry,material); m.position.set(x,y,z); scene.add(m); sessionObjects.add(m); return m;
}
// Original procedural props: shared canvas textures, individual disposable model parts.
// No external models or texture downloads are needed.
const operationPropTextures=new Map();
function operationPropTexture(kind) {
    if(operationPropTextures.has(kind)) return operationPropTextures.get(kind);
    const canvas=document.createElement('canvas'); canvas.width=canvas.height=256;
    const ctx=canvas.getContext('2d');
    if(kind==='hazard') {
        ctx.fillStyle='#d9ad39'; ctx.fillRect(0,0,256,256);
        ctx.fillStyle='#1d282c';
        for(let x=-256;x<512;x+=64) {ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+32,0);ctx.lineTo(x+288,256);ctx.lineTo(x+256,256);ctx.fill();}
    } else if(kind==='screen') {
        ctx.fillStyle='#071d27';ctx.fillRect(0,0,256,256);
        ctx.strokeStyle='#174451';ctx.lineWidth=1;
        for(let i=0;i<256;i+=16) {ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,256);ctx.moveTo(0,i);ctx.lineTo(256,i);ctx.stroke();}
        ctx.strokeStyle='#a5fff0';ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(12,178);
        for(let x=12;x<245;x+=8) ctx.lineTo(x,178-Math.sin(x*.09)*16);ctx.stroke();
        ctx.fillStyle='#8effdf';
        for(let i=0;i<5;i++)ctx.fillRect(20+i*43,216-i*5,26,10+i*5);
        ctx.beginPath();ctx.moveTo(138,24);ctx.lineTo(100,91);ctx.lineTo(126,91);ctx.lineTo(112,140);ctx.lineTo(161,69);ctx.lineTo(135,69);ctx.closePath();ctx.fill();
    } else {
        ctx.fillStyle='#687779';ctx.fillRect(0,0,256,256);
        let seed=127;
        for(let i=0;i<2600;i++) {seed=(seed*1664525+1013904223)>>>0; const x=seed%256; seed=(seed*1664525+1013904223)>>>0;
            ctx.fillStyle=i%2?'#ffffff0d':'#00000012';ctx.fillRect(x,seed%256,1+(i%7),1);}
        ctx.strokeStyle='#28383c';ctx.lineWidth=4;ctx.strokeRect(4,4,248,248);ctx.strokeRect(18,18,220,220);
        for(const x of [12,244]) for(const y of [12,244]) {ctx.fillStyle='#b9c9c7';ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fill();ctx.fillStyle='#26373a';ctx.fillRect(x-2,y-1,4,2);}
        ctx.fillStyle='#233237';for(let i=0;i<6;i++)ctx.fillRect(65,150+i*9,126,4);
    }
    const texture=new THREE.CanvasTexture(canvas); texture.colorSpace=THREE.SRGBColorSpace;
    texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
    operationPropTextures.set(kind,texture);return texture;
}
function beacon(x,z,y=0,kind='beacon') {
    const root=new THREE.Group();root.name='operation-'+kind;root.position.set(x,y+1,z);
    root.userData.propKind=kind;root.userData.statusMaterials=[];root.userData.fanBlades=[];scene.add(root);sessionObjects.add(root);
    const material=(color,texture=null,metalness=.6)=>new THREE.MeshStandardMaterial({color,map:texture?operationPropTexture(texture):null,roughness:.65,metalness});
    const steel=gameSurfaceTextures.apply(material(0xbacccc), 'metal', 2), dark=gameSurfaceTextures.apply(material(0x35434a), 'metal', 2), yellow=material(0xffffff,'hazard');
    const glow=new THREE.MeshStandardMaterial({color:0xffc15a,emissive:0xff9a27,emissiveIntensity:1.8,roughness:.3});
    root.userData.statusMaterials.push(glow);
    const hologram=new THREE.MeshStandardMaterial({color:0x67fff0,emissive:0x27ccb9,emissiveIntensity:1.7,transparent:true,opacity:.65,depthWrite:false,roughness:.2});
    const add=(geometry,mat,px,py,pz,rx=0,ry=0,rz=0)=>{
        const mesh=new THREE.Mesh(geometry,mat);mesh.position.set(px,py,pz);mesh.rotation.set(rx,ry,rz);
        mesh.castShadow=mat!==hologram && mat!==glow;mesh.receiveShadow=mesh.castShadow;root.add(mesh);return mesh;
    };
    const box=(w,h,d,mat,px,py,pz,rz=0)=>add(new THREE.BoxGeometry(w,h,d),mat,px,py,pz,0,0,rz);
    const cylinder=(r1,r2,h,mat,px,py,pz,rx=0)=>add(new THREE.CylinderGeometry(r1,r2,h,16),mat,px,py,pz,rx);
    const screen=(px,py,pz,w=.64,h=.43)=>{
        box(w+.12,h+.12,.1,dark,px,py,pz);
        const display=new THREE.MeshStandardMaterial({map:operationPropTexture('screen'),color:0xffffff,emissive:0x46dfb7,emissiveMap:operationPropTexture('screen'),emissiveIntensity:.75,roughness:.35});
        add(new THREE.PlaneGeometry(w,h),display,px,py,pz+.056);root.userData.statusMaterials.push(display);
    };
    if(kind==='generator') {
        box(2.5,.22,1.7,dark,0,-.89,0);box(2.15,1.25,1.35,steel,0,-.14,0);
        box(2.22,.19,1.42,yellow,0,.57,0);
        for(const a of [-1,1]) for(const b of [-1,1]) {
            cylinder(.07,.07,1.75,dark,a*1.17,-.1,b*.76);
            box(.35,.15,.4,steel,a*.9,-.9,b*.62);
        }
        for(const a of [-.57,.57]) {
            cylinder(.36,.36,.1,dark,a,-.2,.72,Math.PI/2);
            add(new THREE.TorusGeometry(.29,.035,6,20),steel,a,-.2,.79);
            for(let i=0;i<4;i++) root.userData.fanBlades.push(box(.48,.045,.03,steel,a,-.2,.8,Math.PI/4+i*Math.PI/4));
        }
        screen(.62,.27,.73,.6,.35);
        cylinder(.12,.12,.65,dark,-.72,.88,-.43);
        cylinder(.18,.18,.1,steel,-.72,1.2,-.43);
        cylinder(.09,.09,.13,glow,-.92,.76,.53);
        box(.2,.15,.08,glow,-.75,.28,.74);
    } else if(kind==='transmitter') {
        box(1.7,.18,1.35,dark,0,-.91,0);box(1.25,1.1,.8,steel,0,-.27,.1);
        box(1.3,.12,.9,yellow,0,.34,.1);screen(0,-.15,.55,.72,.48);
        cylinder(.065,.09,1.7,steel,0,1.1,-.28);
        add(new THREE.LatheGeometry([new THREE.Vector2(0,-.15),new THREE.Vector2(.25,-.13),new THREE.Vector2(.55,-.02),new THREE.Vector2(.84,.23)],20),
            new THREE.MeshStandardMaterial({color:0xb5c6c6,metalness:.8,roughness:.32,side:THREE.DoubleSide}),0,1.43,-.14,Math.PI/2-.35);
        cylinder(.035,.035,.75,dark,0,1.43,.2,Math.PI/2);
        cylinder(.12,.12,.12,glow,0,1.43,.57,Math.PI/2);
        for(const a of [-1,1]) box(.07,1.6,.07,steel,a*.55,-.24,-.35,a*.4);
        cylinder(.04,.04,1.3,dark,-.57,.85,.1);cylinder(.065,.065,.1,glow,-.57,1.53,.1);
    } else if(kind==='console') {
        box(1.45,.16,1.1,dark,0,-.92,0);box(.6,1.1,.6,steel,0,-.33,0);
        box(1.3,.6,.65,steel,0,.37,0);box(1.36,.1,.7,yellow,0,.02,0);
        screen(-.13,.4,.36,.65,.38);box(.18,.18,.09,glow,.47,.3,.38);
        box(.7,.08,.28,dark,-.1,.03,.44);
        for(let i=0;i<6;i++)box(.065,.02,.1,steel,-.35+i*.1,.08,.48);
    } else if(kind==='evac') {
        cylinder(1.75,1.8,.12,dark,0,-.93,0);
        add(new THREE.TorusGeometry(1.55,.09,6,40),yellow,0,-.83,0,Math.PI/2);
        box(1.4,.025,.22,hologram,0,-.85,0);box(.22,.025,1.4,hologram,0,-.85,0);
        for(const [a,b] of [[-1.25,-1.25],[1.25,-1.25],[-1.25,1.25],[1.25,1.25]]) {
            cylinder(.16,.22,.28,steel,a,-.77,b);cylinder(.08,.08,.68,dark,a,-.32,b);cylinder(.14,.14,.22,glow,a,.1,b);
        }
        cylinder(.6,.6,2.4,new THREE.MeshBasicMaterial({color:0x67ffe0,transparent:true,opacity:.09,depthWrite:false,side:THREE.DoubleSide}),0,.36,0);
        add(new THREE.ConeGeometry(.33,.55,4),hologram,0,2.05,0,Math.PI);
    } else {
        cylinder(.55,.7,.2,dark,0,-.9,0);cylinder(.5,.53,.12,yellow,0,-.74,0);
        cylinder(.12,.22,.55,steel,0,-.43,0);cylinder(.2,.2,.13,glow,0,-.1,0);
        add(new THREE.TorusGeometry(.4,.045,6,24),hologram,0,.32,0,Math.PI/2);
        add(new THREE.ConeGeometry(.24,.45,4),hologram,0,.85,0,Math.PI);
    }
    setOperationPropActive(root,kind==='beacon' || kind==='evac');
    const used=new Set();root.traverse(part=>{for(const mat of [].concat(part.material || []))used.add(mat);});
    for(const mat of [steel,dark,yellow,glow,hologram]) if(!used.has(mat))mat.dispose();
    return root;
}
function setOperationPropActive(prop,active=true) {
    prop.userData.active=active;
    if (prop.userData.propKind === 'generator' && currentMapId === 'city') setCityPower(active);
    for(const material of prop.userData.statusMaterials || []) {
        material.color.setHex(active?0x8cffe0:0xffce81);
        material.emissive.setHex(active?0x24dca8:0xff942f);
    }
}
function disposeSessionObjects() {
    const geometries=new Set(),materials=new Set();
    for (const m of sessionObjects) {
        m.removeFromParent();m.traverse(part=>{if(part.geometry)geometries.add(part.geometry);if(part.material)for(const mat of [].concat(part.material))materials.add(mat);});
    }
    geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
    sessionObjects.clear();
}
function clearOperation() {
    operation = null;
    disposeSessionObjects();
    getEl('operation-choice').hidden=true; getEl('operation-result').hidden=true;
    getEl('mission-objective').hidden=true;
}
function clearTrainingRoute() { trainingRoute=null; getEl('training-actions').hidden=true; }
function startOperation() {
    operation = {stage:'clear', elapsed:0, kills:0, shots:0, hits:0, perks:new Set(), choices:0, hold:0, wave:0, spawnLeft:0, queue:[], detour:false};
    operation.generator=beacon(9,8,0,'generator'); operation.transmitter=beacon(-9,-25,0,'transmitter'); operation.exit=beacon(9,42,0,'evac');
    operation.transmitter.visible=false; operation.exit.visible=false;
    operation.lights=[];
    for (const z of [-32,0,32]) {
        const light = new THREE.PointLight(0x70eaff,0,32); light.position.set(0,5,z); scene.add(light); sessionObjects.add(light); operation.lights.push(light);
    }
    operationEncounter([null,null,null,null], new THREE.Vector3(9,0,-8));
}
function operationEncounter(types, anchor) {
    operation.queue=types.slice(); operation.anchor=anchor; operation.spawnLeft=0;
    if (operation.perks.has('supply')) {player1.reserve=Math.min(360,player1.reserve+120); player1.updateHUD();}
}
function repairAfterClearance() {
    if (operation.perks.has('heal')) player1.heal(35);
}
function operationReward(next) {
    repairAfterClearance();
    operation.afterChoice=next;
    setGameState('paused'); document.exitPointerLock?.(); pauseAllMusic();
    const panel=getEl('operation-choice'); panel.replaceChildren(); panel.hidden=false;
    const title=document.createElement('h2'); title.textContent=opText('upgrade'); panel.append(title);
    for (const perk of ['armor','reload','supply','heal'].filter(p=>!operation.perks.has(p))) {
        const b=document.createElement('button'); b.className='menu-btn'; b.textContent=opText(perk);
        b.onclick=()=> {
            if (!operation || operation.perks.has(perk) || panel.hidden) return;
            operation.perks.add(perk); operation.choices++; panel.hidden=true;
            if(perk==='heal') repairAfterClearance();
            if(perk==='supply') {player1.reserve=Math.min(360,player1.reserve+120); player1.updateHUD();}
            const go=operation.afterChoice; operation.afterChoice=null;
            setGameState('playing'); captureGamePointer(); resumeGameMusic(); go();
        }; panel.append(b);
    }
    const leave=document.createElement('button'); leave.className='menu-btn'; leave.textContent=opText('menu'); leave.onclick=showMenu; panel.append(leave);
}
function useMissionDevice() {
    if(trainingRoute && trainingRoute.step===4 && player1.camera.position.distanceTo(trainingRoute.marker.position)<4) {
        trainingRoute.step=5; trainingRoute.marker.visible=false; trainingRoute.targetHit=false;
        setOperationPropActive(trainingRoute.console);
        spawnTrainingTarget('shield'); return true;
    }
    if(!operation) return false;
    const o=operation, p=player1.camera.position;
    if(o.stage==='generator' && p.distanceTo(o.generator.position)<4) {
        setOperationPropActive(o.generator); o.lights.forEach(l=>l.intensity=2.5);
        campaignStory.signal('power'); campaignStory.signal('recording');
        o.transmitter.visible=true; o.stage='route'; o.notice=opText('powered');
        o.routeChosen=null; return true;
    }
    if(o.stage==='relay' && p.distanceTo(o.transmitter.position)<4) {
        setOperationPropActive(o.transmitter);
        campaignStory.signal('relay');
        o.stage='hold'; o.notice=opText('transmitting');
        operationEncounter([null,null,'kamikaze','shield','sniper'],new THREE.Vector3(-9,0,-42)); return true;
    }
    return false;
}
function tickSession(dt) {
    missionProtectionUntil=Math.max(0,missionProtectionUntil-dt*1000);
    for(const task of [...gameTasks]) {
        task.left-=dt;
        if(task.left<=0) {gameTasks.splice(gameTasks.indexOf(task),1); task.callback();}
    }
    for(const marker of [...airstrikeMarkers]) {
        if(marker.userData.strikeLeft===undefined) continue;
        marker.userData.strikeLeft-=dt;
        if(marker.userData.strikeLeft<=0) { airstrikeMarkers.delete(marker); marker.removeFromParent(); explode(marker.userData.strikePoint,20,6); }
    }
    if(!operation || gameMode!=='campaign' || !player1.alive) return;
    const o=operation; o.elapsed+=dt;
    if(o.generator.userData.active) for(const blade of o.generator.userData.fanBlades) blade.rotation.z+=dt*4;
    const playerPos=player1.camera.position;
    if(o.stage==='route' && !o.routeChosen && (playerPos.y < -4 || playerPos.z<0)) {
        o.routeChosen=playerPos.y < -4 ? 'tunnel' : 'boulevard';
        operationEncounter(o.routeChosen==='tunnel' ? [null,'kamikaze',null,'kamikaze',null,'medic',null,null] : ['shield','sniper',null,null,'medic',null,'shield','sniper'],
            new THREE.Vector3(9,o.routeChosen==='tunnel'?-9:0,-15));
    }
    if(o.routeChosen==='tunnel' && playerPos.y>=0 && playerPos.z<-38) o.detour=true;
    o.spawnLeft-=dt;
    if(o.queue.length && o.spawnLeft<=0 && enemies.length<6) {
        const type=o.queue[0], a=o.anchor, boxes=getCollisionBoxes();
        // Boulevard/outer pavement positions avoid building interiors. Retry if obstructed or too close.
        const points=a.y < -4 ? [[0,14],[0,-14],[-16,14],[16,-14],[-32,0],[32,0]] : [[-9,a.z],[9,a.z],[-9,a.z-6],[9,a.z+6],[-9,40],[9,-42]];
        for(const [x,z] of points) {
            const pos=new THREE.Vector3(x,a.y || 0,z);
            if(Math.hypot(x-playerPos.x,z-playerPos.z)<10 || !spawnAreaIsClear(x,z,1,3,boxes,a.y || 0)) continue;
            const n=enemies.length; spawnEnemy(false,type,null,{position:pos});
            if(enemies.length>n) {
                if(type==='medic') {
                    const leader=enemies.find(e=>e!==enemies[n] && e.userData.isShielded) || enemies.find(e=>e!==enemies[n]);
                    if(leader) Object.assign(enemies[n].userData,{commander:leader,formationOffset:new THREE.Vector3(2.6,0,0),healTimer:3});
                }
                o.queue.shift(); o.spawnLeft=2.5; break;
            }
        }
    }
    const cleared=!o.queue.length && !enemies.length;
    if(o.stage==='clear' && cleared) operationReward(()=>{o.stage='generator';});
    else if(o.stage==='route' && o.routeChosen && cleared) operationReward(()=>{o.stage='relay';});
    else if(o.stage==='hold') {
        if(player1.camera.position.distanceTo(o.transmitter.position)<9) o.hold+=dt;
        if(cleared && (o.wave<3 || o.hold<75)) {
            o.wave++;
            operationEncounter(o.wave%2 ? ['shield','sniper',null,'medic',null] : [null,null,'kamikaze','kamikaze',null],new THREE.Vector3(-9,0,o.wave%2 ? 10 : -42));
        }
        if(o.hold>=75 && cleared && o.wave>=3) operationReward(()=>{
            o.stage='evac'; o.notice=''; o.exit.visible=true; setOperationPropActive(o.transmitter);
            campaignStory.signal('evac');
            operationEncounter([null,'shield','sniper',null,'kamikaze',null],new THREE.Vector3(9,0,28));
        });
    } else if(o.stage==='evac' && cleared) {
        if(!o.evacCleared) {o.evacCleared=true; repairAfterClearance();}
        if(player1.camera.position.distanceTo(o.exit.position)<4) finishOperation();
    }
}
function finishOperation() {
    const o=operation;
    if(!o || o.stage==='done') return;
    o.stage='done'; awards.win(); ghostRunner.checkpoint(0); ghostRunner.stop(); saveCampaignProgress(1);
    const key=`arena.operation.best.v1.${difficulty}.${Number(headshotOnlyMode)}`;
    let best=0; try{best=Number(localStorage.getItem(key))||0; if(!best || o.elapsed<best) {best=o.elapsed; localStorage.setItem(key,String(best));}}catch{}
    setGameState('menu'); document.exitPointerLock?.(); stopAllMusic();
    const panel=getEl('operation-result'); panel.replaceChildren(); panel.hidden=false;
    const h=document.createElement('h2'); h.textContent=opText('victory'); panel.append(h);
    const text=document.createElement('p'); text.style.whiteSpace='pre-line';
    text.textContent=`${opText('time')}: ${formatRunTime(o.elapsed)} · ${opText('kills')}: ${o.kills}`;
    if(o.accuracyAvailable!==false && o.shots) text.textContent+=`\n${opText('accuracy')}: ${o.hits} / ${o.shots} (${Math.round(o.hits/o.shots*100)}%)`;
    text.textContent+=`\n${opText('optional')}: ${opText(o.detour?'yes':'no')}\n${opText('best')}: ${formatRunTime(best || o.elapsed)}`; panel.append(text);
    const epilogue=document.createElement('p');epilogue.style.maxWidth='650px';
    epilogue.textContent=campaignStory.transcript(0,'outro');panel.append(epilogue);
    for(const [key,action] of [['next',()=>startCampaign(1,true)],['repeat',()=>startCampaign(0)],['menu',showMenu]]) {
        const b=document.createElement('button'); b.className='menu-btn'; b.textContent=opText(key); b.onclick=action; panel.append(b);
    }
}
function formatRunTime(seconds) {return `${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`;}
function updateMissionHUD() {
    updateEnemyCount();
    getEl('kills1').textContent=player1.kills;
    bossLabel.hidden = !bossLabel.textContent;
    for (const id of ['strikes1','detector1']) {
        const el=getEl(id); el.hidden=el.textContent==='0';
        if(el.previousElementSibling) el.previousElementSibling.hidden=el.hidden;
    }
    const wave=getEl('wave1'); wave.hidden=gameMode==='campaign' || gameMode==='tutorial';
    if(wave.previousElementSibling) wave.previousElementSibling.hidden=wave.hidden;
    const hud=getEl('mission-objective');
    hud.hidden=!['playing','paused'].includes(gameState) || !['campaign','solo','basedefense'].includes(gameMode);
    if(hud.hidden) return;
    let text='';
    if(operation) {
        const o=operation, station=['clear','generator'].includes(o.stage)?o.generator:o.stage==='evac'?o.exit:o.transmitter;
        const distance=Math.ceil(player1.camera.position.distanceTo(station.position));
        const name=o.stage==='clear'?'clear':o.stage==='hold'?'hold':o.stage==='evac' && (enemies.length || o.queue.length)?'evacClear':o.stage;
        text=getMissionName(0)+'\n'+opText(name);
        if(['clear','route','evac'].includes(o.stage)) text+=` · ${opText('remaining')}: ${enemies.length + o.queue.length}`;
        if(o.stage==='hold') text+=` · ${Math.min(75,Math.floor(o.hold))}/75 ${opText('seconds')}`;
        text+=`\n${distance} ${opText('meters')} · ${compassTo(station.position)}`;
        if(['generator','relay'].includes(o.stage) && distance<4) text+=' · '+opText('use');
        if(o.stage==='route') text+='\n'+opText('routeHint');
        if(o.stage==='hold' && distance>=9) text+='\n'+opText('outside');
        else if(o.notice) text+='\n'+o.notice;
    } else if(gameMode==='campaign') {
        const m=campaignMissions[campaignMission];
        if(!m) return;
        text=getMissionName(campaignMission)+'\n';
        text+=m.target==='survive'?`${opText('survive')}: ${Math.max(0,Math.ceil(m.timeLeft ?? m.time))} ${opText('seconds')}`:
            m.target==='boss'?`${opText('boss')} · ${opText('enemies')}: ${enemies.length}`:
            `${getMissionDescription(campaignMission)} · ${Math.min(player1.kills,m.count)}/${m.count}`;
    } else text=gameMode==='basedefense'?`${t('label_base')}: ${Math.ceil(baseHealth)} · ${opText('wave')}: ${player1.wave}`:
        `${opText('wave')}: ${player1.wave} · ${opText('remaining')}: ${enemies.length + Math.ceil(enemiesToSpawn)}`;
    hud.textContent=text;
}
function compassTo(pos) {
    const angle=Math.atan2(-(pos.x-player1.camera.position.x),-(pos.z-player1.camera.position.z))-player1.yaw;
    const a=Math.atan2(Math.sin(angle),Math.cos(angle));
    return Math.abs(a)<.45?'↑':Math.abs(a)>2.7?'↓':a>0?'←':'→';
}
function startTrainingRoute() {
    trainingRoute={step:0,target:null,targetHit:false,flanked:false,jumped:false, reloadSeen:false};
    player1.camera.position.set(0,player1.height,12); player1.yaw=0;
    trainingRoute.marker=beacon(0,6);
    trainingRoute.console=beacon(5,-4,0,'console'); trainingRoute.console.visible=false;
    createLevelWall({x:0,z:1,width:5,height:.65,depth:1});
    const barrier=walls[walls.length-1];barrier.material.map=operationPropTexture('hazard');barrier.material.color.setHex(0xffffff);
    for(const x of [-2,2]) ownedMesh(new THREE.BoxGeometry(.4,.12,1.6),new THREE.MeshStandardMaterial({color:0x26373e,metalness:.7,roughness:.6}),x,.06,1);
    getEl('training-actions').hidden=false;
}
function spawnTrainingTarget(type=null) {
    const n=enemies.length; spawnEnemy(false,type,null,{position:new THREE.Vector3(0,0,-12)});
    trainingRoute.target=enemies[n];
    if(trainingRoute.target) {trainingRoute.target.userData.trainingDummy=true; trainingRoute.target.rotation.y=0;}
}
function tickTrainingRoute(dt) {
    const r=trainingRoute; if(!r) { updateTrainingCombat(); appendTrainingGuide(); return; }
    const p=player1.camera.position, old=r.step;
    if(r.step===0 && p.distanceTo(r.marker.position)<3) {r.step=1; r.marker.position.set(0,1,-4);}
    else if(r.step===1) {
        if(!player1.onGround && p.y>player1.height+.35 && Math.abs(p.x)<3 && Math.abs(p.z-1)<3) r.jumped=true;
        if(r.jumped && player1.onGround && p.distanceTo(r.marker.position)<3) {r.step=2; r.marker.visible=false; spawnTrainingTarget();}
    } else if(r.step===2 && r.targetHit && !enemies.includes(r.target)) {r.step=3; r.reloadBaseline=player1.completedReloads || 0;}
    else if(r.step===3) {
        if((player1.completedReloads || 0)>r.reloadBaseline) {r.step=4; r.console.visible=true; r.marker.visible=false; r.marker.position.set(5,1,-4);}
    } else if(r.step===5 && r.targetHit && r.flanked && !enemies.includes(r.target)) r.step=6;
    else if(r.step===5 && r.targetHit && !enemies.includes(r.target)) {r.targetHit=false; spawnTrainingTarget('shield');}
    if(r.step!==old) {playEffect('pickup',.22); r.confirm=1.5;}
    r.confirm=Math.max(0,(r.confirm||0)-dt);
    tutorialText.style.display='block';
    tutorialText.textContent=`${Math.min(r.step+1,6)}/6 · ${opText(['move','jump','target','reloadStep','interact','flank','done'][r.step])}`;
    if(r.confirm>0) tutorialText.textContent+='\n✓ '+opText('stepDone');
    if(r.step<2 || r.step===4) tutorialText.textContent+=`\n${Math.ceil(p.distanceTo(r.marker.position))} ${opText('meters')} ${compassTo(r.marker.position)}`;
    appendTrainingGuide();
    if(player1.reserve<30) player1.reserve=60;
}
function appendTrainingGuide() {
    tutorialText.textContent+='\n'+opText(touchMode?'trainingOptionsTouch':'trainingOptions');
    const guide=trainingGuide[currentLang] || trainingGuide.ru;
    if(trainingPage>=0) tutorialText.textContent+='\n'+(currentLang==='en'?'Field guide':'Памятка')+` ${trainingPage+1}/${guide.length}\n`+guide[trainingPage];
}
getEl('campaign-launch').onclick=()=>startCampaign(Number(getEl('campaign-select').value));
getEl('training-skip').onclick=showMenu;
getEl('training-again').onclick=()=>btnTutorial.click();
getEl('training-advanced').onclick=()=>{
    clearArenaCombat(); disposeSessionObjects(); trainingRoute=null; player1.tutorialStep=8;
    setGameState('playing'); pauseMenu.classList.add('menu-hidden'); captureGamePointer(); resumeGameMusic();
};
const campaignStory = (()=>{
    const subtitle=getEl('story-subtitle'),preview=getEl('story-preview');
    const copy={
        ru:{close:'Закрыть · Esc',play:'Возобновить диалог',pause:'Пауза диалога',continue:'Продолжить к миссии',menu:'В главное меню',replay:'Повторить фрагмент',line:'Реплика',hint:'Пробел — пауза · ← / → — реплики · Enter — к миссии · Esc — вернуться',endingHint:'Пробел — пауза · ← / → — реплики · Esc — главное меню',preview:'Просмотр сюжета',mission:'Миссия',part:'Фрагмент',watch:'Посмотреть фрагмент',chapter:'Миссия целиком',export:'Скачать субтитры миссии (.srt)',description:'Субтитры без озвучки. Просмотр не меняет прогресс. Кнопка «Продолжить к миссии» запускает выбранную миссию.',all:'Все фрагменты',finished:'Конец фрагмента',ending:'Сеть освобождена'},
        en:{close:'Close · Esc',play:'Resume dialogue',pause:'Pause dialogue',continue:'Continue to mission',menu:'Main menu',replay:'Replay clip',line:'Line',hint:'Space — pause · ← / → — lines · Enter — start mission · Esc — return',endingHint:'Space — pause · ← / → — lines · Esc — main menu',preview:'Story preview',mission:'Mission',part:'Clip',watch:'Watch clip',chapter:'Whole mission',export:'Download mission subtitles (.srt)',description:'Subtitles without voice tracks. Preview does not change progress. Continue to mission starts the selected mission.',all:'All clips',finished:'End of clip',ending:'The network is free'}
    };
    const ui=key=>(copy[currentLang] || copy.en)[key];
    const text=value=>value[currentLang] || value.en;
    const duration=line=>Math.min(8,Math.max(3,1.8+text(line).length/18));
    let entries=[],index=0,left=0,running=true,last=0,mode=null,restore=null,returnTo=null,seen=new Set(),previewProps=null;
    function layoutSubtitles() {
        if(subtitle.hidden)return;
        const hud=getEl('hud1').getBoundingClientRect();
        subtitle.style.removeProperty('--story-caption-left');subtitle.style.removeProperty('--story-caption-width');
        // Round upward so fractional CSS coordinates never reduce the 12px gap.
        if(hud.height>0) {
            const bottom=Math.ceil(innerHeight-hud.top+12)+'px';
            if(subtitle.style.getPropertyValue('--story-caption-bottom')!==bottom)subtitle.style.setProperty('--story-caption-bottom',bottom);
        } else subtitle.style.removeProperty('--story-caption-bottom');
    }
    const captionLayoutObserver=new ResizeObserver(layoutSubtitles);
    captionLayoutObserver.observe(getEl('hud1'));captionLayoutObserver.observe(subtitle);
    window.addEventListener('resize',layoutSubtitles);
    function flatten(chapter,part) {
        const c=CAMPAIGN_STORY.chapters[chapter];if(!c)return [];
        return c.clips.filter(clip=>part==='all' || clip.id===part).flatMap(clip=>clip.lines.map(line=>({chapter,clip,line})));
    }
    function clear() {
        entries=[];index=0;left=0;running=true;last=0;mode=null;restore=null;returnTo=null;seen.clear();
        subtitle.hidden=true;preview.hidden=true;previewProps=null;
        document.body.classList.remove('story-subtitles-on');
    }
    function transcript(chapter,part='all') {
        return flatten(chapter,part).map(e=>text(CAMPAIGN_STORY.speakers[e.line.speaker])+': '+text(e.line)).join('\n');
    }
    function paint() {
        const e=entries[index];if(!e){subtitle.hidden=true;return;}
        const speaker=text(CAMPAIGN_STORY.speakers[e.line.speaker]),line=text(e.line);
        if(mode) {
            if(mode==='preview' && previewProps) {
                const stage=e.clip.id,powered=!['intro'].includes(stage);
                setOperationPropActive(previewProps.generator,powered);setOperationPropActive(previewProps.relay,['relay','evac','outro'].includes(stage));
                previewProps.lights.forEach(light=>light.intensity=powered?2.5:0);
                const pos=['relay'].includes(stage)?[-9,-18]:['evac','outro'].includes(stage)?[9,49]:[9,15];
                player1.camera.position.set(pos[0],player1.height,pos[1]);player1.yaw=0;player1.pitch=0;
            }
            getEl('story-preview-title').textContent=(mode==='ending'?ui('ending'):ui('preview'))+' · '+getMissionName(e.chapter);
            getEl('story-preview-meta').textContent=text(e.clip.title)+' · '+(index+1)+' / '+entries.length+(left<=0?' · '+ui('finished'):'');
            getEl('story-preview-speaker').textContent=speaker;getEl('story-preview-line').textContent=line;
            getEl('story-play').textContent=ui(left<=0?'replay':running?'pause':'play');getEl('story-close').textContent=ui('close');getEl('story-replay').textContent=ui('replay');
            getEl('story-continue').textContent=ui(mode==='ending'?'menu':'continue');
            getEl('story-tools-title').textContent=currentLang==='ru'?'Управление диалогом':'Dialogue controls';
            getEl('story-prev').setAttribute('aria-label',currentLang==='ru'?'Предыдущая реплика':'Previous line');
            getEl('story-next').setAttribute('aria-label',currentLang==='ru'?'Следующая реплика':'Next line');
            getEl('story-line-label').textContent=ui('line');getEl('story-preview-hint').textContent=ui(mode==='ending'?'endingHint':'hint');
            getEl('story-line-select').value=String(index);
        } else {
            subtitle.querySelector('.story-speaker').textContent=speaker;
            subtitle.querySelector('.story-line').textContent=line;
        }
    }
    function jump(value) {index=Math.max(0,Math.min(entries.length-1,value));left=duration(entries[index].line);paint();}
    function signal(clip) {
        if(gameMode!=='campaign' || mode || seen.has(clip))return;
        const added=flatten(campaignMission,clip);if(!added.length)return;
        seen.add(clip);const empty=index>=entries.length;entries.push(...added);
        if(empty){left=duration(entries[index].line);paint();}
    }
    function startMission(chapter,carry) {
        clear();
        if(carry)entries=flatten(carry.chapter,carry.clip);
        signal('intro');if(entries.length){index=0;left=duration(entries[0].line);paint();}
    }
    function update(timestamp) {
        const dt=last?Math.min(.25,Math.max(0,(timestamp-last)/1000)):0;last=timestamp;
        const allowed=mode?(!document.hidden && !yandexPlatformPaused):(gameMode==='campaign' && gameState==='playing' && !document.hidden && !yandexPlatformPaused);
        subtitle.hidden=!!mode || !allowed || index>=entries.length;
        document.body.classList.toggle('story-subtitles-on',!subtitle.hidden);
        if(!subtitle.hidden)layoutSubtitles();
        if(allowed && !mode && gameState==='playing' && campaignMission>0 && !seen.has('beat')) {
            const m=campaignMissions[campaignMission];
            if((m.target==='survive' && (m.timeLeft ?? m.time)<=m.time/2) ||
                (m.count && player1.kills>=Math.ceil(m.count/2)) ||
                (m.target==='boss' && (player1.kills>=2 || enemies.some(e=>e.userData.isBoss && e.userData.health<=e.userData.maxHealth/2))))signal('beat');
        }
        if(!allowed || !running || !entries[index])return;
        left-=dt;
        if(left>0)return;
        if(index+1<entries.length)jump(index+1);
        else if(mode){running=false;left=0;paint();}else{index=entries.length;subtitle.hidden=true;document.body.classList.remove('story-subtitles-on');}
    }
    function open(chapter,part,kind,callback) {
        const lines=flatten(chapter,part);if(!lines.length)return;
        if(kind==='preview') {
            const old={map:currentMapId,mode:gameMode,pos:player1.camera.position.clone(),yaw:player1.yaw,pitch:player1.pitch,health:player1.health,alive:player1.alive};
            resetArenaForModeSwitch();removePvPModels();applyMap(CAMPAIGN_STORY.chapters[chapter].map);player1.respawn();
            restore=old;gameMode='storypreview';
            if(chapter===0) {
                previewProps={generator:beacon(9,8,0,'generator'),relay:beacon(-9,-25,0,'transmitter'),exit:beacon(9,42,0,'evac'),lights:[]};
                for(const z of [-32,0,32]){const light=new THREE.PointLight(0x70eaff,0,32);light.position.set(0,5,z);scene.add(light);sessionObjects.add(light);previewProps.lights.push(light);}
            }
            mainMenu.classList.add('menu-hidden');pauseMenu.classList.add('menu-hidden');deathScreen.style.display='none';
        } else {clear();}
        mode=kind;returnTo=callback;entries=lines;index=0;running=true;last=0;left=duration(entries[0].line);
        getEl('arena-admin-panel')?.classList.add('menu-hidden');
        mainMenu.classList.add('menu-hidden');pauseMenu.classList.add('menu-hidden');
        setGameState(kind==='preview'?'paused':'menu');document.exitPointerLock?.();pauseAllMusic();
        const select=getEl('story-line-select');select.replaceChildren();
        entries.forEach((e,i)=>{const option=document.createElement('option');option.value=i;option.textContent=(i+1)+'. '+text(e.clip.title)+' · '+text(e.line);select.append(option);});
        subtitle.hidden=true;preview.hidden=false;paint();
        getEl('story-tools').open=false;
    }
    function close() {
        if(!mode)return;
        const saved=restore,callback=returnTo;clear();
        if(saved){applyMap(saved.map);gameMode=saved.mode;player1.camera.position.copy(saved.pos);player1.yaw=saved.yaw;player1.pitch=saved.pitch;player1.health=saved.health;player1.alive=saved.alive;player1.updateHUD();}
        showMenu();callback?.();
    }
    function dismiss() {index=entries.length;left=0;subtitle.hidden=true;document.body.classList.remove('story-subtitles-on');}
    function continueToMission() {
        if(mode==='ending'){close();return;}
        if(mode!=='preview' || !entries[index])return;
        const chapter=entries[index].chapter;
        clear();
        startCampaign(chapter,false,null,true);
    }
    function srt(chapter,part='all') {
        let time=0;
        const stamp=seconds=>{const ms=Math.round(seconds*1000);return [Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,'0')).join(':')+','+String(ms%1000).padStart(3,'0');};
        return flatten(chapter,part).map((e,i)=>{const start=time;time+=duration(e.line);return `${i+1}\n${stamp(start)} --> ${stamp(time)}\n${text(CAMPAIGN_STORY.speakers[e.line.speaker])}: ${text(e.line)}\n`;}).join('\n');
    }
    function exportSrt(chapter) {
        const url=URL.createObjectURL(new Blob([srt(chapter)],{type:'text/plain;charset=utf-8'}));
        const a=document.createElement('a');a.href=url;a.download='arena-story-'+String(chapter+1).padStart(2,'0')+'-'+currentLang+'.srt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }
    getEl('story-close').onclick=close;
    getEl('story-continue').onclick=continueToMission;
    getEl('story-prev').onclick=()=>jump(index-1);getEl('story-next').onclick=()=>jump(index+1);
    getEl('story-play').onclick=()=>{if(left<=0)jump(0);running=!running;paint();};
    getEl('story-replay').onclick=()=>{running=true;jump(0);};
    getEl('story-line-select').onchange=e=>jump(Number(e.target.value));
    window.addEventListener('keydown',e=>{
        const editing=['INPUT','SELECT','BUTTON','TEXTAREA'].includes(e.target.tagName);
        if(e.code==='Enter' && mode && !editing && !e.repeat) {
            e.preventDefault();e.stopImmediatePropagation();
            continueToMission();
            return;
        }
        if(!mode)return;
        if(e.code==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();}
        else if(!['INPUT','SELECT','BUTTON','TEXTAREA'].includes(e.target.tagName) && ['Space','ArrowLeft','ArrowRight'].includes(e.code)) {
            e.preventDefault();e.stopImmediatePropagation();
            if(e.code==='Space'){running=!running;paint();}else jump(index+(e.code==='ArrowRight'?1:-1));
        }
    },true);
    return {clear,signal,startMission,update,transcript,ui,srt,exportSrt,close,dismiss,preview:(chapter,part,callback)=>open(chapter,part,'preview',callback),ending:()=>open(10,'outro','ending',null),isPreview:()=>mode==='preview'};
})();
main();
window.addEventListener('contextmenu', e=>e.preventDefault());
new ResizeObserver(() => renderer.setSize(gameView.clientWidth, gameView.clientHeight, false)).observe(gameView);
