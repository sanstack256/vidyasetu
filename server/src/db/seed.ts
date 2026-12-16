import { DatabaseAdapter } from './database.js';
import { hashPassword } from '../utils/password.js';

export interface SeedLessonContent {
  titleLocalized: { en: string; kn: string; hi: string };
  descriptionLocalized: { en: string; kn: string; hi: string };
  type: 'Match' | 'Math Lab' | 'Story';
  paragraphs: { en: string[]; kn: string[]; hi: string[] };
  visualCounterItems?: string[];
  quiz: {
    question: { en: string; kn: string; hi: string };
    options: { en: string[]; kn: string[]; hi: string[] };
    correct: number;
  }[];
}

const SCHOOLS = [
  { name: 'GLPS Doddaballapur North', cluster_name: 'Bengaluru Rural', active_learners: 48, minutesAgo: 4 },
  { name: 'GHPS Devanahalli East', cluster_name: 'Bengaluru Rural', active_learners: 62, minutesAgo: 9 },
  { name: 'GLPS Nelamangala', cluster_name: 'Bengaluru Rural', active_learners: 39, minutesAgo: 15 },
  { name: 'GHPS Hoskote Town', cluster_name: 'Bengaluru Rural', active_learners: 54, minutesAgo: 22 },
  { name: 'GLPS Mandya Central', cluster_name: 'Mandya Cluster', active_learners: 44, minutesAgo: 11 },
  { name: 'GHPS Maddur West', cluster_name: 'Mandya Cluster', active_learners: 51, minutesAgo: 35 },
  { name: 'GLPS Pandavapura', cluster_name: 'Mandya Cluster', active_learners: 36, minutesAgo: 18 },
  { name: 'GHPS Srirangapatna', cluster_name: 'Mandya Cluster', active_learners: 47, minutesAgo: 29 },
  { name: 'GLPS Tumakuru Rural', cluster_name: 'Tumakuru Cluster', active_learners: 42, minutesAgo: 7 },
  { name: 'GHPS Gubbi North', cluster_name: 'Tumakuru Cluster', active_learners: 58, minutesAgo: 45 },
  { name: 'GLPS Kunigal East', cluster_name: 'Tumakuru Cluster', active_learners: 33, minutesAgo: 62 },
  { name: 'GHPS Tiptur Model', cluster_name: 'Tumakuru Cluster', active_learners: 65, minutesAgo: 12 },
];

const DEMO_USERS = [
  { username: 'demo_student', display_name: 'Asha (Class 2)', role: 'student', grade: 2, schoolIndex: 0, preferred_lang: 'en', stars: 12, streak_days: 3 },
  { username: 'demo_teacher', display_name: 'Meera Sharma', role: 'teacher', grade: null, schoolIndex: 0, preferred_lang: 'en', stars: 0, streak_days: 5 },
  { username: 'demo_admin', display_name: 'Ravi Kumar (HM)', role: 'admin', grade: null, schoolIndex: 0, preferred_lang: 'kn', stars: 0, streak_days: 7 },
  { username: 'demo_officer', display_name: 'Dr. Kavitha Rao (BEO)', role: 'officer', grade: null, schoolIndex: 0, preferred_lang: 'en', stars: 0, streak_days: 10 },
] as const;

interface SeedLesson {
  slug: string;
  grade: number;
  subject: 'Mathematics' | 'EVS' | 'English' | 'Kannada' | 'Hindi';
  language: 'en' | 'kn' | 'hi' | 'bilingual';
  size_kb: number;
  is_teacher_pick: number;
  status: 'published' | 'pending_review';
  author_name: string;
  file_name?: string;
  content: SeedLessonContent;
}

const SEED_LESSONS: SeedLesson[] = [
  {
    slug: 'c2-mangoes',
    grade: 2,
    subject: 'Mathematics',
    language: 'en',
    size_kb: 68,
    is_teacher_pick: 1,
    status: 'published',
    author_name: 'Meera Sharma',
    content: {
      titleLocalized: { en: 'Count with mangoes', kn: 'ಮಾವಿನ ಹಣ್ಣುಗಳನ್ನು ಎಣಿಸೋಣ', hi: 'आम गिनें' },
      descriptionLocalized: { en: 'Count objects one at a time.', kn: 'ವಸ್ತುಗಳನ್ನು ಒಂದೊಂದಾಗಿ ಎಣಿಸಿ.', hi: 'वस्तुओं को एक-एक करके गिनें।' },
      type: 'Math Lab',
      visualCounterItems: ['🥭', '🥭', '🥭', '🥭'],
      paragraphs: {
        en: [
          'Asha has mangoes in a basket. Touch each mango once as you say its number.',
          '1 mango. 2 mangoes. 3 mangoes.',
          'The last number tells you how many mangoes there are. There are 3 mangoes.',
          'Count one more mango. How many are there now?',
        ],
        kn: [
          'ಆಶಾಳ ಬುಟ್ಟಿಯಲ್ಲಿ ಮಾವಿನ ಹಣ್ಣುಗಳಿವೆ. ಸಂಖ್ಯೆಯನ್ನು ಹೇಳುತ್ತಾ ಪ್ರತಿ ಹಣ್ಣನ್ನು ಒಮ್ಮೆ ತಟ್ಟಿ ಎಣಿಸಿ.',
          '1 ಮಾವಿನ ಹಣ್ಣು. 2 ಮಾವಿನ ಹಣ್ಣುಗಳು. 3 ಮಾವಿನ ಹಣ್ಣುಗಳು.',
          'ಕೊನೆಯ ಸಂಖ್ಯೆ ಒಟ್ಟು ಎಷ್ಟು ಹಣ್ಣುಗಳಿವೆ ಎಂದು ತಿಳಿಸುತ್ತದೆ. ಒಟ್ಟು 3 ಮಾವಿನ ಹಣ್ಣುಗಳಿವೆ.',
          'ಇನ್ನೊಂದು ಮಾವಿನ ಹಣ್ಣು ಸೇರಿಸಿ. ಈಗ ಎಷ್ಟು ಇವೆ?',
        ],
        hi: [
          'आशा की टोकरी में आम हैं। संख्या बोलते हुए हर आम को एक बार छुएँ।',
          '1 आम। 2 आम। 3 आम।',
          'आख़िरी संख्या कुल आम बताती है। कुल 3 आम हैं।',
          'एक आम और जोड़ें। अब कितने हुए?',
        ],
      },
      quiz: [
        {
          question: { en: 'How many mangoes?', kn: 'ಎಷ್ಟು ಮಾವಿನ ಹಣ್ಣುಗಳಿವೆ?', hi: 'कितने आम हैं?' },
          options: { en: ['2', '3', '4'], kn: ['2', '3', '4'], hi: ['2', '3', '4'] },
          correct: 1,
        },
        {
          question: { en: 'Add one mango. How many now?', kn: 'ಇನ್ನೊಂದು ಮಾವಿನ ಹಣ್ಣು ಸೇರಿಸಿ. ಈಗ ಎಷ್ಟು?', hi: 'एक आम और जोड़ें। अब कितने?' },
          options: { en: ['3', '4', '5'], kn: ['3', '4', '5'], hi: ['3', '4', '5'] },
          correct: 1,
        },
      ],
    },
  },
  {
    slug: 'c1-animal-friends',
    grade: 1,
    subject: 'English',
    language: 'bilingual',
    size_kb: 72,
    is_teacher_pick: 1,
    status: 'published',
    author_name: 'Meera Sharma',
    content: {
      titleLocalized: { en: 'Meet the Animal Friends', kn: 'ಪ್ರಾಣಿ ಸ್ನೇಹಿತರನ್ನು ಭೇಟಿ ಮಾಡಿ', hi: 'पशु मित्रों से मिलें' },
      descriptionLocalized: { en: 'Tap words and pictures to match.', kn: 'ಚಿತ್ರಗಳ ಜೊತೆ ಪದಗಳನ್ನು ಹೊಂದಿಸಿ.', hi: 'चित्रों से शब्द मिलाएँ।' },
      type: 'Match',
      visualCounterItems: ['🐱', '🐄', '🐦'],
      paragraphs: {
        en: ['Cat says meow.', 'Cow says moo.', 'Birds can fly.'],
        kn: ['ಬೆಕ್ಕು ಮಿಯಾವು ಎನ್ನುತ್ತದೆ.', 'ಹಸು ಅಂಬಾ ಎನ್ನುತ್ತದೆ.', 'ಹಕ್ಕಿಗಳು ಹಾರುತ್ತವೆ.'],
        hi: ['बिल्ली म्याऊँ कहती है।', 'गाय मूँ कहती है।', 'पक्षी उड़ते हैं।'],
      },
      quiz: [
        {
          question: { en: 'Which animal can fly?', kn: 'ಯಾವ ಪ್ರಾಣಿ ಹಾರಬಲ್ಲದು?', hi: 'कौन उड़ सकता है?' },
          options: { en: ['Bird', 'Cow', 'Cat'], kn: ['ಹಕ್ಕಿ', 'ಹಸು', 'ಬೆಕ್ಕು'], hi: ['पक्षी', 'गाय', 'बिल्ली'] },
          correct: 0,
        },
        {
          question: { en: 'What sound does a cow make?', kn: 'ಹಸು ಯಾವ ಶಬ್ದ ಮಾಡುತ್ತದೆ?', hi: 'गाय कैसी आवाज़ करती है?' },
          options: { en: ['Moo', 'Meow', 'Chirp'], kn: ['ಅಂಬಾ', 'ಮಿಯಾವು', 'ಚಿವ್'], hi: ['मूँ', 'म्याऊँ', 'चीं-चीं'] },
          correct: 0,
        },
      ],
    },
  },
  {
    slug: 'c2-add-subtract',
    grade: 2,
    subject: 'Mathematics',
    language: 'hi',
    size_kb: 94,
    is_teacher_pick: 0,
    status: 'published',
    author_name: 'Meera Sharma',
    content: {
      titleLocalized: { en: 'Add and Subtract', kn: 'ಕೂಡಿಸಿ ಮತ್ತು ಕಳೆಯಿರಿ', hi: 'जोड़ और घटाव' },
      descriptionLocalized: { en: 'Use blocks to understand + and -.', kn: 'ಕಟ್ಟೆಗಳಿಂದ ಕೂಡುವುದು ಮತ್ತು ಕಳೆಯುವುದು ಕಲಿಯಿರಿ.', hi: 'ब्लॉक से जोड़ना और घटाना सीखें।' },
      type: 'Math Lab',
      visualCounterItems: ['🧱', '🧱', '🧱', '🧱', '🧱'],
      paragraphs: {
        en: ['Take 3 blocks. Add 2 more.', '5 blocks means 3 + 2 = 5.', 'Take away 1 to get 4.'],
        kn: ['3 ಕಟ್ಟೆಗಳು. ಇನ್ನೂ 2 ಸೇರಿಸಿ.', '5 ಕಟ್ಟೆಗಳು ಅಂದರೆ 3 + 2 = 5.', '1 ಕಳೆದು 4 ಆಗುತ್ತದೆ.'],
        hi: ['3 ब्लॉक लें। 2 और जोड़ें।', '5 ब्लॉक मतलब 3 + 2 = 5।', '1 हटाएँ तो 4 बचते हैं।'],
      },
      quiz: [
        {
          question: { en: 'What is 3 + 2?', kn: '3 + 2 ಎಷ್ಟು?', hi: '3 + 2 कितना?' },
          options: { en: ['4', '5', '6'], kn: ['4', '5', '6'], hi: ['4', '5', '6'] },
          correct: 1,
        },
        {
          question: { en: 'What is 5 - 1?', kn: '5 - 1 ಎಷ್ಟು?', hi: '5 - 1 कितना?' },
          options: { en: ['3', '4', '5'], kn: ['3', '4', '5'], hi: ['3', '4', '5'] },
          correct: 1,
        },
      ],
    },
  },
  {
    slug: 'c2-plants-around-us',
    grade: 2,
    subject: 'EVS',
    language: 'kn',
    size_kb: 81,
    is_teacher_pick: 0,
    status: 'published',
    author_name: 'Meera Sharma',
    content: {
      titleLocalized: { en: 'Our Neighbourhood Plants', kn: 'ನಮ್ಮ ಸುತ್ತಲಿನ ಸಸ್ಯಗಳು', hi: 'हमारे आसपास के पौधे' },
      descriptionLocalized: { en: 'Observe roots, stems and leaves.', kn: 'ಬೇರು, ಕಾಂಡ ಮತ್ತು ಎಲೆಗಳನ್ನು ಗಮನಿಸಿ.', hi: 'जड़, तना और पत्तियाँ देखें।' },
      type: 'Story',
      visualCounterItems: ['🌱', '🌿', '🌳'],
      paragraphs: {
        en: ['Roots drink water.', 'Leaves make food in sunlight.', 'Plants give us clean air.'],
        kn: ['ಬೇರುಗಳು ನೀರು ಕುಡಿಯುತ್ತವೆ.', 'ಎಲೆಗಳು ಬಿಸಿಲಿನಲ್ಲಿ ಆಹಾರ ತಯಾರಿಸುತ್ತವೆ.', 'ಸಸ್ಯಗಳು ಶುದ್ಧ ಗಾಳಿ ನೀಡುತ್ತವೆ.'],
        hi: ['जड़ें पानी पीती हैं।', 'पत्तियाँ धूप में भोजन बनाती हैं।', 'पेड़ हमें साफ हवा देते हैं।'],
      },
      quiz: [
        {
          question: { en: 'What do plants need?', kn: 'ಸಸ್ಯಗಳಿಗೆ ಏನು ಬೇಕು?', hi: 'पेड़ को क्या चाहिए?' },
          options: { en: ['Soil & sunlight', 'Food packet', 'Toy'], kn: ['ಮಣ್ಣು ಮತ್ತು ಬಿಸಿಲು', 'ಆಹಾರ ಪ್ಯಾಕ್', 'ಆಟಿಕೆ'], hi: ['मिट्टी और धूप', 'खाना पैकेट', 'खिलौना'] },
          correct: 0,
        },
        {
          question: { en: 'Which part drinks water?', kn: 'ಯಾವ ಭಾಗ ನೀರು ಕುಡಿಯುತ್ತದೆ?', hi: 'कौन सा भाग पानी पीता है?' },
          options: { en: ['Roots', 'Plastic', 'Stone'], kn: ['ಬೇರುಗಳು', 'ಪ್ಲಾಸ್ಟಿಕ್', 'ಕಲ್ಲು'], hi: ['जड़ें', 'प्लास्टिक', 'पत्थर'] },
          correct: 0,
        },
      ],
    },
  },
  {
    slug: 'c3-multiplication',
    grade: 3,
    subject: 'Mathematics',
    language: 'en',
    size_kb: 105,
    is_teacher_pick: 1,
    status: 'published',
    author_name: 'Meera Sharma',
    content: {
      titleLocalized: { en: 'Multiplication Patterns', kn: 'ಗುಣಾಕಾರ ಮಾದರಿಗಳು', hi: 'गुणा के पैटर्न' },
      descriptionLocalized: { en: 'Build equal groups with blocks.', kn: 'ಸಮ ಗುಂಪುಗಳನ್ನು ಕಟ್ಟೆಗಳಿಂದ ಮಾಡಿ.', hi: 'ब्लॉक से बराबर समूह बनाएँ।' },
      type: 'Math Lab',
      visualCounterItems: ['🟦', '🟦', '🟦', '🟦', '🟦', '🟦'],
      paragraphs: {
        en: ['3 groups of 2 make 6.', 'That is 3 × 2.', 'The answer is 6.'],
        kn: ['2 ರ 3 ಗುಂಪುಗಳು 6.', 'ಇದು 3 × 2.', 'ಉತ್ತರ 6.'],
        hi: ['2 के 3 समूह बनाते हैं 6।', 'यह 3 × 2 है।', 'उत्तर 6 है।'],
      },
      quiz: [
        {
          question: { en: 'What is 3 × 2?', kn: '3 × 2 ಎಷ್ಟು?', hi: '3 × 2 कितना?' },
          options: { en: ['5', '6', '7'], kn: ['5', '6', '7'], hi: ['5', '6', '7'] },
          correct: 1,
        },
        {
          question: { en: 'What is 2 × 4?', kn: '2 × 4 ಎಷ್ಟು?', hi: '2 × 4 कितना?' },
          options: { en: ['6', '8', '10'], kn: ['6', '8', '10'], hi: ['6', '8', '10'] },
          correct: 1,
        },
      ],
    },
  },
  {
    slug: 'c3-kannada-alphabet',
    grade: 3,
    subject: 'Kannada',
    language: 'kn',
    size_kb: 88,
    is_teacher_pick: 0,
    status: 'published',
    author_name: 'Meera Sharma',
    content: {
      titleLocalized: { en: 'Kannada Alphabet Garden', kn: 'ಕನ್ನಡ ವರ್ಣಮಾಲಾ ಉದ್ಯಾನ', hi: 'कन्नड़ वर्णमाला बाग़' },
      descriptionLocalized: { en: 'Learn vowels and consonants.', kn: 'ಸ್ವರ ಮತ್ತು ವ್ಯಂಜನಗಳನ್ನು ಕಲಿಯಿರಿ.', hi: 'स्वर और व्यंजन सीखें।' },
      type: 'Match',
      paragraphs: {
        en: ['A (ಅ) is the first vowel.', 'Ka (ಕ) is a consonant.', 'Say the letters aloud.'],
        kn: ['ಅ ಮೊದಲ ಸ್ವರ.', 'ಕ ವ್ಯಂಜನ.', 'ಅಕ್ಷರಗಳನ್ನು ಜೋರಾಗಿ ಹೇಳಿ.'],
        hi: ['अ पहला स्वर है।', 'क व्यंजन है।', 'अक्षरों को ज़ोर से बोलें।'],
      },
      quiz: [
        {
          question: { en: 'Which is a Kannada vowel?', kn: 'ಯಾವುದು ಸ್ವರ?', hi: 'कन्नड़ का स्वर कौन सा है?' },
          options: { en: ['ಅ', 'ಕ', 'ಟ'], kn: ['ಅ', 'ಕ', 'ಟ'], hi: ['ಅ', 'ಕ', 'ಟ'] },
          correct: 0,
        },
        {
          question: { en: 'Which is a consonant?', kn: 'ಯಾವುದು ವ್ಯಂಜನ?', hi: 'व्यंजन कौन सा है?' },
          options: { en: ['ಕ', 'ಅ', 'ಆ'], kn: ['ಕ', 'ಅ', 'ಆ'], hi: ['ಕ', 'ಅ', 'ಆ'] },
          correct: 0,
        },
      ],
    },
  },
  {
    slug: 'c4-save-water',
    grade: 4,
    subject: 'EVS',
    language: 'hi',
    size_kb: 98,
    is_teacher_pick: 0,
    status: 'published',
    author_name: 'Meera Sharma',
    content: {
      titleLocalized: { en: 'Water around Us', kn: 'ಸುತ್ತಲಿನ ನೀರು', hi: 'पानी बचाएँ' },
      descriptionLocalized: { en: 'Explore rivers, rain and wells.', kn: 'ನದಿಗಳು, ಮಳೆ ಮತ್ತು ಬಾವಿಗಳನ್ನು ತಿಳಿಯಿರಿ.', hi: 'नदी, बारिश और कुआँ जानें।' },
      type: 'Story',
      visualCounterItems: ['💧', '☁️', '🌧️'],
      paragraphs: {
        en: ['Water evaporates in heat.', 'Clouds bring rain.', 'Save every drop.'],
        kn: ['ಬಿಸಿಲಿನಲ್ಲಿ ನೀರು ಆವಿಯಾಗುತ್ತದೆ.', 'ಮೋಡಗಳು ಮಳೆ ತರುತ್ತವೆ.', 'ಪ್ರತಿ ಹನಿ ಉಳಿಸಿ.'],
        hi: ['गर्मी में पानी वाष्प बनता है।', 'बादल बारिश लाते हैं।', 'हर बूंद बचाएँ।'],
      },
      quiz: [
        {
          question: { en: 'Where does rain come from?', kn: 'ಮಳೆ ಎಲ್ಲಿಂದ ಬರುತ್ತದೆ?', hi: 'बारिश कहाँ से आती है?' },
          options: { en: ['Clouds', 'Sand', 'Road'], kn: ['ಮೋಡ', 'ಮಣ್ಣು', 'ರಸ್ತೆ'], hi: ['बादल', 'रेत', 'सड़क'] },
          correct: 0,
        },
        {
          question: { en: 'How can we save water?', kn: 'ನೀರನ್ನು ಹೇಗೆ ಉಳಿಸಬಹುದು?', hi: 'हम पानी कैसे बचा सकते हैं?' },
          options: { en: ['Close taps tightly', 'Leave taps open', 'Waste water'], kn: ['ನಲ್ಲಿಯನ್ನು ಮುಚ್ಚಿ', 'ತೆರೆದಿಡಿ', 'ವ್ಯರ್ಥ ಮಾಡಿ'], hi: ['नल बंद रखें', 'नल खुला छोड़ें', 'पानी बहाएँ'] },
          correct: 0,
        },
      ],
    },
  },
  {
    slug: 'c4-hindi-vowels',
    grade: 4,
    subject: 'Hindi',
    language: 'hi',
    size_kb: 92,
    is_teacher_pick: 0,
    status: 'published',
    author_name: 'Meera Sharma',
    content: {
      titleLocalized: { en: 'Hindi Vowel Story', kn: 'ಹಿಂದಿ ಸ್ವರ ಕಥೆ', hi: 'हिंदी स्वर कहानी' },
      descriptionLocalized: { en: 'Recognise स्वर with pictures.', kn: 'ಚಿತ್ರಗಳ ಸಹಾಯದಿಂದ ಸ್ವರಗಳನ್ನು ಗುರುತಿಸಿ.', hi: 'चित्रों से स्वर पहचानें।' },
      type: 'Match',
      paragraphs: {
        en: ['अ से अनार।', 'इ से इमली।', 'उ से उल्लू।'],
        kn: ['ಅ ಇಂದ ಅನಾರ.', 'ಇ ಇಂದ ಇಮಲಿ.', 'ಉ ಇಂದ ಉಲ್ಲೂ.'],
        hi: ['अ से अनार।', 'इ से इमली।', 'उ से उल्लू।'],
      },
      quiz: [
        {
          question: { en: 'अ goes with?', kn: 'ಅ ಯಾವುದರ ಜೊತೆಗೆ?', hi: 'अ किसके साथ?' },
          options: { en: ['अनार', 'इमली', 'उल्लू'], kn: ['ಅನಾರ', 'ಇಮಲಿ', 'ಉಲ್ಲೂ'], hi: ['अनार', 'इमली', 'उल्लू'] },
          correct: 0,
        },
        {
          question: { en: 'इ goes with?', kn: 'ಇ ಯಾವುದರ ಜೊತೆಗೆ?', hi: 'इ किसके साथ?' },
          options: { en: ['इमली', 'अनार', 'आम'], kn: ['ಇಮಲಿ', 'ಅನಾರ', 'ಆಮ್'], hi: ['इमली', 'अनार', 'आम'] },
          correct: 0,
        },
      ],
    },
  },
  {
    slug: 'c5-wise-tree',
    grade: 5,
    subject: 'English',
    language: 'en',
    size_kb: 118,
    is_teacher_pick: 1,
    status: 'published',
    author_name: 'Meera Sharma',
    content: {
      titleLocalized: { en: 'The Wise Tree', kn: 'ಬುದ್ಧಿವಂತ ಮರ', hi: 'समझदार पेड़' },
      descriptionLocalized: { en: 'Read a short story and answer.', kn: 'ಕಿರು ಕಥೆ ಓದಿ ಉತ್ತರಿಸಿ.', hi: 'छोटी कहानी पढ़ें और उत्तर दें।' },
      type: 'Story',
      paragraphs: {
        en: ['A small tree asked for help.', 'Children watered it every day.', 'Soon it gave shade and fruits.'],
        kn: ['ಒಂದು ಸಣ್ಣ ಮರ ಸಹಾಯ ಕೇಳಿತು.', 'ಮಕ್ಕಳು ಪ್ರತಿದಿನ ನೀರು ಹಾಯಿಸಿದರು.', 'ಮರವು ನೆರಳು ಮತ್ತು ಹಣ್ಣು ನೀಡಿತು.'],
        hi: ['एक छोटे पेड़ ने मदद माँगी।', 'बच्चों ने रोज पानी दिया।', 'उसने छाया और फल दिए।'],
      },
      quiz: [
        {
          question: { en: 'How did children help?', kn: 'ಮಕ್ಕಳು ಹೇಗೆ ಸಹಾಯ ಮಾಡಿದರು?', hi: 'बच्चों ने कैसे मदद की?' },
          options: { en: ['They watered it', 'They cut it', 'They ignored it'], kn: ['ನೀರು ಹಾಯಿಸಿದರು', 'ಕತ್ತರಿಸಿದರು', 'ನಿರ್ಲಕ್ಷಿಸಿದರು'], hi: ['पानी दिया', 'काट दिया', 'अनदेखा किया'] },
          correct: 0,
        },
        {
          question: { en: 'What did the tree give?', kn: 'ಮರ ಏನು ನೀಡಿತು?', hi: 'पेड़ ने क्या दिया?' },
          options: { en: ['Shade and fruits', 'Smoke', 'Noise'], kn: ['ನೆರಳು ಮತ್ತು ಹಣ್ಣು', 'ಹೊಗೆ', 'ಶಬ್ದ'], hi: ['छाया और फल', 'धुआँ', 'शोर'] },
          correct: 0,
        },
      ],
    },
  },
  {
    slug: 'c5-fractions-food',
    grade: 5,
    subject: 'Mathematics',
    language: 'bilingual',
    size_kb: 124,
    is_teacher_pick: 0,
    status: 'published',
    author_name: 'Meera Sharma',
    content: {
      titleLocalized: { en: 'Fractions with Food', kn: 'ಆಹಾರದಿಂದ ಭಿನ್ನರಾಶಿ', hi: 'खाने से भिन्न' },
      descriptionLocalized: { en: 'Divide a roti into equal shares.', kn: 'ರೊಟ್ಟಿಯನ್ನು ಸಮ ಭಾಗಗಳಲ್ಲಿ ವಿಭಜಿಸಿ.', hi: 'रोटी को बराबर हिस्सों में बाँटें।' },
      type: 'Math Lab',
      paragraphs: {
        en: ['Cut one roti into 2 equal halves.', 'Cut it into 4 equal quarters.', 'Two quarters make one half.'],
        kn: ['ಒಂದು ರೊಟ್ಟಿಯನ್ನು 2 ಸಮ ಭಾಗ ಮಾಡಿ.', '4 ಸಮ ಭಾಗ ಮಾಡಿ.', '2 ಕಾಲುಭಾಗ ಒಂದು ಅರ್ಧ.'],
        hi: ['रोटी को 2 बराबर आधे करें।', '4 बराबर चौथाई करें।', 'दो चौथाई एक आधा है।'],
      },
      quiz: [
        {
          question: { en: 'How many halves make a whole?', kn: 'ಒಟ್ಟು ಮಾಡಲು ಎಷ್ಟು ಅರ್ಧಗಳು?', hi: 'पूरे में कितने आधे होते हैं?' },
          options: { en: ['1', '2', '4'], kn: ['1', '2', '4'], hi: ['1', '2', '4'] },
          correct: 1,
        },
        {
          question: { en: 'How many quarters make one half?', kn: 'ಒಂದು ಅರ್ಧದಲ್ಲಿ ಎಷ್ಟು ಕಾಲುಭಾಗಗಳು?', hi: 'एक आधे में कितने चौथाई?' },
          options: { en: ['1', '2', '3'], kn: ['1', '2', '3'], hi: ['1', '2', '3'] },
          correct: 1,
        },
      ],
    },
  },
  // 3 Seeded pending_review items for School Admin moderation queue
  {
    slug: 'pending-c1-shapes-village',
    grade: 1,
    subject: 'Mathematics',
    language: 'kn',
    size_kb: 42,
    is_teacher_pick: 0,
    status: 'pending_review',
    author_name: 'Meera Sharma',
    file_name: 'village-shapes.txt',
    content: {
      titleLocalized: { en: 'Shapes in Our Village', kn: 'ನಮ್ಮ ಊರಿನ ಆಕಾರಗಳು', hi: 'हमारे गाँव के आकार' },
      descriptionLocalized: { en: 'Find circles, squares, and triangles around school.', kn: 'ಶಾಲೆಯ ಸುತ್ತ ವೃತ್ತ, ಚೌಕ, ತ್ರಿಭುಜ ಹುಡುಕಿ.', hi: 'स्कूल के पास गोला, वर्ग और त्रिकोण खोजें।' },
      type: 'Story',
      paragraphs: {
        en: ['The bicycle wheel is a circle.', 'The classroom blackboard is a rectangle.', 'The roof corner looks like a triangle.'],
        kn: ['ಸೈಕಲ್ ಚಕ್ರ ವೃತ್ತಾಕಾರವಾಗಿದೆ.', 'ಕಪ್ಪು ಹಲಗೆ ಆಯತಾಕಾರವಾಗಿದೆ.', 'ಮೇಲ್ಛಾವಣಿ ತ್ರಿಭುಜದಂತಿದೆ.'],
        hi: ['साइकिल का पहिया गोल है।', 'ब्लैकबोर्ड आयताकार है।', 'छत का कोना त्रिकोण जैसा है।'],
      },
      quiz: [
        {
          question: { en: 'What shape is a bicycle wheel?', kn: 'ಸೈಕಲ್ ಚಕ್ರ ಯಾವ ಆಕಾರ?', hi: 'साइकिल का पहिया कैसा है?' },
          options: { en: ['Circle', 'Square', 'Triangle'], kn: ['ವೃತ್ತ', 'ಚೌಕ', 'ತ್ರಿಭುಜ'], hi: ['गोला', 'वर्ग', 'त्रिकोण'] },
          correct: 0,
        },
      ],
    },
  },
  {
    slug: 'pending-c3-rainwater-harvesting',
    grade: 3,
    subject: 'EVS',
    language: 'en',
    size_kb: 56,
    is_teacher_pick: 0,
    status: 'pending_review',
    author_name: 'Suresh Gowda',
    file_name: 'rainwater-notes.txt',
    content: {
      titleLocalized: { en: 'Catching Rainwater at School', kn: 'ಶಾಲೆಯಲ್ಲಿ ಮಳೆನೀರು ಕೊಯ್ಲು', hi: 'स्कूल में वर्षा जल संचयन' },
      descriptionLocalized: { en: 'Simple steps to store clean rainwater for the school garden.', kn: 'ಶಾಲಾ ತೋಟಕ್ಕೆ ಮಳೆನೀರು ಸಂಗ್ರಹಿಸುವ ಸರಳ ವಿಧಾನ.', hi: 'स्कूल बगीचे के लिए बारिश का पानी जमा करें।' },
      type: 'Story',
      paragraphs: {
        en: ['Rain falls on the clean school roof.', 'Pipes carry rainwater to a covered tank.', 'We use stored water for our vegetable garden.'],
        kn: ['ಮಳೆ ಶಾಲೆಯ ಮೇಲ್ಛಾವಣಿಯ ಮೇಲೆ ಬೀಳುತ್ತದೆ.', 'ಕೊಳವೆಗಳು ನೀರನ್ನು ಟ್ಯಾಂಕ್‌ಗೆ ಒಯ್ಯುತ್ತವೆ.', 'ಆ ನೀರನ್ನು ತೋಟಕ್ಕೆ ಬಳಸುತ್ತೇವೆ.'],
        hi: ['बारिश स्कूल की साफ छत पर गिरती है।', 'पाइप पानी को ढकी हुई टंकी में ले जाते हैं।', 'हम उस पानी से बगीचे को सींचते हैं।'],
      },
      quiz: [
        {
          question: { en: 'Where is roof rainwater stored?', kn: 'ಮಳೆನೀರನ್ನು ಎಲ್ಲಿ ಸಂಗ್ರಹಿಸಲಾಗುತ್ತದೆ?', hi: 'छत का पानी कहाँ जमा होता है?' },
          options: { en: ['Covered tank', 'Open road', 'Dustbin'], kn: ['ಮುಚ್ಚಿದ ಟ್ಯಾಂಕ್', 'ರಸ್ತೆ', 'ಕಸದ ಬುಟ್ಟಿ'], hi: ['ढकी टंकी', 'सड़क', 'कूड़ेदान'] },
          correct: 0,
        },
      ],
    },
  },
  {
    slug: 'pending-c4-healthy-millets',
    grade: 4,
    subject: 'EVS',
    language: 'hi',
    size_kb: 49,
    is_teacher_pick: 0,
    status: 'pending_review',
    author_name: 'Anita Verma',
    file_name: 'millet-guide.txt',
    content: {
      titleLocalized: { en: 'Healthy Millets: Ragi & Jowar', kn: 'ಆರೋಗ್ಯಕರ ಸಿರಿಧಾನ್ಯ: ರಾಗಿ ಮತ್ತು ಜೋಳ', hi: 'पौष्टिक मोटे अनाज: रागी और ज्वार' },
      descriptionLocalized: { en: 'Why traditional millets keep us strong and need less water.', kn: 'ಸಿರಿಧಾನ್ಯಗಳು ಏಕೆ ಆರೋಗ್ಯಕರ ಮತ್ತು ಕಡಿಮೆ ನೀರಿನಲ್ಲಿ ಬೆಳೆಯುತ್ತವೆ.', hi: 'रागी और ज्वार हमें ताकत देते हैं और कम पानी में उगते हैं।' },
      type: 'Story',
      paragraphs: {
        en: ['Ragi and jowar grow well even with less rain.', 'They give us calcium and energy for play.', 'Many mid-day meals include nutritious millet dishes.'],
        kn: ['ರಾಗಿ ಮತ್ತು ಜೋಳ ಕಡಿಮೆ ಮಳೆಯಲ್ಲೂ ಚೆನ್ನಾಗಿ ಬೆಳೆಯುತ್ತವೆ.', 'ಅವು ಆಟವಾಡಲು ಶಕ್ತಿ ನೀಡುತ್ತವೆ.', 'ಮಧ್ಯಾಹ್ನದ ಬಿಸಿಯೂಟದಲ್ಲಿ ಸಿರಿಧಾನ್ಯ ಉಪಯುಕ್ತ.'],
        hi: ['रागी और ज्वार कम बारिश में भी अच्छे उगते हैं।', 'ये हमें खेलने की ऊर्जा देते हैं।', 'मध्याह्न भोजन में मोटे अनाज बहुत पौष्टिक हैं।'],
      },
      quiz: [
        {
          question: { en: 'Which crop needs less water to grow?', kn: 'ಯಾವ ಬೆಳೆಗೆ ಕಡಿಮೆ ನೀರು ಸಾಕು?', hi: 'किस फसल को कम पानी चाहिए?' },
          options: { en: ['Ragi & Jowar', 'Lotus', 'Seaweed'], kn: ['ರಾಗಿ ಮತ್ತು ಜೋಳ', 'ಕಮಲ', 'ಸಮುದ್ರ ಕಳೆ'], hi: ['रागी और ज्वार', 'कमल', 'समुद्री घास'] },
          correct: 0,
        },
      ],
    },
  },
];

const SEED_LIBRARY_BOOKS = [
  {
    title: 'Kannada Primary Storybooks Shelf',
    author: 'Pratham Books – StoryWeaver',
    source: 'StoryWeaver',
    grade: 1,
    subject: 'Kannada',
    language: 'kn',
    category: 'Storybooks',
    read_url: 'https://storyweaver.org.in/en/stories?language=Kannada&sort=Ratings',
    description: 'Open-licensed CC-BY illustrated Kannada stories for early readers in Classes 1–3.',
    size_kb: 0,
  },
  {
    title: 'Hindi Primary Storybooks Shelf',
    author: 'Pratham Books – StoryWeaver',
    source: 'StoryWeaver',
    grade: 2,
    subject: 'Hindi',
    language: 'hi',
    category: 'Storybooks',
    read_url: 'https://storyweaver.org.in/en/stories?language=Hindi&sort=Ratings',
    description: 'Free illustrated Hindi children’s storybooks curated for primary classrooms.',
    size_kb: 0,
  },
  {
    title: 'English Level 1 Beginning Readers',
    author: 'Pratham Books – StoryWeaver',
    source: 'StoryWeaver',
    grade: 1,
    subject: 'English',
    language: 'en',
    category: 'Storybooks',
    read_url: 'https://storyweaver.org.in/en/stories?language=English&level=1',
    description: 'Short, big-print Level 1 English picture books for children learning to read.',
    size_kb: 0,
  },
  {
    title: 'English Level 2 Growing Readers',
    author: 'Pratham Books – StoryWeaver',
    source: 'StoryWeaver',
    grade: 3,
    subject: 'English',
    language: 'en',
    category: 'Storybooks',
    read_url: 'https://storyweaver.org.in/en/stories?language=English&level=2',
    description: 'Engaging Level 2 storybooks with everyday vocabulary and colorful illustrations.',
    size_kb: 0,
  },
  {
    title: 'STEM & Nature Storybooks',
    author: 'Pratham Books – StoryWeaver',
    source: 'StoryWeaver',
    grade: 4,
    subject: 'EVS',
    language: 'en',
    category: 'Storybooks',
    read_url: 'https://storyweaver.org.in/en/stories?category=STEM',
    description: 'Science, math, and nature curiosity stories under open Creative Commons licenses.',
    size_kb: 0,
  },
  {
    title: 'NCERT Class 1 Mathematics (Joyful Mathematics)',
    author: 'NCERT Official Portal',
    source: 'NCERT',
    grade: 1,
    subject: 'Mathematics',
    language: 'en',
    category: 'Textbooks',
    read_url: 'https://ncert.nic.in/textbook.php',
    description: 'Official free NCERT Class I Mathematics textbook chapters and activity sheets.',
    size_kb: 0,
  },
  {
    title: 'NCERT Class 2 English (Mridang)',
    author: 'NCERT Official Portal',
    source: 'NCERT',
    grade: 2,
    subject: 'English',
    language: 'en',
    category: 'Textbooks',
    read_url: 'https://ncert.nic.in/textbook.php',
    description: 'Official NCERT Class II English reader with poems, stories, and speaking exercises.',
    size_kb: 0,
  },
  {
    title: 'NCERT Class 3 Hindi (Veena)',
    author: 'NCERT Official Portal',
    source: 'NCERT',
    grade: 3,
    subject: 'Hindi',
    language: 'hi',
    category: 'Textbooks',
    read_url: 'https://ncert.nic.in/textbook.php',
    description: 'Official NCERT Class III Hindi textbook available free for students and teachers.',
    size_kb: 0,
  },
  {
    title: 'NCERT Class 4 EVS (Looking Around)',
    author: 'NCERT Official Portal',
    source: 'NCERT',
    grade: 4,
    subject: 'EVS',
    language: 'en',
    category: 'Textbooks',
    read_url: 'https://ncert.nic.in/textbook.php',
    description: 'Environmental Studies chapters covering nature, water, animals, and community.',
    size_kb: 0,
  },
  {
    title: 'NCERT Class 5 Mathematics (Math-Magic)',
    author: 'NCERT Official Portal',
    source: 'NCERT',
    grade: 5,
    subject: 'Mathematics',
    language: 'en',
    category: 'Textbooks',
    read_url: 'https://ncert.nic.in/textbook.php',
    description: 'Official Class V NCERT Mathematics textbook covering shapes, fractions, and area.',
    size_kb: 0,
  },
  {
    title: 'NCERT ePathshala Primary eResources',
    author: 'NCERT ePathshala',
    source: 'NCERT',
    grade: 3,
    subject: 'EVS',
    language: 'hi',
    category: 'Textbooks',
    read_url: 'https://epathshala.ncert.gov.in/topics.php',
    description: 'Interactive audio-visual eResources and textbooks from NCERT ePathshala.',
    size_kb: 0,
  },
  {
    title: 'KTBS Class 1 Kannada Nali-Kali Reader',
    author: 'Karnataka Textbook Society',
    source: 'KTBS',
    grade: 1,
    subject: 'Kannada',
    language: 'kn',
    category: 'Textbooks',
    read_url: 'https://textbooks.karnataka.gov.in/textbooks/en',
    description: 'Official Karnataka state Class 1 Kannada primary textbook portal.',
    size_kb: 0,
  },
  {
    title: 'KTBS Class 2 Mathematics (Kannada Medium)',
    author: 'Karnataka Textbook Society',
    source: 'KTBS',
    grade: 2,
    subject: 'Mathematics',
    language: 'kn',
    category: 'Textbooks',
    read_url: 'https://textbooks.karnataka.gov.in/textbooks/en',
    description: 'Official Karnataka Class 2 Mathematics textbook for government primary schools.',
    size_kb: 0,
  },
  {
    title: 'KTBS Class 3 Environmental Studies',
    author: 'Karnataka Textbook Society',
    source: 'KTBS',
    grade: 3,
    subject: 'EVS',
    language: 'kn',
    category: 'Textbooks',
    read_url: 'https://textbooks.karnataka.gov.in/textbooks/en',
    description: 'Official Karnataka Class 3 EVS textbook exploring local plants, water, and life.',
    size_kb: 0,
  },
  {
    title: 'KTBS Class 4 English & Kannada Textbooks',
    author: 'Karnataka Textbook Society',
    source: 'KTBS',
    grade: 4,
    subject: 'English',
    language: 'en',
    category: 'Textbooks',
    read_url: 'https://textbooks.karnataka.gov.in/textbooks/en',
    description: 'State-approved Class 4 English and Kannada medium textbooks from KTBS.',
    size_kb: 0,
  },
  {
    title: 'KTBS Class 5 Mathematics & EVS Portal',
    author: 'Karnataka Textbook Society',
    source: 'KTBS',
    grade: 5,
    subject: 'Mathematics',
    language: 'kn',
    category: 'Textbooks',
    read_url: 'https://textbooks.karnataka.gov.in/textbooks/en',
    description: 'Official Karnataka Class 5 textbooks in Kannada and English medium.',
    size_kb: 0,
  },
];

export function seedDatabase(db: DatabaseAdapter): void {
  const now = new Date();
  const schoolCount = db.prepare('SELECT COUNT(*) as count FROM schools').get<{ count: number }>()?.count ?? 0;

  if (schoolCount === 0) {
    const insertSchool = db.prepare(
      'INSERT INTO schools (name, cluster_name, active_learners, last_synced_at) VALUES (?, ?, ?, ?)',
    );
    db.transaction(() => {
      for (const s of SCHOOLS) {
        const syncedAt = new Date(now.getTime() - s.minutesAgo * 60_000).toISOString();
        insertSchool.run(s.name, s.cluster_name, s.active_learners, syncedAt);
      }
    });
  }

  const firstSchoolId = db.prepare('SELECT id FROM schools ORDER BY id ASC LIMIT 1').get<{ id: number }>()?.id ?? 1;

  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get<{ count: number }>()?.count ?? 0;
  if (userCount === 0) {
    const insertUser = db.prepare(
      `INSERT INTO users (username, display_name, password_hash, salt, role, grade, school_id, preferred_lang, stars, streak_days, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    db.transaction(() => {
      for (const u of DEMO_USERS) {
        const { hash, salt } = hashPassword('vidyasetu123');
        insertUser.run(
          u.username,
          u.display_name,
          hash,
          salt,
          u.role,
          u.grade,
          firstSchoolId,
          u.preferred_lang,
          u.stars,
          u.streak_days,
          now.toISOString(),
        );
      }
    });
  }

  const demoStudent = db.prepare('SELECT id FROM users WHERE username = ?').get<{ id: number }>('demo_student');
  const demoTeacher = db.prepare('SELECT id FROM users WHERE username = ?').get<{ id: number }>('demo_teacher');

  const lessonCount = db.prepare('SELECT COUNT(*) as count FROM lessons').get<{ count: number }>()?.count ?? 0;
  if (lessonCount === 0) {
    const insertLesson = db.prepare(
      `INSERT INTO lessons (slug, title, subtitle, grade, subject, language, size_kb, content_json, is_teacher_pick, status, author_id, author_name, file_name, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    db.transaction(() => {
      for (const l of SEED_LESSONS) {
        insertLesson.run(
          l.slug,
          l.content.titleLocalized.en,
          l.content.descriptionLocalized.en,
          l.grade,
          l.subject,
          l.language,
          l.size_kb,
          JSON.stringify(l.content),
          l.is_teacher_pick,
          l.status,
          demoTeacher?.id ?? null,
          l.author_name,
          l.file_name ?? null,
          now.toISOString(),
        );
      }
    });
  }

  const bookCount = db.prepare('SELECT COUNT(*) as count FROM library_books').get<{ count: number }>()?.count ?? 0;
  if (bookCount === 0) {
    const insertBook = db.prepare(
      `INSERT INTO library_books (title, author, source, grade, subject, language, category, read_url, cover_url, description, size_kb, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    db.transaction(() => {
      for (const b of SEED_LIBRARY_BOOKS) {
        insertBook.run(
          b.title,
          b.author,
          b.source,
          b.grade,
          b.subject,
          b.language,
          b.category,
          b.read_url,
          null,
          b.description,
          b.size_kb,
          now.toISOString(),
        );
      }
    });
  }

  const qaCount = db.prepare('SELECT COUNT(*) as count FROM questions').get<{ count: number }>()?.count ?? 0;
  if (qaCount === 0) {
    const insertQa = db.prepare(
      `INSERT INTO questions (client_event_id, user_id, student_name, grade, subject, language, question_text, status, teacher_reply, ai_hint, created_at, answered_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    db.transaction(() => {
      insertQa.run(
        'seed-qa-1',
        demoStudent?.id ?? null,
        'Asha (Class 2)',
        2,
        'Mathematics',
        'en',
        'How do I remember the 5 times table?',
        'answered',
        'Try counting in groups of five: 5, 10, 15, 20. Use your fingers to help!',
        null,
        now.toISOString(),
        now.toISOString(),
      );
      insertQa.run(
        'seed-qa-2',
        demoStudent?.id ?? null,
        'Asha (Class 2)',
        2,
        'EVS',
        'en',
        'Why do plants need sunlight?',
        'waiting',
        null,
        null,
        now.toISOString(),
        null,
      );
    });
  }

  const progressCount = db.prepare('SELECT COUNT(*) as count FROM activity_progress').get<{ count: number }>()?.count ?? 0;
  if (progressCount === 0 && demoStudent) {
    const insertProgress = db.prepare(
      `INSERT INTO activity_progress (user_id, activity_type, reference_id, grade, language, completed, stars_awarded, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const seedProgress = [
      { type: 'lesson_quiz', ref: '1', grade: 1, lang: 'kn' },
      { type: 'tap_to_match', ref: 'match-1', grade: 1, lang: 'kn' },
      { type: 'lesson_quiz', ref: '2', grade: 2, lang: 'en' },
      { type: 'math_lab', ref: 'math-2', grade: 2, lang: 'en' },
      { type: 'lesson_quiz', ref: '5', grade: 3, lang: 'kn' },
      { type: 'lesson_quiz', ref: '7', grade: 4, lang: 'hi' },
      { type: 'lesson_quiz', ref: '9', grade: 5, lang: 'en' },
    ];
    db.transaction(() => {
      for (const p of seedProgress) {
        insertProgress.run(demoStudent.id, p.type, p.ref, p.grade, p.lang, 1, 1, now.toISOString());
      }
    });
  }
}
