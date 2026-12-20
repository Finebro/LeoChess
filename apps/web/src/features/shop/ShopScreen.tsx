import { look, SHOP, SHOP_SLOTS, type ShopItem, type ShopSlot } from '@sevenchess/content';
import { NotEnoughCrystals } from '@sevenchess/progress';
import { useState } from 'react';
import { activeProfile, useProfiles } from '../../app/profiles';
import { useProgress } from '../../app/services';
import { sound } from '../../app/sound';
import { Icon } from '../../components/Icon';
import { t } from '../../i18n';
import { Avatar } from './Avatar';

/** The crystal shop: buy animals, frames and titles, and wear them. */
export function ShopScreen({ back }: { back: () => void }) {
  const me = useProfiles(activeProfile);
  const service = useProgress((s) => s.service);
  const wallet = useProgress((s) => s.snap?.wallet);
  const [slot, setSlot] = useState<ShopSlot>('avatar');
  const [sure, setSure] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  if (!wallet || !service) return null;
  const worn = look(wallet.equipped);

  const wear = async (item: ShopItem) => {
    if (item.price === 0 && !wallet.owned[item.id]) await service.buy(item.id, 0);
    await service.equip(item.slot, item.id);
    setMsg(t('shop.wearing', { name: item.name }));
  };
  const buy = async (item: ShopItem) => {
    setSure(null);
    try {
      await service.buy(item.id, item.price);
      await service.equip(item.slot, item.id);
      sound.play('win');
      setMsg(t('shop.bought', { name: item.name }));
    } catch (e) {
      if (e instanceof NotEnoughCrystals) setMsg(t('shop.need', { n: e.need - e.have }));
      else throw e;
    }
  };

  return (
    <section className="shop">
      <div className="row">
        <button type="button" className="ghost" onClick={back}>
          <Icon name="chev-l" />
          {t('shop.back')}
        </button>
        <h1>{t('shop.title')}</h1>
      </div>
      <div className="card shop-me">
        <Avatar equipped={wallet.equipped} size={72} />
        <div>
          <b>{me.name}</b>
          {worn.title && <div className="shop-title">{worn.title.art}</div>}
          <div>
            <Icon name="gem" className="in gold" /> <b data-testid="shop-crystals">{wallet.crystals}</b> ·{' '}
            {t('shop.earn')}
          </div>
        </div>
      </div>
      <div className="row" role="tablist">
        {SHOP_SLOTS.map((s) => (
          <button
            type="button"
            role="tab"
            key={s}
            aria-selected={slot === s}
            className={slot === s ? 'chip on' : 'chip'}
            onClick={() => {
              setSlot(s);
              setSure(null);
            }}
          >
            {t(`shop.slot.${s}`)}
          </button>
        ))}
      </div>
      <p className="status" role="status">
        {msg}
      </p>
      <ul className="shop-grid">
        {SHOP.filter((i) => i.slot === slot).map((item) => {
          const owned = item.price === 0 || !!wallet.owned[item.id];
          const on = worn[item.slot]?.id === item.id;
          const short = item.price - wallet.crystals;
          return (
            <li key={item.id} className={on ? 'card shop-item on' : 'card shop-item'}>
              <ItemArt item={item} />
              <span className="shop-name">{item.name}</span>
              {on ? (
                item.slot === 'avatar' ? (
                  <span className="shop-worn">{t('shop.worn')}</span>
                ) : (
                  <button type="button" className="ghost" onClick={() => void service.equip(item.slot, null)}>
                    {t('shop.off')}
                  </button>
                )
              ) : owned ? (
                <button type="button" onClick={() => void wear(item)}>
                  {t('shop.wear')}
                </button>
              ) : short > 0 ? (
                <button type="button" disabled>
                  {t('shop.short', { n: short })}
                </button>
              ) : sure === item.id ? (
                <button type="button" className="primary" onClick={() => void buy(item)}>
                  {t('shop.sure', { price: item.price })}
                </button>
              ) : (
                <button type="button" className="primary" onClick={() => setSure(item.id)}>
                  {t('shop.buy', { price: item.price })}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ItemArt({ item }: { item: ShopItem }) {
  if (item.slot === 'avatar') return <span className="shop-art">{item.art}</span>;
  if (item.slot === 'frame')
    return <span className="shop-art shop-ring" style={{ background: item.art }} aria-hidden="true" />;
  return <span className="shop-art shop-title">{item.art}</span>;
}
