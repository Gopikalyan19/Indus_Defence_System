/**
 * Browser-only placeholder responses, used when VITE_USE_MOCK=true so the UI
 * can be demonstrated with no backend at all. The backend has a richer,
 * dataset-based mock; prefer running the backend whenever possible.
 */
import type { ChatRequest, ChatResponse, ModelInfo } from '../types/chat';

const LABEL = {
  en: {
    explain_concept: 'Structured explanation',
    explain_simpler: 'Simpler explanation',
    key_points: 'Key points',
    quiz_me: 'Knowledge check',
    explain_wrong_answer: 'Corrective feedback',
  },
  hi: {
    explain_concept: 'संरचित व्याख्या',
    explain_simpler: 'सरल व्याख्या',
    key_points: 'मुख्य बिंदु',
    quiz_me: 'ज्ञान-जाँच',
    explain_wrong_answer: 'सुधारात्मक प्रतिक्रिया',
  },
} as const;

const BODY = {
  en: '_Offline placeholder: the backend is not connected, so this text is generated in the browser._\n\n- **Topic:** {q}\n- **Learner level:** {level}\n- Separate what is observed from what is assumed.\n- Use only approved procedures for real equipment.',
  hi: '_ऑफ़लाइन प्लेसहोल्डर: बैकएंड जुड़ा नहीं है, इसलिए यह पाठ ब्राउज़र में बना है।_\n\n- **विषय:** {q}\n- **स्तर:** {level}\n- अवलोकन और अनुमान को अलग रखें।\n- वास्तविक उपकरण के लिए केवल अनुमोदित प्रक्रिया अपनाएँ।',
};

export function mockChat(req: ChatRequest, signal?: AbortSignal): Promise<ChatResponse> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      const lang = req.language;
      const topic = req.learner_answer ? `${req.message} — ${req.learner_answer}` : req.message;
      const answer =
        `### ${LABEL[lang][req.action]}\n\n` + BODY[lang].replace('{q}', topic).replace('{level}', req.learner_level);
      resolve({
        conversation_id: req.conversation_id,
        message_id: `msg_${Math.random().toString(36).slice(2, 10)}`,
        answer,
        language: lang,
        model: req.model,
        action: req.action,
        status: 'completed',
        mock: true,
        quiz:
          req.action === 'quiz_me'
            ? {
                question: lang === 'hi' ? 'कौन-सा कथन सबसे सही है?' : 'Which statement is most accurate?',
                options:
                  lang === 'hi'
                    ? ['एक अवलोकन हमेशा अंतिम होता है।', 'संदर्भ और अनिश्चितता पर विचार करना चाहिए।', 'उपकरण सेटिंग्स अनुमान से चुनें।']
                    : ['A single observation is always final.', 'Context and uncertainty should be considered.', 'Pick equipment settings by guesswork.'],
                correct_index: 1,
                explanation: lang === 'hi' ? 'संदर्भ और अनिश्चितता हमेशा मायने रखते हैं।' : 'Context and uncertainty always matter.',
              }
            : null,
        latency_ms: 600,
      });
    }, 600);
    signal?.addEventListener('abort', () => {
      window.clearTimeout(timer);
      reject(Object.assign(new Error('Request stopped.'), { kind: 'cancelled', code: 'cancelled' }));
    });
  });
}

export function mockModels(): Promise<ModelInfo[]> {
  return Promise.resolve([
    { id: 'dslm', label: 'Defence Training DSLM', configured: false, mode: 'mock' },
    { id: 'base_indus', label: 'Base Project Indus', configured: false, mode: 'mock' },
  ]);
}
