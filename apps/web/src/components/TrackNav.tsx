import type { LucideIcon } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router';

import { Robot } from './Robot';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

/** Menu em forma de pista: ao trocar de página, o robô anda pela linha até ela. */
export function TrackNav({ items }: { items: NavItem[] }) {
  const { pathname } = useLocation();
  const track = useRef<HTMLDivElement>(null);
  const last = useRef<number | null>(null);

  useEffect(() => {
    const element = track.current;
    if (!element) return;
    const place = () => {
      const links = [...element.querySelectorAll('a')];
      const index = links.findIndex((link) => link.getAttribute('aria-current') === 'page');
      const link = links[index];
      if (!link) return;
      element.style.setProperty('--x', `${link.offsetLeft + link.offsetWidth / 2}px`);
      element.style.setProperty('--y', `${link.offsetTop + link.offsetHeight / 2}px`);
      if (last.current !== null && last.current !== index) {
        element.style.setProperty('--turn', index > last.current ? '1' : '-1');
      }
      // No celular o menu rola de lado: a página aberta fica à vista
      const strip = element.parentElement!;
      strip.scrollLeft = link.offsetLeft - (strip.clientWidth - link.offsetWidth) / 2;
      last.current = index;
    };
    place();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    observer?.observe(element);
    return () => observer?.disconnect();
  }, [pathname, items.length]);

  return (
    <nav aria-label="Principal" className="overflow-x-auto [scrollbar-width:none] motion-safe:scroll-smooth lg:overflow-visible">
      <div ref={track} className="track relative flex min-w-max gap-1 px-3 pb-7 lg:min-w-0 lg:flex-col lg:px-0 lg:py-2">
        {items.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              [
                'flex items-center gap-2 rounded-lg px-3 py-2 text-[0.95rem] transition-colors lg:ml-11',
                'focus-visible:outline-2 focus-visible:outline-orange-400',
                isActive ? 'font-semibold text-white' : 'text-white/75 hover:bg-white/10 hover:text-white',
              ].join(' ')
            }
          >
            <Icon size={17} /> {label}
          </NavLink>
        ))}
        <span className="track-robot">
          <Robot />
        </span>
      </div>
    </nav>
  );
}
