/**
 * Custom Google-Meet-inspired editorial vector illustrations for ClassMate.
 * Crisp, colorful geometric artwork on pastel circular backdrops.
 */

export function SlideJoinIllustration() {
  return (
    <svg
      viewBox="0 0 420 380"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="h-full w-full"
      aria-hidden="true"
    >
      {/* Generous pastel circular halo */}
      <circle cx="210" cy="190" r="178" fill="#E8F0FE" />
      <circle cx="210" cy="190" r="146" fill="#DCE9FD" fillOpacity="0.65" />

      <g transform="translate(30, 30)">

      {/* Decorative floating dots & sparkles */}
      <circle cx="72" cy="96" r="8" fill="#34A853" fillOpacity="0.85" />
      <circle cx="294" cy="108" r="6" fill="#FBBC04" />
      <circle cx="282" cy="242" r="9" fill="#38BDF8" fillOpacity="0.6" />
      <path
        d="M66 226L69 218L72 226L80 229L72 232L69 240L66 232L58 229L66 226Z"
        fill="#1A73E8"
        fillOpacity="0.7"
      />

      {/* Main classroom window card */}
      <g filter="url(#cmSoftShadow1)">
        <rect x="64" y="78" width="232" height="156" rx="18" fill="#FFFFFF" />
      </g>
      {/* Window header strip */}
      <rect x="64" y="78" width="232" height="28" rx="18" fill="#F1F5F9" />
      <rect x="64" y="92" width="232" height="14" fill="#F1F5F9" />
      <circle cx="84" cy="92" r="4" fill="#EA4335" />
      <circle cx="97" cy="92" r="4" fill="#FBBC04" />
      <circle cx="110" cy="92" r="4" fill="#34A853" />
      <rect x="236" y="84" width="46" height="16" rx="8" fill="#E6F4EA" />
      <circle cx="246" cy="92" r="3" fill="#1E8E3E" />
      <text
        x="253"
        y="95.5"
        fill="#1E8E3E"
        fontSize="8.5"
        fontWeight="700"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        LIVE
      </text>

      {/* Teacher main video tile */}
      <rect x="78" y="116" width="136" height="104" rx="12" fill="#D2E3FC" />
      {/* Teacher illustrated figure */}
      <circle cx="146" cy="154" r="19" fill="#1A73E8" />
      <path d="M116 220C116 196 129 180 146 180C163 180 176 196 176 220H116Z" fill="#1557B0" />
      {/* Friendly smile & collar */}
      <circle cx="140" cy="151" r="2.2" fill="#FFFFFF" />
      <circle cx="152" cy="151" r="2.2" fill="#FFFFFF" />
      <path d="M140 160C143 163 149 163 152 160" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="86" y="124" width="52" height="16" rx="8" fill="#FFFFFF" fillOpacity="0.92" />
      <text
        x="96"
        y="135"
        fill="#1557B0"
        fontSize="8.5"
        fontWeight="700"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        Teacher
      </text>

      {/* Student tile 1 */}
      <rect x="224" y="116" width="58" height="48" rx="10" fill="#CEEAD6" />
      <circle cx="253" cy="135" r="9.5" fill="#34A853" />
      <path d="M237 164C237 153 244 147 253 147C262 147 269 153 269 164H237Z" fill="#188038" />

      {/* Student tile 2 */}
      <rect x="224" y="172" width="58" height="48" rx="10" fill="#FEEFC3" />
      <circle cx="253" cy="191" r="9.5" fill="#F9AB00" />
      <path d="M237 220C237 209 244 203 253 203C262 203 269 209 269 220H237Z" fill="#E37400" />

      {/* Floating shareable link pill */}
      <g filter="url(#cmSoftShadow1)">
        <rect x="92" y="218" width="176" height="44" rx="22" fill="#FFFFFF" />
      </g>
      <circle cx="116" cy="240" r="14" fill="#1A73E8" />
      <path
        d="M111 240H121M113.5 236.5L110 240L113.5 243.5M118.5 236.5L122 240L118.5 243.5"
        stroke="#FFFFFF"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="138" y="232" width="94" height="7" rx="3.5" fill="#CBD5E1" />
      <rect x="138" y="244" width="62" height="6" rx="3" fill="#93C5FD" />
      <circle cx="249" cy="240" r="10" fill="#E6F4EA" />
      <path
        d="M244.5 240L247.8 243.2L254 237"
        stroke="#1E8E3E"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Floating waving/chat bubble top-right */}
      <g filter="url(#cmSoftShadow1)">
        <rect x="242" y="48" width="64" height="36" rx="14" fill="#1A73E8" />
      </g>
      <path d="M254 84L262 84L250 93L254 84Z" fill="#1A73E8" />
      <circle cx="261" cy="66" r="3.2" fill="#FFFFFF" />
      <circle cx="274" cy="66" r="3.2" fill="#FFFFFF" />
      <circle cx="287" cy="66" r="3.2" fill="#FFFFFF" />
      </g>

      <defs>
        <filter id="cmSoftShadow1" x="0" y="0" width="420" height="380" filterUnits="userSpaceOnUse">
          <feDropShadow dx="0" dy="8" stdDeviation="12" floodColor="#1A73E8" floodOpacity="0.14" />
        </filter>
      </defs>
    </svg>
  );
}

export function SlideAnnotateIllustration() {
  return (
    <svg
      viewBox="0 0 420 380"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="h-full w-full"
      aria-hidden="true"
    >
      {/* Generous pastel circular backdrop */}
      <circle cx="210" cy="190" r="178" fill="#E6F4EA" />
      <circle cx="210" cy="190" r="144" fill="#E8F0FE" fillOpacity="0.85" />

      <g transform="translate(30, 30)">

      {/* Decorative accents */}
      <circle cx="68" cy="126" r="7" fill="#EA4335" fillOpacity="0.7" />
      <circle cx="294" cy="86" r="8" fill="#1A73E8" fillOpacity="0.55" />
      <path
        d="M286 218L289 211L292 218L299 221L292 224L289 231L286 224L279 221L286 218Z"
        fill="#F9AB00"
      />

      {/* White shared presentation board */}
      <g filter="url(#cmSoftShadow2)">
        <rect x="64" y="76" width="232" height="154" rx="18" fill="#FFFFFF" />
      </g>
      {/* Subtle dot grid on whiteboard */}
      <g fill="#CBD5E1">
        <circle cx="90" cy="104" r="1.8" />
        <circle cx="122" cy="104" r="1.8" />
        <circle cx="154" cy="104" r="1.8" />
        <circle cx="186" cy="104" r="1.8" />
        <circle cx="218" cy="104" r="1.8" />
        <circle cx="250" cy="104" r="1.8" />
        <circle cx="90" cy="204" r="1.8" />
        <circle cx="250" cy="204" r="1.8" />
      </g>

      {/* Clean code-card lines being taught */}
      <rect x="88" y="106" width="76" height="10" rx="5" fill="#93C5FD" />
      <rect x="172" y="106" width="44" height="10" rx="5" fill="#D8B4FE" />

      <rect x="104" y="132" width="110" height="10" rx="5" fill="#CBD5E1" />
      <rect x="104" y="156" width="84" height="10" rx="5" fill="#86EFAC" />

      {/* Highlighted circle annotation around key line */}
      <ellipse
        cx="146"
        cy="161"
        rx="56"
        ry="19"
        stroke="#F9AB00"
        strokeWidth="3.5"
        fill="#FEF7E0"
        fillOpacity="0.45"
      />

      {/* Crisp drawn red teaching arrow */}
      <path
        d="M254 118C242 138 228 148 206 154"
        stroke="#EA4335"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M215 144L204 155L218 160"
        stroke="#EA4335"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Note tag at tail of arrow */}
      <g filter="url(#cmSoftShadow2)">
        <rect x="218" y="92" width="88" height="28" rx="10" fill="#FEE2E2" stroke="#FCA5A5" strokeWidth="1.5" />
      </g>
      <text
        x="230"
        y="110"
        fill="#B91C1C"
        fontSize="10.5"
        fontWeight="700"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        Key logic!
      </text>

      {/* Freehand blue squiggle accent */}
      <path
        d="M88 190C100 184 112 198 126 190C140 182 152 196 168 188"
        stroke="#1A73E8"
        strokeWidth="3.5"
        strokeLinecap="round"
      />

      {/* Floating annotation toolbar pill */}
      <g filter="url(#cmSoftShadow2)">
        <rect x="78" y="218" width="204" height="44" rx="22" fill="#FFFFFF" />
      </g>
      {/* Pen tool (active) */}
      <circle cx="106" cy="240" r="15" fill="#1A73E8" />
      <path
        d="M100 245L109 236L112 239L103 248H100V245Z"
        stroke="#FFFFFF"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      {/* Arrow tool */}
      <path
        d="M139 245L148 236M148 236H142M148 236V242"
        stroke="#475569"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Circle tool */}
      <circle cx="179" cy="240" r="7" stroke="#475569" strokeWidth="2.1" />
      {/* Rect tool */}
      <rect x="205" y="233" width="13" height="13" rx="2.5" stroke="#475569" strokeWidth="2.1" />
      {/* Color swatches */}
      <circle cx="240" cy="240" r="6" fill="#EA4335" />
      <circle cx="258" cy="240" r="6" fill="#34A853" />
      </g>

      <defs>
        <filter id="cmSoftShadow2" x="0" y="0" width="420" height="380" filterUnits="userSpaceOnUse">
          <feDropShadow dx="0" dy="8" stdDeviation="12" floodColor="#1557B0" floodOpacity="0.14" />
        </filter>
      </defs>
    </svg>
  );
}

export function SlidePythonLabIllustration() {
  return (
    <svg
      viewBox="0 0 420 380"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="h-full w-full"
      aria-hidden="true"
    >
      {/* Generous pastel circular backdrop */}
      <circle cx="210" cy="190" r="178" fill="#FEF7E0" />
      <circle cx="210" cy="190" r="144" fill="#E8F0FE" fillOpacity="0.7" />

      <g transform="translate(30, 30)">

      {/* Decorative accents */}
      <circle cx="292" cy="112" r="8" fill="#34A853" fillOpacity="0.8" />
      <circle cx="70" cy="204" r="7" fill="#1A73E8" fillOpacity="0.65" />
      <path
        d="M78 88L81 80L84 88L92 91L84 94L81 102L78 94L70 91L78 88Z"
        fill="#F9AB00"
      />

      {/* Stylized modern laptop */}
      <g filter="url(#cmSoftShadow3)">
        <rect x="64" y="84" width="232" height="148" rx="16" fill="#1E293B" />
      </g>
      <rect x="74" y="94" width="212" height="128" rx="10" fill="#0F172A" />

      {/* Editor header inside laptop */}
      <rect x="74" y="94" width="212" height="22" rx="10" fill="#1E293B" />
      <rect x="74" y="106" width="212" height="10" fill="#1E293B" />
      <text
        x="86"
        y="108.5"
        fill="#93C5FD"
        fontSize="9"
        fontWeight="700"
        fontFamily="JetBrains Mono, monospace"
      >
        main.py
      </text>
      {/* Prominent green Run button */}
      <rect x="234" y="98" width="44" height="14" rx="7" fill="#34A853" />
      <path d="M244 102.2L249.5 105L244 107.8V102.2Z" fill="#FFFFFF" />
      <text
        x="252.5"
        y="107.8"
        fill="#FFFFFF"
        fontSize="7.5"
        fontWeight="700"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        Run
      </text>

      {/* Friendly Python code lines */}
      <text x="88" y="138" fill="#64748B" fontSize="10" fontFamily="JetBrains Mono, monospace">
        1
      </text>
      <text x="104" y="138" fill="#38BDF8" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
        name
      </text>
      <text x="135" y="138" fill="#E2E8F0" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
        =
      </text>
      <text x="147" y="138" fill="#FBBF24" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
        input
      </text>
      <text x="180" y="138" fill="#4ADE80" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
        (&quot;Name: &quot;)
      </text>

      <text x="88" y="159" fill="#64748B" fontSize="10" fontFamily="JetBrains Mono, monospace">
        2
      </text>
      <text x="104" y="159" fill="#FBBF24" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
        print
      </text>
      <text x="137" y="159" fill="#4ADE80" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
        (&quot;Welcome&quot;
      </text>
      <text x="200" y="159" fill="#E2E8F0" fontSize="10.5" fontFamily="JetBrains Mono, monospace">
        , name)
      </text>

      <text x="88" y="180" fill="#64748B" fontSize="10" fontFamily="JetBrains Mono, monospace">
        3
      </text>
      <rect x="104" y="172" width="124" height="8" rx="4" fill="#334155" />

      {/* Console divider inside laptop */}
      <line x1="74" y1="194" x2="286" y2="194" stroke="#334155" strokeWidth="1" />
      <text x="88" y="211" fill="#4ADE80" fontSize="10" fontWeight="600" fontFamily="JetBrains Mono, monospace">
        &gt; Welcome Priya!
      </text>

      {/* Laptop base */}
      <path d="M40 232H320L308 246C305 249.5 301 251 296 251H64C59 251 55 249.5 52 246L40 232Z" fill="#CBD5E1" />
      <rect x="150" y="232" width="60" height="5" rx="2.5" fill="#94A3B8" />

      {/* Floating Python badge top-right */}
      <g filter="url(#cmSoftShadow3)">
        <rect x="242" y="54" width="60" height="44" rx="14" fill="#FFFFFF" />
      </g>
      <path d="M262 70C262 66.5 265 64 269 64H274C277.5 64 280 66.5 280 70V75H268C264.5 75 262 72.5 262 70Z" fill="#1A73E8" />
      <path d="M282 82C282 85.5 279 88 275 88H270C266.5 88 264 85.5 264 82V77H276C279.5 77 282 79.5 282 82Z" fill="#FBBC04" />
      <circle cx="268" cy="68.5" r="1.5" fill="#FFFFFF" />
      <circle cx="276" cy="83.5" r="1.5" fill="#FFFFFF" />

      {/* Floating output success card bottom-left */}
      <g filter="url(#cmSoftShadow3)">
        <rect x="48" y="216" width="132" height="42" rx="14" fill="#FFFFFF" />
      </g>
      <circle cx="72" cy="237" r="12" fill="#E6F4EA" />
      <path
        d="M67 237L70.5 240.5L77 234"
        stroke="#1E8E3E"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <text
        x="91"
        y="234"
        fill="#0F172A"
        fontSize="9.5"
        fontWeight="700"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        No install needed
      </text>
      <text
        x="91"
        y="246"
        fill="#64748B"
        fontSize="8.5"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        Runs in browser
      </text>
      </g>

      <defs>
        <filter id="cmSoftShadow3" x="0" y="0" width="420" height="380" filterUnits="userSpaceOnUse">
          <feDropShadow dx="0" dy="8" stdDeviation="12" floodColor="#0F172A" floodOpacity="0.13" />
        </filter>
      </defs>
    </svg>
  );
}

export function SpotLinkIllustration() {
  return (
    <svg viewBox="0 0 64 64" fill="none" className="h-14 w-14" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#E8F0FE" />
      <path
        d="M27 37L37 27"
        stroke="#1A73E8"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M32 22L36 18C40 14 46 14 50 18C54 22 54 28 50 32L44 38"
        stroke="#34A853"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M32 42L28 46C24 50 18 50 14 46C10 42 10 36 14 32L20 26"
        stroke="#1A73E8"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <circle cx="49" cy="48" r="5" fill="#FBBC04" />
    </svg>
  );
}

export function SpotScreenIllustration() {
  return (
    <svg viewBox="0 0 64 64" fill="none" className="h-14 w-14" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#E6F4EA" />
      <rect x="11" y="16" width="42" height="28" rx="6" fill="#FFFFFF" stroke="#1E8E3E" strokeWidth="3" />
      <path d="M23 50H41" stroke="#1E8E3E" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M20 34C26 24 34 36 42 24" stroke="#EA4335" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="42" cy="24" r="3.5" fill="#FBBC04" />
    </svg>
  );
}

export function SpotCodeIllustration() {
  return (
    <svg viewBox="0 0 64 64" fill="none" className="h-14 w-14" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#FEF7E0" />
      <rect x="10" y="15" width="44" height="34" rx="8" fill="#1E293B" />
      <path
        d="M25 26L18 32L25 38"
        stroke="#38BDF8"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M39 26L46 32L39 38"
        stroke="#4ADE80"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M34 24L30 40" stroke="#FBBC04" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
