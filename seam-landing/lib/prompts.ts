export type Prompt = {
  id: string;
  label: string;
  text: string;
};

export type PromptCategory = {
  id: string;
  title: string;
  prompts: Prompt[];
};

const SOUND_PROPAGATION: Prompt = {
  id: "sound-propagation",
  label: "Underwater sound propagation",
  text: "Explain underwater sound propagation to a new trainee.",
};
const SONAR_BASICS: Prompt = {
  id: "sonar-basics",
  label: "How sonar works",
  text: "Explain how active and passive sonar detect objects underwater.",
};
const RADAR_RANGE: Prompt = {
  id: "radar-range",
  label: "Radar range equation",
  text: "Explain the radar range equation in simple terms, one factor at a time.",
};
const QUIZ_SNR: Prompt = {
  id: "quiz-snr",
  label: "Quiz me on signal-to-noise",
  text: "Quiz me with three multiple-choice questions on signal-to-noise ratio basics.",
};
const DOPPLER_KEY_POINTS: Prompt = {
  id: "doppler-key-points",
  label: "Key points: Doppler effect",
  text: "Give me the key points of the Doppler effect as a short revision list.",
};

// The suggestions on the start screen. Underwater sound propagation stays last, beside "More prompts";
// every other prompt (including the signal-to-noise quiz) lives in the prompt library.
export const FEATURED_PROMPTS: Prompt[][] = [
  [SONAR_BASICS, RADAR_RANGE],
  [DOPPLER_KEY_POINTS, SOUND_PROPAGATION],
];

export const PROMPT_LIBRARY: PromptCategory[] = [
  {
    id: "explain",
    title: "Explain a concept",
    prompts: [
      SOUND_PROPAGATION,
      SONAR_BASICS,
      RADAR_RANGE,
      {
        id: "thermocline",
        label: "Thermoclines and sound",
        text: "Explain what a thermocline is and how it bends sound underwater.",
      },
    ],
  },
  {
    id: "check",
    title: "Check understanding",
    prompts: [
      QUIZ_SNR,
      {
        id: "quiz-waves",
        label: "Quiz me on wave basics",
        text: "Quiz me with three questions on frequency, wavelength and amplitude.",
      },
      {
        id: "wrong-answer",
        label: "Explain a wrong answer",
        text: "I answered “Sound cannot travel through water.” Explain why that is wrong.",
      },
    ],
  },
  {
    id: "revise",
    title: "Revise",
    prompts: [
      DOPPLER_KEY_POINTS,
      {
        id: "simpler-attenuation",
        label: "Explain attenuation simply",
        text: "Explain signal attenuation as simply as possible, with an everyday example.",
      },
      {
        id: "key-points-em",
        label: "Key points: electromagnetic spectrum",
        text: "Give me the key points of the electromagnetic spectrum for revision.",
      },
    ],
  },
];

export type Option = {
  id: string;
  label: string;
  description: string;
};

export const LEARNER_LEVELS: Option[] = [
  { id: "beginner", label: "Beginner", description: "Plain language, no prior knowledge" },
  { id: "technician", label: "Technician", description: "Working detail and terminology" },
  { id: "instructor", label: "Instructor", description: "Depth, nuance and teaching tips" },
];

// The languages the model and the copy exist in.
export type LanguageId = "en" | "hi";

// The choices in the language toggle. Bhojpuri has no model or copy of its own yet, so it runs in Hindi.
export const LANGUAGES = [
  { id: "en", label: "English", content: "en" },
  { id: "hi", label: "हिंदी", content: "hi" },
  { id: "bho", label: "भोजपुरी", content: "hi" },
] as const satisfies readonly { id: string; label: string; content: LanguageId }[];

export type LanguageChoice = (typeof LANGUAGES)[number]["id"];

export function contentLanguage(choice: LanguageChoice): LanguageId {
  return LANGUAGES.find((language) => language.id === choice)?.content ?? "en";
}

export const MAX_PROMPT_LENGTH = 2000;
export const COUNTER_THRESHOLD = 1800;

export type TrainingActionId = "explain_concept" | "explain_simpler" | "key_points" | "quiz_me" | "explain_wrong_answer";

export type TrainingAction = {
  id: TrainingActionId;
  label: string;
  command: string;
  description: string;
  placeholder: string;
};

export const TRAINING_ACTIONS: TrainingAction[] = [
  {
    id: "explain_concept",
    label: "Explain Concept",
    command: "explain",
    description: "Break a topic down step by step",
    placeholder: "Which concept should I explain? e.g. underwater sound propagation",
  },
  {
    id: "explain_simpler",
    label: "Explain Simpler",
    command: "simpler",
    description: "Re-explain in plainer words",
    placeholder: "What would you like explained more simply?",
  },
  {
    id: "key_points",
    label: "Key Points",
    command: "keypoints",
    description: "A short revision list",
    placeholder: "Which topic do you want the key points for?",
  },
  {
    id: "quiz_me",
    label: "Quiz Me",
    command: "quiz",
    description: "Multiple-choice questions to test you",
    placeholder: "Which topic should I quiz you on?",
  },
  {
    id: "explain_wrong_answer",
    label: "Explain Wrong Answers",
    command: "wrong",
    description: "Find the mistake in an answer you gave",
    placeholder: "Type the answer you gave, e.g. “Sound cannot travel through water.”",
  },
];



export const LEVEL_PREVIEWS: Record<string, Record<LanguageId, string>> = {
  beginner: {
    en: "Sound is a vibration. It travels through water about four times faster than through air, which is why sonar works so well underwater.",
    hi: "ध्वनि एक कंपन है। यह पानी में हवा की तुलना में लगभग चार गुना तेज़ चलती है, इसीलिए सोनार पानी के नीचे अच्छा काम करता है।",
  },
  technician: {
    en: "Sound speed in seawater is roughly 1,500 m/s and varies with temperature, salinity and depth. These gradients refract the acoustic path and shape detection range.",
    hi: "समुद्री जल में ध्वनि की गति लगभग 1,500 मी/से होती है और यह तापमान, लवणता और गहराई के साथ बदलती है। ये बदलाव ध्वनि के मार्ग को मोड़ते हैं।",
  },
  instructor: {
    en: "Start with the sound speed profile. Trainees often assume sound travels in straight lines, so sketch a thermocline and show refraction before introducing shadow zones.",
    hi: "पहले ध्वनि गति प्रोफ़ाइल समझाइए। प्रशिक्षु अक्सर मानते हैं कि ध्वनि सीधी रेखा में चलती है, इसलिए शैडो ज़ोन से पहले थर्मोक्लाइन बनाकर अपवर्तन दिखाइए।",
  },
};
