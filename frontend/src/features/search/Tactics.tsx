const team = [[55, 134], [132, 41], [137, 108], [126, 181], [140, 233], [224, 120],
  [258, 46], [259, 203], [357, 39], [377, 139], [329, 226]]

export default function Tactics() {
  return (
    <svg className="tactics" aria-hidden="true" viewBox="0 0 530 240" fill="none">
      <defs>
        <pattern id="grass" width="72" height="50" patternUnits="userSpaceOnUse">
          <path fill="#66ffb3" opacity=".046" d="M0 0h36v50H0z" />
        </pattern>
        <pattern id="grid" width="12" height="12" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r=".7" fill="#86ffcf" opacity=".4" />
        </pattern>
        <radialGradient id="hotspot">
          <stop stopColor="#79ffb0" stopOpacity=".4"/><stop offset="1" stopColor="#0ebb78" stopOpacity="0"/>
        </radialGradient>
      </defs>
      <rect width="530" height="240" fill="url(#grid)" />
      <g transform="translate(24,33) matrix(1 -0.22 0.30 0.86 0 0)">
        <rect width="432" height="270" fill="#68faba" fillOpacity=".04" />
        <rect width="432" height="270" fill="url(#grass)" />
        <g stroke="#86ffd2" strokeWidth="1.15" opacity=".48">
          <path d="M0 0h432v270H0zM216 0v270M0 60h67v150H0m0-110h24v70H0M432 60h-67v150h67m0-110h-24v70h24M432 119h9v32h-9"/>
          <circle cx="216" cy="135" r="37"/>
          <path d="M365 104q-32 31 0 62M67 104q32 31 0 62"/>
        </g>
        <path d="M55 134 137 108 258 46 224 120 259 203 329 226 377 139 258 46M224 120 137 108 126 181 259 203M224 120 377 139" fill="#74ffbe" fillOpacity=".05" stroke="#90ffcb" strokeOpacity=".58" strokeDasharray="4 5"/>
        <path d="M259 203Q330 190 377 139L419 111m-12 0 12 0-5 10" stroke="#a9ffda" strokeWidth="1.8"/>
        {team.map(([x, y]) => (
          <g key={y} transform={`translate(${x} ${y})`}>
            <circle r="39" fill="url(#hotspot)" />
            <circle r="10" stroke="#77ffb6" strokeOpacity=".52" />
            <circle r="5" fill="#96ffd2" stroke="#eafff2" />
          </g>
        ))}
        <circle cx="377" cy="139" r="88" fill="url(#hotspot)" />
        {[23, 36, 60].map(radius => <circle key={radius} cx="377" cy="139" r={radius} stroke="#8fffc8" opacity={12/radius} />)}
      </g>
    </svg>
  )
}
