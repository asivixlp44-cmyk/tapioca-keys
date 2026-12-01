// The Tapioca Keys sound bank (fk-sound.js), made off the page's thread: plain arithmetic into Float32Arrays, handed back not copied.
import { fkAll } from './fk-sound.js';
self.onmessage = (e) => {
    const bank = fkAll(!!(e.data && e.data.low));
    const moved = new Set();
    for (const kind of Object.keys(bank)) for (const k of Object.keys(bank[kind])) for (const v of bank[kind][k].list) for (const ch of v) moved.add(ch.buffer);
    self.postMessage({ bank }, [...moved]);
};
