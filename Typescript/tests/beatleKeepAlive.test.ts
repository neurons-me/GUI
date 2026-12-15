// The NRP keep-alive: pings while open, stops on its own once the socket is gone, and its messages are not state.
import assert from 'node:assert/strict';
import { NRP_KEEPALIVE_MS, isKeepAliveMessage, startKeepAlive, type KeepAliveTimers } from '../src/gui/All.This/NRP/Beatle/channelKeepAlive';

function fakeTimers() {
  const intervals = new Map<number, { fn: () => void; ms: number }>();
  let next = 1;
  const timers: KeepAliveTimers = {
    setInterval: (fn, ms) => { const id = next++; intervals.set(id, { fn, ms }); return id; },
    clearInterval: (id) => { intervals.delete(id as number); },
    now: () => 1234,
  };
  const tick = () => { for (const { fn } of [...intervals.values()]) fn(); };
  return { timers, intervals, tick };
}

assert.ok(NRP_KEEPALIVE_MS < 60_000, 'below the default nginx proxy_read_timeout');

// pings while open, at the given interval
{
  const { timers, intervals, tick } = fakeTimers();
  const sent: string[] = [];
  const socket = { readyState: 1, send: (d: string) => { sent.push(d); } };
  const stop = startKeepAlive(socket, 25_000, timers);
  assert.equal(intervals.size, 1);
  assert.equal([...intervals.values()][0].ms, 25_000);
  tick(); tick();
  assert.deepEqual(sent.map((s) => JSON.parse(s)), [{ type: 'ping', timestamp: 1234 }, { type: 'ping', timestamp: 1234 }]);
  stop();
  assert.equal(intervals.size, 0, 'stop clears the interval');
  stop(); // idempotent
  tick();
  assert.equal(sent.length, 2, 'nothing after stop');
}

// a socket that closed without stop being called: the next tick stops by itself and sends nothing
{
  const { timers, intervals, tick } = fakeTimers();
  const sent: string[] = [];
  const socket = { readyState: 1, send: (d: string) => { sent.push(d); } };
  startKeepAlive(socket, 25_000, timers);
  socket.readyState = 3; // CLOSED
  tick();
  assert.equal(sent.length, 0);
  assert.equal(intervals.size, 0);
}

// a send that throws stops the keep-alive
{
  const { timers, intervals, tick } = fakeTimers();
  const socket = { readyState: 1, send: () => { throw new Error('gone'); } };
  startKeepAlive(socket, 25_000, timers);
  tick();
  assert.equal(intervals.size, 0);
}

// ping/pong are the keep-alive's own; everything else is the channel's
assert.equal(isKeepAliveMessage({ type: 'pong' }), true);
assert.equal(isKeepAliveMessage({ type: 'ping' }), true);
for (const type of ['resolved', 'stream', 'error', 'data', undefined]) assert.equal(isKeepAliveMessage({ type }), false);
assert.equal(isKeepAliveMessage(null), false);

console.log('beatleKeepAlive: ok');
