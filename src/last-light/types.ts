export type LastLightPhase = 'menu' | 'playing' | 'upgrade-choice' | 'night-clear' | 'victory' | 'gameover';

export type CreatureKind =
  | 'shadow_eel'
  | 'gloom_eel'
  | 'skitter'
  | 'ember_moth'
  | 'mossback'
  | 'gloom_ray'
  | 'abyssal_maw'
  | 'lantern_angler';

export type UpgradeKey = 'reach' | 'width' | 'power';

export interface LastLightHudState {
  phase: LastLightPhase;
  night: number;
  nightTimeLeft: number;
  panesLeft: number;
  maxPanes: number;
  oil: number;
  sputtering: boolean;
  isBurning: boolean;
  isSideView: boolean;
  burnedCount: number;
  reachLevel: number;
  widthLevel: number;
  powerLevel: number;
  krakenHp: number | null;
  krakenMaxHp: number;
  statusBanner: string;
}
