export interface StoredSession {
  playerId: string;
  reconnectToken: string;
  nickname: string;
}

const storageKey = (roomCode: string) => `codequiz:session:${roomCode}`;

export function saveSession(roomCode: string, session: StoredSession): void {
  localStorage.setItem(storageKey(roomCode), JSON.stringify(session));
}

export function loadSession(roomCode: string): StoredSession | null {
  const raw = localStorage.getItem(storageKey(roomCode));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredSession;
  } catch {
    return null;
  }
}

export function clearSession(roomCode: string): void {
  localStorage.removeItem(storageKey(roomCode));
}
