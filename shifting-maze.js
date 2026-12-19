// Three stacked grids share their geometry with routing and the minimap.
const mazeSize = 7;
const mazeCell = 10;
const mazeHalf = mazeSize * mazeCell / 2;
const mazeLevels = [0, 8, 16];
const mazeWallHeight = 7.55;
const mazeWallWidth = 1.15;
const mazePeriod = 18;
const mazeColors = [0x68e4c2, 0x7eacff, 0xffb76b];
const mazeCells = Array.from({length: mazeSize ** 2}, (_, i) => ({
    x: (i % mazeSize + .5) * mazeCell - mazeHalf,
    z: (Math.floor(i / mazeSize) + .5) * mazeCell - mazeHalf
}));
const mazeRopes = [
    {cell: 40, low: 0, high: 1},
    {cell: 8, low: 1, high: 2}
];
const mazeEdges = [];
const mazeNeighbors = mazeCells.map(() => []);
for (let a = 0; a < mazeCells.length; a++) {
    for (const b of [a % mazeSize < mazeSize - 1 ? a + 1 : -1, a + mazeSize]) {
        if (b < 0 || b >= mazeCells.length) continue;
        const id = mazeEdges.length;
        const from = mazeCells[a], to = mazeCells[b];
        mazeEdges.push({
            a, b,
            x: (from.x + to.x) / 2, z: (from.z + to.z) / 2,
            w: from.x === to.x ? mazeCell : mazeWallWidth,
            d: from.x === to.x ? mazeWallWidth : mazeCell
        });
        mazeNeighbors[a].push({cell:b, id});
        mazeNeighbors[b].push({cell:a, id});
    }
}
let mazeFloors = [];
let mazeTimeLeft = mazePeriod;

function mazeLayer(position, height = 0) {
    return Math.max(0, mazeLevels.findLastIndex(y => position.y - height >= y - .12));
}

function mazeHeight(feet) {
    return mazeLevels[mazeLayer({y:feet})];
}

function mazeCellAt(x, z) {
    const index = value => THREE.MathUtils.clamp(Math.floor((value + mazeHalf) / mazeCell), 0, mazeSize - 1);
    return index(z) * mazeSize + index(x);
}

function mazeRopeEnd(position, height, targetLevel) {
    const level = mazeLayer(position, height);
    if (Math.abs(position.y - height - mazeLevels[level]) > .65) return null;
    const rope = mazeRopes.find(r => (r.low === level && (targetLevel === undefined || targetLevel > level) ||
        r.high === level && (targetLevel === undefined || targetLevel < level)) &&
        Math.hypot(position.x - mazeCells[r.cell].x, position.z - mazeCells[r.cell].z) < 2);
    if (!rope) return null;
    const {x,z} = mazeCells[rope.cell];
    return {x, z, landingZ:z, goalHeight:mazeLevels[level === rope.low ? rope.high : rope.low]};
}

// Return the open edge IDs along a path. Each edge is shared by both cells.
function mazePath(open, start, goal) {
    const queue = [start];
    const previous = Array(mazeCells.length).fill(null);
    previous[start] = {cell:start};
    for (let i = 0; i < queue.length; i++) {
        const cell = queue[i];
        if (cell === goal) {
            const path = [];
            for (let at = goal; at !== start; at = previous[at].cell) path.push(previous[at].id);
            return path.reverse();
        }
        for (const next of mazeNeighbors[cell]) {
            if (!open.has(next.id) || previous[next.cell]) continue;
            previous[next.cell] = {cell, id:next.id};
            queue.push(next.cell);
        }
    }
    return [];
}

function mazeWaypoint(enemy, target) {
    const level = mazeLayer(enemy.position, enemy.userData.standingHeight);
    const goalLevel = mazeLayer(target);
    const rope = mazeRopes.find(r => goalLevel > level && r.low === level || goalLevel < level && r.high === level);
    const start = mazeCellAt(enemy.position.x, enemy.position.z);
    const goal = rope ? rope.cell : mazeCellAt(target.x, target.z);
    if (start === goal) return rope ? mazeCells[goal] : null;
    const floor=mazeFloors[level];
    const routes=floor.routes ??= new Map();
    const key=start*mazeCells.length+goal;
    if(!routes.has(key)) routes.set(key,mazePath(floor.open,start,goal)[0]);
    const first=routes.get(key);
    const edge = mazeEdges[first];
    if (!edge) return null;
    const center = mazeCells[start];
    // Aim through the centre of the doorway before turning in the next cell.
    return {x:edge.x + (edge.x - center.x) * .45, z:edge.z + (edge.z - center.z) * .45};
}

function mazeShuffle(values, random = Math.random) {
    for (let i = values.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [values[i], values[j]] = [values[j], values[i]];
    }
    return values;
}

function initialMaze(level) {
    // All clients start with the same layout. The host chooses later changes.
    let seed = 13487 + level * 7013;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const stack = [24], visited = new Set(stack), open = new Set();
    while (stack.length) {
        const next = mazeShuffle([...mazeNeighbors[stack.at(-1)]], random).find(n => !visited.has(n.cell));
        if (!next) { stack.pop(); continue; }
        visited.add(next.cell);
        open.add(next.id);
        stack.push(next.cell);
    }
    const shortcuts = mazeEdges.map((_, id) => id).filter(id => !open.has(id));
    for (const id of mazeShuffle(shortcuts, random).slice(0, 4)) open.add(id);
    return open;
}

function planMazeShift(open, canClose) {
    const next = new Set(open);
    const candidates = mazeEdges.map((_, id) => id);
    const opening = [], closing = [];
    const shut = mazeShuffle(candidates.filter(id => !open.has(id)));
    const closable = mazeShuffle([...open].filter(canClose));
    for (const id of shut) {
        next.add(id);
        const index = closable.findIndex(other => {
            const {a,b} = mazeEdges[other];
            next.delete(other);
            const connected = mazePath(next,a,b).length > 0;
            next.add(other);
            return connected;
        });
        if (index < 0) {
            next.delete(id);
            continue;
        }
        const [other] = closable.splice(index,1);
        opening.push(id);
        closing.push(other);
        next.delete(other);
        if (opening.length === 6) break;
    }
    return {opening, closing};
}

function setMazeWall(mesh, amount) {
    mesh.visible = amount > 0;
    mesh.scale.y = Math.max(.001, amount);
    mesh.position.y = mesh.userData.deck + mazeWallHeight * amount / 2;
    mesh.updateMatrixWorld(true);
}

function applyMazeShift(shifts) {
    mazeTimeLeft = mazePeriod;
    shifts.forEach(({opening, closing}, level) => {
        const floor = mazeFloors[level];
        floor.routes?.clear();
        for (const id of opening) floor.open.add(id);
        for (const id of closing) floor.open.delete(id);
        for (const id of [...opening, ...closing]) {
            const mesh = floor.walls[id];
            const open = floor.open.has(id);
            if (!open && gameMode === 'netplay' && !netIsHost) {
                // A player can reach a closing doorway while the update is in flight.
                const p = player1.camera.position;
                if (mazeLayer(p,player1.height) === level && mazeOverlaps(id,p,player1.radius)) {
                    const cell = mazeCells[mazeCellAt(p.x,p.z)];
                    p.x = cell.x; p.z = cell.z;
                }
            }
            mesh.userData.noCollision = open;
            mesh.userData.amount = open ? 1 : .03;
            floor.moving.add(id);
            setMazeWall(mesh, mesh.userData.amount);
        }
    });
}

function receiveMazeShift(shifts) {
    if (!Array.isArray(shifts) || shifts.length !== mazeFloors.length || !mazeFloors.length) return;
    const valid = shifts.every((shift, level) => {
        if (!shift) return false;
        const {opening, closing} = shift;
        if (!Array.isArray(opening) || !Array.isArray(closing) || opening.length !== closing.length || opening.length > 6) return false;
        const open = mazeFloors[level].open;
        const ids = [...opening,...closing];
        return new Set(ids).size === ids.length &&
            ids.every(id => Number.isInteger(id) && id >= 0 && id < mazeEdges.length) &&
            opening.every(id => !open.has(id)) && closing.every(id => open.has(id));
    });
    if (valid) applyMazeShift(shifts);
}

function mazeOverlaps(id, position, radius) {
    const {x,z,w,d} = mazeEdges[id];
    return Math.abs(x - position.x) < w / 2 + radius && Math.abs(z - position.z) < d / 2 + radius;
}

function tickMaze(delta) {
    mazeTimeLeft = Math.max(0, mazeTimeLeft - delta);
    if (!mazeTimeLeft && (gameMode !== 'netplay' || netIsHost)) {
        const actors = [];
        for (const p of (gameMode === 'pvp' || gameMode === 'netplay' ? [player1,player2] : [player1])) {
            if (p.alive) actors.push({position:p.camera.position, level:mazeLayer(p.camera.position,p.height), radius:p.radius + 1.3});
        }
        for (const e of [...enemies,...droppedItems,...supplyCrates])
            actors.push({position:e.position, level:mazeLayer(e.position), radius:e.userData.isBoss ? 3 : 1.35});
        const shifts = mazeFloors.map((floor, level) => planMazeShift(floor.open, id =>
            !actors.some(actor => actor.level === level && mazeOverlaps(id,actor.position,actor.radius))));
        applyMazeShift(shifts);
        if (gameMode === 'netplay') netSend({type:'mazeShift', shifts});
    }
    for (const floor of mazeFloors) {
        floor.light.emissiveIntensity = mazeTimeLeft <= 3 ? 1.4 + Math.sin(mazeTimeLeft * 13) * .8 : .42;
        for (const id of floor.moving) {
            const mesh = floor.walls[id];
            const direction = floor.open.has(id) ? -1 : 1;
            const amount = THREE.MathUtils.clamp(mesh.userData.amount + direction * delta * 1.7, 0, 1);
            mesh.userData.amount = amount;
            setMazeWall(mesh, amount);
            if (amount === 0 || amount === 1) floor.moving.delete(id);
        }
    }
}

function decorateMaze() {
    const parts = [];
    mazeTimeLeft = mazePeriod;
    const slab = new THREE.MeshStandardMaterial({color:0x233145, roughness:.74});
    const frame = new THREE.MeshStandardMaterial({color:0x394d65, roughness:.69});
    function box(w,h,d,x,y,z,material) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
        mesh.position.set(x,y,z);
        mesh.receiveShadow = true;
        scene.add(mesh);
        parts.push(mesh);
        return mesh;
    }
    mazeFloors = mazeLevels.map((y, level) => {
        const open = initialMaze(level);
        const color = mazeColors[level];
        const wall = new THREE.MeshStandardMaterial({color:new THREE.Color(color).multiplyScalar(.20), roughness:.67});
        const light = new THREE.MeshStandardMaterial({color, emissive:color, emissiveIntensity:.42});
        const shaft = mazeRopes.find(r => r.high === level);
        if (shaft) {
            const {x,z} = mazeCells[shaft.cell];
            const left = x - 1.65, right = x + 1.65, back = z - 1.65, front = z + 1.65;
            for (const [x0,x1,z0,z1] of [
                [-mazeHalf,left,-mazeHalf,mazeHalf], [right,mazeHalf,-mazeHalf,mazeHalf],
                [left,right,-mazeHalf,back], [left,right,front,mazeHalf]
            ]) box(x1-x0,.45,z1-z0,(x0+x1)/2,y-.225,(z0+z1)/2,slab);
            // The rope passes through a slatted landing that supports walking players.
            for (const dz of [-1.6,-1.05,1.05,1.6])
                box(3.3,.14,.12,x,y-.08,z+dz,frame).userData.noCollision = true;
        } else {
            box(2*mazeHalf,.45,2*mazeHalf,0,y-.225,0,slab);
        }
        for (const side of [-1,1]) {
            const edge = side * (mazeHalf + .5);
            box(1,mazeWallHeight,2*mazeHalf+2,edge,y+mazeWallHeight/2,0,frame);
            box(2*mazeHalf,mazeWallHeight,1,0,y+mazeWallHeight/2,edge,frame);
            box(.12,.12,2*mazeHalf,side*(mazeHalf-.07),y+1.12,0,light).userData.noCollision = true;
            box(2*mazeHalf,.12,.12,0,y+1.12,side*(mazeHalf-.07),light).userData.noCollision = true;
        }
        const walls = mazeEdges.map(({x,z,w,d}, id) => {
            const mesh = box(w,mazeWallHeight,d,x,y+mazeWallHeight/2,z,wall);
            const stripe = new THREE.Mesh(new THREE.BoxGeometry(w+.025,.07,d+.025),light);
            stripe.position.y = -2.35;
            mesh.add(stripe);
            mesh.userData.deck = y;
            mesh.userData.amount = open.has(id) ? 0 : 1;
            mesh.userData.noCollision = open.has(id);
            mesh.userData.mazeBounds = new THREE.Box3().setFromCenterAndSize(mesh.position,
                new THREE.Vector3(w,mazeWallHeight,d));
            setMazeWall(mesh, mesh.userData.amount);
            return mesh;
        });
        return {open, walls, light, moving:new Set()};
    });
    for (const rope of mazeRopes) {
        const {x,z} = mazeCells[rope.cell];
        const low = mazeLevels[rope.low], high = mazeLevels[rope.high];
        const gold = new THREE.MeshStandardMaterial({color:0xe9a64a, emissive:0x8e4a0f, emissiveIntensity:.7});
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(.13,.13,high-low+2.7,12),gold);
        cable.position.set(x,(low+high+2.7)/2,z);
        cable.userData.noCollision = true;
        scene.add(cable);
        parts.push(cable);
        for (const y of [low,high]) {
            const marker = new THREE.Mesh(new THREE.RingGeometry(1.69,1.87,32),gold);
            marker.rotation.x = -Math.PI / 2;
            marker.position.set(x,y+.025,z);
            marker.userData.noCollision = true;
            scene.add(marker);
            parts.push(marker);
        }
        box(2.5,.28,.45,x,high+2.7,z,frame).userData.noCollision = true;
    }
    return parts;
}

function drawMazePlan(ctx, size, level) {
    const {open} = mazeFloors[level];
    const nw = worldToMinimap({x:-mazeHalf,z:mazeHalf},size);
    const se = worldToMinimap({x:mazeHalf,z:-mazeHalf},size);
    ctx.fillStyle = '#182637';
    ctx.fillRect(nw.x,nw.y,se.x-nw.x,se.y-nw.y);
    ctx.strokeStyle = '#' + mazeColors[level].toString(16);
    ctx.lineWidth = 1.6;
    ctx.strokeRect(nw.x,nw.y,se.x-nw.x,se.y-nw.y);
    ctx.beginPath();
    mazeEdges.forEach(({x,z,w,d}, id) => {
        if (open.has(id)) return;
        const a = worldToMinimap({x:x-(w > d ? w/2 : 0),z:z+(d > w ? d/2 : 0)},size);
        const b = worldToMinimap({x:x+(w > d ? w/2 : 0),z:z-(d > w ? d/2 : 0)},size);
        ctx.moveTo(a.x,a.y);
        ctx.lineTo(b.x,b.y);
    });
    ctx.stroke();
    ctx.fillStyle = '#ffcb78';
    for (const r of mazeRopes) {
        if (r.low !== level && r.high !== level) continue;
        const p = worldToMinimap(mazeCells[r.cell],size);
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText(r.low === level ? '↑' : '↓',p.x-4,p.y+5);
    }
    const end = mazeRopeEnd(player1.camera.position,player1.height);
    const wait = forestRopeWait(player1);
    const status = end ? t('maze_rope',end.goalHeight > mazeLevels[level] ? '↑' : '↓') +
        (wait ? ' · ' + wait + (currentLang === 'ru' ? ' с' : ' s') : '') : t('maze_shift',Math.ceil(mazeTimeLeft));
    ctx.font = 'bold 11px sans-serif';
    ctx.fillStyle = end || mazeTimeLeft <= 3 ? '#ffcb78' : '#cdd9e7';
    ctx.fillText(status,8,size-5);
}
