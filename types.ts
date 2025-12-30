
export interface GlossaryItem {
  term: string;
  translation: string;
  suggestion?: string;
  userCorrection?: string;
  context?: string;
  isConfirmed?: boolean;
}

export interface PhraseItem {
  english: string;
  chinese: string;
}

export interface AnalysisResult {
  toneAndStyle: string;
  glossary: GlossaryItem[];
  phrases: PhraseItem[];
}

export interface AnalysisRequest {
  englishText: string;
  chineseText: string;
}
