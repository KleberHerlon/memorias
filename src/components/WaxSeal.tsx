export function WaxSeal({
  size = 40,
  className = '',
}: {
  size?: number
  className?: string
}) {
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`fill-current text-[#8B4513] drop-shadow-[0_2px_4px_rgba(139,69,19,0.3)] ${className}`}
    >
      <path
        d="M50 8C35 7 21 13 13 25C5 37 4 54 11 68C18 82 32 92 48 92C64 92 78 84 86 71C94 58 96 41 90 26C84 11 65 9 50 8Z"
        className="opacity-95"
      />
      <path
        d="M47 11C34 10 23 15 16 26C9 37 8 52 14 65C20 78 33 87 47 87C61 87 73 80 80 68C87 56 89 41 84 28C79 15 61 12 47 11Z"
        className="opacity-30 fill-black/10"
      />
      <path
        d="M50 18C36 17 24 24 19 36C14 48 16 63 24 72C32 81 46 84 58 81C70 78 78 68 81 56C84 44 80 30 71 23C65 18 57 18 50 18Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
        className="opacity-40"
      />
      <path
        d="M32 68 C31 60, 33 46, 36 32 C37 28, 39 28, 41 32 L49 54 C51 59, 53 59, 55 54 L62 36 C64 32, 66 31, 67 34 C68 40, 68 53, 67 63 C66.5 68, 69 68, 71 67.5 M31 35 C28 35, 27 37, 27 39 M71 39 C72 39, 73 37, 73 36"
        fill="none"
        stroke="#FFF"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="drop-shadow-[0_1.5px_2px_rgba(0,0,0,0.4)]"
      />
      <circle cx="89" cy="65" r="3" className="opacity-95" />
      <circle cx="12" cy="40" r="2.5" className="opacity-95" />
    </svg>
  )
}
