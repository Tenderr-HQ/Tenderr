import { useId, useState } from "react";
import Image from "next/image";

export default function ProfilePortrait({ username, avatarUrl }: {
  username: string;
  avatarUrl: string | null;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return (
    <div className="ornder-profile-portrait" aria-hidden="true">
      {avatarUrl && avatarUrl !== failedUrl ? (
        <Image src={avatarUrl} alt="" fill unoptimized className="object-cover"
          onError={() => setFailedUrl(avatarUrl)} />
      ) : <DefaultPortrait username={username} />}
    </div>
  );
}

function DefaultPortrait({ username }: { username: string }) {
  const id = useId();
  const seed = Array.from(username).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 1);
  const paint = (name: string) => `url(#${id}-${name})`;
  return (
    <svg viewBox="0 0 240 268" className="absolute inset-0 size-full" fill="none">
      <defs>
        <linearGradient id={id+"-sky"} x2="0" y2="1">
          <stop stopColor="#191538"/>
          <stop offset=".35" stopColor={["#53458a","#633f85","#35467f"][seed%3]}/>
          <stop offset=".61" stopColor="#c485b0"/>
          <stop offset=".76" stopColor="#ffd1a2"/>
        </linearGradient>
        <linearGradient id={id+"-lake"} x2="0" y2="1">
          <stop stopColor="#ffccab"/><stop offset=".34" stopColor="#a879ab"/><stop offset="1" stopColor="#332865"/>
        </linearGradient>
        <radialGradient id={id+"-glow"}>
          <stop stopColor="#fff4c8"/><stop offset="1" stopColor="#ffb58c" stopOpacity="0"/>
        </radialGradient>
      </defs>
      <path fill={paint("sky")} d="M0 0H240V268H0z"/>
      <circle cx="120" cy="189" r="102" fill={paint("glow")}/>
      {Array.from({length:52},(_,i) => <circle key={i} fill="#fff2d8"
        cx={(seed+i*79+i*i*17)%240} cy={(seed*3+i*i*23+i*7)%150}
        r={i%6===0?1.1:.65} opacity={.38+(i%5)*.13}/>)}
      <g stroke="#ffe6c6" strokeWidth=".7">
        <circle cx="120" cy="108" r="81" opacity=".42"/>
        <circle cx="120" cy="108" r="71" opacity=".7" strokeDasharray="1 4"/>
        <path d="M120 9V42M33 108H48M192 108H207"/>
      </g>
      <g fill="#fff1cd">
        <path d="M120 14Q121 26 129 27Q121 28 120 40Q119 28 111 27Q119 26 120 14"/>
        <path d="M44 67l2 6 5 2-5 1-2 7-1-7-6-1 6-2zm147 54 2 6 5 2-5 1-2 7-1-7-6-1 6-2z"/>
      </g>
      <path fill="#996898" d="M0 164L32 154 61 178 76 171 112 193 136 186 147 188 193 160 210 171 240 152V215H0Z"/>
      <path fill="#624982" d="M0 145Q22 151 48 179L67 183 89 197 118 205 175 183 195 178 240 151V217H0Z"/>
      <path fill="#49336c" d="M0 169Q51 194 99 205H160Q200 183 240 181V221H0Z"/>
      <path fill={paint("lake")} d="M0 205H240V268H0z"/>
      {Array.from({length:24},(_,i) => <rect key={i} fill="#ffe5bd" opacity={.84-i*.03}
        x={101+(i*23)%27} y={206+i*2.6} width={7+(i*13)%21} height=".9" rx=".45"/>)}
      <path fill="#322554" d="M240 179Q206 198 188 201L153 208 240 214ZM0 177L28 197 65 207 89 215 0 221Z"/>
      <path fill="#1c1838" d="M0 193Q26 216 49 218T109 241Q56 246 31 268H0ZM240 204Q212 224 191 224L149 234 178 236 122 252 112 268H240Z"/>
      <g fill="#1c1838">
        {[7,17,27,33,46,202,211,218,228,236].map((x,i) =>
          <path key={x} transform={`translate(${x} ${x<100?220:231}) scale(${.48+(i*23%9)/12})`}
            d="M0-48L-6-26H-3L-9-15H-5L-12 0H12L5-15H9L3-26H6Z"/>)}
      </g>
      <g fill="#fff1db" stroke="#513468" strokeWidth="2" strokeLinejoin="round">
        <circle cx="120" cy="88" r="25"/>
        <path d="M75 151C75 130 94 119 120 119S165 130 165 151Q165 159 156 159H84Q75 159 75 151Z"/>
      </g>
    </svg>
  );
}
