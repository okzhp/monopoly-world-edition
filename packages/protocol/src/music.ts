export const BGM_TRACKS = [
  { id: 'starlight', title: '漫步星空下', src: '/bgm/starlight.mp3' },
  { id: 'future', title: '打拼为将来', src: '/bgm/future.mp3' },
  { id: 'moon-world', title: '浪漫月世界', src: '/bgm/moon-world.mp3' },
  { id: 'eden', title: '梦幻伊匐园', src: '/bgm/eden.mp3' },
  { id: 'summer-night', title: '热情的夏夜', src: '/bgm/summer-night.mp3' },
  { id: 'space-party', title: '星际总动员', src: '/bgm/space-party.mp3' },
  { id: 'coconut', title: '椰林风情画', src: '/bgm/coconut.mp3' },
  { id: 'jurassic', title: '重回侏罗纪', src: '/bgm/jurassic.mp3' },
] as const;
export type BgmId = typeof BGM_TRACKS[number]['id'];
export const DEFAULT_BGM_ID: BgmId = 'starlight';
export const isBgmId = (value: unknown): value is BgmId => BGM_TRACKS.some(track => track.id === value);
export const getBgmTrack = (id: BgmId) => BGM_TRACKS.find(track => track.id === id)!;
