/** The line icons of SevenChess — the sprite in index.html (the same set as the first version of the app). */
export type IconName =
  | 'first'
  | 'prev'
  | 'next'
  | 'last'
  | 'flip'
  | 'play'
  | 'pause'
  | 'eye'
  | 'target'
  | 'puzzle'
  | 'search'
  | 'sliders'
  | 'chat'
  | 'send'
  | 'stop'
  | 'x'
  | 'chev-l'
  | 'chev-r'
  | 'chev-d'
  | 'bulb'
  | 'restart'
  | 'shuffle'
  | 'trash'
  | 'back'
  | 'swap'
  | 'book'
  | 'check'
  | 'bolt'
  | 'sound'
  | 'mute'
  | 'scale'
  | 'star'
  | 'paw'
  | 'lock'
  | 'cards'
  | 'sun'
  | 'grid'
  | 'moon'
  | 'gem'
  | 'map'
  | 'user'
  | 'gift'
  | 'knight'
  | 'trophy';

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg className={className ? `ic ${className}` : 'ic'} aria-hidden="true" focusable="false">
      <use href={`#i-${name}`} />
    </svg>
  );
}
