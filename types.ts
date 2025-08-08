
export enum GameStatus {
  START,
  RACING,
  FINISHED,
}

export enum View {
  PRICING,
  MODE_SELECTION,
  GAME,
}

export type GameMode = 'single' | 'multiplayer';

export interface Choice {
  text: string;
  outcome_prompt: string;
}

export interface Scenario {
  description: string;
  player_health_change: number;
  opponent_progress_change: number;
  choices: Choice[];
}
