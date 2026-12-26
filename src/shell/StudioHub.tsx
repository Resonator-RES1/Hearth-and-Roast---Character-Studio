import React from 'react';
import { ArrowRight, Paintbrush, Play } from 'lucide-react';
import { playStudioSfx, unlockStudioAudio } from './stage/studioAudio';
import type {
  StudioHubRecentItem,
  StudioHubSummary,
  StudioWorkbenchId,
} from './types';

interface StudioHubProps {
  summary: StudioHubSummary;
  onEnterWorkbench: (id: StudioWorkbenchId) => void;
  onPrefetchWorkbench?: (id: StudioWorkbenchId) => void;
  onOpenRecentItem: (item: StudioHubRecentItem) => void;
  onStartNewPiece: () => void;
}

const WORKBENCH_LABELS: Record<StudioWorkbenchId, string> = {
  ASSET_MAKER: 'Asset Maker',
  PUPPET: 'Cast Stage',
  ROOMS: 'Room Architect',
  PROPS: 'Object Gallery',
};

/** Abstract Bauhaus/Ligne Claire plate — Asset Maker: Tessellation dissolving into vector curves */
const AssetMakerCardArtwork: React.FC = () => (
  <svg viewBox="0 0 360 220" className="w-full h-full" aria-hidden="true">
    <defs>
      <radialGradient id="hubArtAssetGlowA" cx="30%" cy="54%" r="48%">
        <stop offset="0%" stopColor="#D4603A" stopOpacity="0.28" />
        <stop offset="100%" stopColor="#0A1213" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="hubArtAssetGlowB" cx="76%" cy="38%" r="44%">
        <stop offset="0%" stopColor="#52B3A6" stopOpacity="0.22" />
        <stop offset="100%" stopColor="#0A1213" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="hubArtRibbonWarm" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#D4603A" />
        <stop offset="60%" stopColor="#E3B261" />
        <stop offset="100%" stopColor="#F7F1E5" />
      </linearGradient>
    </defs>

    <rect width="360" height="220" fill="#0A1213" />
    <rect width="360" height="220" fill="url(#hubArtAssetGlowA)" />
    <rect width="360" height="220" fill="url(#hubArtAssetGlowB)" />

    {/* Atelier drafting arch & crop ticks */}
    <path d="M 38 192 A 152 152 0 0 1 322 192" fill="none" stroke="#24403E" strokeWidth="1" />
    <path d="M 68 192 A 120 120 0 0 1 292 192" fill="none" stroke="#1E3534" strokeWidth="0.9" strokeDasharray="3 5" />
    <g stroke="#345654" strokeWidth="1" opacity="0.65">
      <line x1="22" y1="22" x2="32" y2="22" />
      <line x1="22" y1="22" x2="22" y2="32" />
      <line x1="338" y1="22" x2="328" y2="22" />
      <line x1="338" y1="22" x2="338" y2="32" />
      <line x1="22" y1="198" x2="32" y2="198" />
      <line x1="22" y1="198" x2="22" y2="188" />
      <line x1="338" y1="198" x2="328" y2="198" />
      <line x1="338" y1="198" x2="338" y2="188" />
    </g>

    {/* Warm sun-disc anchor */}
    <circle cx="152" cy="84" r="44" fill="#E3B261" fillOpacity="0.16" />
    <path d="M 118 118 A 42 42 0 0 1 182 70" fill="none" stroke="#E3B261" strokeWidth="1.2" opacity="0.45" />

    {/* Sweeping vector ribbons emerging from the tessellation */}
    <path
      d="M 112 162 C 166 164, 188 118, 232 84 C 258 64, 286 54, 318 58 L 318 82 C 288 79, 266 88, 244 106 C 204 140, 178 184, 112 184 Z"
      fill="url(#hubArtRibbonWarm)"
      stroke="#2B1B17"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    <path
      d="M 112 114 C 156 112, 186 144, 224 158 C 258 170, 288 164, 316 144 L 316 164 C 284 185, 250 189, 214 176 C 174 161, 148 134, 112 135 Z"
      fill="#52B3A6"
      stroke="#2B1B17"
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
    <path
      d="M 122 86 C 164 62, 214 68, 262 114 C 282 133, 300 132, 318 116"
      fill="none"
      stroke="#F7F1E5"
      strokeWidth="2.2"
      strokeLinecap="round"
    />

    {/* Hand-laid chromatic mosaic cluster (left half) */}
    <g stroke="#2B1B17" strokeWidth="2" strokeLinejoin="round">
      <rect x="48" y="140" width="24" height="24" rx="2" fill="#563927" />
      <rect x="74" y="140" width="24" height="24" rx="2" fill="#A64028" />
      <rect x="100" y="140" width="24" height="24" rx="2" fill="#D4603A" />

      <rect x="48" y="114" width="24" height="24" rx="2" fill="#D4603A" />
      <rect x="74" y="114" width="24" height="24" rx="2" fill="#F2DEC0" />
      <rect x="100" y="114" width="24" height="24" rx="2" fill="#E3B261" />
      <rect x="126" y="122" width="16" height="16" rx="2" fill="#F7F1E5" />

      <rect x="48" y="88" width="24" height="24" rx="2" fill="#A64028" />
      <rect x="74" y="88" width="24" height="24" rx="2" fill="#D4603A" />
      <rect x="100" y="88" width="24" height="24" rx="2" fill="#52B3A6" />

      <rect x="74" y="62" width="24" height="24" rx="2" fill="#E3B261" />
      <rect x="100" y="62" width="18" height="18" rx="2" fill="#F7F1E5" />
      <rect x="52" y="66" width="16" height="16" rx="2" fill="none" stroke="#D4603A" strokeWidth="1.5" />
      <rect x="130" y="54" width="12" height="12" rx="1.5" fill="#D4603A" opacity="0.92" />
    </g>

    {/* Crisp Bezier tangent handles & anchor nodes */}
    <g>
      <line x1="204" y1="74" x2="268" y2="54" stroke="#F7F1E5" strokeWidth="1" strokeOpacity="0.65" />
      <circle cx="204" cy="74" r="3.2" fill="#0A1213" stroke="#F7F1E5" strokeWidth="1.6" />
      <circle cx="268" cy="54" r="3.2" fill="#0A1213" stroke="#F7F1E5" strokeWidth="1.6" />
      <rect x="231" y="60" width="8" height="8" transform="rotate(45 235 64)" fill="#52B3A6" stroke="#0A1213" strokeWidth="1.4" />
      <circle cx="318" cy="116" r="4" fill="#F7F1E5" stroke="#2B1B17" strokeWidth="1.6" />
    </g>

    {/* Subtle floating geometric sparks */}
    <circle cx="288" cy="192" r="2.2" fill="#E3B261" opacity="0.85" />
    <circle cx="272" cy="40" r="2" fill="#52B3A6" opacity="0.8" />
    <line x1="40" y1="176" x2="320" y2="176" stroke="#2B4846" strokeWidth="0.9" opacity="0.5" />
  </svg>
);

/** Abstract Bauhaus/Ligne Claire plate — Cast Stage: Kinetic sculptural balance & orbital arcs */
const CastStageArtwork: React.FC = () => (
  <svg viewBox="0 0 360 220" className="w-full h-full" aria-hidden="true">
    <defs>
      <radialGradient id="hubArtCastGlowA" cx="50%" cy="46%" r="48%">
        <stop offset="0%" stopColor="#D4603A" stopOpacity="0.24" />
        <stop offset="100%" stopColor="#0A1213" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="hubArtCastGlowB" cx="50%" cy="80%" r="42%">
        <stop offset="0%" stopColor="#52B3A6" stopOpacity="0.22" />
        <stop offset="100%" stopColor="#0A1213" stopOpacity="0" />
      </radialGradient>
    </defs>

    <rect width="360" height="220" fill="#0A1213" />
    <rect width="360" height="220" fill="url(#hubArtCastGlowA)" />
    <rect width="360" height="220" fill="url(#hubArtCastGlowB)" />

    {/* Vertical plumb line & compass rings */}
    <line x1="180" y1="20" x2="180" y2="200" stroke="#284745" strokeWidth="1" strokeDasharray="3 5" />
    <circle cx="180" cy="108" r="78" fill="none" stroke="#1E3837" strokeWidth="1" />
    <ellipse cx="180" cy="112" rx="116" ry="34" transform="rotate(-14 180 112)" fill="none" stroke="#2C5250" strokeWidth="1.1" />

    {/* Isometric halo stage at base */}
    <ellipse cx="180" cy="172" rx="108" ry="26" fill="none" stroke="#264746" strokeWidth="1" strokeDasharray="3 4" />
    <ellipse cx="180" cy="172" rx="64" ry="16" fill="#52B3A6" fillOpacity="0.08" stroke="#52B3A6" strokeWidth="1.6" />
    <ellipse cx="180" cy="172" rx="38" ry="9" fill="#060B0C" opacity="0.68" />

    {/* Ghosted cadence / rotation echo silhouettes */}
    <path
      d="M 146 154 C 122 126, 126 78, 152 54"
      fill="none"
      stroke="#F7F1E5"
      strokeOpacity="0.16"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path
      d="M 214 154 C 238 126, 234 78, 208 54"
      fill="none"
      stroke="#F7F1E5"
      strokeOpacity="0.16"
      strokeWidth="2"
      strokeLinecap="round"
    />

    {/* Rear teal crescent halo */}
    <path
      d="M 176 48 A 56 56 0 0 1 224 128 A 46 50 0 0 0 176 48 Z"
      fill="#265A56"
      stroke="#2B1B17"
      strokeWidth="2"
      strokeLinejoin="round"
    />

    {/* Sculptural draped lower form (buttercream + parchment cel shadow) */}
    <path
      d="M 148 164 C 144 124, 154 96, 180 86 C 206 96, 216 124, 212 164 Q 180 174 148 164 Z"
      fill="#F7F1E5"
      stroke="#2B1B17"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    <path
      d="M 180 86 C 206 96, 216 124, 212 164 Q 196 169 184 168 C 194 134, 192 106, 180 86 Z"
      fill="#E1CEB0"
    />
    <path
      d="M 148 164 C 144 124, 154 96, 180 86 C 206 96, 216 124, 212 164 Q 180 174 148 164 Z"
      fill="none"
      stroke="#2B1B17"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />

    {/* Asymmetric terracotta mantle ribbon */}
    <path
      d="M 134 114 C 154 92, 194 94, 224 118 C 218 134, 196 142, 174 136 C 154 130, 140 126, 134 114 Z"
      fill="#D4603A"
      stroke="#2B1B17"
      strokeWidth="2.3"
      strokeLinejoin="round"
    />
    <path
      d="M 174 136 C 196 142, 218 134, 224 118 L 210 112 C 196 124, 182 128, 174 136 Z"
      fill="#A84326"
    />
    <path
      d="M 134 114 C 154 92, 194 94, 224 118 C 218 134, 196 142, 174 136 C 154 130, 140 126, 134 114 Z"
      fill="none"
      stroke="#2B1B17"
      strokeWidth="2.3"
      strokeLinejoin="round"
    />

    {/* Poised head-sphere with crescent cel highlight */}
    <circle cx="180" cy="62" r="24" fill="#E3B261" stroke="#2B1B17" strokeWidth="2.4" />
    <path
      d="M 180 38 A 24 24 0 0 1 180 86 A 18 24 0 0 0 180 38 Z"
      fill="#C48E3D"
    />
    <circle cx="171" cy="54" r="6" fill="#FAF0DC" fillOpacity="0.6" />
    <circle cx="180" cy="62" r="24" fill="none" stroke="#2B1B17" strokeWidth="2.4" />

    {/* Sweeping orbital foreground curve & counterweight nodes */}
    <path
      d="M 76 138 C 118 118, 226 84, 286 80"
      fill="none"
      stroke="#52B3A6"
      strokeWidth="1.5"
      strokeOpacity="0.72"
    />
    <circle cx="104" cy="127" r="6.5" fill="#52B3A6" stroke="#2B1B17" strokeWidth="1.8" />
    <circle cx="256" cy="84" r="5" fill="#F7F1E5" stroke="#2B1B17" strokeWidth="1.6" />
    <circle cx="232" cy="166" r="3" fill="#D4603A" />
    <circle cx="122" cy="168" r="2.2" fill="#E3B261" opacity="0.85" />
  </svg>
);

/** Abstract Bauhaus/Ligne Claire plate — Room Architect: Constructivist planes & diagonal light shafts */
const RoomArchitectArtwork: React.FC = () => (
  <svg viewBox="0 0 360 220" className="w-full h-full" aria-hidden="true">
    <defs>
      <radialGradient id="hubArtRoomGlow" cx="56%" cy="44%" r="54%">
        <stop offset="0%" stopColor="#E3B261" stopOpacity="0.24" />
        <stop offset="100%" stopColor="#0A1213" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="hubArtLightShaft" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#F5CE7E" stopOpacity="0.48" />
        <stop offset="65%" stopColor="#E3B261" stopOpacity="0.16" />
        <stop offset="100%" stopColor="#E3B261" stopOpacity="0" />
      </linearGradient>
    </defs>

    <rect width="360" height="220" fill="#0A1213" />
    <rect width="360" height="220" fill="url(#hubArtRoomGlow)" />

    {/* Subtle architectural compass arcs */}
    <path d="M 64 196 A 140 140 0 0 1 204 56" fill="none" stroke="#274442" strokeWidth="1" />
    <line x1="204" y1="22" x2="204" y2="198" stroke="#213938" strokeWidth="0.9" strokeDasharray="3 5" />
    <line x1="40" y1="184" x2="320" y2="184" stroke="#213938" strokeWidth="0.9" />

    {/* Stepped axonometric base plinth */}
    <polygon points="180,192 66,136 180,82 294,136" fill="#183030" stroke="#2B1B17" strokeWidth="2.1" strokeLinejoin="round" />
    <polygon points="66,136 180,192 180,204 66,148" fill="#112222" stroke="#2B1B17" strokeWidth="2" strokeLinejoin="round" />
    <polygon points="294,136 180,192 180,204 294,148" fill="#0D191A" stroke="#2B1B17" strokeWidth="2" strokeLinejoin="round" />

    {/* Rear deep-teal monolith wing */}
    <polygon points="180,26 276,72 276,144 180,98" fill="#234847" stroke="#2B1B17" strokeWidth="2.2" strokeLinejoin="round" />
    <polygon points="180,26 276,72 260,80 164,34" fill="#3C706B" stroke="#2B1B17" strokeWidth="1.9" strokeLinejoin="round" />

    {/* Tall sunlit buttercream architectural plane with sculpted arch negative space */}
    <path
      d="M 86 146 L 86 58 L 180 14 L 180 102 Z"
      fill="#F3E4C6"
      stroke="#2B1B17"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    <path
      d="M 118 130 L 118 88 C 118 66, 148 52, 148 74 L 148 116 Z"
      fill="#102121"
      stroke="#2B1B17"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path
      d="M 126 126 L 126 90 C 126 76, 142 66, 148 72 L 148 116 Z"
      fill="#A64028"
    />

    {/* Mid parchment return plane */}
    <polygon points="180,102 248,134 248,162 180,130" fill="#DFC395" stroke="#2B1B17" strokeWidth="2.1" strokeLinejoin="round" />

    {/* Foreground terracotta stepped threshold slab */}
    <polygon points="180,174 128,149 178,125 230,150" fill="#D4603A" stroke="#2B1B17" strokeWidth="2.2" strokeLinejoin="round" />
    <polygon points="128,149 180,174 180,188 128,163" fill="#B0482A" stroke="#2B1B17" strokeWidth="2.1" strokeLinejoin="round" />
    <polygon points="230,150 180,174 180,188 230,164" fill="#8C361E" stroke="#2B1B17" strokeWidth="2.1" strokeLinejoin="round" />

    {/* Crisp De Chirico diagonal sunbeam across space */}
    <polygon points="148,74 282,138 228,166 118,130" fill="url(#hubArtLightShaft)" />
    <polygon points="180,14 294,68 276,72 164,34" fill="#F7F1E5" fillOpacity="0.16" />

    {/* Suspended golden-ratio drafting circle & node */}
    <circle cx="242" cy="54" r="18" fill="none" stroke="#E3B261" strokeWidth="1.4" opacity="0.72" />
    <circle cx="242" cy="54" r="3" fill="#E3B261" />
    <line x1="260" y1="54" x2="296" y2="54" stroke="#52B3A6" strokeWidth="1.2" opacity="0.65" />
    <circle cx="296" cy="54" r="2.6" fill="#52B3A6" />
  </svg>
);

/** Abstract Bauhaus/Ligne Claire plate — Object Gallery: Morandi still life on floating plinths */
const ObjectGalleryArtwork: React.FC = () => (
  <svg viewBox="0 0 360 220" className="w-full h-full" aria-hidden="true">
    <defs>
      <radialGradient id="hubArtObjectGlowA" cx="50%" cy="54%" r="48%">
        <stop offset="0%" stopColor="#52B3A6" stopOpacity="0.22" />
        <stop offset="100%" stopColor="#0A1213" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="hubArtObjectGlowB" cx="56%" cy="42%" r="36%">
        <stop offset="0%" stopColor="#E3B261" stopOpacity="0.16" />
        <stop offset="100%" stopColor="#0A1213" stopOpacity="0" />
      </radialGradient>
    </defs>

    <rect width="360" height="220" fill="#0A1213" />
    <rect width="360" height="220" fill="url(#hubArtObjectGlowA)" />
    <rect width="360" height="220" fill="url(#hubArtObjectGlowB)" />

    {/* Gallery halo & meridian hairlines */}
    <ellipse cx="180" cy="112" rx="134" ry="52" fill="none" stroke="#233E3D" strokeWidth="1" />
    <ellipse cx="180" cy="172" rx="118" ry="28" fill="none" stroke="#274644" strokeWidth="1" strokeDasharray="3 5" />

    {/* Rear half of tilted orbital brass ring */}
    <path
      d="M 86 122 A 98 30 0 0 1 274 92"
      fill="none"
      stroke="#E3B261"
      strokeWidth="1.5"
      strokeOpacity="0.58"
    />

    {/* Floating circular plinth base (matte slate + warm oak-sand top) */}
    <ellipse cx="180" cy="182" rx="84" ry="20" fill="#05090A" opacity="0.65" />
    <path
      d="M 96 154 L 96 168 A 84 24 0 0 0 264 168 L 264 154 Z"
      fill="#263B3A"
      stroke="#2B1B17"
      strokeWidth="2.3"
      strokeLinejoin="round"
    />
    <ellipse cx="180" cy="154" rx="84" ry="24" fill="#C9955A" stroke="#2B1B17" strokeWidth="2.3" />
    <ellipse cx="180" cy="154" rx="68" ry="18" fill="none" stroke="#8C5F34" strokeWidth="1" opacity="0.55" />

    {/* Crisp angled cast shadows across plinth top */}
    <ellipse cx="152" cy="155" rx="28" ry="7" fill="#6F4926" opacity="0.45" />
    <ellipse cx="196" cy="160" rx="26" ry="7" fill="#6F4926" opacity="0.42" />

    {/* Left-back tall tapered ochre monolith */}
    <polygon points="122,150 132,58 158,52 156,144" fill="#E3B261" stroke="#2B1B17" strokeWidth="2.2" strokeLinejoin="round" />
    <polygon points="158,52 174,58 170,150 156,144" fill="#BD883A" stroke="#2B1B17" strokeWidth="2.2" strokeLinejoin="round" />
    <polygon points="132,58 158,52 174,58 148,64" fill="#F5D89C" stroke="#2B1B17" strokeWidth="2" strokeLinejoin="round" />

    {/* Right-mid sculpted sage-teal botanical fin / arch */}
    <path
      d="M 206 150 C 206 108, 224 76, 250 66 C 254 102, 240 134, 218 152 Z"
      fill="#52B3A6"
      stroke="#2B1B17"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    <path
      d="M 224 148 C 236 126, 246 98, 250 66 C 242 96, 228 122, 214 148 Z"
      fill="#388077"
    />

    {/* Center-foreground terracotta amphora dome & pedestal collar */}
    <ellipse cx="186" cy="158" rx="32" ry="10" fill="#8C361E" stroke="#2B1B17" strokeWidth="2" />
    <path
      d="M 156 155 C 154 114, 170 96, 186 96 C 202 96, 218 114, 216 155 Q 186 164 156 155 Z"
      fill="#D4603A"
      stroke="#2B1B17"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    <path
      d="M 186 96 C 202 96, 218 114, 216 155 Q 202 160 190 159 C 198 130, 196 108, 186 96 Z"
      fill="#A84326"
    />
    <path
      d="M 156 155 C 154 114, 170 96, 186 96 C 202 96, 218 114, 216 155 Q 186 164 156 155 Z"
      fill="none"
      stroke="#2B1B17"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />

    {/* Poised floating cream pearl sphere above the dome */}
    <circle cx="186" cy="76" r="10.5" fill="#F7F1E5" stroke="#2B1B17" strokeWidth="2" />
    <circle cx="182" cy="72" r="2.8" fill="#FFFFFF" opacity="0.7" />

    {/* Front half of tilted orbital brass ring weaving in front of the triad */}
    <path
      d="M 86 122 A 98 30 0 0 0 274 92"
      fill="none"
      stroke="#F5D89C"
      strokeWidth="1.6"
      strokeOpacity="0.82"
    />
    <circle cx="102" cy="134" r="3.4" fill="#F7F1E5" stroke="#2B1B17" strokeWidth="1.2" />
    <circle cx="258" cy="74" r="2.6" fill="#52B3A6" />
  </svg>
);

const HUB_WORKBENCHES: readonly {
  id: StudioWorkbenchId;
  title: string;
  meta: string;
  description: string;
  cta: string;
  featured?: boolean;
  artwork: React.ComponentType;
}[] = [
  {
    id: 'ASSET_MAKER',
    title: 'Asset Maker',
    meta: 'Authoring · Pixel-to-Vector · 15 Swatch Packs',
    description:
      'Paint handcrafted Front & Back wardrobe pieces on a crisp pixel grid, compile smooth Ligne Claire vectors, and tune material swatches.',
    cta: 'Open Asset Maker',
    featured: true,
    artwork: AssetMakerCardArtwork,
  },
  {
    id: 'PUPPET',
    title: 'Cast Stage',
    meta: 'Staging · 3 Workspaces · 4-Angle Rig',
    description:
      'Dress characters with live-synced wardrobe sets, dial expressions and look-at poses, and author stop-motion animation clips.',
    cta: 'Open Cast Stage',
    artwork: CastStageArtwork,
  },
  {
    id: 'ROOMS',
    title: 'Room Architect',
    meta: '3D Stage · Cutaway & Composites · Blueprint',
    description:
      'Inspect standalone rooms and multi-room layouts, verify 0.5T wall grids, swap part swatches, and tune lighting rigs.',
    cta: 'Open Room Architect',
    artwork: RoomArchitectArtwork,
  },
  {
    id: 'PROPS',
    title: 'Object Gallery',
    meta: '3D Stage · SmartProps & Decor · Blueprint',
    description:
      'Review café furniture, machinery, and animated foliage on adaptive pedestals with direct part-level material swaps.',
    cta: 'Open Object Gallery',
    artwork: ObjectGalleryArtwork,
  },
];

const KIND_LABELS: Record<StudioHubRecentItem['kind'], string> = {
  painted_piece: 'Painted Piece',
  painted_set: 'Saved Set',
  custom_character: 'Character Look',
};

/** Bespoke Ligne Claire coffee-bean & aroma stamp emblem for the Hearth & Roast header */
const StudioCrestMark: React.FC = () => (
  <svg viewBox="0 0 44 44" className="w-10 h-10 shrink-0" aria-hidden="true">
    <defs>
      <linearGradient id="crestTileFill" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#1B3132" />
        <stop offset="100%" stopColor="#0D191A" />
      </linearGradient>
    </defs>
    {/* Chamfered square roaster stamp frame */}
    <rect
      x="4"
      y="4"
      width="36"
      height="36"
      rx="9"
      fill="url(#crestTileFill)"
      stroke="#365957"
      strokeWidth="1.2"
    />
    {/* Rising golden-ochre roast aroma curls */}
    <path
      d="M 18 15 C 16.5 12.8, 19.5 11.2, 18 9"
      fill="none"
      stroke="#E3B261"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
    <path
      d="M 24.5 14 C 23 11.6, 26 9.8, 24.5 7.5"
      fill="none"
      stroke="#E3B261"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeOpacity="0.82"
    />
    {/* Tilted roasted coffee bean with split cel shading and cream crease */}
    <g transform="rotate(-26 22 26)">
      <ellipse
        cx="22"
        cy="26"
        rx="10.2"
        ry="7.4"
        fill="#D4603A"
        stroke="#2B1B17"
        strokeWidth="1.8"
      />
      <path
        d="M 12 26.8 C 16 25, 22 27.6, 32 25.2 A 10.2 7.4 0 0 1 12 26.8 Z"
        fill="#9A3D21"
      />
      <path
        d="M 12.4 26.4 C 17 24.4, 21.8 28.2, 31.6 25.5"
        fill="none"
        stroke="#F7F1E5"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <ellipse
        cx="22"
        cy="26"
        rx="10.2"
        ry="7.4"
        fill="none"
        stroke="#2B1B17"
        strokeWidth="1.8"
      />
    </g>
    {/* Subtle warm plate baseline */}
    <line
      x1="13"
      y1="36"
      x2="31"
      y2="36"
      stroke="#52B3A6"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeOpacity="0.55"
    />
  </svg>
);

/** Full-bleed softly atmospheric Bauhaus color-field backdrop using GPU-native multi-stop gradients (zero expensive SVG filter passes) */
const HubAmbientBackdrop: React.FC = () => (
  <div
    className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none bg-[#081011]"
    aria-hidden="true"
  >
    <div
      className="absolute inset-0"
      style={{
        backgroundImage: [
          'radial-gradient(ellipse 46% 42% at 14% 18%, rgba(212,96,58,0.22) 0%, rgba(212,96,58,0.08) 42%, rgba(8,16,17,0) 76%)',
          'radial-gradient(ellipse 40% 34% at 52% 10%, rgba(227,178,97,0.12) 0%, rgba(227,178,97,0.04) 48%, rgba(8,16,17,0) 78%)',
          'radial-gradient(ellipse 44% 42% at 88% 24%, rgba(82,179,166,0.19) 0%, rgba(82,179,166,0.06) 46%, rgba(8,16,17,0) 76%)',
          'radial-gradient(ellipse 52% 40% at 76% 88%, rgba(42,109,104,0.24) 0%, rgba(42,109,104,0.07) 48%, rgba(8,16,17,0) 78%)',
          'radial-gradient(ellipse 44% 38% at 18% 88%, rgba(140,54,30,0.22) 0%, rgba(140,54,30,0.06) 46%, rgba(8,16,17,0) 78%)',
          'radial-gradient(ellipse 26% 24% at 82% 30%, rgba(247,241,229,0.07) 0%, rgba(247,241,229,0) 72%)',
        ].join(', '),
      }}
    />

    <svg
      viewBox="0 0 1600 1000"
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 w-full h-full"
    >
      <defs>
        <linearGradient id="hubBgWarmRibbon" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#D4603A" stopOpacity="0" />
          <stop offset="22%" stopColor="#D4603A" stopOpacity="0.16" />
          <stop offset="56%" stopColor="#E3B261" stopOpacity="0.11" />
          <stop offset="86%" stopColor="#F7F1E5" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#F7F1E5" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="hubBgTealWave" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#1A4D4B" stopOpacity="0" />
          <stop offset="28%" stopColor="#2A6D68" stopOpacity="0.18" />
          <stop offset="68%" stopColor="#52B3A6" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#52B3A6" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Soft transparent-feathered sculptural ribbons echoing the four card plates */}
      <path
        d="M -60 560 C 260 440, 440 160, 820 120 C 1060 95, 1280 210, 1660 80 L 1660 220 C 1280 330, 1060 225, 810 250 C 480 285, 290 590, -60 710 Z"
        fill="url(#hubBgWarmRibbon)"
      />
      <path
        d="M -40 820 C 340 760, 620 520, 1040 580 C 1300 620, 1460 480, 1660 410 L 1660 660 C 1420 740, 1240 860, 940 820 C 560 770, 260 960, -40 990 Z"
        fill="url(#hubBgTealWave)"
      />

      {/* Crisp low-opacity geometric drafting overlay */}
      <g fill="none" strokeLinecap="round">
        <circle cx="800" cy="500" r="460" stroke="#7FA7A4" strokeOpacity="0.07" strokeWidth="1" />
        <circle cx="800" cy="500" r="680" stroke="#7FA7A4" strokeOpacity="0.05" strokeWidth="1" strokeDasharray="6 10" />
        <ellipse
          cx="800"
          cy="520"
          rx="740"
          ry="210"
          transform="rotate(-9 800 520)"
          stroke="#E3B261"
          strokeOpacity="0.08"
          strokeWidth="1"
        />
        <line x1="180" y1="0" x2="620" y2="1000" stroke="#7FA7A4" strokeOpacity="0.05" strokeWidth="1" />
        <line x1="1420" y1="0" x2="980" y2="1000" stroke="#7FA7A4" strokeOpacity="0.05" strokeWidth="1" />
      </g>
    </svg>

    <div
      className="absolute inset-0"
      style={{
        backgroundImage:
          'radial-gradient(ellipse 68% 66% at 50% 48%, rgba(8,16,17,0) 0%, rgba(6,12,13,0.34) 76%, rgba(4,8,9,0.72) 100%)',
      }}
    />
  </div>
);

/**
 * Workshop Launcher Hub landing screen.
 * Strictly domain-agnostic: receives live studio counts and recent saved items
 * from the App Shell and routes directly into any workbench or saved asset.
 */
export const StudioHub: React.FC<StudioHubProps> = ({
  summary,
  onEnterWorkbench,
  onPrefetchWorkbench,
  onOpenRecentItem,
  onStartNewPiece,
}) => {
  const handleEnter = (id: StudioWorkbenchId) => {
    unlockStudioAudio();
    playStudioSfx('snap_capture', 0.8);
    onEnterWorkbench(id);
  };

  const handleOpenRecent = (item: StudioHubRecentItem) => {
    unlockStudioAudio();
    playStudioSfx('key_tick', 0.78);
    onOpenRecentItem(item);
  };

  const resumeLabel = WORKBENCH_LABELS[summary.lastWorkbench] ?? 'Asset Maker';

  return (
    <div
      className="relative h-full w-full bg-[#081011] text-[#F7F1E5] overflow-y-auto overflow-x-hidden studio-scroll"
      data-testid="studio-hub"
    >
      <HubAmbientBackdrop />

      <div className="relative z-10 min-h-full flex flex-col justify-between">
      {/* Editorial Atelier Header */}
      <header className="sticky top-0 z-20 w-full bg-[#0A1314]/82 backdrop-blur-md overflow-hidden">
        {/* Subtle decorative drafting arcs inside the header */}
        <svg
          viewBox="0 0 1360 96"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 w-full h-full pointer-events-none select-none"
          aria-hidden="true"
        >
          <path
            d="M 1040 96 A 140 140 0 0 1 1310 24"
            fill="none"
            stroke="#E3B261"
            strokeOpacity="0.16"
            strokeWidth="1"
          />
          <circle cx="1185" cy="96" r="68" fill="#52B3A6" fillOpacity="0.06" />
          <circle cx="132" cy="-24" r="96" fill="#D4603A" fillOpacity="0.08" />
          <line x1="0" y1="68" x2="1360" y2="68" stroke="#F7F1E5" strokeOpacity="0.03" strokeWidth="1" />
        </svg>

        <div className="relative max-w-[1360px] mx-auto px-5 sm:px-8 min-h-[78px] py-3 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3.5 min-w-0">
            <StudioCrestMark />
            <div className="min-w-0">
              <h1 className="font-display text-[23px] sm:text-[26px] font-semibold leading-none tracking-[-0.02em] text-[#F7F1E5] whitespace-nowrap">
                Hearth
                <span className="italic font-normal text-[#E3B261] mx-1.5">&amp;</span>
                Roast
              </h1>
              <p className="mt-1.5 text-[10px] font-medium uppercase tracking-[0.2em] text-[#8DA9A7] whitespace-nowrap">
                Diorama Asset Studio
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div
              className="hidden sm:flex items-center gap-1.5 pr-4 border-r border-[#F7F1E5]/10"
              aria-hidden="true"
            >
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#D4603A] border border-[#2B1B17]/70" />
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#E3B261] border border-[#2B1B17]/70" />
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#F7F1E5] border border-[#2B1B17]/70" />
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#52B3A6] border border-[#2B1B17]/70" />
            </div>

            <button
              type="button"
              onClick={() => handleEnter(summary.lastWorkbench)}
              onPointerEnter={() => onPrefetchWorkbench?.(summary.lastWorkbench)}
              onFocus={() => onPrefetchWorkbench?.(summary.lastWorkbench)}
              data-testid="hub-resume-last"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D4603A] hover:bg-[#E16F49] text-[#FFF9F2] text-xs font-semibold transition-colors shadow-[0_8px_22px_-6px_rgba(212,96,58,0.52),inset_0_1px_0_rgba(255,236,214,0.28)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>Resume {resumeLabel}</span>
            </button>
          </div>
        </div>

        {/* Fine chromatic gradient bottom seam */}
        <div
          className="h-px w-full bg-gradient-to-r from-[#D4603A]/35 via-[#E3B261]/28 to-[#52B3A6]/35"
          aria-hidden="true"
        />
      </header>

      <main className="relative z-10 flex-1 w-full max-w-[1360px] mx-auto px-5 sm:px-8 py-8 sm:py-10 space-y-8">
        {/* Live Workshop Stats Bar */}
        <section aria-label="Workshop overview" className="space-y-2">
          <div className="grid grid-cols-2 lg:grid-cols-4 rounded-xl bg-[#0D1819]/82 border border-[#263C3A]/75 divide-y lg:divide-y-0 lg:divide-x divide-[#223634]/75 overflow-hidden shadow-[0_14px_38px_-18px_rgba(0,0,0,0.6)]">
            {summary.stats.map((stat) => (
              <button
                key={stat.id}
                type="button"
                onClick={() => handleEnter(stat.targetWorkbench)}
                onPointerEnter={() => onPrefetchWorkbench?.(stat.targetWorkbench)}
                onFocus={() => onPrefetchWorkbench?.(stat.targetWorkbench)}
                data-testid={`hub-stat-${stat.id}`}
                className="px-5 py-4 text-left hover:bg-[#162728]/70 transition-colors cursor-pointer group"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-[#98B2B0] group-hover:text-[#E5EEEB] transition-colors">
                    {stat.label}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#587573] group-hover:text-[#52B3A6] transition-colors shrink-0" />
                </div>
                <div className="mt-1.5 flex items-baseline gap-2.5">
                  <span className="text-2xl font-bold font-mono tabular-nums text-[#F7F1E5]">
                    {stat.value}
                  </span>
                  <span className="text-[11px] text-[#7F9B99] truncate">{stat.detail}</span>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Four Workbench Launcher Cards */}
        <section aria-label="Studio workbenches" className="space-y-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-sm font-semibold text-[#F0E9DB]">Workbenches</h2>
            <span className="text-xs text-[#84A09E]">
              Author designs in Asset Maker · Stage and export across three viewports
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 xl:gap-4">
            {HUB_WORKBENCHES.map((card) => {
              const Artwork = card.artwork;
              return (
                <article
                  key={card.id}
                  data-testid={`hub-card-${card.id.toLowerCase()}`}
                  onPointerEnter={() => onPrefetchWorkbench?.(card.id)}
                  className={`group flex flex-col rounded-xl bg-[#0F1A1B]/84 border transition-colors overflow-hidden shadow-[0_18px_44px_-22px_rgba(0,0,0,0.72)] ${
                    card.featured
                      ? 'border-[#D4603A]/55 hover:border-[#D4603A]/85'
                      : 'border-[#263C3B]/80 hover:border-[#3E6461]'
                  }`}
                >
                  <div className="px-4 pt-4 pb-2">
                    <h3 className="text-[15px] font-semibold text-[#F7F1E5] leading-snug">
                      {card.title}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-[#84A09E] truncate">{card.meta}</p>
                  </div>

                  <div className="mx-4 my-2 rounded-lg bg-[#091112]/92 border border-[#1E3130] aspect-[16/10] overflow-hidden flex items-center justify-center">
                    <div className="w-full h-full transition-transform duration-500 ease-out group-hover:scale-[1.035]">
                      <Artwork />
                    </div>
                  </div>

                  <div className="px-4 pt-2 pb-4 flex-1 flex flex-col justify-between gap-4">
                    <p className="text-xs leading-relaxed text-[#9DB7B5]">{card.description}</p>

                    <button
                      type="button"
                      onClick={() => handleEnter(card.id)}
                      onFocus={() => onPrefetchWorkbench?.(card.id)}
                      data-testid={`enter-${card.id.toLowerCase()}`}
                      className={`w-full py-2 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                        card.featured
                          ? 'bg-[#D4603A] hover:bg-[#E16F49] text-[#FFF9F2] shadow-[inset_0_1px_0_rgba(255,236,214,0.22)]'
                          : 'bg-[#172728]/85 hover:bg-[#22393A] border border-[#2F4B49] text-[#EAE4D6]'
                      }`}
                    >
                      <span>{card.cta}</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Recent Saved Work */}
        <section aria-label="Recent saved work" className="space-y-3 pt-2 border-t border-[#F7F1E5]/[0.08]">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-baseline gap-2.5">
              <h2 className="text-sm font-semibold text-[#F0E9DB]">Recent Saved Work</h2>
              <span className="text-xs font-mono tabular-nums text-[#819D9B]">
                {summary.recentItems.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                unlockStudioAudio();
                playStudioSfx('key_tick', 0.78);
                onStartNewPiece();
              }}
              onPointerEnter={() => onPrefetchWorkbench?.('ASSET_MAKER')}
              data-testid="hub-new-piece"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#2E4947]/85 bg-[#0F1B1C]/82 hover:border-[#D4603A]/65 hover:text-[#F7C6A3] text-xs font-medium text-[#CFE0DE] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Paintbrush className="w-3.5 h-3.5 shrink-0" />
              <span>Craft Wardrobe Piece</span>
            </button>
          </div>

          {summary.recentItems.length === 0 ? (
            <div className="rounded-xl border border-[#243938]/80 bg-[#0D1819]/82 px-5 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-medium text-[#EAE4D6]">No custom saved items yet</p>
                <p className="text-xs text-[#88A3A1]">
                  Handcrafted wardrobe pieces, saved outfit sets, and custom characters you create will appear here for one-click access.
                </p>
              </div>
              <button
                type="button"
                onClick={onStartNewPiece}
                className="px-4 py-2 rounded-lg bg-[#D4603A] hover:bg-[#E16F49] text-xs font-semibold text-[#FFF9F2] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Craft First Piece
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {summary.recentItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleOpenRecent(item)}
                  onPointerEnter={() => onPrefetchWorkbench?.(item.targetWorkbench)}
                  data-testid={`hub-recent-${item.id}`}
                  className="group flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#0D1819]/82 border border-[#243938]/80 hover:border-[#3A5D5B] hover:bg-[#142324]/92 text-left transition-colors cursor-pointer min-w-0"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex items-center -space-x-1 shrink-0">
                      {(item.swatches.length > 0 ? item.swatches.slice(0, 3) : ['#D4603A']).map(
                        (hex, idx) => (
                          <span
                            key={`${item.id}-sw-${idx}`}
                            className="w-4 h-4 rounded-sm border border-[#0A1313]"
                            style={{ backgroundColor: hex }}
                          />
                        )
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#F7F1E5] truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-[#84A09E] truncate">
                        {KIND_LABELS[item.kind]} · {item.subtitle}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-[#5D7A78] group-hover:text-[#F7C6A3] shrink-0 transition-colors" />
                </button>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="relative z-10 w-full border-t border-[#F7F1E5]/[0.06] bg-[#081011]/72 px-6 py-3.5 text-center text-[11px] text-[#6B8684]">
        Hearth &amp; Roast Studio · Ligne Claire Asset Authoring &amp; Staging
      </footer>
      </div>
    </div>
  );
};
