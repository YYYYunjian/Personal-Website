import { useEffect, useState } from 'react';

export type Work = {
  id: number; slug: string; title: string; category: string; year: number; frame: string;
  summary: string; description: string; features: string[]; tech: string[];
  cover: string; gallery: string[]; video: string; demoUrl: string; repoUrl: string;
  featured: boolean; sort: number; petals: number;
};
export type Site = { name: string; tagline: string; bio: string; email: string; github: string; bilibili: string };
export type Message = { id: number; name: string; content: string; createdAt: string };
export type MessagePage = { items: Message[]; total: number; nextBefore: number | null };

export class ApiError extends Error {
  constructor(public status: number, message: string, public fields: Record<string, string> = {}) { super(message); }
}

export async function request<T>(method: string, path: string, body?: unknown, token?: string): Promise<T> {
  const file = body instanceof Blob;
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: {
        ...(body !== undefined && { 'content-type': file ? 'application/octet-stream' : 'application/json' }),
        ...(token && { authorization: `Bearer ${token}` }),
      },
      body: file ? body : body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, '连不上服务器，请检查网络后重试');
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) throw new ApiError(res.status, data?.error?.message ?? '服务器没有正常响应，请稍后再试', data?.error?.fields);
  return data;
}

const cache = new Map<string, unknown>();

/** 读取并缓存。返回上一页时立刻有数据，滚动位置才能还原。 */
export function useGet<T>(path: string) {
  const [state, set] = useState<{ path: string; data?: T; error?: ApiError }>(() => ({ path, data: cache.get(path) as T }));
  const [round, setRound] = useState(0);
  useEffect(() => {
    let live = true;
    request<T>('GET', path).then(
      (data) => { cache.set(path, data); if (live) set({ path, data }); },
      (error) => { if (live) set((s) => ({ path, data: s.path === path ? s.data : undefined, error })); },
    );
    return () => { live = false; };
  }, [path, round]);
  const current = state.path === path ? state : { data: cache.get(path) as T | undefined, error: undefined };
  return { data: current.data, error: current.error, reload: () => setRound((n) => n + 1) };
}

export function visitorId() {
  const key = 'yunjian-visitor';
  let id = localStorage.getItem(key);
  if (!id) {
    // 局域网 http 下没有 crypto.randomUUID，改用随机字节。
    id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(key, id);
  }
  return id;
}

const DIGITS = '〇一二三四五六七八九';
/** 一百以内用汉字，再大用阿拉伯数字。 */
export function hanzi(n: number): string {
  if (n > 99) return String(n);
  if (n < 10) return DIGITS[n];
  return `${n >= 20 ? DIGITS[Math.floor(n / 10)] : ''}十${n % 10 ? DIGITS[n % 10] : ''}`;
}
export const hanziYear = (y: number) => String(y).replace(/\d/g, (d) => DIGITS[+d]);
