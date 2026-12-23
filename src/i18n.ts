import type { Lang } from './types';

export interface Dictionary {
  gameTitle: string;
  gameTagline: string;
  playCampaign: string;
  playArcade: string;
  openEditor: string;
  operationsTitle: string;
  back: string;
  close: string;
  resume: string;
  loopLabel: string;
  echoesLabel: string;
  timeLabel: string;
  parLabel: string;
  cycleLabel: string;
  scoreLabel: string;
  bestLabel: string;
  coresLabel: string;
  shieldLabel: string;
  dashLabel: string;
  rewindLabel: string;
  undoLabel: string;
  resetLabel: string;
  audioOn: string;
  audioOff: string;
  controlsHint: string;
  keyMove: string;
  keyFire: string;
  keyShield: string;
  keyDash: string;
  keyRewind: string;
  keyUndo: string;
  keyReset: string;
  victoryTitle: string;
  victorySub: string;
  rankLabel: string;
  loopsUsed: string;
  totalTime: string;
  nextOp: string;
  replayOp: string;
  toMenu: string;
  campaignComplete: string;
  deadTitle: string;
  deadSub: string;
  retryLoop: string;
  undoEcho: string;
  restartOp: string;
  arcadeOverTitle: string;
  arcadeOverSub: string;
  arcadeUpgradeTitle: string;
  arcadeUpgradeSub: string;
  arcadeWaveIntro: string;
  retryArcade: string;
  calloutSync: string;
  calloutNeedSync: string;
  calloutShift: string;
  calloutReflect: string;
  calloutArmor: string;
  calloutEmp: string;
  calloutAnchor: string;
  calloutAutoLoop: string;
  calloutBossAegis: string;
  calloutBossWeak: string;
  calloutBossStun: string;
  editorTitle: string;
  editorPlaytest: string;
  editorBackToEdit: string;
  editorClear: string;
  editorJson: string;
  editorPresets: string;
  editorSnap: string;
  editorChannel: string;
  editorReqPlates: string;
  editorInverted: string;
  editorJsonTitle: string;
  editorCopy: string;
  editorLoad: string;
  editorCopied: string;
  editorInvalidJson: string;
  editorLoaded: string;
  editorHint: string;
  editorToolSpawn: string;
  editorToolWall: string;
  editorToolMirrorSlash: string;
  editorToolMirrorBack: string;
  editorToolMirrorH: string;
  editorToolMirrorV: string;
  editorToolPlate: string;
  editorToolGateH: string;
  editorToolGateV: string;
  editorToolLaserU: string;
  editorToolLaserD: string;
  editorToolLaserL: string;
  editorToolLaserR: string;
  editorToolTurret: string;
  editorToolArmored: string;
  editorToolCore: string;
  editorToolSync: string;
  editorToolErase: string;
  parEchoShort: string;
  completedBadge: string;
  notCleared: string;
  hintPrefix: string;
  bossLabel: string;
  presetMirrorVault: string;
  presetCrossfire: string;
  pauseTitle: string;
  autoTestNote: string;
}

export const I18N: Record<Lang, Dictionary> = {
  ru: {
    gameTitle: 'ПРОТОКОЛ ХРОНО',
    gameTagline: 'ТАКТИЧЕСКАЯ ВРЕМЕННАЯ ПЕТЛЯ // КВАНТОВАЯ ОСАДА // СТУДИЯ УРОВНЕЙ',
    playCampaign: 'ОПЕРАЦИИ (8)',
    playArcade: 'КВАНТОВАЯ ОСАДА',
    openEditor: 'КОНСТРУКТОР',
    operationsTitle: 'ВЫБОР ОПЕРАЦИИ',
    back: 'НАЗАД',
    close: 'ЗАКРЫТЬ',
    resume: 'ПРОДОЛЖИТЬ',
    loopLabel: 'ПЕТЛЯ',
    echoesLabel: 'ЭХО',
    timeLabel: 'ВРЕМЯ',
    parLabel: 'НОРМА',
    cycleLabel: 'ЦИКЛ',
    scoreLabel: 'СЧЁТ',
    bestLabel: 'РЕКОРД',
    coresLabel: 'ЯДРА',
    shieldLabel: 'ЩИТ',
    dashLabel: 'РЫВОК',
    rewindLabel: 'ОТМОТКА',
    undoLabel: 'ОТМЕНА ЭХО',
    resetLabel: 'СБРОС',
    audioOn: 'ЗВУК ВКЛ',
    audioOff: 'ЗВУК ВЫКЛ',
    controlsHint: 'WASD движение · ЛКМ / J огонь · ПКМ / Q щит · Shift рывок · Пробел / E петля · Z отмена эхо',
    keyMove: 'ДВИЖЕНИЕ',
    keyFire: 'ОГОНЬ',
    keyShield: 'ЩИТ-ОТРАЖАТЕЛЬ',
    keyDash: 'ФАЗОВЫЙ РЫВОК',
    keyRewind: 'НОВАЯ ПЕТЛЯ',
    keyUndo: 'ОТМЕНИТЬ ЭХО',
    keyReset: 'СБРОСИТЬ ОПЕРАЦИЮ',
    victoryTitle: 'КОНТИНУУМ СТАБИЛИЗИРОВАН',
    victorySub: 'Все резонансные ядра уничтожены',
    rankLabel: 'РАНГ',
    loopsUsed: 'ПЕТЛИ',
    totalTime: 'ВРЕМЯ',
    nextOp: 'СЛЕДУЮЩАЯ ОПЕРАЦИЯ',
    replayOp: 'ПЕРЕИГРАТЬ',
    toMenu: 'В МЕНЮ',
    campaignComplete: 'ВСЕ ОПЕРАЦИИ ПРОЙДЕНЫ',
    deadTitle: 'ОПЕРАТИВНИК ПОТЕРЯН',
    deadSub: 'Линия прервана — предыдущие Эхо сохранены',
    retryLoop: 'ПОВТОРИТЬ ЛИНИЮ [Пробел]',
    undoEcho: 'ОТМЕНИТЬ ПОСЛЕДНЕЕ ЭХО [Z]',
    restartOp: 'СБРОСИТЬ УРОВЕНЬ [R]',
    arcadeOverTitle: 'ОСАДА ПРЕРВАНА',
    arcadeOverSub: 'Временной разрыв поглотил оперативника',
    arcadeUpgradeTitle: 'КВАНТОВАЯ МОДЕРНИЗАЦИЯ',
    arcadeUpgradeSub: 'Прошлое Эхо сохранит старые улучшения. Выберите модуль для новой петли:',
    arcadeWaveIntro: 'НОВЫЙ ЦИКЛ ОСАДЫ',
    retryArcade: 'НАЧАТЬ ЗАНОВО',
    calloutSync: '⚡ ХРОНО-РЕЗОНАНС!',
    calloutNeedSync: 'НУЖНЫ 2 ЛИНИИ!',
    calloutShift: '⚡ СДВИГ ЛИНИИ!',
    calloutReflect: 'ОТРАЖЕНИЕ!',
    calloutArmor: 'БРОНЯ!',
    calloutEmp: 'ЭМИ!',
    calloutAnchor: 'ЯКОРЬ',
    calloutAutoLoop: 'ПЕТЛЯ ЗАПИСАНА',
    calloutBossAegis: 'НУЖНЫ 2 ПЛИТЫ',
    calloutBossWeak: 'ЩИТ СНЯТ!',
    calloutBossStun: 'ПЕРЕГРУЗКА!',
    editorTitle: 'КОНСТРУКТОР КОНТИНУУМА',
    editorPlaytest: '▶ ТЕСТ',
    editorBackToEdit: '✎ РЕДАКТОР',
    editorClear: 'ОЧИСТИТЬ',
    editorJson: 'JSON',
    editorPresets: 'ШАБЛОНЫ',
    editorSnap: 'СЕТКА',
    editorChannel: 'КАНАЛ',
    editorReqPlates: 'ПЛИТ',
    editorInverted: 'ИНВЕРС.',
    editorJsonTitle: 'ИМПОРТ / ЭКСПОРТ JSON',
    editorCopy: 'КОПИРОВАТЬ',
    editorLoad: 'ЗАГРУЗИТЬ',
    editorCopied: 'JSON скопирован',
    editorInvalidJson: 'Некорректный JSON уровня',
    editorLoaded: 'Уровень загружен',
    editorHint: 'ЛКМ: поставить · Перетаскивание (Стена): растянуть · ПКМ: удалить объект',
    editorToolSpawn: 'Старт',
    editorToolWall: 'Стена',
    editorToolMirrorSlash: 'Призма /',
    editorToolMirrorBack: 'Призма \\',
    editorToolMirrorH: 'Призма —',
    editorToolMirrorV: 'Призма |',
    editorToolPlate: 'Плита',
    editorToolGateH: 'Шлюз —',
    editorToolGateV: 'Шлюз |',
    editorToolLaserU: 'Лазер ↑',
    editorToolLaserD: 'Лазер ↓',
    editorToolLaserL: 'Лазер ←',
    editorToolLaserR: 'Лазер →',
    editorToolTurret: 'Турель',
    editorToolArmored: 'Бронетур.',
    editorToolCore: 'Ядро',
    editorToolSync: 'Синхр. ядро',
    editorToolErase: 'Ластик',
    parEchoShort: 'Эхо',
    completedBadge: 'ПРОЙДЕНО',
    notCleared: 'НЕ ПРОЙДЕНО',
    hintPrefix: 'СОВЕТ:',
    bossLabel: 'НЕКСУС ОМЕГА',
    presetMirrorVault: 'Зеркальный сейф',
    presetCrossfire: 'Перекрёстный огонь',
    pauseTitle: 'ПАУЗА',
    autoTestNote: 'Тест пользовательского уровня',
  },
  en: {
    gameTitle: 'CHRONO PROTOCOL',
    gameTagline: 'TACTICAL TIME-LOOP // QUANTUM SIEGE // LEVEL STUDIO',
    playCampaign: 'OPERATIONS (8)',
    playArcade: 'QUANTUM SIEGE',
    openEditor: 'LEVEL STUDIO',
    operationsTitle: 'SELECT OPERATION',
    back: 'BACK',
    close: 'CLOSE',
    resume: 'RESUME',
    loopLabel: 'LOOP',
    echoesLabel: 'ECHO',
    timeLabel: 'TIME',
    parLabel: 'PAR',
    cycleLabel: 'CYCLE',
    scoreLabel: 'SCORE',
    bestLabel: 'BEST',
    coresLabel: 'CORES',
    shieldLabel: 'SHIELD',
    dashLabel: 'DASH',
    rewindLabel: 'REWIND',
    undoLabel: 'UNDO ECHO',
    resetLabel: 'RESET',
    audioOn: 'AUDIO ON',
    audioOff: 'AUDIO OFF',
    controlsHint: 'WASD move · LMB / J fire · RMB / Q shield · Shift dash · Space / E loop · Z undo echo',
    keyMove: 'MOVE',
    keyFire: 'FIRE',
    keyShield: 'REFLECTOR SHIELD',
    keyDash: 'PHASE DASH',
    keyRewind: 'NEW LOOP',
    keyUndo: 'UNDO ECHO',
    keyReset: 'RESET OP',
    victoryTitle: 'CONTINUUM STABILIZED',
    victorySub: 'All resonance cores shattered',
    rankLabel: 'RANK',
    loopsUsed: 'LOOPS',
    totalTime: 'TIME',
    nextOp: 'NEXT OPERATION',
    replayOp: 'REPLAY',
    toMenu: 'MAIN MENU',
    campaignComplete: 'ALL OPERATIONS CLEARED',
    deadTitle: 'OPERATIVE LOST',
    deadSub: 'Timeline severed — prior Echoes preserved',
    retryLoop: 'RETRY LOOP [Space]',
    undoEcho: 'UNDO LAST ECHO [Z]',
    restartOp: 'RESTART LEVEL [R]',
    arcadeOverTitle: 'SIEGE BREACHED',
    arcadeOverSub: 'The temporal rift overwhelmed your operative',
    arcadeUpgradeTitle: 'QUANTUM UPGRADE',
    arcadeUpgradeSub: 'Past Echoes keep their old gear. Choose a module for your new loop:',
    arcadeWaveIntro: 'NEXT SIEGE CYCLE',
    retryArcade: 'PLAY AGAIN',
    calloutSync: '⚡ CHRONO-SYNC!',
    calloutNeedSync: 'NEEDS 2 TIMELINES!',
    calloutShift: '⚡ TIMELINE SHIFT!',
    calloutReflect: 'DEFLECT!',
    calloutArmor: 'ARMORED!',
    calloutEmp: 'EMP!',
    calloutAnchor: 'ANCHOR',
    calloutAutoLoop: 'LOOP RECORDED',
    calloutBossAegis: 'HOLD 2 PLATES',
    calloutBossWeak: 'AEGIS DOWN!',
    calloutBossStun: 'OVERLOADED!',
    editorTitle: 'CONTINUUM STUDIO',
    editorPlaytest: '▶ TEST',
    editorBackToEdit: '✎ EDIT',
    editorClear: 'CLEAR',
    editorJson: 'JSON',
    editorPresets: 'PRESETS',
    editorSnap: 'GRID',
    editorChannel: 'CHANNEL',
    editorReqPlates: 'PLATES',
    editorInverted: 'INVERT',
    editorJsonTitle: 'JSON IMPORT / EXPORT',
    editorCopy: 'COPY',
    editorLoad: 'LOAD',
    editorCopied: 'JSON copied',
    editorInvalidJson: 'Invalid level JSON',
    editorLoaded: 'Level loaded',
    editorHint: 'LMB: place · Drag (Wall): size · RMB: erase object',
    editorToolSpawn: 'Spawn',
    editorToolWall: 'Wall',
    editorToolMirrorSlash: 'Mirror /',
    editorToolMirrorBack: 'Mirror \\',
    editorToolMirrorH: 'Mirror —',
    editorToolMirrorV: 'Mirror |',
    editorToolPlate: 'Plate',
    editorToolGateH: 'Gate —',
    editorToolGateV: 'Gate |',
    editorToolLaserU: 'Laser ↑',
    editorToolLaserD: 'Laser ↓',
    editorToolLaserL: 'Laser ←',
    editorToolLaserR: 'Laser →',
    editorToolTurret: 'Turret',
    editorToolArmored: 'Armored',
    editorToolCore: 'Core',
    editorToolSync: 'Sync Core',
    editorToolErase: 'Erase',
    parEchoShort: 'Echo',
    completedBadge: 'CLEARED',
    notCleared: 'UNSOLVED',
    hintPrefix: 'TIP:',
    bossLabel: 'OMEGA NEXUS',
    presetMirrorVault: 'Mirror Vault',
    presetCrossfire: 'Crossfire Arena',
    pauseTitle: 'PAUSED',
    autoTestNote: 'Custom level playtest',
  },
};

export function t(lang: Lang): Dictionary {
  return I18N[lang];
}
