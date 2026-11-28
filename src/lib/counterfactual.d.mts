export const HYPOTHETICAL_LABEL: string;
export function responseOptionsFor(scenario: any): any[];
export function startingEvidence(scenario: any): any;
export function createBranches(base: any): any[];
export function finalizeBranch(branch: any): any;
export function runBranch(branch: any, generateRound: (scenario: any, index: number) => any): Promise<any>;
export function assertFair(branches: any[]): boolean;
export function compareBranches(branches: any[]): any;
export function renderComparison(comparison: any): string;
