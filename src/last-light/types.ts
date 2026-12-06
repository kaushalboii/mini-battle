export type LastLightPhase = 'menu' | 'playing' | 'dawn' | 'victory' | 'gameover';

export type CreatureKind =
  | 'shadow_eel'
  | 'gloom_eel'
  | 'skitter'
  | 'ember_moth'
  | 'mossback'
  | 'gloom_ray'
  | 'abyssal_maw'
  | 'lantern_angler';

export type FlotsamKind = 'barrel' | 'crate' | 'raft' | 'chest';

export type UpgradeKey = 'reach' | 'width' | 'power';

export interface HudPopup {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
}

export interface EdgeWarning {
  id: string;
  edge: 'top' | 'bottom' | 'left' | 'right';
  posNorm: number;
  closeness: number;
}

export interface LastLightHudState {
  phase: LastLightPhase;
  night: number; // 0 = tutorial, 1, 2, 3
  nightProgress01: number;
  nightBanner: string;
  panesLeft: number;
  maxPanes: number;
  oil: number;
  sputtering: boolean;
  isBurning: boolean;
  isSideView: boolean;
  burnedCount: number;
  nightBurnedCount: number;
  nightUpgradesFound: number;
  reachLevel: number;
  widthLevel: number;
  powerLevel: number;
  krakenVisible: boolean;
  krakenHp: number;
  krakenMaxHp: number;
  tentacleCountdown01: number;
  tentacleWarningRed: boolean;
  dangerClose: number;
  crackFlash: number;
  popups: HudPopup[];
  edgeWarnings: EdgeWarning[];
  tutorialCaption: string;
  tutorialHintIcon: 'none' | 'mouse' | 'space';
  dawnCardVisible: boolean;
  victoryScreenReady: boolean;
  touchpadMode: boolean;
  hasCompletedRun: boolean;
}
