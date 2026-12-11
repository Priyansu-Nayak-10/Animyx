export type CharacterCollectionId =
  | 'all'
  | 'big-three'
  | 'new-gen'
  | 'classic-legends'
  | 'dark-psychological'
  | 'more';

export type CharacterFranchiseId =
  | 'one-piece'
  | 'dragon-ball'
  | 'black-clover'
  | 'my-hero-academia'
  | 'demon-slayer'
  | 'attack-on-titan'
  | 'death-note'
  | 'solo-leveling'
  | 'naruto'
  | 'jujutsu-kaisen';

export interface CharacterCollection {
  id: CharacterCollectionId;
  label: string;
  description: string;
}

export interface CharacterFranchise {
  id: CharacterFranchiseId;
  title: string;
  anilistMediaId: number;
  collections: Exclude<CharacterCollectionId, 'all'>[];
}

export interface CharacterAvatarEntry {
  id: string;
  franchiseId: CharacterFranchiseId;
  franchiseTitle: string;
  collections: Exclude<CharacterCollectionId, 'all'>[];
  characterName: string;
  formLabel: string;
  imageUrl: string;
  objectPosition?: string;
  keywords: string[];
  anilistMediaId: number;
  anilistCharacterId?: number;
  verificationStatus: 'verified';
  sourceRef: string;
  attribution?: string;
  order: number;
  active: boolean;
}

/**
 * Approved external hosts for curated character avatar images.
 * Keep in sync with `next.config.ts` `images.remotePatterns` and CSP `img-src`.
 */
export const ALLOWED_CHARACTER_AVATAR_HOSTS = new Set<string>([
  's4.anilist.co',
]);

/**
 * Validates whether an avatar URL is permitted for `public.profiles.avatar_url`.
 * Accepts:
 *  - Local preset SVG paths (`/avatars/avatar-1.svg` .. `avatar-8.svg`) for legacy saved presets
 *  - This project's Supabase Storage `avatars` bucket URLs
 *  - Approved external character avatar hosts (`ALLOWED_CHARACTER_AVATAR_HOSTS`) over HTTPS
 */
export function isAllowedAvatarUrl(url: string): boolean {
  if (/^\/avatars\/avatar-[1-8]\.svg$/i.test(url)) {
    return true;
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:') {
    return false;
  }

  const host = parsed.hostname.toLowerCase();

  if (ALLOWED_CHARACTER_AVATAR_HOSTS.has(host)) {
    return true;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (supabaseUrl) {
    try {
      const supabaseHost = new URL(supabaseUrl).hostname.toLowerCase();
      if (
        host === supabaseHost &&
        parsed.pathname.startsWith('/storage/v1/object/public/avatars/')
      ) {
        return true;
      }
    } catch {
      // Ignore malformed env var
    }
  }

  return false;
}

export const CHARACTER_COLLECTIONS: CharacterCollection[] = [
  { id: 'all', label: 'All', description: 'Every character in the gallery' },
  { id: 'big-three', label: 'The Big Three', description: 'One Piece & Naruto icons' },
  { id: 'new-gen', label: 'New Gen', description: 'Modern shonen & dark fantasy' },
  { id: 'classic-legends', label: 'Classic Legends', description: 'Timeless powerhouse icons' },
  { id: 'dark-psychological', label: 'Dark & Psychological', description: 'Mind games & grim worlds' },
  { id: 'more', label: 'More', description: 'Additional fan-favorite franchises' },
];

export const CHARACTER_FRANCHISES: CharacterFranchise[] = [
  {
    id: 'one-piece',
    title: 'One Piece',
    anilistMediaId: 21,
    collections: ['big-three', 'classic-legends'],
  },
  {
    id: 'dragon-ball',
    title: 'Dragon Ball',
    anilistMediaId: 21175,
    collections: ['classic-legends'],
  },
  {
    id: 'black-clover',
    title: 'Black Clover',
    anilistMediaId: 97940,
    collections: ['new-gen', 'more'],
  },
  {
    id: 'my-hero-academia',
    title: 'My Hero Academia',
    anilistMediaId: 21459,
    collections: ['new-gen', 'more'],
  },
  {
    id: 'demon-slayer',
    title: 'Demon Slayer',
    anilistMediaId: 101922,
    collections: ['new-gen'],
  },
  {
    id: 'attack-on-titan',
    title: 'Attack on Titan',
    anilistMediaId: 110277,
    collections: ['dark-psychological', 'classic-legends'],
  },
  {
    id: 'death-note',
    title: 'Death Note',
    anilistMediaId: 1535,
    collections: ['dark-psychological', 'classic-legends'],
  },
  {
    id: 'solo-leveling',
    title: 'Solo Leveling',
    anilistMediaId: 151807,
    collections: ['new-gen', 'more'],
  },
  {
    id: 'naruto',
    title: 'Naruto',
    anilistMediaId: 1735,
    collections: ['big-three', 'classic-legends'],
  },
  {
    id: 'jujutsu-kaisen',
    title: 'Jujutsu Kaisen',
    anilistMediaId: 113415,
    collections: ['new-gen', 'dark-psychological'],
  },
];

type RawCharacterSeed = {
  id: string;
  franchiseId: CharacterFranchiseId;
  characterName: string;
  formLabel: string;
  imageUrl: string;
  anilistCharacterId: number;
  objectPosition?: string;
  keywords: string[];
};

const FRANCHISE_MAP = new Map<CharacterFranchiseId, CharacterFranchise>(
  CHARACTER_FRANCHISES.map((f) => [f.id, f]),
);

const RAW_CHARACTER_SEEDS: RawCharacterSeed[] = [
  // =========================================================================
  // 1. PROTAGONISTS FIRST (top of "All" view & #1 in each franchise)
  // =========================================================================
  {
    id: 'one-piece-monkey-d-luffy',
    franchiseId: 'one-piece',
    characterName: 'Monkey D. Luffy',
    formLabel: 'Straw Hat Captain',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b40-MNypXsxSRb1R.png',
    anilistCharacterId: 40,
    objectPosition: '50% 18%',
    keywords: ['luffy', 'straw hat', 'mugiwara', 'nika', 'gear 5'],
  },
  {
    id: 'dragon-ball-son-goku',
    franchiseId: 'dragon-ball',
    characterName: 'Son Goku',
    formLabel: 'Saiyan Hero · Z-Fighter',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/246-wsRRr6z1kii8.png',
    anilistCharacterId: 246,
    objectPosition: '50% 15%',
    keywords: ['goku', 'kakarot', 'saiyan', 'ultra instinct'],
  },
  {
    id: 'black-clover-asta',
    franchiseId: 'black-clover',
    characterName: 'Asta',
    formLabel: 'Black Bulls · Anti-Magic',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b123285-tKijiuQErDS0.png',
    anilistCharacterId: 123285,
    objectPosition: '50% 16%',
    keywords: ['asta', 'black bulls', 'anti magic', 'devil union'],
  },
  {
    id: 'mha-izuku-midoriya',
    franchiseId: 'my-hero-academia',
    characterName: 'Izuku Midoriya',
    formLabel: 'Deku · One For All',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b89028-8w1I9o1ISHMg.png',
    anilistCharacterId: 89028,
    objectPosition: '50% 18%',
    keywords: ['deku', 'midoriya', 'izuku', 'one for all'],
  },
  {
    id: 'demon-slayer-tanjiro-kamado',
    franchiseId: 'demon-slayer',
    characterName: 'Tanjiro Kamado',
    formLabel: 'Demon Slayer Corps · Sun Breathing',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b126071-BTNEc1nRIv68.png',
    anilistCharacterId: 126071,
    objectPosition: '50% 16%',
    keywords: ['tanjiro', 'kamado', 'hinokami kagura', 'sun breathing'],
  },
  {
    id: 'aot-eren-yeager',
    franchiseId: 'attack-on-titan',
    characterName: 'Eren Yeager',
    formLabel: 'Attack Titan · Final Season',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b40882-dsj7IP943WFF.jpg',
    anilistCharacterId: 40882,
    objectPosition: '50% 18%',
    keywords: ['eren', 'yeager', 'jaeger', 'attack titan', 'founding titan'],
  },
  {
    id: 'death-note-light-yagami',
    franchiseId: 'death-note',
    characterName: 'Light Yagami',
    formLabel: 'Kira · Final Arc',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b80-26EhwSsSqQ50.png',
    anilistCharacterId: 80,
    objectPosition: '50% 18%',
    keywords: ['light', 'kira', 'yagami', 'death note'],
  },
  {
    id: 'solo-leveling-sung-jinwoo',
    franchiseId: 'solo-leveling',
    characterName: 'Sung Jinwoo',
    formLabel: 'Shadow Monarch · S-Rank Hunter',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b129928-BCEjVaP0AQSw.png',
    anilistCharacterId: 129928,
    objectPosition: '50% 16%',
    keywords: ['sung jinwoo', 'jin-u seong', 'shadow monarch', 'arise'],
  },
  {
    id: 'naruto-naruto-uzumaki',
    franchiseId: 'naruto',
    characterName: 'Naruto Uzumaki',
    formLabel: 'Seventh Hokage · Nine-Tails',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b17-phjcWCkRuIhu.png',
    anilistCharacterId: 17,
    objectPosition: '50% 16%',
    keywords: ['naruto', 'uzumaki', 'hokage', 'kurama', 'baryon'],
  },
  {
    id: 'jjk-yuji-itadori',
    franchiseId: 'jujutsu-kaisen',
    characterName: 'Yuji Itadori',
    formLabel: 'Jujutsu High · Divergent Fist',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b127212-FVm2tD0erQ5B.png',
    anilistCharacterId: 127212,
    objectPosition: '50% 18%',
    keywords: ['yuji', 'itadori', 'black flash', 'sukuna vessel'],
  },

  // =========================================================================
  // 2. ONE PIECE MAIN & SUPPORTING CAST
  // =========================================================================
  {
    id: 'one-piece-roronoa-zoro',
    franchiseId: 'one-piece',
    characterName: 'Roronoa Zoro',
    formLabel: 'King of Hell · New World',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b62-S7oAeA9WInjV.png',
    anilistCharacterId: 62,
    keywords: ['zoro', 'straw hat', 'swordsman', 'enma'],
  },
  {
    id: 'one-piece-nami',
    franchiseId: 'one-piece',
    characterName: 'Nami',
    formLabel: 'New World · Zeus Clima-Tact',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b723-vp5hPptgnNEC.png',
    anilistCharacterId: 723,
    keywords: ['nami', 'navigator', 'straw hat'],
  },
  {
    id: 'one-piece-sanji',
    franchiseId: 'one-piece',
    characterName: 'Sanji',
    formLabel: 'Ifrit Jambe · New World',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b305-6lisPmHtCnLT.png',
    anilistCharacterId: 305,
    keywords: ['sanji', 'vinsmoke', 'black leg', 'straw hat'],
  },
  {
    id: 'one-piece-usopp',
    franchiseId: 'one-piece',
    characterName: 'Usopp',
    formLabel: 'Straw Hat Sniper',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b724-GFGgI9AJQkfy.jpg',
    anilistCharacterId: 724,
    keywords: ['usopp', 'sniper king', 'straw hat'],
  },
  {
    id: 'one-piece-tony-tony-chopper',
    franchiseId: 'one-piece',
    characterName: 'Tony Tony Chopper',
    formLabel: 'Straw Hat Doctor',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b309-H64NhbJ2ywIQ.jpg',
    anilistCharacterId: 309,
    keywords: ['chopper', 'straw hat', 'doctor'],
  },
  {
    id: 'one-piece-nico-robin',
    franchiseId: 'one-piece',
    characterName: 'Nico Robin',
    formLabel: 'New World Appearance',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b61-ywXUyyocEEqt.png',
    anilistCharacterId: 61,
    keywords: ['robin', 'devil child', 'straw hat'],
  },
  {
    id: 'one-piece-franky',
    franchiseId: 'one-piece',
    characterName: 'Franky',
    formLabel: 'Straw Hat Shipwright',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/n64-ChX6ZzHHjXqA.png',
    anilistCharacterId: 64,
    keywords: ['franky', 'cyborg', 'straw hat'],
  },
  {
    id: 'one-piece-brook',
    franchiseId: 'one-piece',
    characterName: 'Brook',
    formLabel: 'Soul King · Straw Hat',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b5627-av8oD3zhKvDl.png',
    anilistCharacterId: 5627,
    keywords: ['brook', 'soul king', 'straw hat'],
  },
  {
    id: 'one-piece-jinbe',
    franchiseId: 'one-piece',
    characterName: 'Jinbe',
    formLabel: 'First Son of the Sea',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b18938-yZANEfjsVhW4.png',
    anilistCharacterId: 18938,
    keywords: ['jinbe', 'helmsman', 'fishman karate'],
  },
  {
    id: 'one-piece-shanks',
    franchiseId: 'one-piece',
    characterName: 'Shanks',
    formLabel: 'Emperor of the Sea',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b727-wUJx7M1z5xON.png',
    anilistCharacterId: 727,
    keywords: ['red hair', 'yonko', 'emperor', 'haki'],
  },
  {
    id: 'one-piece-dracule-mihawk',
    franchiseId: 'one-piece',
    characterName: 'Dracule Mihawk',
    formLabel: 'World’s Strongest Swordsman',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/n2064-OpnF4nLi6bvL.png',
    anilistCharacterId: 2064,
    keywords: ['mihawk', 'hawkeye', 'cross guild', 'yoru'],
  },
  {
    id: 'one-piece-trafalgar-law',
    franchiseId: 'one-piece',
    characterName: 'Trafalgar Law',
    formLabel: 'Awakened Ope Ope · New World',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b13767-U604OJN9dxCn.jpg',
    anilistCharacterId: 13767,
    keywords: ['law', 'heart pirates', 'surgeon of death'],
  },
  {
    id: 'one-piece-portgas-d-ace',
    franchiseId: 'one-piece',
    characterName: 'Portgas D. Ace',
    formLabel: 'Fire Fist · Final Appearance',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b2072-Lc6jEdsueJUK.jpg',
    anilistCharacterId: 2072,
    keywords: ['ace', 'fire fist', 'whitebeard pirates'],
  },
  {
    id: 'one-piece-edward-newgate',
    franchiseId: 'one-piece',
    characterName: 'Edward Newgate',
    formLabel: 'Whitebeard · Marineford',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b2751-NnzW0N2vCTjX.jpg',
    anilistCharacterId: 2751,
    keywords: ['whitebeard', 'oyaji', 'yonko', 'gura gura'],
  },
  {
    id: 'one-piece-boa-hancock',
    franchiseId: 'one-piece',
    characterName: 'Boa Hancock',
    formLabel: 'Pirate Empress',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b16342-kVOF6V5Q94go.png',
    anilistCharacterId: 16342,
    keywords: ['hancock', 'kuja', 'empress'],
  },
  {
    id: 'one-piece-doflamingo',
    franchiseId: 'one-piece',
    characterName: 'Donquixote Doflamingo',
    formLabel: 'Awakened Ito Ito · Dressrosa',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b2754-B4gGSlNYgsyh.jpg',
    anilistCharacterId: 2754,
    keywords: ['doflamingo', 'joker', 'dressrosa'],
  },
  {
    id: 'one-piece-katakuri',
    franchiseId: 'one-piece',
    characterName: 'Charlotte Katakuri',
    formLabel: 'Sweet Commander · Mochi',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b124077-TODX2ThCdyx2.png',
    anilistCharacterId: 124077,
    keywords: ['katakuri', 'charlotte', 'big mom pirates'],
  },
  {
    id: 'one-piece-sabo',
    franchiseId: 'one-piece',
    characterName: 'Sabo',
    formLabel: 'Flame Emperor · Revolutionary',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b32893-3weZS61cdwLD.png',
    anilistCharacterId: 32893,
    keywords: ['sabo', 'revolutionary army', 'mera mera'],
  },
  {
    id: 'one-piece-yamato',
    franchiseId: 'one-piece',
    characterName: 'Yamato',
    formLabel: 'Guardian Deity of Wano',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b176840-8KRqXXLJeLOg.png',
    anilistCharacterId: 176840,
    keywords: ['yamato', 'wano', 'kaido'],
  },
  {
    id: 'one-piece-corazon',
    franchiseId: 'one-piece',
    characterName: 'Donquixote Rosinante',
    formLabel: 'Corazon · Final Appearance',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b120536-PxdNxEhQwE8d.png',
    anilistCharacterId: 120536,
    keywords: ['corazon', 'rosinante', 'calm calm'],
  },

  // =========================================================================
  // 3. DRAGON BALL MAIN & SUPPORTING CAST
  // =========================================================================
  {
    id: 'dragon-ball-vegeta',
    franchiseId: 'dragon-ball',
    characterName: 'Vegeta',
    formLabel: 'Prince of All Saiyans',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b913-NIFkKazWM8VO.png',
    anilistCharacterId: 913,
    objectPosition: '50% 15%',
    keywords: ['vegeta', 'saiyan', 'ultra ego', 'blue evolved'],
  },
  {
    id: 'dragon-ball-son-gohan',
    franchiseId: 'dragon-ball',
    characterName: 'Son Gohan',
    formLabel: 'Half-Saiyan Scholar & Warrior',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b2093-kdFZhqcNSsqW.png',
    anilistCharacterId: 2093,
    objectPosition: '50% 15%',
    keywords: ['gohan', 'beast', 'mystic', 'saiyan'],
  },
  {
    id: 'dragon-ball-piccolo',
    franchiseId: 'dragon-ball',
    characterName: 'Piccolo',
    formLabel: 'Namekian Warrior',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b914-KuS8AWjqBrqa.jpg',
    anilistCharacterId: 914,
    keywords: ['piccolo', 'namekian', 'orange piccolo'],
  },
  {
    id: 'dragon-ball-goku-black',
    franchiseId: 'dragon-ball',
    characterName: 'Goku Black',
    formLabel: 'Zamasu · Super Saiyan Rosé',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b126199-SKYF7o73fQtX.jpg',
    anilistCharacterId: 126199,
    keywords: ['goku black', 'zamasu', 'rose'],
  },
  {
    id: 'dragon-ball-future-trunks',
    franchiseId: 'dragon-ball',
    characterName: 'Future Trunks',
    formLabel: 'Dragon Ball Super Appearance',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b2707-YKWmn4q87oF8.png',
    anilistCharacterId: 2707,
    keywords: ['trunks', 'future trunks', 'saiyan'],
  },
  {
    id: 'dragon-ball-beerus',
    franchiseId: 'dragon-ball',
    characterName: 'Beerus',
    formLabel: 'God of Destruction',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b76348-pGWrznfxgPIV.png',
    anilistCharacterId: 76348,
    keywords: ['beerus', 'destroyer', 'universe 7', 'hakai'],
  },
  {
    id: 'dragon-ball-whis',
    franchiseId: 'dragon-ball',
    characterName: 'Whis',
    formLabel: 'Angel Attendant · Universe 7',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b76346-BNh2DE5Rh2IW.jpg',
    anilistCharacterId: 76346,
    keywords: ['whis', 'angel', 'ultra instinct'],
  },
  {
    id: 'dragon-ball-jiren',
    franchiseId: 'dragon-ball',
    characterName: 'Jiren',
    formLabel: 'Pride Troopers · Full Power',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b126257-nGjgbsnxZkUB.png',
    anilistCharacterId: 126257,
    keywords: ['jiren', 'universe 11', 'tournament of power'],
  },
  {
    id: 'dragon-ball-hit',
    franchiseId: 'dragon-ball',
    characterName: 'Hit',
    formLabel: 'Universe 6 Assassin',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b126883-TeOFpUuzgqgW.png',
    anilistCharacterId: 126883,
    keywords: ['hit', 'time skip', 'universe 6'],
  },
  {
    id: 'dragon-ball-android-17',
    franchiseId: 'dragon-ball',
    characterName: 'Android 17',
    formLabel: 'Tournament of Power Champion',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b2147-AQ0iJ9QEmwPf.png',
    anilistCharacterId: 2147,
    keywords: ['android 17', 'lapis', 'jinzouningen 17'],
  },
  {
    id: 'dragon-ball-android-18',
    franchiseId: 'dragon-ball',
    characterName: 'Android 18',
    formLabel: 'Universe 7 Representative',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b4318-HfIy9rOIOZXM.png',
    anilistCharacterId: 4318,
    keywords: ['android 18', 'lazuli', 'jinzouningen 18'],
  },
  {
    id: 'dragon-ball-bulma',
    franchiseId: 'dragon-ball',
    characterName: 'Bulma',
    formLabel: 'Capsule Corp · Super Era',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b678-2YCe13F0tFos.jpg',
    anilistCharacterId: 678,
    keywords: ['bulma', 'capsule corp'],
  },
  {
    id: 'dragon-ball-krillin',
    franchiseId: 'dragon-ball',
    characterName: 'Krillin',
    formLabel: 'Earth’s Strongest Human',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b2159-qtEuMYyOUkwY.jpg',
    anilistCharacterId: 2159,
    keywords: ['krillin', 'kuririn', 'z fighter'],
  },
  {
    id: 'dragon-ball-master-roshi',
    franchiseId: 'dragon-ball',
    characterName: 'Master Roshi',
    formLabel: 'Turtle Hermit · Tournament of Power',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b6167-aMPt1bHf5YbV.jpg',
    anilistCharacterId: 6167,
    keywords: ['roshi', 'muten roshi', 'kamehameha'],
  },
  {
    id: 'dragon-ball-majin-buu',
    franchiseId: 'dragon-ball',
    characterName: 'Majin Buu',
    formLabel: 'Good Buu · Super Era',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/1012.jpg',
    anilistCharacterId: 1012,
    keywords: ['majin buu', 'boo', 'mr buu'],
  },

  // =========================================================================
  // 4. BLACK CLOVER MAIN & SUPPORTING CAST
  // =========================================================================
  {
    id: 'black-clover-yuno',
    franchiseId: 'black-clover',
    characterName: 'Yuno Grinberryall',
    formLabel: 'Golden Dawn · Star & Wind',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b123284-w6kIFYnTclMd.png',
    anilistCharacterId: 123284,
    keywords: ['yuno', 'spade', 'spirit dive', 'golden dawn'],
  },
  {
    id: 'black-clover-noelle-silva',
    franchiseId: 'black-clover',
    characterName: 'Noelle Silva',
    formLabel: 'Valkyrie Dress · Water Magic',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b123283-7nJHtKha0LSm.png',
    anilistCharacterId: 123283,
    keywords: ['noelle', 'silva', 'black bulls', 'valkyrie'],
  },
  {
    id: 'black-clover-yami-sukehiro',
    franchiseId: 'black-clover',
    characterName: 'Yami Sukehiro',
    formLabel: 'Black Bulls Captain · Dark Magic',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b124440-Lpdo6y8cljV6.png',
    anilistCharacterId: 124440,
    keywords: ['yami', 'black bulls', 'captain', 'dark magic'],
  },
  {
    id: 'black-clover-mereoleona',
    franchiseId: 'black-clover',
    characterName: 'Mereoleona Vermillion',
    formLabel: 'Hellfire Incarnate',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b124522-lJK4Hy6Aokie.png',
    anilistCharacterId: 124522,
    keywords: ['mereoleona', 'crimson lion', 'sisgoleon'],
  },
  {
    id: 'black-clover-julius',
    franchiseId: 'black-clover',
    characterName: 'Julius Novachrono',
    formLabel: 'Wizard King · Time Magic',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b124435-gXFVXWrCcieK.jpg',
    anilistCharacterId: 124435,
    keywords: ['julius', 'wizard king', 'time magic'],
  },
  {
    id: 'black-clover-nacht-faust',
    franchiseId: 'black-clover',
    characterName: 'Nacht Faust',
    formLabel: 'Black Bulls Vice-Captain',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b187268-vkcrcTvjNSrA.png',
    anilistCharacterId: 187268,
    keywords: ['nacht', 'shadow magic', 'devil union'],
  },
  {
    id: 'black-clover-finral-roulacase',
    franchiseId: 'black-clover',
    characterName: 'Finral Roulacase',
    formLabel: 'Black Bulls · Spatial Magic',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b124433-QyoZrgIUsSpd.png',
    anilistCharacterId: 124433,
    keywords: ['finral', 'spatial magic', 'black bulls'],
  },
  {
    id: 'black-clover-nero',
    franchiseId: 'black-clover',
    characterName: 'Secre Swallowtail (Nero)',
    formLabel: 'Sealing Magic · Black Bulls',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b126948-2yL8YEIqLLpq.png',
    anilistCharacterId: 126948,
    keywords: ['nero', 'secre', 'sealing magic'],
  },
  {
    id: 'black-clover-luck-voltia',
    franchiseId: 'black-clover',
    characterName: 'Luck Voltia',
    formLabel: 'True Lightning Magic',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b124449-yLXJfZah72SL.png',
    anilistCharacterId: 124449,
    keywords: ['luck', 'lightning', 'black bulls'],
  },
  {
    id: 'black-clover-fuegoleon',
    franchiseId: 'black-clover',
    characterName: 'Fuegoleon Vermillion',
    formLabel: 'Salamander · Crimson Lion Captain',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b124521-MqX5KT2tGSa8.png',
    anilistCharacterId: 124521,
    keywords: ['fuegoleon', 'salamander', 'fire spirit'],
  },
  {
    id: 'black-clover-nozel-silva',
    franchiseId: 'black-clover',
    characterName: 'Nozel Silva',
    formLabel: 'Silver Eagles Captain',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b124442-KpZhHmhjw2EG.png',
    anilistCharacterId: 124442,
    keywords: ['nozel', 'mercury', 'silver eagles'],
  },
  {
    id: 'black-clover-charlotte',
    franchiseId: 'black-clover',
    characterName: 'Charlotte Roselei',
    formLabel: 'Blue Rose Captain',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b124434-ZmaDj2J5lSId.png',
    anilistCharacterId: 124434,
    keywords: ['charlotte', 'briar', 'blue rose'],
  },
  {
    id: 'black-clover-vanessa',
    franchiseId: 'black-clover',
    characterName: 'Vanessa Enoteca',
    formLabel: 'Red Thread of Fate',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b124436-dES6CtprlZNy.png',
    anilistCharacterId: 124436,
    keywords: ['vanessa', 'rouge', 'thread magic'],
  },
  {
    id: 'black-clover-charmy',
    franchiseId: 'black-clover',
    characterName: 'Charmy Pappitson',
    formLabel: 'Wolf & Cotton Hybrid',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b124447-2J1PKMgWETNT.png',
    anilistCharacterId: 124447,
    keywords: ['charmy', 'dwarf', 'black bulls'],
  },
  {
    id: 'black-clover-mimosa',
    franchiseId: 'black-clover',
    characterName: 'Mimosa Vermillion',
    formLabel: 'Ultimate Plant Magic',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b124438-nTvKfJaMD4d5.jpg',
    anilistCharacterId: 124438,
    keywords: ['mimosa', 'golden dawn', 'healer'],
  },
  {
    id: 'black-clover-zora-ideale',
    franchiseId: 'black-clover',
    characterName: 'Zora Ideale',
    formLabel: 'Ash Trap Magic',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b124459-UggsjRUfNtko.png',
    anilistCharacterId: 124459,
    keywords: ['zora', 'black bulls', 'trap magic'],
  },
  {
    id: 'black-clover-magna-swing',
    franchiseId: 'black-clover',
    characterName: 'Magna Swing',
    formLabel: 'Soul Chain Deathmatch',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b124439-EqjbyC8GOKW0.jpg',
    anilistCharacterId: 124439,
    keywords: ['magna', 'black bulls', 'fire magic'],
  },
  {
    id: 'black-clover-liebe',
    franchiseId: 'black-clover',
    characterName: 'Liebe',
    formLabel: 'Anti-Magic Devil',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b192196-giZLzC1Xj9Hp.png',
    anilistCharacterId: 192196,
    keywords: ['liebe', 'anti magic', 'devil'],
  },

  // =========================================================================
  // 5. MY HERO ACADEMIA MAIN & SUPPORTING CAST
  // =========================================================================
  {
    id: 'mha-katsuki-bakugo',
    franchiseId: 'my-hero-academia',
    characterName: 'Katsuki Bakugo',
    formLabel: 'Cluster · Final War',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b88892-bdOha3lNcaN6.png',
    anilistCharacterId: 88892,
    keywords: ['bakugo', 'dynamight', 'explosion'],
  },
  {
    id: 'mha-shoto-todoroki',
    franchiseId: 'my-hero-academia',
    characterName: 'Shoto Todoroki',
    formLabel: 'Phosphor · Final War',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b89220-KNBwaVFAR8FD.png',
    anilistCharacterId: 89220,
    keywords: ['shoto', 'todoroki', 'half cold half hot'],
  },
  {
    id: 'mha-ochako-uraraka',
    franchiseId: 'my-hero-academia',
    characterName: 'Ochako Uraraka',
    formLabel: 'Uravity · Awakened Zero Gravity',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b89221-gSF2a4gPbG4m.png',
    anilistCharacterId: 89221,
    keywords: ['uraraka', 'uravity', 'ochako'],
  },
  {
    id: 'mha-all-might',
    franchiseId: 'my-hero-academia',
    characterName: 'All Might',
    formLabel: 'Symbol of Peace',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b89224-K6KEuQAuYKzq.jpg',
    anilistCharacterId: 89224,
    keywords: ['all might', 'toshinori yagi', 'one for all'],
  },
  {
    id: 'mha-tomura-shigaraki',
    franchiseId: 'my-hero-academia',
    characterName: 'Tomura Shigaraki',
    formLabel: 'Symbol of Fear · Decay',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b89226-qGXqFthO4SM3.jpg',
    anilistCharacterId: 89226,
    keywords: ['shigaraki', 'tomura', 'league of villains', 'decay'],
  },
  {
    id: 'mha-shota-aizawa',
    franchiseId: 'my-hero-academia',
    characterName: 'Shota Aizawa',
    formLabel: 'Eraser Head',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b89225-XBgvUhI9naVI.png',
    anilistCharacterId: 89225,
    keywords: ['aizawa', 'eraser head', 'ua'],
  },
  {
    id: 'mha-hawks',
    franchiseId: 'my-hero-academia',
    characterName: 'Hawks',
    formLabel: 'Fierce Wings · Pro Hero',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b128299-eMEsWazNXE56.png',
    anilistCharacterId: 128299,
    keywords: ['hawks', 'keigo takami', 'pro hero'],
  },
  {
    id: 'mha-dabi',
    franchiseId: 'my-hero-academia',
    characterName: 'Dabi',
    formLabel: 'Blueflame · Final War',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b126378-RFSljq5koy5U.png',
    anilistCharacterId: 126378,
    keywords: ['dabi', 'touya todoroki', 'league of villains'],
  },
  {
    id: 'mha-himiko-toga',
    franchiseId: 'my-hero-academia',
    characterName: 'Himiko Toga',
    formLabel: 'Sad Man’s Legion',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b125619-iQxQoGHJvjRJ.png',
    anilistCharacterId: 125619,
    keywords: ['toga', 'himiko', 'transform'],
  },
  {
    id: 'mha-mirio-togata',
    franchiseId: 'my-hero-academia',
    characterName: 'Mirio Togata',
    formLabel: 'Lemillion · Big Three',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b123527-rz0OotcLY0E4.png',
    anilistCharacterId: 123527,
    keywords: ['lemillion', 'mirio', 'permeation'],
  },
  {
    id: 'mha-eijiro-kirishima',
    franchiseId: 'my-hero-academia',
    characterName: 'Eijiro Kirishima',
    formLabel: 'Red Riot Unbreakable',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b89243-R2WJlNuj3aEs.jpg',
    anilistCharacterId: 89243,
    keywords: ['kirishima', 'red riot', 'hardening'],
  },
  {
    id: 'mha-fumikage-tokoyami',
    franchiseId: 'my-hero-academia',
    characterName: 'Fumikage Tokoyami',
    formLabel: 'Tsukuyomi · Dark Shadow',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b89898-yAYDmPQPSOTV.png',
    anilistCharacterId: 89898,
    keywords: ['tokoyami', 'dark shadow', 'tsukuyomi'],
  },
  {
    id: 'mha-momo-yaoyorozu',
    franchiseId: 'my-hero-academia',
    characterName: 'Momo Yaoyorozu',
    formLabel: 'Creati · Class 1-A',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b89241-Q8KzAfX4Qe2y.png',
    anilistCharacterId: 89241,
    keywords: ['momo', 'yaoyorozu', 'creati'],
  },
  {
    id: 'mha-tenya-iida',
    franchiseId: 'my-hero-academia',
    characterName: 'Tenya Iida',
    formLabel: 'Ingenium · Recipro Turbo',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b89222-TL8MQM3wJgEB.png',
    anilistCharacterId: 89222,
    keywords: ['iida', 'ingenium', 'engine'],
  },
  {
    id: 'mha-all-for-one',
    franchiseId: 'my-hero-academia',
    characterName: 'All For One',
    formLabel: 'Symbol of Evil',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/125956-jzhb8Z4peLb8.jpg',
    anilistCharacterId: 125956,
    keywords: ['all for one', 'afo', 'villain'],
  },

  // =========================================================================
  // 6. DEMON SLAYER MAIN & SUPPORTING CAST
  // =========================================================================
  {
    id: 'demon-slayer-nezuko-kamado',
    franchiseId: 'demon-slayer',
    characterName: 'Nezuko Kamado',
    formLabel: 'Awakened Demon Form',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b127518-NRlq1CQ1v1ro.png',
    anilistCharacterId: 127518,
    objectPosition: '50% 16%',
    keywords: ['nezuko', 'kamado', 'blood demon art'],
  },
  {
    id: 'demon-slayer-zenitsu-agatsuma',
    franchiseId: 'demon-slayer',
    characterName: 'Zenitsu Agatsuma',
    formLabel: 'Thunder Breathing · Seventh Form',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b129131-FZrQ7lSlxmEr.png',
    anilistCharacterId: 129131,
    keywords: ['zenitsu', 'thunder breathing', 'flaming thunder god'],
  },
  {
    id: 'demon-slayer-inosuke-hashibira',
    franchiseId: 'demon-slayer',
    characterName: 'Inosuke Hashibira',
    formLabel: 'Beast Breathing · Infinity Castle',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/n129130-SJC0Kn1DU39E.jpg',
    anilistCharacterId: 129130,
    keywords: ['inosuke', 'beast breathing', 'boar'],
  },
  {
    id: 'demon-slayer-muzan-kibutsuji',
    franchiseId: 'demon-slayer',
    characterName: 'Muzan Kibutsuji',
    formLabel: 'Demon King',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b129132-4nIZakUZ1o8W.jpg',
    anilistCharacterId: 129132,
    keywords: ['muzan', 'kibutsuji', 'demon king'],
  },
  {
    id: 'demon-slayer-giyu-tomioka',
    franchiseId: 'demon-slayer',
    characterName: 'Giyu Tomioka',
    formLabel: 'Water Hashira · Marked',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b130050-qsLThJs5VIbz.png',
    anilistCharacterId: 130050,
    keywords: ['giyu', 'water hashira', 'dead calm'],
  },
  {
    id: 'demon-slayer-kyojuro-rengoku',
    franchiseId: 'demon-slayer',
    characterName: 'Kyojuro Rengoku',
    formLabel: 'Flame Hashira · Ninth Form',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b129133-VlTPowwt68rJ.png',
    anilistCharacterId: 129133,
    keywords: ['rengoku', 'flame hashira', 'set your heart ablaze'],
  },
  {
    id: 'demon-slayer-shinobu-kocho',
    franchiseId: 'demon-slayer',
    characterName: 'Shinobu Kocho',
    formLabel: 'Insect Hashira',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b136070-MC9LLxJsHyHE.png',
    anilistCharacterId: 136070,
    keywords: ['shinobu', 'insect hashira', 'butterfly'],
  },
  {
    id: 'demon-slayer-tengen-uzui',
    franchiseId: 'demon-slayer',
    characterName: 'Tengen Uzui',
    formLabel: 'Sound Hashira · Musical Score',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b136071-99Kexnnn2PiV.png',
    anilistCharacterId: 136071,
    keywords: ['tengen', 'uzui', 'sound hashira', 'flashy'],
  },
  {
    id: 'demon-slayer-mitsuri-kanroji',
    franchiseId: 'demon-slayer',
    characterName: 'Mitsuri Kanroji',
    formLabel: 'Love Hashira · Marked',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b136072-xVwyRUKdpybi.png',
    anilistCharacterId: 136072,
    keywords: ['mitsuri', 'love hashira', 'kanroji'],
  },
  {
    id: 'demon-slayer-muichiro-tokito',
    franchiseId: 'demon-slayer',
    characterName: 'Muichiro Tokito',
    formLabel: 'Mist Hashira · Marked',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b136069-6PLglx4tETUX.png',
    anilistCharacterId: 136069,
    keywords: ['muichiro', 'mist hashira', 'tokito'],
  },
  {
    id: 'demon-slayer-obanai-iguro',
    franchiseId: 'demon-slayer',
    characterName: 'Obanai Iguro',
    formLabel: 'Serpent Hashira · Marked',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b137777-kGViiNyx0wa7.jpg',
    anilistCharacterId: 137777,
    keywords: ['obanai', 'serpent hashira', 'iguro'],
  },
  {
    id: 'demon-slayer-sanemi-shinazugawa',
    franchiseId: 'demon-slayer',
    characterName: 'Sanemi Shinazugawa',
    formLabel: 'Wind Hashira · Marked',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b137774-O1iYrnGLB71l.png',
    anilistCharacterId: 137774,
    keywords: ['sanemi', 'wind hashira', 'shinazugawa'],
  },
  {
    id: 'demon-slayer-gyomei-himejima',
    franchiseId: 'demon-slayer',
    characterName: 'Gyomei Himejima',
    formLabel: 'Stone Hashira · Marked',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b137778-H4Uzb9cSCvZ6.jpg',
    anilistCharacterId: 137778,
    keywords: ['gyomei', 'stone hashira', 'himejima'],
  },
  {
    id: 'demon-slayer-kanao-tsuyuri',
    franchiseId: 'demon-slayer',
    characterName: 'Kanao Tsuyuri',
    formLabel: 'Flower Breathing · Vermilion Eye',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b139038-OcOoDUyLEsRn.png',
    anilistCharacterId: 139038,
    keywords: ['kanao', 'flower breathing', 'tsuyuri'],
  },
  {
    id: 'demon-slayer-genya',
    franchiseId: 'demon-slayer',
    characterName: 'Genya Shinazugawa',
    formLabel: 'Demon-Flesh Eater · Final Battle',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b137776-E0QuFD7y19OQ.jpg',
    anilistCharacterId: 137776,
    keywords: ['genya', 'shinazugawa'],
  },
  {
    id: 'demon-slayer-tamayo',
    franchiseId: 'demon-slayer',
    characterName: 'Tamayo',
    formLabel: 'Demon Physician · Final Arc',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b138847-rOwIPLKaR5Ux.jpg',
    anilistCharacterId: 138847,
    keywords: ['tamayo', 'blood demon art'],
  },
  {
    id: 'demon-slayer-sabito',
    franchiseId: 'demon-slayer',
    characterName: 'Sabito',
    formLabel: 'Final Selection Spirit',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b137809-6Tkle99lCBl8.png',
    anilistCharacterId: 137809,
    keywords: ['sabito', 'water breathing', 'urokodaki'],
  },

  // =========================================================================
  // 7. ATTACK ON TITAN MAIN & SUPPORTING CAST
  // =========================================================================
  {
    id: 'aot-mikasa-ackerman',
    franchiseId: 'attack-on-titan',
    characterName: 'Mikasa Ackerman',
    formLabel: 'Final Season · Battle of Heaven and Earth',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b40881-F3gr1PkreDvj.png',
    anilistCharacterId: 40881,
    keywords: ['mikasa', 'ackerman', 'scarf'],
  },
  {
    id: 'aot-armin-arlert',
    franchiseId: 'attack-on-titan',
    characterName: 'Armin Arlert',
    formLabel: '15th Commander · Colossal Titan',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b46494-g7xYYuBtYPnO.png',
    anilistCharacterId: 46494,
    keywords: ['armin', 'colossal titan', 'commander'],
  },
  {
    id: 'aot-levi-ackerman',
    franchiseId: 'attack-on-titan',
    characterName: 'Levi Ackerman',
    formLabel: 'Humanity’s Strongest Soldier',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b45627-CR68RyZmddGG.png',
    anilistCharacterId: 45627,
    keywords: ['levi', 'ackerman', 'captain', 'survey corps'],
  },
  {
    id: 'aot-hange-zoe',
    franchiseId: 'attack-on-titan',
    characterName: 'Hange Zoe',
    formLabel: '14th Survey Corps Commander',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b71121-7R7CnQd3lHgt.png',
    anilistCharacterId: 71121,
    keywords: ['hange', 'commander', 'survey corps'],
  },
  {
    id: 'aot-reiner-braun',
    franchiseId: 'attack-on-titan',
    characterName: 'Reiner Braun',
    formLabel: 'Armored Titan · Final Season',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b46484-P6A2GjNQn49F.png',
    anilistCharacterId: 46484,
    keywords: ['reiner', 'armored titan', 'marley'],
  },
  {
    id: 'aot-annie-leonhart',
    franchiseId: 'attack-on-titan',
    characterName: 'Annie Leonhart',
    formLabel: 'Female Titan · Final Season',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b46490-tan274Ifc1Jf.jpg',
    anilistCharacterId: 46490,
    keywords: ['annie', 'female titan', 'marley'],
  },
  {
    id: 'aot-bertolt-hoover',
    franchiseId: 'attack-on-titan',
    characterName: 'Bertolt Hoover',
    formLabel: 'Colossal Titan · Warrior',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b46488-wm6HvkdkHoZu.jpg',
    anilistCharacterId: 46488,
    keywords: ['bertolt', 'bertholdt', 'colossal titan'],
  },
  {
    id: 'aot-jean-kirstein',
    franchiseId: 'attack-on-titan',
    characterName: 'Jean Kirstein',
    formLabel: 'Final Season Appearance',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b46498-ritqAj9FW6jX.png',
    anilistCharacterId: 46498,
    keywords: ['jean', 'survey corps', 'alliance'],
  },
  {
    id: 'aot-sasha-braus',
    franchiseId: 'attack-on-titan',
    characterName: 'Sasha Braus',
    formLabel: 'Final Season Appearance',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b45887-QPtJH0KwqthW.jpg',
    anilistCharacterId: 45887,
    keywords: ['sasha', 'blouse', 'potato girl'],
  },
  {
    id: 'aot-zeke-yeager',
    franchiseId: 'attack-on-titan',
    characterName: 'Zeke Yeager',
    formLabel: 'Beast Titan · Royal Blood',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b125661-FiqFvAtNlL0v.png',
    anilistCharacterId: 125661,
    keywords: ['zeke', 'beast titan', 'war chief'],
  },
  {
    id: 'aot-pieck-finger',
    franchiseId: 'attack-on-titan',
    characterName: 'Pieck Finger',
    formLabel: 'Cart Titan · Final Season',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b125603-Z2rgiHUGbAmY.png',
    anilistCharacterId: 125603,
    keywords: ['pieck', 'cart titan', 'marley'],
  },
  {
    id: 'aot-historia-reiss',
    franchiseId: 'attack-on-titan',
    characterName: 'Historia Reiss',
    formLabel: 'Queen of Paradis',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b62481-ZZDa7vn17lMU.png',
    anilistCharacterId: 62481,
    keywords: ['historia', 'krista', 'queen'],
  },
  {
    id: 'aot-connie-springer',
    franchiseId: 'attack-on-titan',
    characterName: 'Connie Springer',
    formLabel: 'Final Season Appearance',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/n46486-izhPjzut6WCZ.png',
    anilistCharacterId: 46486,
    keywords: ['connie', 'survey corps'],
  },
  {
    id: 'aot-falco-grice',
    franchiseId: 'attack-on-titan',
    characterName: 'Falco Grice',
    formLabel: 'Winged Jaw Titan · Final Season',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b125660-mrmpOJLjJIkv.jpg',
    anilistCharacterId: 125660,
    keywords: ['falco', 'jaw titan', 'marley'],
  },
  {
    id: 'aot-gabi-braun',
    franchiseId: 'attack-on-titan',
    characterName: 'Gabi Braun',
    formLabel: 'Final Season Appearance',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b125659-O37MZQWibV7g.png',
    anilistCharacterId: 125659,
    keywords: ['gabi', 'marley', 'warrior candidate'],
  },
  {
    id: 'aot-kenny-ackerman',
    franchiseId: 'attack-on-titan',
    characterName: 'Kenny Ackerman',
    formLabel: 'Kenny the Ripper',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/127443-aVMXGOchpsvj.png',
    anilistCharacterId: 127443,
    keywords: ['kenny', 'ackerman', 'anti personnel'],
  },
  {
    id: 'aot-ymir',
    franchiseId: 'attack-on-titan',
    characterName: 'Ymir',
    formLabel: 'Jaw Titan · Final Appearance',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b71479-huCD908XIdqv.png',
    anilistCharacterId: 71479,
    keywords: ['ymir', 'jaw titan', '104th'],
  },

  // =========================================================================
  // 8. DEATH NOTE MAIN & SUPPORTING CAST
  // =========================================================================
  {
    id: 'death-note-l-lawliet',
    franchiseId: 'death-note',
    characterName: 'L Lawliet',
    formLabel: 'World’s Greatest Detective',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b71-1W4panC53vfs.png',
    anilistCharacterId: 71,
    keywords: ['l', 'lawliet', 'ryuzaki', 'detective'],
  },
  {
    id: 'death-note-ryuk',
    franchiseId: 'death-note',
    characterName: 'Ryuk',
    formLabel: 'Shinigami',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b75-IkEpzO21LgFy.jpg',
    anilistCharacterId: 75,
    keywords: ['ryuk', 'shinigami', 'apples'],
  },
  {
    id: 'death-note-misa-amane',
    franchiseId: 'death-note',
    characterName: 'Misa Amane',
    formLabel: 'Second Kira · Shinigami Eyes',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b835-CiZa8y2z2gCz.png',
    anilistCharacterId: 835,
    keywords: ['misa', 'amane', 'second kira'],
  },
  {
    id: 'death-note-near',
    franchiseId: 'death-note',
    characterName: 'Near (Nate River)',
    formLabel: 'Successor to L',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/n464-6KeJpU6g7Hwj.jpg',
    anilistCharacterId: 464,
    keywords: ['near', 'nate river', 'sp-k'],
  },
  {
    id: 'death-note-mello',
    franchiseId: 'death-note',
    characterName: 'Mello (Mihael Keehl)',
    formLabel: 'Wammy’s House Rival',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b463-QBLeLf6XxVg6.png',
    anilistCharacterId: 463,
    keywords: ['mello', 'mihael keehl', 'wammys house'],
  },
  {
    id: 'death-note-rem',
    franchiseId: 'death-note',
    characterName: 'Rem',
    formLabel: 'Shinigami',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/n1905-9GfCvLFKNRLR.png',
    anilistCharacterId: 1905,
    keywords: ['rem', 'shinigami'],
  },
  {
    id: 'death-note-teru-mikami',
    franchiseId: 'death-note',
    characterName: 'Teru Mikami',
    formLabel: 'X-Kira · Prosecutor',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/n1904-xKw2NgiE6VbU.jpg',
    anilistCharacterId: 1904,
    keywords: ['mikami', 'x-kira', 'delete'],
  },
  {
    id: 'death-note-naomi-misora',
    franchiseId: 'death-note',
    characterName: 'Naomi Misora',
    formLabel: 'Former FBI Agent',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b4959-DKXw1VYrvael.png',
    anilistCharacterId: 4959,
    keywords: ['naomi', 'misora', 'fbi'],
  },
  {
    id: 'death-note-soichiro-yagami',
    franchiseId: 'death-note',
    characterName: 'Soichiro Yagami',
    formLabel: 'NPA Task Force Chief',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b1927-iaIWrFITyeJw.jpg',
    anilistCharacterId: 1927,
    keywords: ['soichiro', 'yagami', 'task force'],
  },
  {
    id: 'death-note-touta-matsuda',
    franchiseId: 'death-note',
    characterName: 'Touta Matsuda',
    formLabel: 'Japanese Task Force',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/n1906-JCWKEGGook3Z.png',
    anilistCharacterId: 1906,
    keywords: ['matsuda', 'task force'],
  },
  {
    id: 'death-note-matt',
    franchiseId: 'death-note',
    characterName: 'Matt (Mail Jeevas)',
    formLabel: 'Wammy’s House Operative',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/n2730-SNbfxShpg90k.png',
    anilistCharacterId: 2730,
    keywords: ['matt', 'mail jeevas'],
  },
  {
    id: 'death-note-watari',
    franchiseId: 'death-note',
    characterName: 'Watari',
    formLabel: 'Founder of Wammy’s House',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/n2179-qF49l5qEurt5.png',
    anilistCharacterId: 2179,
    keywords: ['watari', 'quillsh wammy'],
  },
  {
    id: 'death-note-kiyomi-takada',
    franchiseId: 'death-note',
    characterName: 'Kiyomi Takada',
    formLabel: 'Spokesperson of Kira',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/n3765-XmrhzN7qO27e.png',
    anilistCharacterId: 3765,
    keywords: ['takada', 'kiyomi'],
  },
  {
    id: 'death-note-raye-penber',
    franchiseId: 'death-note',
    characterName: 'Raye Penber',
    formLabel: 'FBI Investigator',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/n7044-DjU28vbo11bb.png',
    anilistCharacterId: 7044,
    keywords: ['raye penber', 'fbi'],
  },

  // =========================================================================
  // 9. SOLO LEVELING MAIN & SUPPORTING CAST
  // =========================================================================
  {
    id: 'solo-leveling-cha-hae-in',
    franchiseId: 'solo-leveling',
    characterName: 'Cha Hae-In',
    formLabel: 'S-Rank Hunter · Hunters Guild',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b138789-AhE8m0LWjE7E.png',
    anilistCharacterId: 138789,
    keywords: ['cha hae in', 's-rank', 'dancer'],
  },
  {
    id: 'solo-leveling-igris',
    franchiseId: 'solo-leveling',
    characterName: 'Igris',
    formLabel: 'Marshal-Grade Shadow Knight',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b145722-qSJ71S6vpeeM.png',
    anilistCharacterId: 145722,
    keywords: ['igris', 'blood-red commander', 'shadow'],
  },
  {
    id: 'solo-leveling-beru',
    franchiseId: 'solo-leveling',
    characterName: 'Beru',
    formLabel: 'Marshal-Grade Shadow Ant King',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b159849-p0Szb7KzD2DD.png',
    anilistCharacterId: 159849,
    keywords: ['beru', 'ant king', 'jeju island', 'shadow'],
  },
  {
    id: 'solo-leveling-go-gun-hee',
    franchiseId: 'solo-leveling',
    characterName: 'Go Gun-Hee',
    formLabel: 'Association Chairman · Brilliant Light',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b138792-TXFrDA1wpbmo.png',
    anilistCharacterId: 138792,
    keywords: ['go gun hee', 'chairman', 'rulers vessel'],
  },
  {
    id: 'solo-leveling-choi-jong-in',
    franchiseId: 'solo-leveling',
    characterName: 'Choi Jong-In',
    formLabel: 'The Ultimate Hunter · S-Rank',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b138794-dZNdO0pvZ659.png',
    anilistCharacterId: 138794,
    keywords: ['choi jong in', 'hunters guild', 's-rank'],
  },
  {
    id: 'solo-leveling-baek-yoon-ho',
    franchiseId: 'solo-leveling',
    characterName: 'Baek Yoon-Ho',
    formLabel: 'White Tiger Guild Master · S-Rank',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b136077-IIMqRmMK5Fgs.png',
    anilistCharacterId: 136077,
    keywords: ['baek yoon ho', 'white tiger', 'beast'],
  },
  {
    id: 'solo-leveling-woo-jin-cheol',
    franchiseId: 'solo-leveling',
    characterName: 'Woo Jin-Cheol',
    formLabel: 'Association Chief Inspector',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b136819-okbPuuFAefYX.png',
    anilistCharacterId: 136819,
    keywords: ['woo jin cheol', 'monitoring division'],
  },
  {
    id: 'solo-leveling-esil-radiru',
    franchiseId: 'solo-leveling',
    characterName: 'Esil Radiru',
    formLabel: 'Radiru Clan Noble',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b164675-ZrAxmOOwGSa6.png',
    anilistCharacterId: 164675,
    keywords: ['esil', 'radiru', 'demon castle'],
  },
  {
    id: 'solo-leveling-yoo-jin-ho',
    franchiseId: 'solo-leveling',
    characterName: 'Yoo Jin-Ho',
    formLabel: 'Ahjin Guild Vice-Master',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b136076-D7eiE3pA9U8g.jpg',
    anilistCharacterId: 136076,
    keywords: ['jin ho', 'ahjin guild'],
  },
  {
    id: 'solo-leveling-sung-il-hwan',
    franchiseId: 'solo-leveling',
    characterName: 'Sung Il-Hwan',
    formLabel: 'Rulers’ Envoy · Final Battle',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b138790-i3DFMscWID9D.jpg',
    anilistCharacterId: 138790,
    keywords: ['sung il hwan', 'rulers'],
  },
  {
    id: 'solo-leveling-lee-joo-hee',
    franchiseId: 'solo-leveling',
    characterName: 'Lee Joo-Hee',
    formLabel: 'B-Rank Healer',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b136074-pLyumEnxjL7P.png',
    anilistCharacterId: 136074,
    keywords: ['joo hee', 'healer'],
  },
  {
    id: 'solo-leveling-min-byung-gyu',
    franchiseId: 'solo-leveling',
    characterName: 'Min Byung-Gyu',
    formLabel: 'S-Rank Healer · Jeju Island',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b148789-HmGZf4RUzEFw.png',
    anilistCharacterId: 148789,
    keywords: ['min byung gyu', 'jeju', 'healer'],
  },
  {
    id: 'solo-leveling-iron',
    franchiseId: 'solo-leveling',
    characterName: 'Iron',
    formLabel: 'Knight-Grade Shadow Soldier',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b184956-uy2dOVHacMsf.png',
    anilistCharacterId: 184956,
    keywords: ['iron', 'shadow soldier'],
  },

  // =========================================================================
  // 10. NARUTO MAIN & SUPPORTING CAST
  // =========================================================================
  {
    id: 'naruto-sasuke-uchiha',
    franchiseId: 'naruto',
    characterName: 'Sasuke Uchiha',
    formLabel: 'Rinnegan · Shadow Hokage',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b13-SISLEw1oAD7a.png',
    anilistCharacterId: 13,
    keywords: ['sasuke', 'uchiha', 'rinnegan', 'sharingan'],
  },
  {
    id: 'naruto-sakura-haruno',
    franchiseId: 'naruto',
    characterName: 'Sakura Haruno',
    formLabel: 'Byakugo Seal · Hundred Healings',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b145-IorfpI8arxeX.png',
    anilistCharacterId: 145,
    keywords: ['sakura', 'uchiha', 'byakugo'],
  },
  {
    id: 'naruto-kakashi-hatake',
    franchiseId: 'naruto',
    characterName: 'Kakashi Hatake',
    formLabel: 'Sixth Hokage · Copy Ninja',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b85-mkVBh2yjxjmx.png',
    anilistCharacterId: 85,
    keywords: ['kakashi', 'hokage', 'sharingan', 'chidori'],
  },
  {
    id: 'naruto-itachi-uchiha',
    franchiseId: 'naruto',
    characterName: 'Itachi Uchiha',
    formLabel: 'Edo Tensei · Mangekyo Sharingan',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b14-9Kb1E5oel1ke.png',
    anilistCharacterId: 14,
    keywords: ['itachi', 'uchiha', 'akatsuki', 'susanoo', 'tsukuyomi'],
  },
  {
    id: 'naruto-hinata-hyuga',
    franchiseId: 'naruto',
    characterName: 'Hinata Hyuga',
    formLabel: 'Byakugan Princess · Twin Lion Fists',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b1555-Q41GLTV3FvYF.png',
    anilistCharacterId: 1555,
    keywords: ['hinata', 'hyuga', 'byakugan'],
  },
  {
    id: 'naruto-minato-namikaze',
    franchiseId: 'naruto',
    characterName: 'Minato Namikaze',
    formLabel: 'Fourth Hokage · Yellow Flash',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b2535-Xq9WKNPJQEt3.png',
    anilistCharacterId: 2535,
    keywords: ['minato', 'fourth hokage', 'flying raijin'],
  },
  {
    id: 'naruto-madara-uchiha',
    franchiseId: 'naruto',
    characterName: 'Madara Uchiha',
    formLabel: 'Ghost of the Uchiha',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b53901-HnRKSoHMG5Vg.png',
    anilistCharacterId: 53901,
    keywords: ['madara', 'uchiha', 'rinnegan', 'susanoo'],
  },
  {
    id: 'naruto-pain',
    franchiseId: 'naruto',
    characterName: 'Pain (Nagato)',
    formLabel: 'Deva Path · Rinnegan',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b3180-ITMGBLWNBOgV.png',
    anilistCharacterId: 3180,
    keywords: ['pain', 'nagato', 'akatsuki', 'almighty push'],
  },
  {
    id: 'naruto-gaara',
    franchiseId: 'naruto',
    characterName: 'Gaara',
    formLabel: 'Fifth Kazekage',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b1662-4E5J0LX9jZKZ.png',
    anilistCharacterId: 1662,
    keywords: ['gaara', 'kazekage', 'sand'],
  },
  {
    id: 'naruto-jiraiya',
    franchiseId: 'naruto',
    characterName: 'Jiraiya',
    formLabel: 'Toad Sage · Sage Mode',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b2423-RO5MyoXSA9OL.png',
    anilistCharacterId: 2423,
    keywords: ['jiraiya', 'sannin', 'toad sage'],
  },
  {
    id: 'naruto-shikamaru-nara',
    franchiseId: 'naruto',
    characterName: 'Shikamaru Nara',
    formLabel: 'Eighth Hokage · Tactician',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b2007-QaesJlIZDifj.jpg',
    anilistCharacterId: 2007,
    keywords: ['shikamaru', 'shadow possession', 'hokage'],
  },
  {
    id: 'naruto-might-guy',
    franchiseId: 'naruto',
    characterName: 'Might Guy',
    formLabel: 'Eighth Gate · Night Guy',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b307-xieUEdhdTVwQ.png',
    anilistCharacterId: 307,
    keywords: ['might guy', 'eight gates', 'taijutsu'],
  },
  {
    id: 'naruto-rock-lee',
    franchiseId: 'naruto',
    characterName: 'Rock Lee',
    formLabel: 'Master of the Strong Fist',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b306-oUTOO45xInXt.png',
    anilistCharacterId: 306,
    keywords: ['rock lee', 'taijutsu', 'lotus'],
  },
  {
    id: 'naruto-tsunade',
    franchiseId: 'naruto',
    characterName: 'Tsunade Senju',
    formLabel: 'Fifth Hokage · Hundred Healings',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b2767-r61Cj9v8I0wl.png',
    anilistCharacterId: 2767,
    keywords: ['tsunade', 'fifth hokage', 'sannin'],
  },
  {
    id: 'naruto-orochimaru',
    franchiseId: 'naruto',
    characterName: 'Orochimaru',
    formLabel: 'Legendary Sannin · Immortal',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/n2455-V9tLMS3TIgJW.png',
    anilistCharacterId: 2455,
    keywords: ['orochimaru', 'sannin'],
  },
  {
    id: 'naruto-konan',
    franchiseId: 'naruto',
    characterName: 'Konan',
    formLabel: 'Angel of Amegakure',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/3179-YVD5zJSYrnPg.jpg',
    anilistCharacterId: 3179,
    keywords: ['konan', 'akatsuki', 'paper'],
  },
  {
    id: 'naruto-deidara',
    franchiseId: 'naruto',
    characterName: 'Deidara',
    formLabel: 'Akatsuki · C0 Art',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b1902-JsEFRFwjmtZJ.png',
    anilistCharacterId: 1902,
    keywords: ['deidara', 'akatsuki', 'explosion'],
  },

  // =========================================================================
  // 11. JUJUTSU KAISEN MAIN & SUPPORTING CAST
  // =========================================================================
  {
    id: 'jjk-satoru-gojo',
    franchiseId: 'jujutsu-kaisen',
    characterName: 'Satoru Gojo',
    formLabel: 'The Honored One · Unlimited Void',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b127691-9zqh1xpIubn7.png',
    anilistCharacterId: 127691,
    keywords: ['gojo', 'satoru', 'six eyes', 'limitless', 'hollow purple'],
  },
  {
    id: 'jjk-megumi-fushiguro',
    franchiseId: 'jujutsu-kaisen',
    characterName: 'Megumi Fushiguro',
    formLabel: 'Ten Shadows · Chimera Shadow Garden',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b126635-L0y3I92JSUkN.png',
    anilistCharacterId: 126635,
    keywords: ['megumi', 'ten shadows', 'mahoraga'],
  },
  {
    id: 'jjk-nobara-kugisaki',
    franchiseId: 'jujutsu-kaisen',
    characterName: 'Nobara Kugisaki',
    formLabel: 'Straw Doll · Resonance',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b133700-f6sOO3TcgLV6.png',
    anilistCharacterId: 133700,
    keywords: ['nobara', 'kugisaki', 'resonance'],
  },
  {
    id: 'jjk-sukuna',
    franchiseId: 'jujutsu-kaisen',
    characterName: 'Ryomen Sukuna',
    formLabel: 'King of Curses · Malevolent Shrine',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b133701-rCQuDpHr3UZL.png',
    anilistCharacterId: 133701,
    keywords: ['sukuna', 'ryomen sukuna', 'king of curses', 'heian'],
  },
  {
    id: 'jjk-yuta-okkotsu',
    franchiseId: 'jujutsu-kaisen',
    characterName: 'Yuta Okkotsu',
    formLabel: 'Special Grade · Rika Manifested',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b129571-GHJk7gviHOOw.jpg',
    anilistCharacterId: 129571,
    keywords: ['yuta', 'okkotsu', 'rika', 'special grade'],
  },
  {
    id: 'jjk-toji-fushiguro',
    franchiseId: 'jujutsu-kaisen',
    characterName: 'Toji Fushiguro',
    formLabel: 'Sorcerer Killer · Heavenly Restriction',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b162722-btzdghBizxKS.jpg',
    anilistCharacterId: 162722,
    keywords: ['toji', 'zenin', 'heavenly restriction'],
  },
  {
    id: 'jjk-maki-zenin',
    franchiseId: 'jujutsu-kaisen',
    characterName: 'Maki Zenin',
    formLabel: 'Awakened Heavenly Restriction',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b134167-5TCytk45YByD.png',
    anilistCharacterId: 134167,
    keywords: ['maki', 'zenin', 'split soul katana'],
  },
  {
    id: 'jjk-kento-nanami',
    franchiseId: 'jujutsu-kaisen',
    characterName: 'Kento Nanami',
    formLabel: 'Grade 1 Sorcerer · Overtime',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b133704-8wLTGjc234q2.png',
    anilistCharacterId: 133704,
    keywords: ['nanami', 'kento', 'ratio technique'],
  },
  {
    id: 'jjk-suguru-geto',
    franchiseId: 'jujutsu-kaisen',
    characterName: 'Suguru Geto',
    formLabel: 'Curse User · Maximum Uzumaki',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b133699-FCnXaISgazAi.png',
    anilistCharacterId: 133699,
    keywords: ['geto', 'suguru', 'cursed spirit manipulation'],
  },
  {
    id: 'jjk-choso',
    franchiseId: 'jujutsu-kaisen',
    characterName: 'Choso',
    formLabel: 'Death Painting Womb · Blood Manipulation',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b157116-2jYQf3y8NeTZ.png',
    anilistCharacterId: 157116,
    keywords: ['choso', 'piercing blood', 'brother'],
  },
  {
    id: 'jjk-aoi-todo',
    franchiseId: 'jujutsu-kaisen',
    characterName: 'Aoi Todo',
    formLabel: 'Boogie Woogie · Vibraslap',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b137975-6TH7PiLWJaqy.png',
    anilistCharacterId: 137975,
    keywords: ['todo', 'aoi', 'boogie woogie'],
  },
  {
    id: 'jjk-kinji-hakari',
    franchiseId: 'jujutsu-kaisen',
    characterName: 'Kinji Hakari',
    formLabel: 'Idle Death Gamble · Jackpot',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b197584-fK7Jc6DLfx7e.jpg',
    anilistCharacterId: 197584,
    keywords: ['hakari', 'jackpot', 'domain expansion'],
  },
  {
    id: 'jjk-yuki-tsukumo',
    franchiseId: 'jujutsu-kaisen',
    characterName: 'Yuki Tsukumo',
    formLabel: 'Special Grade · Star Rage',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b196502-aBvtPFr9lGm2.png',
    anilistCharacterId: 196502,
    keywords: ['yuki', 'tsukumo', 'garuda', 'special grade'],
  },
  {
    id: 'jjk-toge-inumaki',
    franchiseId: 'jujutsu-kaisen',
    characterName: 'Toge Inumaki',
    formLabel: 'Cursed Speech',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b157115-kdhRYQdVhH95.png',
    anilistCharacterId: 157115,
    keywords: ['inumaki', 'toge', 'cursed speech'],
  },
  {
    id: 'jjk-mahito',
    franchiseId: 'jujutsu-kaisen',
    characterName: 'Mahito',
    formLabel: 'Instant Spirit Body of Distorted Killing',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b133702-Y7JRG5vAvjIL.png',
    anilistCharacterId: 133702,
    keywords: ['mahito', 'idle transfiguration', 'special grade'],
  },
  {
    id: 'jjk-kenjaku',
    franchiseId: 'jujutsu-kaisen',
    characterName: 'Kenjaku',
    formLabel: 'Ancient Sorcerer · Womb Profusion',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b289584-KndGudJZm5Ik.jpg',
    anilistCharacterId: 289584,
    keywords: ['kenjaku', 'culling game', 'special grade'],
  },
  {
    id: 'jjk-jogo',
    franchiseId: 'jujutsu-kaisen',
    characterName: 'Jogo',
    formLabel: 'Coffin of the Iron Mountain',
    imageUrl: 'https://s4.anilist.co/file/anilistcdn/character/large/b156991-niYjdp9CxO4w.png',
    anilistCharacterId: 156991,
    keywords: ['jogo', 'disaster curse', 'fire'],
  },
];

export const CHARACTER_AVATARS: CharacterAvatarEntry[] = RAW_CHARACTER_SEEDS.map(
  (seed, index) => {
    const franchise = FRANCHISE_MAP.get(seed.franchiseId)!;
    return {
      id: seed.id,
      franchiseId: seed.franchiseId,
      franchiseTitle: franchise.title,
      collections: franchise.collections,
      characterName: seed.characterName,
      formLabel: seed.formLabel,
      imageUrl: seed.imageUrl,
      objectPosition: seed.objectPosition ?? '50% 18%',
      keywords: seed.keywords,
      anilistMediaId: franchise.anilistMediaId,
      anilistCharacterId: seed.anilistCharacterId,
      verificationStatus: 'verified',
      sourceRef: `AniList Character #${seed.anilistCharacterId}`,
      order: index + 1,
      active: true,
    };
  },
);

export function getActiveCharacterAvatars(): CharacterAvatarEntry[] {
  return CHARACTER_AVATARS.filter(
    (entry) => entry.active && entry.verificationStatus === 'verified',
  );
}

export function filterCharacterAvatars(
  entries: CharacterAvatarEntry[],
  options: {
    collection?: CharacterCollectionId;
    franchiseId?: CharacterFranchiseId | 'all';
    query?: string;
  },
): CharacterAvatarEntry[] {
  const { collection = 'all', franchiseId = 'all', query = '' } = options;
  const q = query.trim().toLowerCase();

  return entries
    .filter((entry) => {
      if (!entry.active || entry.verificationStatus !== 'verified') return false;
      if (collection !== 'all' && !entry.collections.includes(collection)) return false;
      if (franchiseId !== 'all' && entry.franchiseId !== franchiseId) return false;
      if (q) {
        const haystack = [
          entry.characterName,
          entry.franchiseTitle,
          entry.formLabel,
          ...entry.keywords,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => a.order - b.order);
}
