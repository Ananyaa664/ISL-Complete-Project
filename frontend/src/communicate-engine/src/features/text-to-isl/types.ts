export type SupportedLanguage = 'en' | 'hi' | 'kn';

export type DetectedScript = 'latin' | 'devanagari' | 'kannada' | 'numeric' | 'other';

export type SignCategory =
  | 'greetings'
  | 'pronouns'
  | 'questions'
  | 'verbs'
  | 'time'
  | 'places'
  | 'health'
  | 'family'
  | 'daily'
  | 'feelings'
  | 'responses'
  | 'numbers'
  | 'descriptors';

export type AssetAvailability =
  | 'verified_video'
  | 'verified_gif'
  | 'verified_image'
  | 'specification_only'
  | 'unsupported';

export type UnsupportedReason = 'proper_name' | 'out_of_vocabulary';

export type GrammaticalRole =
  | 'subject'
  | 'object'
  | 'verb'
  | 'modal'
  | 'time'
  | 'wh_question'
  | 'negation'
  | 'greeting'
  | 'polite'
  | 'modifier'
  | 'number'
  | 'noun'
  | 'pronoun'
  | 'phrase';

export interface SignArticulation {
  handshape: string;
  handedness: 'One-handed' | 'Two-handed' | 'Two-handed (symmetric)' | 'Two-handed (asymmetric)';
  location: string;
  movement: string;
  nonManual?: string;
}

export type VerificationStatus =
  | 'verified'
  | 'pending_human_validation'
  | 'needs_recording';

export interface ResearchSource {
  id: string;
  name: string;
  url: string;
  mirror_url?: string;
  licence: string;
  notes: string;
}

export interface SignManifestEntry {
  sign_id: string;
  vocab_id?: string;
  gloss: string;
  display_name: string;
  media_path: string;
  poster_path?: string | null;
  media_type: 'video' | 'gif' | 'image';
  language: 'ISL';
  source: string;
  source_url?: string;
  licence: string;
  verification_status: VerificationStatus;
  file_present: boolean;
  category: string;
}

export interface SignRecord {
  id: string;
  gloss: string;
  canonicalWord: string;
  phrases: Record<SupportedLanguage, string[]>;
  category: SignCategory;
  role: GrammaticalRole;
  videoUrl: string | null;
  gifUrl?: string | null;
  imageUrl: string | null;
  assetStatus: Exclude<AssetAvailability, 'unsupported'>;
  articulation: SignArticulation;
  expectedMediaPath?: string;
  posterUrl?: string | null;
  manifestSignId?: string;
  source?: string;
  sourceUrl?: string;
  licence?: string;
  verificationStatus?: VerificationStatus;
  notes?: string;
}

export interface ExampleSentence {
  id: string;
  language: SupportedLanguage;
  label: string;
  text: string;
  focus: string;
}

export interface SequenceItem {
  position: number;
  signId: string | null;
  gloss: string;
  sourceText: string;
  sourceLanguage: SupportedLanguage | 'mixed' | 'unknown';
  canonicalWord: string;
  category: SignCategory | 'unknown';
  role: GrammaticalRole | 'unknown';
  videoUrl: string | null;
  gifUrl: string | null;
  imageUrl: string | null;
  assetStatus: AssetAvailability;
  articulation: SignArticulation | null;
  isPhraseMatch: boolean;
  expectedMediaPath?: string;
  posterUrl?: string | null;
  manifestSignId?: string;
  source?: string;
  sourceUrl?: string;
  licence?: string;
  verificationStatus?: VerificationStatus;
  unsupportedReason?: UnsupportedReason;
  fingerspellFallback?: string[];
  fingerspellAssetUrls?: Array<{ letter: string; url: string; mediaType: 'video' | 'gif' | 'image' }>;
  notes?: string;
}

export interface OmittedToken {
  text: string;
  reason: string;
}

export interface TraceStep {
  step: number;
  label: string;
  detail: string;
}

export interface TranslationResult {
  originalText: string;
  selectedLanguage: SupportedLanguage;
  detectedLanguages: SupportedLanguage[];
  isMixedLanguage: boolean;
  normalizedText: string;
  glossSequence: string[];
  sequence: SequenceItem[];
  omittedTokens: OmittedToken[];
  unsupportedTokens: SequenceItem[];
  nonManualCues: string[];
  reorderingApplied: string[];
  verifiedFingerspellingAvailable: boolean;
  coverage: {
    totalTokens: number;
    mappedCount: number;
    unsupportedCount: number;
    mediaBackedCount: number;
    mediaMissingCount: number;
  };
  pipelineTrace: TraceStep[];
  disclaimer: string;
  sourceEngine: 'backend' | 'local';
}

export type PlaybackMode = 'sentence' | 'word';
export type StudioModule = 'recognition' | 'communicate' | 'learning' | 'dictionary';

export const LANGUAGE_META: Record<
  SupportedLanguage,
  {
    code: SupportedLanguage;
    label: string;
    nativeLabel: string;
    speechLocale: string;
    placeholder: string;
    scriptClass: string;
  }
> = {
  en: {
    code: 'en',
    label: 'English',
    nativeLabel: 'English',
    speechLocale: 'en-IN',
    placeholder: 'Type a sentence or phrase in English (e.g., Good morning, I need help tomorrow)...',
    scriptClass: '',
  },
  hi: {
    code: 'hi',
    label: 'Hindi',
    nativeLabel: 'à¤¹à¤¿à¤¨à¥à¤¦à¥€',
    speechLocale: 'hi-IN',
    placeholder: 'à¤¹à¤¿à¤¨à¥à¤¦à¥€ à¤®à¥‡à¤‚ à¤µà¤¾à¤•à¥à¤¯ à¤²à¤¿à¤–à¥‡à¤‚ (à¤‰à¤¦à¤¾à¤¹à¤°à¤£: à¤¨à¤®à¤¸à¥à¤¤à¥‡, à¤®à¥à¤à¥‡ à¤®à¤¦à¤¦ à¤šà¤¾à¤¹à¤¿à¤)...',
    scriptClass: 'font-indic-hi',
  },
  kn: {
    code: 'kn',
    label: 'Kannada',
    nativeLabel: 'à²•à²¨à³à²¨à²¡',
    speechLocale: 'kn-IN',
    placeholder: 'à²•à²¨à³à²¨à²¡à²¦à²²à³à²²à²¿ à²µà²¾à²•à³à²¯à²µà²¨à³à²¨à³ à²Ÿà³ˆà²ªà³ à²®à²¾à²¡à²¿ (à²‰à²¦à²¾: à²¨à²®à²¸à³à²•à²¾à²°, à²¨à²¨à²—à³† à²¸à²¹à²¾à²¯ à²¬à³‡à²•à³)...',
    scriptClass: 'font-indic-kn',
  },
};

export const CATEGORY_LABELS: Record<SignCategory, string> = {
  greetings: 'Greetings',
  pronouns: 'Pronouns',
  questions: 'Questions',
  verbs: 'Actions & Verbs',
  time: 'Time',
  places: 'Places',
  health: 'Health & Emergency',
  family: 'Family & People',
  daily: 'Daily Needs',
  feelings: 'Feelings',
  responses: 'Responses',
  numbers: 'Numbers',
  descriptors: 'Descriptors',
};
