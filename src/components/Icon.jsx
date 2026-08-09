const PATHS = {
  search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,
  close: <><path d="m6 6 12 12M18 6 6 18"/></>,
  heart: <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 1 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/>,
  heartFill: <path d="M12 21 4.2 13.5A5.5 5.5 0 0 1 12 5.7a5.5 5.5 0 0 1 7.8 7.8Z" fill="currentColor" stroke="currentColor"/>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z"/>,
  bike: <><circle cx="6" cy="17" r="3.5"/><circle cx="18" cy="17" r="3.5"/><path d="m6 17 4-8h4l4 8M9 11h7M12 9l-2-3h3"/></>,
  bag: <><path d="M5 8h14l-1 13H6L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></>,
  pin: <><path d="M12 21s6-5.4 6-11a6 6 0 1 0-12 0c0 5.6 6 11 6 11Z"/><circle cx="12" cy="10" r="2"/></>,
  filter: <><path d="M4 6h16M7 12h10M10 18h4"/></>,
  arrow: <path d="m9 18 6-6-6-6"/>,
  home: <><path d="m3 11 9-8 9 8"/><path d="M5 10v11h14V10M9 21v-6h6v6"/></>,
  order: <><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></>,
  route: <><circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h3a4 4 0 0 0 4-4V10a4 4 0 0 1 4-4"/></>,
  address: <><path d="M4 10 12 3l8 7v10H4V10Z"/><path d="M9 20v-6h6v6"/></>,
  repeat: <><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/></>,
  receipt: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6M9 16h4"/></>,
  alert: <><path d="M12 3 2.8 20h18.4L12 3Z"/><path d="M12 9v5M12 17h.01"/></>,
  user: <><circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/></>,
  phone: <path d="M8.5 3 11 7 8.8 9.2a15 15 0 0 0 6 6L17 13l4 2.5-.8 3.5c-.2 1-1.2 1.8-2.3 1.6C10.3 19.5 4.5 13.7 3.4 6.1 3.2 5 4 4 5 3.8L8.5 3Z"/>,
  navigation: <path d="m21 3-8.2 18-2.2-7.6L3 11.2 21 3Z"/>,
  money: <><circle cx="12" cy="12" r="9"/><path d="M15 8.5c-.6-.7-1.5-1-2.7-1-1.7 0-2.8.8-2.8 2 0 3.2 6 1.4 6 4.8 0 1.3-1.2 2.2-3 2.2-1.3 0-2.5-.4-3.2-1.2M12 5.5v13"/></>,
  check: <path d="m5 12 4 4L19 6"/>,
  plus: <path d="M12 5v14M5 12h14"/>,
  minus: <path d="M5 12h14"/>,
  eye: <><path d="M3 12s3.7-5 9-5 9 5 9 5-3.7 5-9 5-9-5-9-5Z"/><circle cx="12" cy="12" r="2.5"/></>,
  menu: <><circle cx="5" cy="6" r="1" fill="currentColor"/><circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="5" cy="18" r="1" fill="currentColor"/><path d="M9 6h11M9 12h11M9 18h11"/></>,
  trend: <><path d="m3 17 6-6 4 4 8-9"/><path d="M15 6h6v6"/></>,
  restaurant: <><path d="M6 3v8M3.5 3v5.5a2.5 2.5 0 0 0 5 0V3M6 11v10M15 3v18M15 3c3 1.8 4.3 4.5 4 8h-4"/></>,
  image: <><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m4 17 5-4 4 3 3-2 4 3"/></>,
  shield: <><path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6l-7-3Z"/><path d="m9 12 2 2 4-4"/></>,
};

export default function Icon({ name, size = 20, className = '', strokeWidth = 1.8, title }) {
  const path = PATHS[name] || PATHS.menu;
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
    >
      {title && <title>{title}</title>}
      {path}
    </svg>
  );
}
