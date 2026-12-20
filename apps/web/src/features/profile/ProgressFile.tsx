import { BackupError, makeBackup, readBackup } from '@sevenchess/progress';
import { useRef, useState } from 'react';
import type { Profile } from '../../app/profiles';
import { useProgress } from '../../app/services';
import { Icon } from '../../components/Icon';
import { t } from '../../i18n';

/** Local date as YYYY-MM-DD (not toISOString: that is UTC). */
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Save this profile's progress to a file, or add progress from a file (from another device). */
export function ProgressFile({ me }: { me: Profile }) {
  const service = useProgress((s) => s.service);
  const input = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  if (!service) return null;

  const save = () => {
    const file = makeBackup(service.allEvents(), { name: me.name, kind: me.kind });
    const url = URL.createObjectURL(new Blob([JSON.stringify(file)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    // ASCII only: browsers drop a download name with other letters (the profile name is inside the file).
    a.download = `sevenchess-progress-${today()}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMsg(t('backup.saved', { n: file.events.length }));
  };

  const open = async (f: File) => {
    try {
      const before = service.snapshot().events;
      const { events, skipped } = readBackup(await f.text(), me.id);
      const after = (await service.ingest(events)).events;
      const added = after - before;
      setMsg(
        (added ? t('backup.added', { n: added }) : t('backup.nothing')) +
          (skipped ? ` ${t('backup.skipped', { n: skipped })}` : ''),
      );
    } catch (e) {
      if (e instanceof BackupError) setMsg(t('backup.bad'));
      else throw e;
    }
  };

  return (
    <div className="card">
      <h2>{t('backup.title')}</h2>
      <p>{t('backup.about')}</p>
      <div className="row">
        <button type="button" onClick={save}>
          <Icon name="send" className="down" />
          {t('backup.save')}
        </button>
        <button type="button" onClick={() => input.current?.click()}>
          <Icon name="book" />
          {t('backup.open')}
        </button>
        <input
          ref={input}
          id="backup-file"
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void open(f);
          }}
        />
      </div>
      {msg && (
        <p role="status" data-testid="backup-status">
          {msg}
        </p>
      )}
    </div>
  );
}
