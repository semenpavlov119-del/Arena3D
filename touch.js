{
    const panel = document.querySelector('#touch-controls');
    const stick = document.querySelector('#touch-stick');
    const knob = stick.firstElementChild;
    const contacts = new Map();
    const controls = [...panel.querySelectorAll('[data-input]')];
    const toolbar = document.querySelector('#layout-tools');
    const choice = document.querySelector('#layout-choice');
    const sizeInput = document.querySelector('#layout-size');
    const opacityInput = document.querySelector('#layout-opacity');
    const storageKey = 'arena.touchLayout.v1';
    const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
    let saved = {};
    try {
        const value = JSON.parse(localStorage.getItem(storageKey));
        if (value && typeof value === 'object' && !Array.isArray(value)) saved = value;
    } catch { /* Storage can be disabled. */ }
    let draft = null;
    let selected = 'fire';
    let drag = null;

    function profileKey() {
        return innerWidth >= innerHeight ? 'landscape' : 'portrait';
    }

    function limits(id) {
        return id === 'stick' ? [78, 152, 104] : [44, 92, id === 'fire' ? 64 : 48];
    }

    function config(id) {
        return (draft || saved)[profileKey()]?.[id] || {};
    }

    function updateControl(id, patch) {
        const orientation = profileKey();
        draft[orientation] = {...draft[orientation], [id]: {...config(id), ...patch}};
    }

    // Right and bottom offsets leave thumb space between adjacent actions.
    const actionOrder = ['weapon', 'KeyR', 'KeyG', 'scope', 'KeyE', 'KeyX', 'Space', 'fire'];
    function defaultPosition(id, w, h, size) {
        if (id === 'stick') return [5, h - size - 5];
        if (id === 'Escape' || id === 'KeyH') return [w - size, id === 'Escape' ? 0 : 54];
        const cols = profileKey() === 'landscape' ? 4 : 3;
        const index = actionOrder.length - 1 - actionOrder.indexOf(id);
        const col = index % cols, row = Math.floor(index / cols);
        return [w - size - (col ? 70 + (col - 1) * 54 : 0),
            h - size - (row ? 70 + (row - 1) * 54 : 0)];
    }

    function renderLayout() {
        if (panel.hidden) return;
        if (draft) document.body.style.setProperty('--tools-height', toolbar.offsetHeight + 'px');
        const w = panel.clientWidth, h = panel.clientHeight;
        for (const el of controls) {
            const id = el.dataset.input, cfg = config(id);
            const [min, max, initial] = limits(id);
            const size = clamp(Number.isFinite(cfg.size) ? cfg.size : initial, min, max);
            const opacity = clamp(Number.isFinite(cfg.opacity) ? cfg.opacity : 85, 30, 100);
            const [x, y] = defaultPosition(id, w, h, size);
            const maxX = Math.max(0, w - size), maxY = Math.max(0, h - size);
            el.style.width = el.style.height = size + 'px';
            el.style.left = clamp(Number.isFinite(cfg.x) ? cfg.x * maxX : x, 0, maxX) + 'px';
            el.style.top = clamp(Number.isFinite(cfg.y) ? cfg.y * maxY : y, 0, maxY) + 'px';
            el.style.opacity = opacity / 100;
            el.classList.toggle('selected', !!draft && id === selected);
            if (draft && id === selected) {
                sizeInput.min = min;
                sizeInput.max = max;
                sizeInput.value = size;
                opacityInput.value = opacity;
            }
        }
    }

    const legend = document.querySelector('#touch-legend');
    for (const button of panel.querySelectorAll('.pad-button')) {
        const item = document.createElement('span');
        const label = document.createElement('span');
        label.dataset.i18n = button.dataset.i18nAria;
        label.textContent = t(label.dataset.i18n);
        item.append(button.querySelector('svg').cloneNode(true), label);
        legend.append(item);
    }

    function openEditor() {
        draft = JSON.parse(JSON.stringify(saved));
        choice.replaceChildren(...controls.map(el => new Option(el.getAttribute('aria-label'), el.dataset.input)));
        choice.value = selected;
        toolbar.hidden = false;
        panel.hidden = false;
        panel.querySelector('.touch-guide').hidden = false;
        document.body.classList.add('layout-editing');
        renderLayout();
        choice.focus();
    }

    function closeEditor(save) {
        if (save) {
            saved = draft;
            try { localStorage.setItem(storageKey, JSON.stringify(saved)); } catch {}
        }
        draft = drag = null;
        toolbar.hidden = panel.hidden = true;
        document.body.classList.remove('layout-editing');
        document.querySelector('#edit-touch').focus();
    }

    document.querySelector('#edit-touch').addEventListener('click', openEditor);
    document.querySelector('#layout-save').onclick = () => closeEditor(true);
    document.querySelector('#layout-cancel').onclick = () => closeEditor(false);
    document.querySelector('#layout-reset').onclick = () => {
        delete draft[profileKey()];
        renderLayout();
    };
    choice.onchange = () => { selected = choice.value; renderLayout(); };
    sizeInput.oninput = () => { updateControl(selected, {size: Number(sizeInput.value)}); renderLayout(); };
    opacityInput.oninput = () => { updateControl(selected, {opacity: Number(opacityInput.value)}); renderLayout(); };
    window.addEventListener('keydown', e => {
        if (!draft || e.code !== 'Escape') return;
        e.preventDefault();
        e.stopImmediatePropagation();
        closeEditor(false);
    }, true);

    function startDrag(e, el) {
        if (drag || !el) return;
        selected = choice.value = el.dataset.input;
        const rect = el.getBoundingClientRect();
        drag = {id:e.pointerId, dx:e.clientX - rect.left, dy:e.clientY - rect.top};
        panel.setPointerCapture(e.pointerId);
        renderLayout();
    }
    function moveDrag(e) {
        if (!drag || drag.id !== e.pointerId) return;
        const rect = panel.getBoundingClientRect();
        const size = Number(sizeInput.value);
        updateControl(selected, {
            x:clamp((e.clientX - rect.left - drag.dx) / Math.max(1, rect.width - size), 0, 1),
            y:clamp((e.clientY - rect.top - drag.dy) / Math.max(1, rect.height - size), 0, 1)
        });
        renderLayout();
    }
    function resized() {
        drag = null;
        renderLayout();
    }
    new MutationObserver(renderLayout).observe(panel, {attributes:true, attributeFilter:['hidden']});
    new ResizeObserver(resized).observe(panel);
    new ResizeObserver(renderLayout).observe(toolbar);
    window.addEventListener('resize', resized);
    function key(code, pressed) {
        window.dispatchEvent(new KeyboardEvent(pressed ? 'keydown' : 'keyup', {code, cancelable:true}));
    }
    function moveStick(x, y) {
        const rect = stick.getBoundingClientRect();
        const dx = x - rect.left - rect.width / 2;
        const dy = y - rect.top - rect.height / 2;
        const radius = rect.width * .32;
        const scale = Math.min(1, radius / (Math.hypot(dx, dy) || 1));
        knob.style.transform = 'translate(' + dx * scale + 'px,' + dy * scale + 'px)';
        Object.assign(keyState1, {KeyA:dx * scale < -radius / 3, KeyD:dx * scale > radius / 3,
            KeyW:dy * scale < -radius / 3, KeyS:dy * scale > radius / 3, ShiftLeft:Math.hypot(dx, dy) > rect.width * .4});
    }
    function release(id) {
        if (drag?.id === id) drag = null;
        const contact = contacts.get(id);
        if (!contact) return;
        contacts.delete(id);
        contact.el?.classList.remove('pressed');
        const action = contact.action;
        if (action === 'stick') {
            knob.style.transform = '';
            Object.assign(keyState1, {KeyA:false, KeyD:false, KeyW:false, KeyS:false, ShiftLeft:false});
        } else if (action === 'fire') mouseHeld1 = false;
        else if (action === 'scope') setSniperScope(false);
        else if (action !== 'look' && action !== 'weapon') key(action, false);
    }
    panel.addEventListener('pointerdown', e => {
        const el = e.target.closest('[data-input]');
        if (draft) { e.preventDefault(); startDrag(e, el); return; }
        if (gameState !== 'playing') return;
        e.preventDefault();
        const action = el?.dataset.input || 'look';
        if ([...contacts.values()].some(c => c.action === action)) return;
        panel.setPointerCapture(e.pointerId);
        el?.classList.add('pressed');
        contacts.set(e.pointerId, {el, action, x:e.clientX, y:e.clientY});
        if (action === 'stick') moveStick(e.clientX, e.clientY);
        else if (action === 'fire' && player1.alive) { mouseHeld1 = true; shoot(player1); }
        else if (action === 'scope') setSniperScope(true);
        else if (action === 'weapon') player1.switchWeapon((player1.weaponIndex + 1) % weapons.length);
        else if (action !== 'look') key(action, true);
    });
    panel.addEventListener('pointermove', e => {
        if (draft) { moveDrag(e); return; }
        const c = contacts.get(e.pointerId);
        if (!c) return;
        if (c.action === 'stick') moveStick(e.clientX, e.clientY);
        if ((c.action === 'look' || c.action === 'fire') && player1.alive) {
            const sensitivity = .004 / (scopeActive ? scopeZoom : 1);
            player1.yaw -= (e.clientX - c.x) * sensitivity;
            player1.pitch = Math.max(-Math.PI/2.2, Math.min(Math.PI/2.2, player1.pitch - (e.clientY - c.y) * sensitivity));
        }
        c.x = e.clientX; c.y = e.clientY;
    });
    for (const event of ['pointerup','pointercancel','lostpointercapture']) {
        panel.addEventListener(event, e => release(e.pointerId));
    }
    document.addEventListener('reset-touch', () => { for (const id of contacts.keys()) release(id); });
}
