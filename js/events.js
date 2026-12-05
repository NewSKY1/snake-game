// Tiny event bus so game logic doesn't need to know about the DOM.
const handlers = {};

export function on(name, fn) {
    (handlers[name] ||= []).push(fn);
}

export function emit(name, ...args) {
    for (const fn of handlers[name] || []) fn(...args);
}
