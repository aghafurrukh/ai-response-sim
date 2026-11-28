export const CASE: typeof import('./vireon.json');
export const comparisonLabels: string[];
export function createCaseScenario(): any;
export function observations(): any[];
export function generateCaseRound(scenario: any, roundIndex: number): any;
export function caseBrief(scenario: any): any;
export function comparisonValue(path: string, dimension: string): string;
export function tripwireTriggered(value: number, operator: string, threshold: number): boolean;
