export type Row = Record<string, unknown>;

export interface MockDbTables {
  profiles: Row[];
  library_entries: Row[];
  release_follows: Row[];
  user_sequel_watches: Row[];
  dub_watches: Row[];
  anime_watch_state: Row[];
  telegram_links: Row[];
  alerts: Row[];
  cron_job_runs: Row[];
  telegram_403_events: Row[];
  cron_observability_state: Row[];
  error_log: Row[];
  telegram_rate_limits: Row[];
  cron_job_locks: Row[];
}

export function createMockDb(initial: Partial<MockDbTables> = {}): MockDbTables {
  return {
    profiles: initial.profiles ? [...initial.profiles] : [],
    library_entries: initial.library_entries ? [...initial.library_entries] : [],
    release_follows: initial.release_follows ? [...initial.release_follows] : [],
    user_sequel_watches: initial.user_sequel_watches ? [...initial.user_sequel_watches] : [],
    dub_watches: initial.dub_watches ? [...initial.dub_watches] : [],
    anime_watch_state: initial.anime_watch_state ? [...initial.anime_watch_state] : [],
    telegram_links: initial.telegram_links ? [...initial.telegram_links] : [],
    alerts: initial.alerts ? [...initial.alerts] : [],
    cron_job_runs: initial.cron_job_runs ? [...initial.cron_job_runs] : [],
    telegram_403_events: initial.telegram_403_events ? [...initial.telegram_403_events] : [],
    cron_observability_state: initial.cron_observability_state ? [...initial.cron_observability_state] : [],
    error_log: initial.error_log ? [...initial.error_log] : [],
    telegram_rate_limits: initial.telegram_rate_limits ? [...initial.telegram_rate_limits] : [],
    cron_job_locks: initial.cron_job_locks ? [...initial.cron_job_locks] : [],
  };
}

export function createMockAdminClient(db: MockDbTables) {
  let nextId = 1000;

  function checkUnique(table: keyof MockDbTables, row: Row, ignoreIdx = -1): { code: string; message: string } | null {
    const rows = db[table];
    if (table === 'alerts') {
      const dup = rows.findIndex(
        (r, idx) =>
          idx !== ignoreIdx &&
          r.user_id === row.user_id &&
          r.type === row.type &&
          r.anilist_id === row.anilist_id &&
          (r.dedupe_key ?? '') === (row.dedupe_key ?? ''),
      );
      if (dup !== -1) return { code: '23505', message: 'duplicate key idx_alerts_dedupe_unique' };
    }
    if (table === 'telegram_links' && row.chat_id != null) {
      const env = row.bot_env ?? 'prod';
      const dup = rows.findIndex(
        (r, idx) => idx !== ignoreIdx && (r.bot_env ?? 'prod') === env && r.chat_id === row.chat_id,
      );
      if (dup !== -1) return { code: '23505', message: 'duplicate key idx_telegram_links_bot_chat_unique' };
    }
    return null;
  }

  function makeBuilder(table: keyof MockDbTables) {
    const filters: Array<(r: Row) => boolean> = [];
    let op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
    let payload: Row | Row[] | null = null;
    let conflictCols: string[] = [];
    let ignoreDuplicates = false;
    const orderCols: Array<{ col: string; asc: boolean; nullsFirst?: boolean }> = [];
    let limitNum: number | null = null;
    let headOnly = false;
    let wantCount = false;

    const execute = async (): Promise<{
      data: Row[] | Row | null;
      error: { code?: string; message: string } | null;
      count?: number;
    }> => {
      const rows = db[table];
      const matches = (r: Row) => filters.every((f) => f(r));

      if (op === 'select') {
        let res = rows.filter(matches).map((r) => ({ ...r }));
        if (orderCols.length > 0) {
          res.sort((a, b) => {
            for (const o of orderCols) {
              const av = a[o.col];
              const bv = b[o.col];
              const aNull = av === null || av === undefined;
              const bNull = bv === null || bv === undefined;
              if (aNull && bNull) continue;
              if (aNull) return o.nullsFirst ? -1 : 1;
              if (bNull) return o.nullsFirst ? 1 : -1;
              if (av === bv) continue;
              return ((av as string | number) < (bv as string | number) ? -1 : 1) * (o.asc ? 1 : -1);
            }
            return 0;
          });
        }
        const count = res.length;
        if (limitNum !== null) res = res.slice(0, limitNum);
        return { data: headOnly ? null : res, error: null, ...(wantCount ? { count } : {}) };
      }

      if (op === 'insert') {
        const list = Array.isArray(payload) ? payload : [payload!];
        const inserted: Row[] = [];
        for (const item of list) {
          const row: Row = { id: item.id ?? ++nextId, created_at: new Date().toISOString(), ...item };
          const err = checkUnique(table, row);
          if (err) return { data: null, error: err };
          rows.push(row);
          inserted.push({ ...row });
        }
        return { data: inserted, error: null };
      }

      if (op === 'upsert') {
        const list = Array.isArray(payload) ? payload : [payload!];
        const out: Row[] = [];
        for (const item of list) {
          const idx = rows.findIndex((r) => conflictCols.every((c) => r[c] === item[c]));
          if (idx !== -1) {
            if (ignoreDuplicates) continue;
            const updated = { ...rows[idx], ...item };
            const err = checkUnique(table, updated, idx);
            if (err) return { data: null, error: err };
            rows[idx] = updated;
            out.push({ ...updated });
          } else {
            const row: Row = { id: item.id ?? ++nextId, created_at: new Date().toISOString(), ...item };
            const err = checkUnique(table, row);
            if (err) return { data: null, error: err };
            rows.push(row);
            out.push({ ...row });
          }
        }
        return { data: out, error: null };
      }

      if (op === 'update') {
        const updated: Row[] = [];
        for (let i = 0; i < rows.length; i += 1) {
          if (!matches(rows[i])) continue;
          const candidate = { ...rows[i], ...(payload as Row) };
          const err = checkUnique(table, candidate, i);
          if (err) return { data: null, error: err };
          rows[i] = candidate;
          updated.push({ ...candidate });
        }
        return { data: updated, error: null };
      }

      if (op === 'delete') {
        const deleted: Row[] = [];
        for (let i = rows.length - 1; i >= 0; i -= 1) {
          if (matches(rows[i])) {
            deleted.push({ ...rows[i] });
            rows.splice(i, 1);
          }
        }
        return { data: deleted, error: null };
      }

      return { data: [], error: null };
    };

    const builder: Record<string, unknown> = {
      select(_cols?: string, opts?: { count?: string; head?: boolean }) {
        if (opts?.head) headOnly = true;
        if (opts?.count) wantCount = true;
        return builder;
      },
      insert(data: Row | Row[]) {
        op = 'insert';
        payload = data;
        return builder;
      },
      update(data: Row) {
        op = 'update';
        payload = data;
        return builder;
      },
      upsert(data: Row | Row[], opts?: { onConflict?: string; ignoreDuplicates?: boolean }) {
        op = 'upsert';
        payload = data;
        conflictCols = (opts?.onConflict ?? '').split(',').map((s) => s.trim()).filter(Boolean);
        ignoreDuplicates = Boolean(opts?.ignoreDuplicates);
        return builder;
      },
      delete() {
        op = 'delete';
        return builder;
      },
      eq(col: string, val: unknown) {
        filters.push((r) => r[col] === val);
        return builder;
      },
      neq(col: string, val: unknown) {
        filters.push((r) => r[col] !== val);
        return builder;
      },
      in(col: string, vals: unknown[]) {
        const set = new Set(vals);
        filters.push((r) => set.has(r[col]));
        return builder;
      },
      not(col: string, operator: string, val: unknown) {
        if (operator === 'is' && val === null) {
          filters.push((r) => r[col] !== null && r[col] !== undefined);
        }
        return builder;
      },
      is(col: string, val: unknown) {
        filters.push((r) => (r[col] ?? null) === val);
        return builder;
      },
      lt(col: string, val: unknown) {
        filters.push((r) => (r[col] as number | string) < (val as number | string));
        return builder;
      },
      lte(col: string, val: unknown) {
        filters.push((r) => (r[col] as number | string) <= (val as number | string));
        return builder;
      },
      gte(col: string, val: unknown) {
        filters.push((r) => (r[col] as number | string) >= (val as number | string));
        return builder;
      },
      ilike(col: string, pattern: string) {
        // Convert SQL LIKE pattern (% and _ with \ escape) to anchored regex
        let regexStr = '^';
        for (let i = 0; i < pattern.length; i += 1) {
          const ch = pattern[i];
          if (ch === '\\' && i + 1 < pattern.length) {
            regexStr += pattern[i + 1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            i += 1;
          } else if (ch === '%') {
            regexStr += '.*';
          } else if (ch === '_') {
            regexStr += '.';
          } else {
            regexStr += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          }
        }
        regexStr += '$';
        const re = new RegExp(regexStr, 'i');
        filters.push((r) => re.test(String(r[col] ?? '')));
        return builder;
      },
      or(expr: string) {
        if (expr.includes('airing_status.ilike')) {
          filters.push((r) => {
            const s = String(r.airing_status ?? '').toLowerCase();
            return s.includes('airing') || s.includes('releasing');
          });
        } else if (expr.includes('deliver_after.is.null,deliver_after.lte.')) {
          const ltePart = expr.split('deliver_after.lte.')[1] ?? '';
          filters.push((r) => {
            const da = r.deliver_after as string | null | undefined;
            return da == null || da <= ltePart;
          });
        }
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean; nullsFirst?: boolean }) {
        orderCols.push({ col, asc: opts?.ascending !== false, nullsFirst: opts?.nullsFirst });
        return builder;
      },
      limit(n: number) {
        limitNum = n;
        return builder;
      },
      async single() {
        const res = await execute();
        if (res.error) return res;
        const arr = (res.data as Row[]) ?? [];
        if (arr.length === 0) return { data: null, error: { code: 'PGRST116', message: 'No rows' } };
        return { data: arr[0], error: null };
      },
      async maybeSingle() {
        const res = await execute();
        if (res.error) return res;
        const arr = (res.data as Row[]) ?? [];
        return { data: arr[0] ?? null, error: null };
      },
      then(onFulfilled: (val: unknown) => unknown, onRejected?: (err: unknown) => unknown) {
        return execute().then(onFulfilled, onRejected);
      },
    };

    return builder;
  }

  return {
    from(table: keyof MockDbTables) {
      return makeBuilder(table);
    },
    async rpc(fn: string, args: Record<string, unknown>) {
      if (fn === 'check_telegram_rate_limit') {
        const botEnv = String(args.p_bot_env ?? 'prod');
        const chatId = String(args.p_chat_id ?? '');
        const windowSec = Number(args.p_window_sec ?? 60);
        const maxReq = Number(args.p_max_requests ?? 20);
        const now = Date.now();
        let row = db.telegram_rate_limits.find(
          (r) => r.bot_env === botEnv && r.chat_id === chatId,
        );
        if (!row) {
          row = {
            bot_env: botEnv,
            chat_id: chatId,
            window_start: new Date(now).toISOString(),
            request_count: 1,
            warned_at: null,
          };
          db.telegram_rate_limits.push(row);
          return { data: [{ allowed: true, should_warn: false }], error: null };
        }
        const winStart = Date.parse(String(row.window_start));
        if (now - winStart >= windowSec * 1000) {
          row.window_start = new Date(now).toISOString();
          row.request_count = 1;
          row.warned_at = null;
          return { data: [{ allowed: true, should_warn: false }], error: null };
        }
        row.request_count = Number(row.request_count ?? 0) + 1;
        if ((row.request_count as number) <= maxReq) {
          return { data: [{ allowed: true, should_warn: false }], error: null };
        }
        if (!row.warned_at) {
          row.warned_at = new Date(now).toISOString();
          return { data: [{ allowed: false, should_warn: true }], error: null };
        }
        return { data: [{ allowed: false, should_warn: false }], error: null };
      }
      if (fn === 'acquire_cron_job_lock') {
        const job = String(args.p_job);
        const ownerToken = String(args.p_owner_token);
        const leaseMs = Math.max(5000, Number(args.p_lease_ms ?? 90_000));
        const now = Date.now();
        const expiresAt = new Date(now + leaseMs).toISOString();
        const existing = db.cron_job_locks.find((r) => r.job === job);
        if (!existing) {
          db.cron_job_locks.push({
            job,
            owner_token: ownerToken,
            locked_until: expiresAt,
            updated_at: new Date(now).toISOString(),
          });
          return { data: true, error: null };
        }
        if (Date.parse(String(existing.locked_until)) <= now) {
          existing.owner_token = ownerToken;
          existing.locked_until = expiresAt;
          existing.updated_at = new Date(now).toISOString();
          return { data: true, error: null };
        }
        return { data: false, error: null };
      }
      if (fn === 'release_cron_job_lock') {
        const job = String(args.p_job);
        const ownerToken = String(args.p_owner_token);
        db.cron_job_locks = db.cron_job_locks.filter(
          (r) => !(r.job === job && r.owner_token === ownerToken),
        );
        return { data: null, error: null };
      }
      return { data: null, error: null };
    },
    auth: {
      admin: {
        async deleteUser(userId: string) {
          for (const key of Object.keys(db) as Array<keyof MockDbTables>) {
            const idCol = key === 'profiles' ? 'id' : 'user_id';
            db[key] = db[key].filter((r) => r[idCol] !== userId);
          }
          return { error: null };
        },
      },
    },
  };
}
