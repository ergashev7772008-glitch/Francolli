import type { GarmentIllustrationType } from '../types';

interface AtelierGarmentGraphicProps {
  type: GarmentIllustrationType;
  colorHex: string;
  label: string;
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return false;
  return 0.299 * r + 0.587 * g + 0.114 * b > 185;
}

export function AtelierGarmentGraphic({
  type,
  colorHex,
  label,
}: AtelierGarmentGraphicProps) {
  const isLight = isLightHex(colorHex);
  const strokeColor = isLight ? '#57534E' : 'rgba(255,255,255,0.42)';
  const outlineColor = isLight ? '#44403C' : '#1C1917';

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#F4F2EE] to-[#EAE6DF]"
      role="img"
      aria-label={label}
    >
      <div
        className="pointer-events-none absolute inset-x-8 bottom-4 h-6 rounded-full bg-black/10 blur-md"
        aria-hidden="true"
      />
      <svg
        viewBox="0 0 240 190"
        className="relative h-[78%] w-[78%] drop-shadow-[0_10px_18px_rgba(20,20,19,0.10)] transition-transform duration-200 group-hover:scale-[1.03]"
        fill="none"
      >
        {type === 'overcoat' && (
          <g>
            {/* Long Wool Overcoat */}
            <path
              d="M78 24L104 16L120 52L136 16L162 24L194 52L184 146L164 142V82V172H76V82V142L56 146L46 52L78 24Z"
              fill={colorHex}
              stroke={outlineColor}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path
              d="M104 16L94 52L120 82L146 52L136 16"
              stroke={strokeColor}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path d="M120 82V172" stroke={strokeColor} strokeWidth="1.3" />
            <circle cx="120" cy="96" r="2.6" fill={strokeColor} />
            <circle cx="120" cy="118" r="2.6" fill={strokeColor} />
            <circle cx="120" cy="140" r="2.6" fill={strokeColor} />
            <path d="M86 124H106M134 124H154" stroke={strokeColor} strokeWidth="1.6" />
          </g>
        )}

        {type === 'hoodie' && (
          <g>
            {/* Hood */}
            <path
              d="M94 22C94 12 146 12 146 22L152 44H88L94 22Z"
              fill={colorHex}
              stroke={outlineColor}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Body & Sleeves */}
            <path
              d="M84 36L120 48L156 36L198 62L184 96L162 84V162H78V84L56 96L42 62L84 36Z"
              fill={colorHex}
              stroke={outlineColor}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Drawstrings */}
            <path
              d="M112 46V68M128 46V68"
              stroke={strokeColor}
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            {/* Kangaroo Pocket */}
            <path
              d="M92 114H148L154 144H86L92 114Z"
              fill="rgba(0,0,0,0.08)"
              stroke={strokeColor}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path d="M78 153H162" stroke={strokeColor} strokeWidth="1.4" />
          </g>
        )}

        {type === 'jeans' && (
          <g>
            {/* Denim Waistband & Legs */}
            <path
              d="M78 24H162L168 168H134L120 82L106 168H72L78 24Z"
              fill={colorHex}
              stroke={outlineColor}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path d="M77 36H163" stroke={strokeColor} strokeWidth="1.5" />
            <path d="M120 36V76" stroke={strokeColor} strokeWidth="1.4" />
            <circle cx="120" cy="30" r="2.2" fill="#D97706" />
            <path
              d="M78 52C90 52 98 46 100 36M162 52C150 52 142 46 140 36"
              stroke={strokeColor}
              strokeWidth="1.3"
            />
          </g>
        )}

        {type === 'sneakers' && (
          <g>
            {/* Leather & Suede Court Sneaker */}
            <path
              d="M42 104C58 104 72 90 84 68L104 72C122 92 152 108 198 116C206 118 208 134 202 142H40V116L42 104Z"
              fill={colorHex}
              stroke={outlineColor}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            {/* Toe suede overlay */}
            <path
              d="M158 110C172 113 188 115 198 116C205 118 207 128 204 136H150C150 124 154 116 158 110Z"
              fill="rgba(120,113,108,0.22)"
              stroke={strokeColor}
              strokeWidth="1.3"
            />
            {/* Laces */}
            <path
              d="M112 78L124 88M120 88L132 98M128 96L140 106"
              stroke={strokeColor}
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            {/* Rubber cupsole */}
            <path
              d="M38 142H204V154H38V142Z"
              fill="#F5F5F4"
              stroke="#292524"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          </g>
        )}

        {type === 'shirt' && (
          <g>
            <path
              d="M78 28L102 20H138L162 28L198 54L184 82L162 72V162H78V72L56 82L42 54L78 28Z"
              fill={colorHex}
              stroke={outlineColor}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M102 20L120 42L138 20"
              stroke={strokeColor}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M120 42V162"
              stroke={strokeColor}
              strokeWidth="1.2"
              strokeDasharray="3 3"
            />
            <circle cx="120" cy="60" r="2.2" fill={strokeColor} />
            <circle cx="120" cy="82" r="2.2" fill={strokeColor} />
            <circle cx="120" cy="104" r="2.2" fill={strokeColor} />
            <circle cx="120" cy="126" r="2.2" fill={strokeColor} />
            <rect
              x="134"
              y="66"
              width="18"
              height="20"
              rx="2"
              stroke={strokeColor}
              strokeWidth="1.2"
            />
          </g>
        )}

        {type === 'blazer' && (
          <g>
            <path
              d="M78 28L104 20L120 56L136 20L162 28L194 58L182 138L162 135V78V164H78V78V135L58 138L46 58L78 28Z"
              fill={colorHex}
              stroke={outlineColor}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M104 20L95 54L120 82L145 54L136 20"
              stroke={strokeColor}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path d="M120 82V164" stroke={strokeColor} strokeWidth="1.3" />
            <circle cx="120" cy="96" r="2.6" fill={strokeColor} />
            <circle cx="120" cy="118" r="2.6" fill={strokeColor} />
            <path d="M88 124H108" stroke={strokeColor} strokeWidth="1.5" />
            <path d="M132 124H152" stroke={strokeColor} strokeWidth="1.5" />
          </g>
        )}

        {type === 'boots' && (
          <g>
            <path
              d="M76 34H132L136 96C146 112 164 120 186 126C198 129 204 138 202 148H58V122C68 100 72 68 76 34Z"
              fill={colorHex}
              stroke={outlineColor}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path
              d="M54 148H204V158H120V154H98V158H54V148Z"
              fill="#141413"
              stroke="#141413"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path
              d="M92 48H116V102C116 110 92 110 92 102V48Z"
              fill="rgba(255,255,255,0.12)"
              stroke={strokeColor}
              strokeWidth="1.4"
            />
            <path
              d="M76 34V22H86V34"
              stroke="#D9480F"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </g>
        )}

        {type === 'loafers' && (
          <g>
            <path
              d="M44 102C56 102 68 114 84 114C102 114 112 96 128 84L144 92C162 106 184 116 202 122C208 124 210 136 204 142H40V114L44 102Z"
              fill={colorHex}
              stroke={outlineColor}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path
              d="M116 96C126 106 144 108 156 102"
              stroke={strokeColor}
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M40 142H204V151H98V147H78V151H40V142Z"
              fill="#292524"
            />
          </g>
        )}

        {type === 'bag' && (
          <g>
            <path
              d="M94 58C94 34 146 34 146 58"
              stroke={outlineColor}
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <rect
              x="54"
              y="58"
              width="132"
              height="96"
              rx="6"
              fill={colorHex}
              stroke={outlineColor}
              strokeWidth="1.6"
            />
            <path d="M54 94H186" stroke={strokeColor} strokeWidth="1.4" />
            <rect
              x="110"
              y="88"
              width="20"
              height="12"
              rx="2"
              fill="#D9480F"
              stroke={outlineColor}
              strokeWidth="1.2"
            />
            <path
              d="M74 108V142M166 108V142"
              stroke={strokeColor}
              strokeWidth="1.3"
              strokeDasharray="3 3"
            />
          </g>
        )}

        {type === 'belt' && (
          <g>
            <ellipse
              cx="124"
              cy="96"
              rx="62"
              ry="46"
              stroke={colorHex}
              strokeWidth="18"
            />
            <ellipse
              cx="124"
              cy="96"
              rx="71"
              ry="55"
              stroke={outlineColor}
              strokeWidth="1.4"
            />
            <ellipse
              cx="124"
              cy="96"
              rx="53"
              ry="37"
              stroke={strokeColor}
              strokeWidth="1.2"
              strokeDasharray="3 3"
            />
            <rect
              x="52"
              y="82"
              width="28"
              height="28"
              rx="3"
              fill="#D6D3D1"
              stroke="#141413"
              strokeWidth="1.8"
            />
            <path
              d="M62 96H82"
              stroke="#D9480F"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </g>
        )}

        {type === 'watch' && (
          <g>
            <rect
              x="104"
              y="22"
              width="32"
              height="146"
              rx="4"
              fill={colorHex}
              stroke={outlineColor}
              strokeWidth="1.5"
            />
            <circle
              cx="120"
              cy="95"
              r="38"
              fill="#E7E5E4"
              stroke="#141413"
              strokeWidth="2"
            />
            <circle
              cx="120"
              cy="95"
              r="31"
              fill="#141413"
              stroke="#78716C"
              strokeWidth="1.2"
            />
            <path
              d="M120 68V74M120 116V122M93 95H99M141 95H147"
              stroke="#F5F5F4"
              strokeWidth="1.5"
            />
            <path
              d="M120 95V77"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M120 95L135 104"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d="M120 95L108 112"
              stroke="#D9480F"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            <circle cx="120" cy="95" r="2.5" fill="#D9480F" />
            <rect x="158" y="90" width="5" height="10" rx="1" fill="#78716C" />
          </g>
        )}

        {type === 'scarf' && (
          <g>
            <path
              d="M84 30H148L154 138H80L84 30Z"
              fill={colorHex}
              stroke={outlineColor}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M78 52C102 68 134 68 156 52L162 110C138 124 100 124 74 110L78 52Z"
              fill={colorHex}
              stroke={outlineColor}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M84 138V158M96 138V158M108 138V158M120 138V158M132 138V158M144 138V158"
              stroke={outlineColor}
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <path
              d="M82 88H154"
              stroke={strokeColor}
              strokeWidth="1.4"
              strokeDasharray="4 4"
            />
          </g>
        )}

        {type === 'cap' && (
          <g>
            {/* Structured 6-panel Cap Crown */}
            <path
              d="M66 116C66 72 96 46 132 46C166 46 188 72 190 116C164 124 96 126 66 116Z"
              fill={colorHex}
              stroke={outlineColor}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            {/* Top Button */}
            <circle
              cx="131"
              cy="44"
              r="4"
              fill={colorHex}
              stroke={outlineColor}
              strokeWidth="1.4"
            />
            {/* Curved Visor */}
            <path
              d="M68 114C50 120 34 128 32 135C52 145 90 144 124 122C102 122 82 119 68 114Z"
              fill={colorHex}
              stroke={outlineColor}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            {/* Panel Seam Lines */}
            <path
              d="M131 48C118 68 110 92 110 120M131 48C148 68 156 92 158 118"
              stroke={strokeColor}
              strokeWidth="1.2"
              strokeDasharray="3 3"
            />
          </g>
        )}

        {(type === 'knit' || type === 'jogger' || type === 'polo') && (
          <g>
            <path
              d="M80 28L104 20H136L160 28L196 54L180 82L160 72V160H80V72L60 82L44 54L80 28Z"
              fill={colorHex}
              stroke={outlineColor}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M102 20L120 38L138 20"
              stroke={strokeColor}
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          </g>
        )}
      </svg>
    </div>
  );
}
