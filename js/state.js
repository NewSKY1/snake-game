// Shared game state. `world.S` is null until the first game starts.
export const world = { S: null };

// A freshly spawned player can be passed through (and passes through others).
export const isGhost = s => s.isPlayer && world.S.time < world.S.ghostUntil;

export function makeSnake(body, dir, info, isPlayer, slot) {
    return {
        body, dir, queue: [], grow: 0, alive: true,
        isPlayer, slot, name: info.name, color: info.color,
        wander: dir, hunting: false, huntUntil: 0, huntCooldown: 0,
        budget: 0,                 // movement credit, lets snakes move at different speeds
        boss: false, hp: 0, invulnUntil: 0, hitFlash: -1e9,
    };
}
