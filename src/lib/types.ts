/**
 * Shared types for the prompt optimizer app.
 */

export type AIModel = 'claude-haiku' | 'gpt-4o-mini' | 'gemini-flash';

export type Framework = 'costar' | 'crispe' | 'risen' | 'ape' | 'auto';

export type Granularity = 'minimal' | 'moderate' | 'rewrite';

export type Language = 'vi' | 'en';

export type OutputFormat =
  | 'paragraph'
  | 'bullet'
  | 'numbered'
  | 'table'
  | 'json'
  | 'code'
  | 'markdown';

export type Persona =
  | 'general'
  | 'expert'
  | 'teacher'
  | 'developer'
  | 'marketer'
  | 'analyst'
  | 'creative'
  | 'support';

export interface EnhanceRequest {
  prompt: string;
  model?: AIModel;
  framework?: Framework;
  granularity?: Granularity;
  language?: Language;
  outputFormat?: OutputFormat;
  persona?: Persona;
}

export interface EnhanceChange {
  /** What was changed */
  what: string;
  /** Why it was changed */
  why: string;
}

export interface EnhanceResponse {
  /** Original prompt as submitted by user */
  original: string;
  /** Improved version */
  enhanced: string;
  /** List of changes and explanations */
  changes: EnhanceChange[];
  /** Model used (after fallback) */
  model: AIModel;
  /** Estimated tokens consumed */
  tokensUsed: number;
  /** Framework that was applied */
  framework: Framework;
  /** Quality score (0-100) per dimension */
  quality: {
    clarity: number;
    specificity: number;
    completeness: number;
    structure: number;
    effectiveness: number;
  };
  /** ISO timestamp */
  createdAt: string;
}

export interface TestRequest {
  prompt: string;
  model?: AIModel;
}

export interface TestResponse {
  output: string;
  model: AIModel;
  tokensUsed: number;
  durationMs: number;
}
