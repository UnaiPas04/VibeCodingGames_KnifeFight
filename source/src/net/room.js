// Rooms on top of a transport: short codes, creator = host, host-authoritative roster.
//
//   const room = await createRoom({ appId, name: 'Ana' });     // host
//   const room = await joinRoom('KFMTQ', { appId, name: 'Bo' }); // guest (rejects if missing or full)
//   room.on('move', (data, from) => ...);  room.send('move', {x, y});  room.send('hit', {}, targetId);
//   room.onRoster((players) => ...);  room.onClosed((reason) => ...);
//
// Message types starting with '_' are reserved for this module.

import { createTransport } from './transports.js';

/** Room codes: 5 capital letters (almost 12 million codes; rooms of other games never mix, see appId). */
export const CODE_LENGTH = 5;
const CODE_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** A new room tries this many random codes before giving up (each try skips a code in use). */
export const CODE_ATTEMPTS = 8;

/**
 * @typedef {object} Player
 * @property {string} id
 * @property {string} name
 * @property {string} color
 * @property {boolean} ready
 * @property {string} version Of the game in their page ('' if unknown).
 */

/**
 * @typedef {object} RoomOptions
 * @property {string} appId Namespaced id, unique per game: `web-2d-games/${GAME_ID}`.
 * @property {string} [name]
 * @property {string} [color]
 * @property {string} [version] Of the game in this page; everyone in the room can see it.
 * @property {number} [maxUsers=4] Including the host.
 * @property {string} [password]
 * @property {'trystero' | 'local'} [transport] Defaults to 'local' with ?net=local, else 'trystero'.
 * @property {number} [joinTimeoutMs] How long a guest waits for the host.
 * @property {number} [claimMs] How long a new host listens for another host on its code before
 *   taking it (peers on the real network take a couple of seconds to find each other).
 * @property {any[]} [turnConfig]
 */

export function randomCode(length = CODE_LENGTH) {
  const values = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(values, (v) => CODE_LETTERS[v % CODE_LETTERS.length]).join('');
}

/** Normalize what a player typed: capital letters only (digits, spaces, dashes and other characters are dropped). */
export const normalizeCode = (/** @type {string} */ code) => code.toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH);

/**
 * Create a room on a free code: if another host already answers on the drawn code, try another.
 * @param {RoomOptions} options
 * @param {() => string} [pickCode] Code source (tests pass fixed codes).
 */
export async function createRoom(options, pickCode = randomCode) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await openRoom(pickCode(), true, options);
    } catch (err) {
      if (/** @type {any} */ (err)?.code !== 'code-taken' || attempt >= CODE_ATTEMPTS) throw err;
    }
  }
}

/** @param {string} code @param {RoomOptions} options */
export function joinRoom(code, options) {
  return openRoom(normalizeCode(code), false, options);
}

/**
 * @param {string} code
 * @param {boolean} isHost
 * @param {RoomOptions} options
 */
async function openRoom(code, isHost, options) {
  const net = new URLSearchParams(globalThis.location?.search ?? '').get('net');
  const kind = options.transport ?? (net === 'local' ? 'local' : 'trystero');
  const maxUsers = options.maxUsers ?? 4;
  const transport = await createTransport(kind, {
    appId: options.appId,
    roomId: code,
    maxUsers,
    password: options.password,
    turnConfig: options.turnConfig
  });
  const selfId = transport.selfId;

  /** @type {Map<string, Player>} */
  const players = new Map();
  /** @type {Player} */
  const me = { id: selfId, name: options.name ?? 'Player', color: options.color ?? '#f4d35e', ready: false, version: options.version ?? '' };
  let hostId = isHost ? selfId : '';
  let closed = false;
  /** A new host first listens for another host on the same code (see createRoom). */
  let claiming = isHost;
  let codeTaken = false;
  if (isHost) players.set(selfId, me);

  /** @type {Map<string, Set<(data: any, from: string) => void>>} */
  const handlers = new Map();
  const listeners = {
    /** @type {Set<(players: Player[]) => void>} */ roster: new Set(),
    /** @type {Set<(reason: string) => void>} */ closed: new Set(),
    /** @type {Set<(bytes: Uint8Array, from: string) => void>} */ binary: new Set(),
    /** @type {Set<(err: {code?: string, message: string}) => void>} */ error: new Set()
  };
  /**
   * Add a listener and return its unsubscribe function.
   * @template {Function} F
   * @param {Set<F>} set
   * @param {F} fn
   */
  const subscribe = (set, fn) => {
    set.add(fn);
    return () => void set.delete(fn);
  };

  const list = () => [...players.values()];
  /**
   * @param {string} t
   * @param {any} d
   * @param {string} [target]
   */
  const send = (t, d, target) => transport.send({ t, d }, target);
  const broadcastRoster = () => {
    send('_roster', list());
    listeners.roster.forEach((fn) => fn(list()));
  };
  /** @param {string} reason */
  function close(reason) {
    if (closed) return;
    closed = true;
    transport.leave();
    listeners.closed.forEach((fn) => fn(reason));
  }

  /** @type {(value: any) => void} */ let resolveJoin = () => {};
  /** @type {(err: Error) => void} */ let rejectJoin = () => {};
  const joined = new Promise((resolve, reject) => {
    resolveJoin = resolve;
    rejectJoin = reject;
  });

  transport.onPeerJoin((id) => {
    if (isHost) send('_host', null, id); // tells a new host that this code is in use
    else if (!hostId) send('_hello', { name: me.name, color: me.color, version: me.version }, id);
  });

  transport.onPeerLeave((id) => {
    if (!isHost && id === hostId) close('host-left');
    else if (isHost && players.delete(id)) broadcastRoster();
  });

  transport.onError((err) => listeners.error.forEach((fn) => fn(err)));
  transport.onBinary((bytes, from) => listeners.binary.forEach((fn) => fn(bytes, from)));

  transport.onMessage((msg, from) => {
    if (!msg || typeof msg.t !== 'string') return;
    const { t, d } = msg;
    switch (t) {
      case '_host':
        if (claiming) codeTaken = true;
        return;
      case '_hello':
        if (!isHost || claiming) return; // a host still claiming its code takes nobody
        if (!players.has(from) && players.size >= maxUsers) {
          send('_reject', { reason: 'room-full' }, from);
          return;
        }
        players.set(from, { id: from, name: String(d?.name ?? 'Player').slice(0, 20), color: String(d?.color ?? '#ffffff'), ready: false, version: String(d?.version ?? '').slice(0, 40) });
        send('_welcome', { players: list() }, from);
        broadcastRoster();
        return;
      case '_welcome':
        if (isHost) return;
        // Two rooms can share a short code: stay with the first host and leave the other one.
        if (hostId) {
          if (from !== hostId) send('_bye', null, from);
          return;
        }
        hostId = from;
        replacePlayers(d.players);
        resolveJoin(true);
        return;
      case '_bye':
        if (isHost && players.delete(from)) broadcastRoster();
        return;
      case '_reject':
        if (!hostId) rejectJoin(Object.assign(new Error('Room is full'), { code: d?.reason ?? 'rejected' }));
        return;
      case '_roster':
        if (from !== hostId) return;
        replacePlayers(d);
        listeners.roster.forEach((fn) => fn(list()));
        return;
      case '_profile': {
        const p = isHost ? players.get(from) : undefined;
        if (!p) return;
        Object.assign(p, pickProfile(d));
        broadcastRoster();
        return;
      }
      case '_close':
        if (from === hostId) close(d?.reason ?? 'host-closed');
        return;
      default:
        if (t.startsWith('_')) return;
        handlers.get(t)?.forEach((fn) => fn(d, from));
    }
  });

  /** @param {Player[]} incoming */
  function replacePlayers(incoming) {
    players.clear();
    for (const p of incoming ?? []) players.set(p.id, { ...p, version: String(p.version ?? '') }); // hosts from before versions send none
    const mine = players.get(selfId);
    if (mine) Object.assign(me, mine, { version: me.version });
  }

  if (isHost) {
    await new Promise((resolve) => setTimeout(resolve, options.claimMs ?? (kind === 'local' ? 300 : 2500)));
    claiming = false;
    if (codeTaken) {
      closed = true;
      await transport.leave();
      throw Object.assign(new Error(`Room code ${code} is in use`), { code: 'code-taken' });
    }
    resolveJoin(true);
  } else {
    const timeoutMs = options.joinTimeoutMs ?? (kind === 'local' ? 3000 : 20000);
    const timer = setTimeout(() => rejectJoin(Object.assign(new Error('Room not found'), { code: 'room-not-found' })), timeoutMs);
    try {
      await joined;
    } catch (err) {
      await transport.leave();
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    code,
    selfId,
    transport: kind,
    get isHost() {
      return isHost;
    },
    get hostId() {
      return hostId;
    },
    get players() {
      return list();
    },
    get closed() {
      return closed;
    },
    /** Invite link for this room (same page, #room=CODE, keeps ?net=local if set). */
    get inviteUrl() {
      const url = new URL(location.href);
      url.hash = `room=${code}`;
      return url.toString();
    },
    /**
     * Send a game message to everyone (or one player). Type: short name without a leading '_'.
     * @param {string} type @param {any} [data] @param {string} [target]
     */
    send(type, data, target) {
      if (type.startsWith('_')) throw new Error(`Message types starting with "_" are reserved: ${type}`);
      send(type, data, target);
    },
    /** Send bytes (e.g. a Float32Array snapshot). Cheaper than JSON for frequent updates. */
    /**
     * @param {ArrayBuffer | ArrayBufferView} bytes
     * @param {string} [target]
     */
    sendBinary(bytes, target) {
      transport.sendBinary(bytes, target);
    },
    /** @param {string} type @param {(data: any, from: string) => void} fn */
    on(type, fn) {
      if (!handlers.has(type)) handlers.set(type, new Set());
      handlers.get(type)?.add(fn);
      return () => handlers.get(type)?.delete(fn);
    },
    // Every on* method returns an unsubscribe function: call it in the scene's exit().
    onBinary: (/** @type {(bytes: Uint8Array, from: string) => void} */ fn) => subscribe(listeners.binary, fn),
    onRoster: (/** @type {(players: Player[]) => void} */ fn) => subscribe(listeners.roster, fn),
    onClosed: (/** @type {(reason: string) => void} */ fn) => subscribe(listeners.closed, fn),
    onError: (/** @type {(err: {code?: string, message: string}) => void} */ fn) => subscribe(listeners.error, fn),
    /** Update my name, color or ready flag. */
    setProfile(/** @type {Partial<Player>} */ changes) {
      Object.assign(me, pickProfile(changes));
      if (isHost) broadcastRoster();
      else send('_profile', pickProfile(changes), hostId);
    },
    async leave() {
      if (isHost) send('_close', { reason: 'host-left' });
      close('left');
    }
  };
}

/** @param {any} d */
function pickProfile(d) {
  /** @type {Partial<Player>} */
  const out = {};
  if (typeof d?.name === 'string') out.name = d.name.slice(0, 20);
  if (typeof d?.color === 'string') out.color = d.color;
  if (typeof d?.ready === 'boolean') out.ready = d.ready;
  return out;
}

/** @typedef {Awaited<ReturnType<typeof createRoom>>} Room */
