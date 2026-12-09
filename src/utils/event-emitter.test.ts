import { describe, expect, it, vi } from 'vitest';
import { EventEmitter } from './event-emitter.js';

describe('EventEmitter', () => {
  it('calls listeners with the data, and stops after off()', () => {
    const emitter = new EventEmitter();
    const listener = vi.fn();
    emitter.on('x', listener);
    emitter.emit('x', 1);
    emitter.off('x', listener);
    emitter.emit('x', 2);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(1);
  });

  it('calls a once() listener one time only', () => {
    const emitter = new EventEmitter();
    const listener = vi.fn();
    emitter.once('x', listener);
    emitter.emit('x', 'a');
    emitter.emit('x', 'b');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(emitter.listenerCount('x')).toBe(0);
  });

  it('keeps going when one listener throws', () => {
    const emitter = new EventEmitter();
    const after = vi.fn();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    emitter.on('x', () => {
      throw new Error('boom');
    });
    emitter.on('x', after);
    emitter.emit('x');
    expect(after).toHaveBeenCalled();
    expect(error).toHaveBeenCalled();
  });
});
