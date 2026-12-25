import type { ExampleSentence } from '../features/text-to-isl/types';

export const EXAMPLE_SENTENCES: ExampleSentence[] = [
  // English
  {
    id: 'ex_en_greet',
    language: 'en',
    label: 'Greeting & check-in',
    text: 'Good morning, how are you?',
    focus: 'Phrase matching & WH-question',
  },
  {
    id: 'ex_en_time',
    language: 'en',
    label: 'Time-first schedule',
    text: 'I am going to school tomorrow',
    focus: 'Time-first ordering & filler omission',
  },
  {
    id: 'ex_en_health',
    language: 'en',
    label: 'Health inquiry',
    text: 'Where is the hospital? I need a doctor.',
    focus: 'WH-final ordering & emergency sign',
  },
  {
    id: 'ex_en_polite',
    language: 'en',
    label: 'Polite request',
    text: 'Please speak slowly, I do not understand.',
    focus: 'Negation placement & polite cues',
  },
  {
    id: 'ex_en_mixed',
    language: 'en',
    label: 'Mixed & unsupported test',
    text: 'Hello नमस्ते I need quantum water please',
    focus: 'Cross-script detection & fallback handling',
  },

  // Hindi
  {
    id: 'ex_hi_greet',
    language: 'hi',
    label: 'अभिवादन (Greeting)',
    text: 'नमस्ते, आप कैसे हैं?',
    focus: 'Phrase matching & greeting',
  },
  {
    id: 'ex_hi_help',
    language: 'hi',
    label: 'सहायता (Help request)',
    text: 'कृपया मुझे मदद चाहिए',
    focus: 'Polite assistance phrase',
  },
  {
    id: 'ex_hi_water',
    language: 'hi',
    label: 'पानी (Daily need)',
    text: 'मुझे पानी चाहिए धन्यवाद',
    focus: 'Daily request & gratitude',
  },
  {
    id: 'ex_hi_hospital',
    language: 'hi',
    label: 'अस्पताल (Hospital query)',
    text: 'अस्पताल कहाँ है?',
    focus: 'WH-question final ordering',
  },

  // Kannada
  {
    id: 'ex_kn_greet',
    language: 'kn',
    label: 'ಶುಭಾಶಯ (Greeting)',
    text: 'ಶುಭೋದಯ, ಹೇಗಿದ್ದೀರಿ?',
    focus: 'Phrase matching & greeting',
  },
  {
    id: 'ex_kn_help',
    language: 'kn',
    label: 'ಸಹಾಯ (Help request)',
    text: 'ದಯವಿಟ್ಟು ನನಗೆ ಸಹಾಯ ಬೇಕು',
    focus: 'Polite assistance phrase',
  },
  {
    id: 'ex_kn_water',
    language: 'kn',
    label: 'ನೀರು (Daily need)',
    text: 'ನನಗೆ ನೀರು ಬೇಕು ಧನ್ಯವಾದ',
    focus: 'Daily request & gratitude',
  },
  {
    id: 'ex_kn_hospital',
    language: 'kn',
    label: 'ಆಸ್ಪತ್ರೆ (Hospital query)',
    text: 'ಆಸ್ಪತ್ರೆ ಎಲ್ಲಿ?',
    focus: 'WH-question final ordering',
  },
];
