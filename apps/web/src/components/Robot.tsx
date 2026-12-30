/** O robozinho visto de cima, com a barra de sensores para a frente (para cima). */
export function RobotShape() {
  return (
    <>
      <rect x="-12" y="-3" width="4.5" height="12" rx="1.6" fill="#a9bfbe" stroke="#12383f" strokeWidth="0.8" />
      <rect x="7.5" y="-3" width="4.5" height="12" rx="1.6" fill="#a9bfbe" stroke="#12383f" strokeWidth="0.8" />
      <rect x="-8.5" y="-5" width="17" height="16" rx="3" fill="#f0611f" />
      <rect x="-1.5" y="-10" width="3" height="6" fill="#12383f" />
      <rect x="-10" y="-12.5" width="20" height="4.5" rx="1.5" fill="#f4f8f7" stroke="#12383f" strokeWidth="0.8" />
      <circle cx="-6" cy="-10.2" r="1.1" fill="#d4450c" />
      <circle cx="0" cy="-10.2" r="1.1" fill="#d4450c" />
      <circle cx="6" cy="-10.2" r="1.1" fill="#d4450c" />
      <rect x="-4.5" y="-1" width="9" height="7" rx="1" fill="#0c1d21" opacity="0.55" />
    </>
  );
}

export const Robot = ({ size = 26 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="-13 -13 26 26" aria-hidden="true">
    <RobotShape />
  </svg>
);
