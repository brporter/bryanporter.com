const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');

function browser(fail = false) {
    const listeners = {keydown: new Set(), keyup: new Set()};
    const nodes = {};
    for (const name of ['emulator-modal', 'v86-modal']) {
        const classes = new Set();
        nodes[name] = {classList: {
            add: key => classes.add(key),
            remove: key => classes.delete(key),
            contains: key => classes.has(key),
        }};
    }
    nodes['v86-frame'] = {src: 'about:blank'};
    const result = {nodes, buttons: [], frames: 0, cancellations: []};
    nodes['nes-canvas'] = {getContext: () => ({
        createImageData: (w, h) => ({data: new Uint8Array(w * h * 4)}),
        putImageData: image => result.image = image,
        fillText: text => result.message = text,
    })};
    const context = vm.createContext({
        console: {log() {}, error: (...args) => result.error = args},
        document: {
            addEventListener: (name, fn) => listeners[name].add(fn),
            removeEventListener: (name, fn) => listeners[name].delete(fn),
            getElementById: id => nodes[id],
            querySelector: () => ({src: 'https://example.org/site/assets/js/easter-egg.js'}),
        },
        window: {AudioContext: class {
            state = 'suspended';
            async resume() { this.state = 'running'; result.resumed = true; }
            createScriptProcessor() { return result.audio = {connect() {}}; }
        }},
        jsnes: {
            Controller: { BUTTON_A: 1 },
            NES: class {
                constructor(opts) { result.callbacks = opts; }
                loadROM(rom) { result.rom = rom; }
                frame() { result.frames++; }
                buttonDown(...args) { result.buttons.push(['down', ...args]); }
                buttonUp(...args) { result.buttons.push(['up', ...args]); }
            },
        },
        fetch: async url => {
            result.url = url;
            if (fail) throw new Error('offline');
            return {arrayBuffer: async () => new Uint8Array([0, 65, 255]).buffer};
        },
        requestAnimationFrame: fn => { result.next = fn; return 123; },
        cancelAnimationFrame: id => result.cancellations.push(id),
    });
    const filename = resolve(__dirname, '../assets/js/easter-egg.js');
    vm.runInContext(readFileSync(filename, 'utf8'), context, {filename});
    result.context = context;
    result.send = (code, type = 'keydown') => {
        let captured = false;
        const event = {code, key: code.replace(/^Key/, ''), preventDefault() { captured = true; }};
        for (const fn of listeners[type]) fn(event);
        return captured;
    };
    return result;
}

test('letter sequence recovers after a partial match and preserves a running session', () => {
    const {send, nodes, context} = browser();
    for (const key of 'XBBSD') send('Key' + key);
    assert.equal(nodes['v86-frame'].src, 'https://copy.sh/v86/?profile=freebsd');
    nodes['v86-frame'].src = 'existing';
    context.closeV86();
    assert.ok(!nodes['v86-modal'].classList.contains('active'));
    context.launchFreeBSD();
    assert.equal(nodes['v86-frame'].src, 'existing');
});

test('launch, render, mix audio, handle keys and clean up', async () => {
    const b = browser();
    for (const key of ['Up', 'Up', 'Up', 'Up', 'Down', 'Down', 'Left', 'Right', 'Left', 'Right']) {
        b.send('Arrow' + key);
    }
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(b.url, 'https://example.org/site/assets/game.nes');
    assert.equal(b.rom, '\x00A\xff');
    assert.equal(b.frames, 1);
    b.next();
    assert.equal(b.frames, 2);
    b.callbacks.onFrame([0x123456]);
    assert.deepEqual([...b.image.data.slice(0, 4)], [0x56, 0x34, 0x12, 255]);
    assert.ok(b.resumed);
    b.callbacks.onAudioSample(0.5, 1);
    const samples = new Float32Array(2);
    b.audio.onaudioprocess({outputBuffer: {getChannelData: () => samples}});
    assert.deepEqual([...samples], [0.75, 0]);
    assert.equal(b.send('KeyZ'), true);
    assert.equal(b.send('KeyZ', 'keyup'), true);
    assert.deepEqual(b.buttons, [['down', 1, 1], ['up', 1, 1]]);
    b.context.closeEmulator();
    assert.deepEqual(b.cancellations, [123]);
    assert.equal(b.send('KeyZ'), false);
    assert.equal(b.send('KeyZ', 'keyup'), false);
    assert.ok(!b.nodes['emulator-modal'].classList.contains('active'));
});

test('network failures leave a readable message instead of starting a loop', async () => {
    const b = browser(true);
    await b.context.launchEmulator();
    assert.equal(b.message, 'Failed to load game.nes');
    assert.equal(b.error[1].message, 'offline');
    b.context.closeEmulator();
    assert.equal(b.frames, 0);
    assert.deepEqual(b.cancellations, []);
});
